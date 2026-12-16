import type { IGame } from '../core/IGame';
import { Actor, type ActorMoveResult } from '../entities/Actor';
import { QuadObject } from '../entities/QuadObject';
import type { SceneObject } from '../entities/SceneObject';
import { getInactiveSubsceneAncestors } from '../scene/SceneTextLayer';
import { Geometry } from '../utils/Geometry';
import { toVisualPosition, toWorldPosition } from '../utils/Parallax';
import { ComponentSystem } from './ComponentSystem';
import type { ExitComponent, PortalComponent } from './ComponentSystem';
import { traceNavigation } from './navigation/navigationDebug';
import type {
  NavigationActorProfile,
  NavigationPlanRequest,
  NavigationPlanResult,
  NavigationRect,
  NavigationSnapshot,
  NavigationWalkbox,
} from './navigation/navigationPlanner';

export type ActorApproachStatus = 'already_reachable' | 'route_available' | 'unreachable';

export type ActorApproachPlan = {
  status: ActorApproachStatus;
  point: { x: number; y: number } | null;
  route: { x: number; y: number }[];
  surfaceTarget?: { x: number; y: number; surface: QuadObject };
};

type ApproachSearchCenter = {
  point: { x: number; y: number };
  visualPoint: { x: number; y: number };
  surface: QuadObject | null;
  parallax?: number;
};

export type ActorLocalTeleportPlan = {
  exits: SceneObject[];
  firstLeg: ActorApproachPlan;
  cost: number;
};

export type NpcApproachResult = {
  plan: ActorApproachPlan;
  route?: { x: number; y: number }[];
  source: 'worker' | 'fallback';
};

export type NavigationDiagnostics = {
  queueDepth: number;
  active: boolean;
  snapshotHits: number;
  snapshotMisses: number;
  staleResults: number;
  retries: number;
  fallbacks: number;
  workerTimeouts: number;
  workerDurationMs: number;
};

export type NpcNavigationWorkerFactory = () => Worker;

type QueuedNpcApproach = {
  actor: Actor;
  target: SceneObject;
  request: NavigationPlanRequest;
  callback: (result: NpcApproachResult) => void;
};

const NPC_WORKER_TIMEOUT_MS = 1_500;

export class ActorNavigationService {
  private readonly game: IGame;
  private readonly npcWorkerFactory?: NpcNavigationWorkerFactory;
  private readonly pendingTeleportPlans = new WeakMap<
    Actor,
    { target: { x: number; y: number }; plan: ActorLocalTeleportPlan }
  >();
  private npcWorker: Worker | null | undefined;
  private npcRequestId = 0;
  private npcQueue: QueuedNpcApproach[] = [];
  private npcActive: QueuedNpcApproach | null = null;
  private npcWorkerTimeout: ReturnType<typeof globalThis.setTimeout> | null = null;
  private npcWorkerStartedAt: number | null = null;
  private snapshotFingerprint = '';
  private snapshotRevision = 0;
  private snapshot: NavigationSnapshot | null = null;
  private readonly sentSnapshotRevisions = new Set<number>();
  private readonly diagnostics: NavigationDiagnostics = {
    queueDepth: 0,
    active: false,
    snapshotHits: 0,
    snapshotMisses: 0,
    staleResults: 0,
    retries: 0,
    fallbacks: 0,
    workerTimeouts: 0,
    workerDurationMs: 0,
  };

  constructor(game: IGame, npcWorkerFactory?: NpcNavigationWorkerFactory) {
    this.game = game;
    this.npcWorkerFactory = npcWorkerFactory;
  }

  getNavigationDiagnostics(): NavigationDiagnostics {
    return { ...this.diagnostics, queueDepth: this.npcQueue.length, active: !!this.npcActive };
  }

  getNavigationSnapshotRevision(scene: {
    id: string;
    walkbox: Array<{ disabled?: boolean; mode?: string; poly?: Array<{ x: number; y: number }> }>;
    entities: SceneObject[];
  }): number {
    return this.getNavigationSnapshot(scene).revision;
  }

  cancelNpcApproach(actor: Actor): void {
    this.npcQueue = this.npcQueue.filter((entry) => entry.actor !== actor);
  }

  requestNpcApproach(
    actor: Actor,
    target: SceneObject,
    callback: (result: NpcApproachResult) => void
  ): void {
    const scene = actor.scene || this.game.sceneManager.currentScene;
    const worker = this.getNpcWorker();
    if (!scene || !worker) {
      this.deferFallback(actor, target, callback);
      return;
    }
    const snapshot = this.getNavigationSnapshot(scene);
    const reference = this.getObjectCenter(this.getApproachTarget(target));
    if (!reference) {
      this.deferFallback(actor, target, callback);
      return;
    }
    const request: NavigationPlanRequest = {
      requestId: ++this.npcRequestId,
      sceneId: scene.id,
      revision: snapshot.revision,
      actor: this.getActorProfile(actor),
      target: reference,
      interactionRadius: this.getInteractionRange(actor, target) * 2,
      dynamicBlockers: this.getDynamicBlockers(scene, actor),
    };
    this.npcQueue.push({ actor, target, request, callback });
    this.diagnostics.queueDepth = this.npcQueue.length;
    this.pumpNpcQueue();
  }

  private deferFallback(
    actor: Actor,
    target: SceneObject,
    callback: (result: NpcApproachResult) => void
  ): void {
    this.diagnostics.fallbacks += 1;
    callback({ plan: this.planApproach(actor, target), source: 'fallback' });
  }

  private getNpcWorker(): Worker | null {
    if (this.npcWorker !== undefined) return this.npcWorker;
    if (!this.npcWorkerFactory && typeof Worker === 'undefined') {
      this.npcWorker = null;
      return null;
    }
    try {
      const worker = this.npcWorkerFactory
        ? this.npcWorkerFactory()
        : new Worker(new URL('./navigation/navigation.worker.ts', import.meta.url), {
            type: 'module',
          });
      worker.onmessage = (
        event: MessageEvent<NavigationPlanResult & { missingSnapshot?: boolean }>
      ) => this.handleNpcWorkerResult(event.data);
      worker.onerror = () => {
        if (this.npcWorker !== worker) return;
        worker.terminate();
        this.npcWorker = null;
        this.clearNpcWorkerTimeout();
        const active = this.npcActive;
        this.npcActive = null;
        if (active) this.deferFallback(active.actor, active.target, active.callback);
        this.pumpNpcQueue();
      };
      this.npcWorker = worker;
      return worker;
    } catch {
      this.npcWorker = null;
      return null;
    }
  }

  private pumpNpcQueue(): void {
    if (this.npcActive || this.npcQueue.length === 0) return;
    const worker = this.getNpcWorker();
    const next = this.npcQueue.shift();
    this.diagnostics.queueDepth = this.npcQueue.length;
    if (!next) return;
    if (!worker) {
      this.deferFallback(next.actor, next.target, next.callback);
      this.pumpNpcQueue();
      return;
    }
    this.npcActive = next;
    this.diagnostics.active = true;
    const snapshot = this.snapshot;
    if (!snapshot || snapshot.revision !== next.request.revision) {
      this.npcActive = null;
      this.deferFallback(next.actor, next.target, next.callback);
      this.pumpNpcQueue();
      return;
    }
    if (!this.sentSnapshotRevisions.has(snapshot.revision)) {
      worker.postMessage({ type: 'snapshot', snapshot });
      this.sentSnapshotRevisions.add(snapshot.revision);
    }
    worker.postMessage({ type: 'plan', request: next.request });
    this.startNpcWorkerTimeout(next);
  }

  private startNpcWorkerTimeout(active: QueuedNpcApproach): void {
    this.clearNpcWorkerTimeout();
    this.npcWorkerStartedAt = Date.now();
    this.npcWorkerTimeout = globalThis.setTimeout(() => {
      if (this.npcActive?.request.requestId !== active.request.requestId) return;

      const elapsedMs = Date.now() - (this.npcWorkerStartedAt || Date.now());
      this.clearNpcWorkerTimeout();
      this.npcActive = null;
      this.diagnostics.active = false;
      this.diagnostics.workerTimeouts += 1;
      traceNavigation(this.game, 'navigation_worker_timeout', {
        actorId: active.actor.name,
        sceneId: active.request.sceneId,
        targetId: active.target.name,
        requestId: active.request.requestId,
        timeoutMs: NPC_WORKER_TIMEOUT_MS,
        elapsedMs,
      });

      // A worker occupied by a stuck route search cannot service the FIFO queue.
      // Replace it so later NPC routes are not stranded behind this request.
      this.npcWorker?.terminate();
      this.npcWorker = undefined;
      this.sentSnapshotRevisions.clear();
      this.deferFallback(active.actor, active.target, active.callback);
      this.pumpNpcQueue();
    }, NPC_WORKER_TIMEOUT_MS);
  }

  private clearNpcWorkerTimeout(): void {
    if (this.npcWorkerTimeout !== null) {
      globalThis.clearTimeout(this.npcWorkerTimeout);
      this.npcWorkerTimeout = null;
    }
    this.npcWorkerStartedAt = null;
  }

  private handleNpcWorkerResult(
    result: NavigationPlanResult & { missingSnapshot?: boolean }
  ): void {
    const active = this.npcActive;
    if (!active || active.request.requestId !== result.requestId) return;
    this.clearNpcWorkerTimeout();
    this.npcActive = null;
    this.diagnostics.active = false;
    this.diagnostics.workerDurationMs = result.durationMs;
    traceNavigation(this.game, 'navigation_worker_result', {
      actorId: active.actor.name,
      targetId: active.target.name,
      requestId: result.requestId,
      durationMs: result.durationMs,
      bitmapBuilt: result.bitmapBuilt,
      adaptiveUsed: result.adaptiveUsed,
      adaptiveFallback: result.adaptiveFallback,
      iterationsCount: result.iterationsCount,
      routeLength: result.route?.length ?? 0,
    });
    const scene = active.actor.scene || this.game.sceneManager.currentScene;
    const stale =
      result.missingSnapshot ||
      !scene ||
      scene.id !== result.sceneId ||
      this.getNavigationSnapshot(scene).revision !== result.revision;
    if (stale) {
      this.diagnostics.staleResults += 1;
      this.diagnostics.retries += 1;
      this.requestNpcApproach(active.actor, active.target, active.callback);
      this.pumpNpcQueue();
      return;
    }
    if (
      result.point &&
      this.isWorkerPlanValid(active.actor, active.target, result.point, result.route)
    ) {
      active.callback({
        plan: { status: 'route_available', point: result.point, route: result.route },
        route: result.route,
        source: 'worker',
      });
    } else {
      this.deferFallback(active.actor, active.target, active.callback);
    }
    this.pumpNpcQueue();
  }

  private isWorkerPlanValid(
    actor: Actor,
    target: SceneObject,
    point: { x: number; y: number },
    route: { x: number; y: number }[]
  ): boolean {
    const scene = actor.scene || this.game.sceneManager.currentScene;
    if (
      !scene ||
      route.length === 0 ||
      !route.every((routePoint) => scene.isWalkable(routePoint.x, routePoint.y, actor))
    ) {
      return false;
    }
    return !ComponentSystem.getInteractionDistanceError(
      target as any,
      this.createActorProbe(actor, point)
    );
  }

  private getActorProfile(actor: Actor): NavigationActorProfile {
    return {
      x: actor.x,
      y: actor.y,
      width: actor.width,
      height: actor.height,
      colliderWidth: actor.colliderWidth,
      colliderHeight: actor.colliderHeight,
    };
  }

  private getNavigationSnapshot(scene: {
    id: string;
    walkbox: Array<{ disabled?: boolean; mode?: string; poly?: Array<{ x: number; y: number }> }>;
    entities: SceneObject[];
  }): NavigationSnapshot {
    const walkboxes: NavigationWalkbox[] = [
      ...(scene.walkbox || [])
        .filter((walkbox) => !walkbox.disabled)
        .map((walkbox) => {
          const mode: NavigationWalkbox['mode'] =
            walkbox.mode === 'Subtract' || walkbox.mode === 'Add' ? walkbox.mode : 'Invert';
          return { mode, poly: (walkbox.poly || []).map((point) => ({ x: point.x, y: point.y })) };
        }),
      ...scene.entities.flatMap((entity) => {
        const component = entity.components?.find(
          (candidate: { type?: string }) => candidate.type === 'WalkBox'
        ) as { mode?: string } | undefined;
        const quad = entity as unknown as {
          vertices?: Array<{ x: number; y: number }>;
          getEffectiveVertices?: () => Array<{ x: number; y: number }>;
        };
        const vertices = quad.getEffectiveVertices?.() || quad.vertices;
        if (entity.disabled || !component || !vertices?.length) return [];
        const mode: NavigationWalkbox['mode'] =
          component.mode === 'Subtract' || component.mode === 'Add' ? component.mode : 'Invert';
        return [{ mode, poly: vertices.map((point) => ({ x: point.x, y: point.y })) }];
      }),
    ];
    const staticBlockers = scene.entities
      .filter((entity) => {
        const record = entity as unknown as { colliderWidth?: number; colliderHeight?: number };
        return (
          !(entity instanceof Actor) &&
          !entity.disabled &&
          (record.colliderWidth || 0) > 0 &&
          (record.colliderHeight || 0) > 0
        );
      })
      .map((entity) => this.getEntityRect(entity));
    const fingerprint = JSON.stringify({ sceneId: scene.id, walkboxes, staticBlockers });
    if (this.snapshot && this.snapshotFingerprint === fingerprint) {
      this.diagnostics.snapshotHits += 1;
      return this.snapshot;
    }
    this.diagnostics.snapshotMisses += 1;
    this.snapshotFingerprint = fingerprint;
    const nextSnapshot: NavigationSnapshot = {
      sceneId: scene.id,
      revision: ++this.snapshotRevision,
      walkboxes,
      staticBlockers,
    };
    this.snapshot = nextSnapshot;
    return nextSnapshot;
  }

  private getDynamicBlockers(scene: { entities: SceneObject[] }, actor: Actor): NavigationRect[] {
    return scene.entities
      .filter((entity) => {
        const record = entity as unknown as { colliderWidth?: number; colliderHeight?: number };
        return (
          entity instanceof Actor &&
          entity !== actor &&
          !entity.disabled &&
          (record.colliderWidth || 0) > 0 &&
          (record.colliderHeight || 0) > 0
        );
      })
      .map((entity) => this.getEntityRect(entity));
  }

  private getEntityRect(entity: SceneObject): NavigationRect {
    const record = entity as unknown as {
      x: number;
      y: number;
      colliderWidth: number;
      colliderHeight: number;
    };
    return {
      x: record.x - record.colliderWidth / 2,
      y: record.y - record.colliderHeight,
      w: record.colliderWidth,
      h: record.colliderHeight,
    };
  }

  isReachable(actor: Actor, target: SceneObject): boolean {
    return !ComponentSystem.getInteractionDistanceError(target as any, actor);
  }

  getFastApproachStatus(actor: Actor, target: SceneObject): ActorApproachStatus {
    const approachTarget = this.getApproachTarget(target);
    if (this.isReachable(actor, approachTarget)) return 'already_reachable';
    const centers = this.getApproachSearchCenters(actor, approachTarget);
    const scene = this.game.sceneManager.currentScene;
    if (centers.length === 0 || !scene) return 'unreachable';

    // Context/perception construction must never run the legacy synchronous A*
    // preview. A non-reachable, positioned target is therefore only a potential
    // route; ActorPlanExecutor asks requestNpcApproach (the worker path) for the
    // exact answer when an NPC actually chooses MOVE_TO.
    return 'route_available';
  }

  planApproach(actor: Actor, target: SceneObject, followSurface = false): ActorApproachPlan {
    const scene = actor.scene || this.game.sceneManager.currentScene;
    const hasLocalTeleports = !!scene && this.getLocalTeleportExits(scene).length > 0;
    const walkingPlan = this.planWalkingApproach(
      actor,
      target,
      hasLocalTeleports && !followSurface ? 1 : 30,
      followSurface
    );
    if (walkingPlan.status !== 'unreachable') return walkingPlan;
    return this.planTeleportApproach(actor, target);
  }

  planWalkingApproach(
    actor: Actor,
    target: SceneObject,
    maxPathfindingAttempts: number = 30,
    followSurface = false
  ): ActorApproachPlan {
    return this.planApproachWith(
      actor,
      target,
      (x, y) => actor.previewWalkingRouteTo(x, y),
      maxPathfindingAttempts,
      followSurface
    );
  }

  private planApproachWith(
    actor: Actor,
    target: SceneObject,
    previewRoute: (x: number, y: number) => { x: number; y: number }[] | null,
    maxPathfindingAttempts: number = 30,
    followSurface = false
  ): ActorApproachPlan {
    const approachTarget = this.getApproachTarget(target);
    if (this.isReachable(actor, approachTarget)) {
      return {
        status: 'already_reachable',
        point: { x: actor.x, y: actor.y },
        route: [],
      };
    }

    const centers = this.getApproachSearchCenters(actor, approachTarget);
    if (centers.length === 0) return { status: 'unreachable', point: null, route: [] };
    const scene = this.game.sceneManager.currentScene;
    if (!scene) return { status: 'unreachable', point: null, route: [] };

    const maxRadius = this.getMaxApproachRadius(actor, approachTarget);
    const best =
      this.findRoutedApproach(
        actor,
        approachTarget,
        centers,
        maxRadius,
        16,
        maxPathfindingAttempts,
        previewRoute,
        followSurface
      ) ||
      this.findRoutedApproach(
        actor,
        approachTarget,
        centers,
        maxRadius,
        4,
        maxPathfindingAttempts,
        previewRoute,
        followSurface
      );

    if (!best) return { status: 'unreachable', point: null, route: [] };
    return {
      status: 'route_available',
      point: best.point,
      route: best.route,
      ...(best.surfaceTarget ? { surfaceTarget: best.surfaceTarget } : {}),
    };
  }

  private findRoutedApproach(
    actor: Actor,
    target: SceneObject,
    centers: ApproachSearchCenter[],
    maxRadius: number,
    step: number,
    maxPathfindingAttempts: number,
    previewRoute: (x: number, y: number) => { x: number; y: number }[] | null = (x, y) =>
      actor.previewWalkingRouteTo(x, y),
    followSurface = false
  ):
    | {
        point: { x: number; y: number };
        route: { x: number; y: number }[];
        distanceSq: number;
        surfaceTarget?: ActorApproachPlan['surfaceTarget'];
      }
    | undefined {
    const candidates = centers.flatMap((center) =>
      this.collectApproachCandidates(actor, target, center, maxRadius, step, followSurface)
    );

    candidates.sort((a, b) => a.distanceSq - b.distanceSq);
    let best:
      | {
          point: { x: number; y: number };
          route: { x: number; y: number }[];
          distanceSq: number;
          targetDistanceSq: number;
          surfaceTarget?: ActorApproachPlan['surfaceTarget'];
        }
      | undefined;
    for (const candidate of candidates.slice(0, maxPathfindingAttempts)) {
      const surfaceTarget = candidate.surfaceTarget;
      const route = surfaceTarget
        ? actor.previewVisualRouteTo(surfaceTarget.x, surfaceTarget.y, surfaceTarget.surface)
        : previewRoute(candidate.point.x, candidate.point.y);
      if (
        route &&
        (!best ||
          candidate.targetDistanceSq < best.targetDistanceSq ||
          (candidate.targetDistanceSq === best.targetDistanceSq &&
            candidate.distanceSq < best.distanceSq))
      ) {
        best = { ...candidate, route };
      }
    }
    return best;
  }

  private collectApproachCandidates(
    actor: Actor,
    target: SceneObject,
    center: ApproachSearchCenter,
    maxRadius: number,
    step: number,
    followSurface = false
  ): Array<{
    point: { x: number; y: number };
    distanceSq: number;
    targetDistanceSq: number;
    surfaceTarget?: ActorApproachPlan['surfaceTarget'];
  }> {
    const scene = actor.scene || this.game.sceneManager.currentScene;
    if (!scene) return [];
    const candidates: Array<{
      point: { x: number; y: number };
      distanceSq: number;
      targetDistanceSq: number;
      surfaceTarget?: ActorApproachPlan['surfaceTarget'];
    }> = [];
    for (let radius = 0; radius <= maxRadius; radius += step) {
      for (let dx = -radius; dx <= radius; dx += step) {
        for (let dy = -radius; dy <= radius; dy += step) {
          if (radius > 0 && Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
          const point = { x: center.point.x + dx, y: center.point.y + dy };
          if (!(followSurface && center.surface) && !scene.isWalkable(point.x, point.y, actor)) {
            continue;
          }
          const visualPoint = { x: center.visualPoint.x + dx, y: center.visualPoint.y + dy };
          const metrics = center.surface?.getSurfaceMetricsAt(visualPoint.x, visualPoint.y, true);
          if (center.surface && !metrics) continue;
          const parallax = metrics?.parallax ?? center.parallax;
          const probe = this.createActorProbe(actor, point, parallax, visualPoint);
          if (ComponentSystem.getInteractionDistanceError(target as any, probe)) continue;
          candidates.push({
            point,
            distanceSq: (point.x - actor.x) ** 2 + (point.y - actor.y) ** 2,
            targetDistanceSq: dx * dx + dy * dy,
            surfaceTarget:
              followSurface && center.surface
                ? { ...visualPoint, surface: center.surface }
                : undefined,
          });
        }
      }
    }
    candidates.sort((a, b) => a.distanceSq - b.distanceSq);
    return candidates;
  }

  private planTeleportApproach(actor: Actor, target: SceneObject): ActorApproachPlan {
    const approachTarget = this.getApproachTarget(target);
    const centers = this.getApproachSearchCenters(actor, approachTarget);
    const scene = actor.scene || this.game.sceneManager.currentScene;
    if (centers.length === 0 || !scene) {
      return { status: 'unreachable', point: null, route: [] };
    }
    const maxRadius = this.getMaxApproachRadius(actor, approachTarget);
    const candidates = [
      ...centers.flatMap((center) =>
        this.collectApproachCandidates(actor, approachTarget, center, maxRadius, 16)
      ),
      ...centers.flatMap((center) =>
        this.collectApproachCandidates(actor, approachTarget, center, maxRadius, 4)
      ),
    ];
    const exits = this.sortLocalTeleportExits(actor, this.getLocalTeleportExits(scene));

    for (const exitObject of exits) {
      const entryPlacement = this.getLocalTeleportEntryPoint(actor, exitObject);
      if (!entryPlacement) continue;
      const entryPoint = entryPlacement.point;
      const firstLeg = this.planWalkingApproach(actor, exitObject);
      if (firstLeg.status === 'unreachable' || !firstLeg.point) continue;
      const probe = this.createActorProbe(actor, entryPoint, entryPlacement.parallax);
      const destinationCandidates = [...candidates]
        .sort(
          (a, b) =>
            (a.point.x - entryPoint.x) ** 2 +
            (a.point.y - entryPoint.y) ** 2 -
            ((b.point.x - entryPoint.x) ** 2 + (b.point.y - entryPoint.y) ** 2)
        )
        .slice(0, 12);
      for (const candidate of destinationCandidates) {
        if (probe.previewWalkingRouteTo(candidate.point.x, candidate.point.y, true)) {
          this.pendingTeleportPlans.set(actor, {
            target: { ...candidate.point },
            plan: { exits: [exitObject], firstLeg, cost: 0 },
          });
          return { status: 'route_available', point: candidate.point, route: firstLeg.route };
        }
      }
    }
    return { status: 'unreachable', point: null, route: [] };
  }

  planLocalTeleportRoute(
    actor: Actor,
    target: { x: number; y: number },
    directRoute: { x: number; y: number }[] | null
  ): ActorLocalTeleportPlan | null {
    const pending = this.pendingTeleportPlans.get(actor);
    if (
      pending &&
      Math.abs(pending.target.x - target.x) < 0.001 &&
      Math.abs(pending.target.y - target.y) < 0.001
    ) {
      this.pendingTeleportPlans.delete(actor);
      return pending.plan;
    }
    const scene = actor.scene || this.game.sceneManager.currentScene;
    if (!scene) return null;
    const exits = this.sortLocalTeleportExits(actor, this.getLocalTeleportExits(scene));
    if (exits.length === 0) return null;

    const routeLength = (from: { x: number; y: number }, route: { x: number; y: number }[]) => {
      let total = 0;
      let previous = from;
      for (const point of route) {
        total += Math.hypot(point.x - previous.x, point.y - previous.y);
        previous = point;
      }
      return total;
    };
    const directCost = directRoute
      ? routeLength({ x: actor.x, y: actor.y }, directRoute)
      : Number.POSITIVE_INFINITY;
    let best: ActorLocalTeleportPlan | null = null;

    for (const exitObject of exits) {
      const entryPlacement = this.getLocalTeleportEntryPoint(actor, exitObject);
      if (!entryPlacement) continue;
      const entryPoint = entryPlacement.point;

      const exitPoint = this.getObjectCenter(exitObject) || { x: actor.x, y: actor.y };
      const maxRadius = this.getMaxApproachRadius(actor, exitObject);
      const minPossibleCost =
        Math.max(0, Math.hypot(exitPoint.x - actor.x, exitPoint.y - actor.y) - maxRadius) +
        Math.hypot(target.x - entryPoint.x, target.y - entryPoint.y);
      if (best && minPossibleCost >= best.cost) continue;
      if (minPossibleCost >= directCost) continue;

      const firstLeg = this.planWalkingApproach(actor, exitObject);
      if (firstLeg.status === 'unreachable' || !firstLeg.point) continue;
      const probe = this.createActorProbe(actor, entryPoint, entryPlacement.parallax);
      const distanceFromEntryToTarget = Math.hypot(
        target.x - entryPoint.x,
        target.y - entryPoint.y
      );
      const finalRoute =
        distanceFromEntryToTarget <= 64
          ? [target]
          : probe.previewWalkingRouteTo(target.x, target.y);
      if (!finalRoute) continue;
      const cost =
        routeLength({ x: actor.x, y: actor.y }, firstLeg.route) +
        routeLength(entryPoint, finalRoute);
      if (cost >= directCost || (best && cost >= best.cost)) continue;
      best = { exits: [exitObject], firstLeg, cost };
    }

    return best;
  }

  private getLocalTeleportExits(scene: {
    id: string;
    entities: SceneObject[];
    triggerboxes: SceneObject[];
    getObjectByName(name: string): SceneObject | undefined;
  }): SceneObject[] {
    return [...scene.entities, ...scene.triggerboxes].filter((object) => {
      const component = object.components?.find(
        (component: { type: string }) => component.type === 'Exit'
      ) as ExitComponent | undefined;
      const portal = object.components?.find(
        (component: { type: string }) => component.type === 'Portal'
      ) as PortalComponent | undefined;
      const portalSceneId = portal?.targetSceneId?.trim().replace(/\.json$/i, '');
      const localPortal = portal && (!portalSceneId || portalSceneId === scene.id);
      return (
        !object.disabled &&
        ((!!component && !component.targetSceneId?.trim() && !!component.targetEntryId?.trim()) ||
          (!!localPortal && !!portal && !!this.getMutualPortalTarget(scene, object, portal)))
      );
    });
  }

  private getMutualPortalTarget(
    scene: { id: string; getObjectByName(name: string): SceneObject | undefined },
    source: SceneObject,
    portal: PortalComponent
  ): SceneObject | null {
    const target = scene.getObjectByName(portal.targetPortalId?.trim() || '');
    const targetPortal = target?.components?.find(
      (component: { type: string }) => component.type === 'Portal'
    ) as PortalComponent | undefined;
    const targetSceneId = targetPortal?.targetSceneId?.trim().replace(/\.json$/i, '');
    return targetPortal?.targetPortalId?.trim() === source.name &&
      (!targetSceneId || targetSceneId === scene.id)
      ? target || null
      : null;
  }

  private sortLocalTeleportExits(actor: Actor, exits: SceneObject[]): SceneObject[] {
    return [...exits].sort((a, b) => {
      const aPoint = this.getObjectCenter(a);
      const bPoint = this.getObjectCenter(b);
      const aDistance = aPoint
        ? (aPoint.x - actor.x) ** 2 + (aPoint.y - actor.y) ** 2
        : Number.POSITIVE_INFINITY;
      const bDistance = bPoint
        ? (bPoint.x - actor.x) ** 2 + (bPoint.y - actor.y) ** 2
        : Number.POSITIVE_INFINITY;
      return aDistance - bDistance;
    });
  }

  private getLocalTeleportEntryPoint(
    actor: Actor,
    exitObject: SceneObject
  ): { point: { x: number; y: number }; parallax?: number } | null {
    const scene = actor.scene || this.game.sceneManager.currentScene;
    if (!scene) return null;
    const portal = exitObject.components?.find(
      (component: { type: string }) => component.type === 'Portal'
    ) as PortalComponent | undefined;
    if (portal) {
      const targetSceneId = portal.targetSceneId?.trim().replace(/\.json$/i, '');
      if (targetSceneId && targetSceneId !== scene.id) return null;
      const target = this.getMutualPortalTarget(scene, exitObject, portal);
      if (!target) return null;
      const targetPoint =
        'x' in target &&
        'y' in target &&
        typeof target.x === 'number' &&
        typeof target.y === 'number'
          ? { x: target.x, y: target.y }
          : this.getObjectCenter(target);
      if (!targetPoint) return null;
      const targetPortal = target.components?.find(
        (component: { type: string }) => component.type === 'Portal'
      ) as PortalComponent | undefined;
      if (!targetPortal) return null;
      const point = {
        x: targetPoint.x + (targetPortal.entryOffsetX || 0),
        y: targetPoint.y + (targetPortal.entryOffsetY || 0),
      };
      const probe = this.createActorProbe(actor, point, targetPortal.entryParallax);
      return scene.isWalkable(point.x, point.y, probe)
        ? { point, parallax: targetPortal.entryParallax }
        : null;
    }
    const exit = exitObject.components?.find(
      (component: { type: string }) => component.type === 'Exit'
    ) as ExitComponent | undefined;
    if (!exit?.targetEntryId?.trim()) return null;
    const entry = scene.getObjectByName(exit.targetEntryId.trim());
    if (!entry?.components?.some((component: { type: string }) => component.type === 'Entry')) {
      return null;
    }
    const rawEntryPoint = this.getObjectCenter(entry);
    if (!rawEntryPoint) return null;
    const resolveEntryPlacement = this.game.sceneManager.resolveEntryPlacementPosition;
    const entryPoint =
      typeof resolveEntryPlacement === 'function'
        ? resolveEntryPlacement.call(
            this.game.sceneManager,
            scene,
            actor,
            rawEntryPoint.x,
            rawEntryPoint.y
          )
        : rawEntryPoint;
    return scene.isWalkable(entryPoint.x, entryPoint.y, actor) ? { point: entryPoint } : null;
  }

  private createActorProbe(
    actor: Actor,
    point: { x: number; y: number },
    parallax?: number,
    visualPoint?: { x: number; y: number }
  ): Actor {
    const probe = Object.create(actor) as Actor;
    const scene = actor.scene || this.game.sceneManager.currentScene;
    const camera = scene?.camera || { x: 0, y: 0 };
    const surface = this.getActorParallaxWalkSurfaces(actor)[0] || null;
    const metrics = surface?.getSurfaceMetricsAt(point.x, point.y, false);
    const resolvedParallax = parallax ?? metrics?.parallax;
    const probePoint =
      visualPoint && resolvedParallax !== undefined
        ? toWorldPosition(visualPoint, camera, resolvedParallax)
        : point;
    Object.defineProperty(probe, 'x', { value: probePoint.x, configurable: true });
    Object.defineProperty(probe, 'y', { value: probePoint.y, configurable: true });
    if (resolvedParallax !== undefined) {
      Object.defineProperty(probe, 'parallax', {
        value: resolvedParallax,
        configurable: true,
      });
    }
    return probe;
  }

  private getMaxApproachRadius(actor: Actor, target: SceneObject): number {
    return Math.max(
      240,
      actor.colliderWidth * 4,
      actor.colliderHeight * 12,
      this.getInteractionRange(actor, target) * 2
    );
  }

  moveActorToTarget(actor: Actor, target: SceneObject): ActorMoveResult | null {
    const plan = this.planApproach(actor, target);
    if (plan.status === 'already_reachable') {
      return actor.moveTo(actor.x, actor.y);
    }
    if (!plan.point) {
      return null;
    }
    return actor.moveTo(plan.point.x, plan.point.y);
  }

  private getApproachTarget(target: SceneObject): SceneObject {
    const scene = this.game.sceneManager.currentScene;
    if (!scene) return target;
    return getInactiveSubsceneAncestors(scene, target)[0] || target;
  }

  private getApproachSearchCenters(actor: Actor, target: SceneObject): ApproachSearchCenter[] {
    const scene = actor.scene || this.game.sceneManager.currentScene;
    const authoredCenter = this.getObjectCenter(target);
    if (!scene || !authoredCenter) return [];

    const surfaces = this.getActorParallaxWalkSurfaces(actor);
    if (surfaces.length === 0) {
      const parallax = Number.isFinite(actor.parallax) ? actor.parallax : 1;
      const visualPoint =
        target instanceof QuadObject
          ? this.getPolygonCentroid(target.getVisualVertices())
          : toVisualPosition(authoredCenter, scene.camera, parallax);
      return [
        {
          point: this.getMovementPointForVisual(actor, visualPoint),
          visualPoint,
          surface: null,
          parallax,
        },
      ];
    }

    const targetPolygon = this.getTargetVisualPolygon(target, authoredCenter, scene.camera);
    if (targetPolygon.length < 3) return [];
    const targetSamples = this.getPolygonSamples(targetPolygon);
    const targetCentroid = this.getPolygonCentroid(targetPolygon);
    const centers: ApproachSearchCenter[] = [];
    const tolerance = ComponentSystem.getDepthTolerance(target);

    for (const surface of surfaces) {
      const surfacePolygon = surface.getVisualVertices();
      if (surfacePolygon.length < 3) continue;
      const surfaceSamples = this.getPolygonSamples(surfacePolygon);
      let best: { point: { x: number; y: number }; parallax: number; distance: number } | undefined;
      const consider = (
        targetPoint: { x: number; y: number },
        surfacePoint: { x: number; y: number }
      ) => {
        const targetInterior = this.nudgeInsidePolygon(targetPoint, targetPolygon);
        const surfaceInterior = this.nudgeInsidePolygon(surfacePoint, surfacePolygon);
        const targetParallax =
          target instanceof QuadObject
            ? (target.getSurfaceMetricsAt(targetInterior.x, targetInterior.y, true)?.parallax ??
              target.getParallaxAt(targetInterior.x, targetInterior.y, true))
            : Number.isFinite((target as any).parallax)
              ? Number((target as any).parallax)
              : 1;
        const metrics = surface.getSurfaceMetricsAt(surfaceInterior.x, surfaceInterior.y, true);
        if (!metrics || Math.abs(targetParallax - metrics.parallax) > tolerance) return;
        const distance = Math.hypot(targetPoint.x - surfacePoint.x, targetPoint.y - surfacePoint.y);
        if (!best || distance < best.distance) {
          best = { point: surfaceInterior, parallax: metrics.parallax, distance };
        }
      };

      for (const targetPoint of targetSamples) {
        const surfacePoint = Geometry.isPointInPolygon(targetPoint, surfacePolygon)
          ? targetPoint
          : this.getClosestPointOnPolygon(targetPoint, surfacePolygon);
        consider(targetPoint, surfacePoint);
      }
      for (const surfacePoint of surfaceSamples) {
        const targetPoint = Geometry.isPointInPolygon(surfacePoint, targetPolygon)
          ? surfacePoint
          : this.getClosestPointOnPolygon(surfacePoint, targetPolygon);
        consider(targetPoint, surfacePoint);
      }
      if (!best) continue;

      centers.push({
        point: this.getMovementPointForVisual(actor, best.point),
        visualPoint: best.point,
        surface,
        parallax: best.parallax,
      });
    }

    // A Quad walk surface is the depth-aware movement layer. If the scene has
    // such layers but none can approach this target at a matching P, do not
    // fall back to a raw X/Y target that would bypass the depth contract.
    return centers.sort(
      (a, b) =>
        Math.hypot(a.visualPoint.x - targetCentroid.x, a.visualPoint.y - targetCentroid.y) -
        Math.hypot(b.visualPoint.x - targetCentroid.x, b.visualPoint.y - targetCentroid.y)
    );
  }

  private getActorParallaxWalkSurfaces(actor: Actor): QuadObject[] {
    const scene = actor.scene || this.game.sceneManager.currentScene;
    if (!scene) return [];
    const parentId = String(actor.spatial?.parentNodeId || '').trim();
    const parent = parentId ? scene.getObjectByName(parentId) : null;
    const currentSurface = parent instanceof QuadObject ? parent : null;
    const surfaces = scene.entities.filter(
      (candidate: any): candidate is QuadObject =>
        candidate instanceof QuadObject &&
        !candidate.disabled &&
        candidate.components?.some((component) => component.type === '3d-parallax') === true &&
        candidate.components?.some(
          (component) => component.type === 'WalkBox' && (component as any).mode !== 'Subtract'
        ) === true
    );
    if (currentSurface && surfaces.includes(currentSurface)) {
      return [
        currentSurface,
        ...surfaces.filter((surface: QuadObject) => surface !== currentSurface),
      ];
    }
    return surfaces;
  }

  private getTargetVisualPolygon(
    target: SceneObject,
    center: { x: number; y: number },
    camera: { x: number; y: number }
  ): { x: number; y: number }[] {
    if (target instanceof QuadObject) return target.getVisualVertices();
    const polygon = (target as any).poly as Array<{ x: number; y: number; p?: number }> | undefined;
    if (polygon?.length) {
      return polygon.map((point) =>
        toVisualPosition(point, camera, point.p ?? (target as any).parallax ?? 1)
      );
    }
    const parallax = Number.isFinite((target as any).parallax)
      ? Number((target as any).parallax)
      : 1;
    const point = toVisualPosition(center, camera, parallax);
    return [point, point, point];
  }

  private getPolygonCentroid(polygon: Array<{ x: number; y: number }>): { x: number; y: number } {
    if (polygon.length === 0) return { x: 0, y: 0 };
    return polygon.reduce(
      (center, point) => ({
        x: center.x + point.x / polygon.length,
        y: center.y + point.y / polygon.length,
      }),
      { x: 0, y: 0 }
    );
  }

  private getPolygonSamples(polygon: Array<{ x: number; y: number }>): { x: number; y: number }[] {
    const centroid = this.getPolygonCentroid(polygon);
    const samples = [centroid];
    for (let index = 0; index < polygon.length; index++) {
      const start = polygon[index];
      const end = polygon[(index + 1) % polygon.length];
      for (let sample = 0; sample <= 16; sample++) {
        const t = sample / 16;
        const edgePoint = {
          x: start.x + (end.x - start.x) * t,
          y: start.y + (end.y - start.y) * t,
        };
        samples.push(this.nudgeInsidePolygon(edgePoint, polygon));
      }
    }
    return samples;
  }

  private nudgeInsidePolygon(
    point: { x: number; y: number },
    polygon: Array<{ x: number; y: number }>
  ): { x: number; y: number } {
    const centroid = this.getPolygonCentroid(polygon);
    return {
      x: point.x + (centroid.x - point.x) * 0.0001,
      y: point.y + (centroid.y - point.y) * 0.0001,
    };
  }

  private getMovementPointForVisual(
    actor: Actor,
    visualPoint: { x: number; y: number }
  ): { x: number; y: number } {
    const scene = actor.scene || this.game.sceneManager.currentScene;
    if (!scene) return visualPoint;
    const binding = (actor as any).__surfaceParallaxBinding as
      | { quadName?: string; u?: number; v?: number; worldX?: number; worldY?: number }
      | undefined;
    const boundSurface = binding?.quadName
      ? (scene.getObjectByName(binding.quadName) as QuadObject | null)
      : null;
    const surfacePoint =
      boundSurface && Number.isFinite(binding?.u) && Number.isFinite(binding?.v)
        ? boundSurface.getGridPointAt(binding!.u!, binding!.v!, true)
        : null;
    const currentVisual = surfacePoint
      ? {
          x: surfacePoint.x + actor.x - (binding?.worldX ?? actor.x),
          y: surfacePoint.y + actor.y - (binding?.worldY ?? actor.y),
        }
      : toVisualPosition(
          { x: actor.x, y: actor.y },
          scene.camera,
          actor.parallax !== undefined ? actor.parallax : 1
        );
    return {
      x: actor.x + visualPoint.x - currentVisual.x,
      y: actor.y + visualPoint.y - currentVisual.y,
    };
  }

  private getClosestPointOnPolygon(
    point: { x: number; y: number },
    polygon: Array<{ x: number; y: number }>
  ): { x: number; y: number } {
    let closest = polygon[0];
    let minimumDistance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < polygon.length; index++) {
      const start = polygon[index];
      const end = polygon[(index + 1) % polygon.length];
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const lengthSq = dx * dx + dy * dy;
      const t =
        lengthSq === 0
          ? 0
          : Math.max(
              0,
              Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSq)
            );
      const candidate = { x: start.x + dx * t, y: start.y + dy * t };
      const distance = Math.hypot(point.x - candidate.x, point.y - candidate.y);
      if (distance < minimumDistance) {
        closest = candidate;
        minimumDistance = distance;
      }
    }
    return closest;
  }

  private getObjectCenter(object: SceneObject): { x: number; y: number } | null {
    const point = this.game.inventoryManager.getSceneObjectReferencePoint(object);
    return point && Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;
  }

  private getInteractionRange(actor: Actor, target: SceneObject): number {
    const targetRecord = target as unknown as { interactionDistance?: number };
    const actorRecord = actor as unknown as { interactionDistance?: number };
    return Math.max(
      64,
      Number(targetRecord.interactionDistance) || 0,
      Number(actorRecord.interactionDistance) || 0
    );
  }
}
