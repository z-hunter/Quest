import { Scene } from './Scene';
import { getPortalEntrySurfaceCandidates } from './portalEntrySurface';
import type { IGame } from '../core/IGame';
import { Entity } from '../entities/Entity';
import { Actor } from '../entities/Actor';
import type { SceneObject } from '../entities/SceneObject';
import { Walkbox } from '../entities/Walkbox';
import { Triggerbox } from '../entities/Triggerbox';
import type { EntryTrigger } from '../entities/TriggerComponents';
import type { PortalComponent } from '../systems/ComponentSystem';
import { QuadObject } from '../entities/QuadObject';
import { Box3DObject } from '../entities/Box3DObject';
import { isTauriRuntime, listProjectFiles } from '../platform/fileApi';
import { Folder } from '../entities/Folder';
import { SoundManager } from '../systems/SoundManager';
import { stopPortalSoundsOutside } from '../systems/PortalSound';
import { ScriptRegistry } from '../core/ScriptRegistry';
import { StateEventSystem } from '../systems/StateEventSystem';
import { ScriptEventSystem } from '../systems/ScriptEventSystem';
import { assertSceneData } from '../contracts/runtimeSchemas';
import type { SceneLogData } from './SceneLog';
import { traceNavigation } from '../systems/navigation/navigationDebug';
import { SceneSpatialValidator } from './SceneSpatialValidator';
import { toVisualPosition, toWorldPosition } from '../utils/Parallax';
import {
  ThreeDParallaxSystem,
  type ThreeDParallaxComponent,
} from '../systems/ThreeDParallaxSystem';

const GRAPH_WEIGHT_FACTOR = 0.15;
const TEXTURE_BYTES_PER_UNIT = 64 * 1024;
export const HARD_OVER_BUDGET_FACTOR = 1.5;

type QuadEntryPlacement = { x: number; y: number; parallax: number; surface: QuadObject | null };

export interface SceneDescriptor {
  id: string;
  path: string;
  name: string;
  title: string | null;
  sourceData: any | null;
  lastIndexed: number;
  graphWeightUnits?: number;
  textureBytes?: number;
  textureWeightUnits?: number;
  totalWeightUnits?: number;
}

export interface SceneCacheStats {
  estimatedMemory: number;
  loadedScenes: number;
  budget: number;
  graphUnits: number;
  textureMb: number;
  imageBudgetMb: number;
}

export interface SceneMemoryProfile {
  sceneId: string;
  sceneName: string;
  weightUnits: number;
  graphWeightUnits: number;
  textureWeightUnits: number;
  loadedScenes: number;
  estimatedCacheUnits: number;
  jsHeapUsedBytes: number | null;
  jsHeapUsedMb: number | null;
  jsHeapDeltaBytes: number | null;
  jsHeapDeltaMb: number | null;
  bytesPerUnit: number | null;
  estimatedTextureBytes: number;
  estimatedTextureMb: number;
  textureCount: number;
  imageCacheBytes: number;
  imageCacheMb: number;
}

type DeviceMemoryProfile = {
  className: string;
  deviceMemoryGb: number | null;
  sceneCacheBudget: number;
  imageCacheBudgetBytes: number;
};

type CachedSceneEntry = {
  scene: Scene;
  graphWeightUnits: number;
  textureBytes: number;
  textureWeightUnits: number;
  totalWeightUnits: number;
  spriteKeys: Set<string>;
  lastAccessed: number;
  pinned: boolean;
};

export type ActorSceneTransferOptions = {
  targetEntryId?: string | null;
  removeExistingPlayer?: boolean;
  setAsScenePlayer?: boolean;
  preserveSpatialChildren?: boolean;
  activateScene?: boolean;
};

export type SceneRuntimeSnapshot = {
  revealedHiddenEntities: string[];
  revealedHiddenEntitiesByActor?: Record<string, string[]>;
  parserNote: string;
  parserNoteNeedsCheck: boolean;
  entityParserNotes: Record<string, string>;
  entityParserNoteNeedsCheck: Record<string, boolean>;
  parserRecentTurns: Array<{ command: string; response: string }>;
  activeSubscene: string | null;
  camera: { x: number; y: number; zoom: number };
  sceneLog?: SceneLogData;
};

export type SceneScriptProgress = {
  gameStarted: boolean;
  firstEnteredSceneIds: string[];
  completedGameStartSceneIds: string[];
};

export class SceneManager {
  private disposed = false;
  game: IGame;
  currentScene: Scene | null;
  /** ID of the Entry trigger to use when loading the next scene. */
  pendingEntryId: string | null = null;

  scenes: Map<string, Scene>;
  sceneRegistry: Map<string, SceneDescriptor>;
  private authoredSceneData: Map<string, any>;
  private sceneRuntimeSnapshots: Map<string, SceneRuntimeSnapshot>;
  private sceneCacheMeta: Map<string, CachedSceneEntry>;
  private sceneTextPreloads: Map<string, Promise<void>>;
  private sceneCacheBudget: number;
  private evictionQueued = false;
  private portalSceneIds = new Set<string>();
  private portalLoading = new Set<string>();
  private registryReady: Promise<void>;
  private gameStarted = false;
  private startingGame = false;
  private firstEnteredSceneIds = new Set<string>();
  private completedGameStartSceneIds = new Set<string>();
  private activatingFirstEnterSceneIds = new Set<string>();
  private quarantinedFirstEnterSceneIds = new Set<string>();
  private restoringSavedScenes = false;
  private pendingSceneEnter: Scene | null = null;
  private sceneEnterDispatchedFor: Scene | null = null;

  constructor(game: IGame) {
    this.game = game;
    this.currentScene = null;
    this.scenes = new Map();
    this.sceneRegistry = new Map();
    this.authoredSceneData = new Map();
    this.sceneRuntimeSnapshots = new Map();
    this.sceneCacheMeta = new Map();
    this.sceneTextPreloads = new Map();

    const memoryProfile = this.detectDeviceMemoryProfile();
    this.sceneCacheBudget = memoryProfile.sceneCacheBudget;
    this.game.assets.setImageCacheBudget(memoryProfile.imageCacheBudgetBytes);
    console.log(
      `[SceneManager] Device class: ${memoryProfile.className}` +
        ` (deviceMemory=${memoryProfile.deviceMemoryGb ?? 'unknown'}GB)` +
        `, scene cache budget: ${this.sceneCacheBudget}` +
        `, image cache budget: ${this.bytesToMb(memoryProfile.imageCacheBudgetBytes)}MB`
    );

    this.registryReady =
      import.meta.env.DEV || isTauriRuntime() ? this.refreshSceneRegistry() : Promise.resolve();
  }

  addScene(scene: Scene): void {
    this.syncSceneRegistration(scene, undefined, scene.toJSON());
    this.cacheScene(scene, false);
  }

  private getInventoryRelations(entity: Entity): Array<'in' | 'on' | 'under' | 'behind'> {
    const relations = (entity.components || [])
      .filter((component: any) => component?.type === 'Inventory')
      .map((component: any) =>
        component?.relation === 'on' ||
        component?.relation === 'under' ||
        component?.relation === 'behind' ||
        component?.relation === 'in'
          ? component.relation
          : 'in'
      );
    return Array.from(new Set(relations));
  }

  private collectActorTransferEntities(actor: Actor, sourceScene: Scene | null): Entity[] {
    const collected = new Set<Entity>([actor]);
    const queue: Entity[] = [actor];

    const enqueue = (entity: Entity | null | undefined) => {
      if (!entity || collected.has(entity)) return;
      collected.add(entity);
      queue.push(entity);
    };

    for (const relation of this.getInventoryRelations(actor)) {
      for (const entity of this.game.inventoryManager?.getInventoryEntities?.(actor, relation) ||
        []) {
        enqueue(entity);
      }
    }

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current || !sourceScene) continue;

      for (const candidate of sourceScene.entities) {
        if (!(candidate instanceof Entity)) continue;
        const parentId =
          typeof (candidate as any).spatial?.parentNodeId === 'string'
            ? (candidate as any).spatial.parentNodeId.trim()
            : '';
        if (parentId === current.name) {
          enqueue(candidate);
        }
      }
    }

    return Array.from(collected);
  }

  private detachEntityForSceneTransfer(scene: Scene, entity: Entity): void {
    const index = scene.entities.indexOf(entity);
    if (index === -1) return;
    scene.entities.splice(index, 1);
    if (entity instanceof Actor) scene.forgetActorMovement(entity);
    scene.forgetHiddenEntityReveal(entity.name);
    scene.subsceneEntities.delete(entity);
    if (scene.player === entity) {
      scene.player = null;
    }
  }

  private attachEntityForSceneTransfer(scene: Scene, entity: Entity): void {
    scene.addEntity(entity);
  }

  private discardReplacedPlayer(scene: Scene, player: Entity): void {
    const discard = new Set<Entity>();
    const queue: Entity[] = [player];

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current || discard.has(current)) continue;
      discard.add(current);
      for (const candidate of scene.entities) {
        if (!(candidate instanceof Entity) || discard.has(candidate)) continue;
        const parentId =
          typeof candidate.spatial?.parentNodeId === 'string'
            ? candidate.spatial.parentNodeId.trim()
            : '';
        if (parentId === current.name || candidate.getInventoryPositionOwner() === current) {
          queue.push(candidate);
        }
      }
    }

    for (const entity of discard) {
      this.detachEntityForSceneTransfer(scene, entity);
      entity.setInventoryPositionOwner(null);
      delete (entity as any).__inventoryRelation;
    }
  }

  private findFirstEntryId(scene: Scene): string | null {
    const entry = scene
      .getAllSceneObjects()
      .find((object) => object.components?.some((component) => component.type === 'Entry'));
    return entry?.name || null;
  }

  private applyEntryPlacement(
    scene: Scene,
    actor: Actor,
    entryId: string | null
  ): SceneObject | null {
    if (!entryId) return null;
    const entryObj = scene.getObjectByName(entryId);
    if (!entryObj) return null;
    const entryComp = entryObj.components?.find((c) => c.type === 'Entry') as
      | EntryTrigger
      | undefined;
    const portal = entryObj.components?.find((c) => c.type === 'Portal') as
      | PortalComponent
      | undefined;
    if (!entryComp && !portal) return null;

    let targetX: number | null = null;
    let targetY: number | null = null;
    let targetParallax = entryObj.parallax;
    let entrySurface: QuadObject | null = null;

    const portalPlacement = portal
      ? this.resolvePortalSurfacePlacement(scene, actor, entryObj, portal)
      : null;
    if (portalPlacement) {
      targetX = portalPlacement.x;
      targetY = portalPlacement.y;
      targetParallax = portalPlacement.parallax;
      entrySurface = portalPlacement.surface;
      if (entrySurface) actor.spatial = { parentNodeId: entrySurface.name, relation: 'on' };
    } else if (entryObj instanceof QuadObject && entryObj.vertices.length >= 4) {
      const placement = this.resolveQuadEntryPlacement(scene, actor, entryObj);
      targetX = placement.x;
      targetY = placement.y;
      targetParallax = placement.parallax;
      entrySurface = placement.surface;
      if (entrySurface) {
        actor.spatial = { parentNodeId: entrySurface.name, relation: 'on' };
      } else if (scene.getNearestSpatialQuadWithComponent(actor, '3d-parallax')) {
        actor.spatial = {};
      }
    } else if (entryObj.type === 'Triggerbox' || (entryObj as any).poly) {
      const poly = (entryObj as any).poly as { x: number; y: number }[];
      if (poly && poly.length > 0) {
        let cx = 0;
        let cy = 0;
        poly.forEach((p) => {
          cx += p.x;
          cy += p.y;
        });
        targetX = cx / poly.length;
        targetY = cy / poly.length;
      }
    } else if ('x' in entryObj && 'y' in entryObj) {
      targetX = (entryObj as any).x;
      targetY = (entryObj as any).y;
    }

    if (targetX === null || targetY === null) return entryObj;
    if (portal && !portalPlacement) {
      targetX =
        Number(typeof (entryObj as any).x === 'number' ? (entryObj as any).x : targetX) +
        (portal.entryOffsetX ?? 0);
      targetY =
        Number(typeof (entryObj as any).y === 'number' ? (entryObj as any).y : targetY) +
        (portal.entryOffsetY ?? 0);
      targetParallax = portal.entryParallax ?? entryObj.parallax;
    }
    actor.layer = portal?.entryLayer ?? entryObj.layer;
    actor.parallax = targetParallax;
    ThreeDParallaxSystem.clearTargetBinding(actor);
    const refreshSurfaceParallax = () => {
      const quad = scene.getNearestSpatialQuadWithComponent(actor, '3d-parallax');
      const component = quad?.components?.find((item: any) => item?.type === '3d-parallax');
      if (quad && component) {
        ThreeDParallaxSystem.update(quad, component as ThreeDParallaxComponent);
      }
    };
    // Entry placement can cross a depth-scaled Quad boundary. Update once at
    // the destination first so the search uses the destination collider size,
    // then re-check after each placement because changing Y can change scale.
    actor.x = targetX;
    actor.y = targetY;
    actor.update(0);
    refreshSurfaceParallax();
    actor.update(0);
    let walkableTarget = this.resolveEntryPlacementPosition(scene, actor, targetX, targetY);
    for (let attempt = 0; attempt < 3; attempt++) {
      actor.x = walkableTarget.x;
      actor.y = walkableTarget.y;
      actor.update(0);
      refreshSurfaceParallax();
      actor.update(0);
      if (scene.isWalkable(actor.x, actor.y, actor)) break;
      walkableTarget = this.resolveEntryPlacementPosition(scene, actor, actor.x, actor.y);
    }
    const direction = portal?.entryDirection ?? entryComp?.direction;
    if (direction && typeof (actor as any).setDirection === 'function') {
      (actor as any).setDirection(direction);
    }
    return entryObj;
  }

  private resolvePortalSurfacePlacement(
    scene: Scene,
    actor: Actor,
    entry: SceneObject,
    portal: PortalComponent
  ): QuadEntryPlacement | null {
    const surface = scene.getNearestSpatialQuadWithComponent(entry, '3d-parallax');
    const walkbox = surface?.components.find((component) => component.type === 'WalkBox');
    if (
      !surface ||
      !walkbox ||
      walkbox.mode === 'Subtract' ||
      !('x' in entry) ||
      !('y' in entry) ||
      typeof entry.x !== 'number' ||
      typeof entry.y !== 'number'
    )
      return null;
    const desiredP = portal.entryParallax ?? entry.parallax;
    const visual = toVisualPosition(
      { x: entry.x + (portal.entryOffsetX ?? 0), y: entry.y + (portal.entryOffsetY ?? 0) },
      scene.camera,
      desiredP
    );
    const candidates = getPortalEntrySurfaceCandidates(surface, visual, desiredP);
    for (const candidate of candidates) {
      const parallax = surface.getParallaxAtGrid(candidate.u, candidate.v);
      const collider = actor.getProjectedSurfaceCollider(scene, { surface, ...candidate });
      const world = toWorldPosition(collider, scene.camera, parallax);
      if (scene.isWalkable(world.x, world.y, actor, false, collider))
        return { ...world, parallax, surface };
    }
    return null;
  }

  private resolveQuadEntryPlacement(
    scene: Scene,
    actor: Actor,
    entry: QuadObject
  ): QuadEntryPlacement {
    const floors = scene
      .getWalkboxEntities()
      .filter(
        (entity): entity is QuadObject =>
          entity instanceof QuadObject &&
          entity !== entry &&
          !entity.disabled &&
          entity.components.some((component) => component.type === '3d-parallax') &&
          entity.components.some(
            (component) => component.type === 'WalkBox' && component.mode !== 'Subtract'
          )
      );
    // Sample the authored marker so the chosen surface point is independent of camera pan.
    const samples = [
      [0.5, 0.5],
      [0.5, 0.75],
      [0.25, 0.5],
      [0.75, 0.5],
      [0.5, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
      [0.25, 0.25],
      [0.75, 0.25],
    ];
    for (const [u, v] of samples) {
      const point = entry.getGridPointAt(u, v);
      const entryP = entry.getParallaxAtGrid(u, v);
      let best: QuadEntryPlacement | null = null;
      for (const surface of floors) {
        const metrics = surface.getSurfaceMetricsAt(point.x, point.y);
        if (!metrics) continue;
        const parallax = surface.getParallaxAtGrid(metrics.u, metrics.v);
        if (best && Math.abs(best.parallax - entryP) <= Math.abs(parallax - entryP)) continue;
        const collider = actor.getProjectedSurfaceCollider(scene, {
          surface,
          u: metrics.u,
          v: metrics.v,
        });
        const world = toWorldPosition(collider, scene.camera, parallax);
        if (scene.isWalkable(world.x, world.y, actor, false, collider)) {
          best = { ...world, parallax, surface };
        }
      }
      if (best) return best;
    }

    const parallax = entry.getParallaxAtGrid(0.5, 0.5);
    const point = entry.getGridPointAt(0.5, 0.5, true);
    return { ...toWorldPosition(point, scene.camera, parallax), parallax, surface: null };
  }

  resolveEntryPlacementPosition(
    scene: Scene,
    actor: Actor,
    targetX: number,
    targetY: number
  ): { x: number; y: number } {
    if (scene.isWalkable(targetX, targetY, actor)) {
      return { x: targetX, y: targetY };
    }

    const step = 4;
    const maxRadius = Math.max(128, actor.colliderWidth * 2, actor.colliderHeight * 8);
    let best: { x: number; y: number; distanceSq: number } | null = null;

    for (let radius = step; radius <= maxRadius; radius += step) {
      for (let dx = -radius; dx <= radius; dx += step) {
        for (let dy = -radius; dy <= radius; dy += step) {
          if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
          const x = targetX + dx;
          const y = targetY + dy;
          if (!scene.isWalkable(x, y, actor)) continue;
          const distanceSq = dx * dx + dy * dy;
          if (!best || distanceSq < best.distanceSq) {
            best = { x, y, distanceSq };
          }
        }
      }
      const nearest = best;
      if (nearest !== null) {
        return { x: nearest.x, y: nearest.y };
      }
    }

    console.warn(
      `[SceneManager] Entry placement for ${actor.name} at ${targetX},${targetY} is not walkable.`
    );
    return { x: targetX, y: targetY };
  }

  private finalizeSceneActivation(
    oldScene: Scene | null,
    scene: Scene,
    activateScripts = true
  ): void {
    this.currentScene = scene;
    stopPortalSoundsOutside(scene);
    this.pendingSceneEnter = null;
    this.sceneEnterDispatchedFor = null;
    SoundManager.getInstance().setEnvironment(scene.soundEnv);
    if (oldScene !== scene) {
      scene.clearParserRecentTurns();
    }
    this.touchScene(scene.id);
    this.preloadPortalScenes(scene);
    this.pinCurrentScene();
    this.syncAssetCacheState();
    this.game.inventoryManager?.handleSceneChange?.();
    StateEventSystem.dispatchSceneStateEvents(this.game, scene, 'scene-load');
    if (activateScripts && this.canActivateSceneScripts(scene)) {
      this.activateSceneScripts(scene);
      if (this.currentScene !== scene) return;
    }
    if (activateScripts && !(this.game as any).spriteEditor?.active) {
      this.pendingSceneEnter = scene;
    }
    (this.game as any).parser?.prepareLlmStaticPromptForCurrentScene?.();
    this.exposeEntitiesToWindow();
    if (this.game.onSceneChange) {
      this.game.onSceneChange(scene.name);
    }
    this.evictScenesIfNeeded();
  }

  activateCurrentSceneScripts(): void {
    const scene = this.currentScene;
    if (!this.canActivateSceneScripts(scene)) return;
    this.activateSceneScripts(scene);
    if (this.currentScene === scene && this.sceneEnterDispatchedFor !== scene) {
      this.pendingSceneEnter = scene;
    }
  }

  get hasDeferredSceneScripts(): boolean {
    const scene = this.currentScene;
    return (
      !!scene?.player &&
      this.isEditorActiveOrRequested() &&
      (!this.gameStarted ||
        (!!scene.scripts?.firstEnter &&
          !this.firstEnteredSceneIds.has(scene.id) &&
          !this.quarantinedFirstEnterSceneIds.has(scene.id)))
    );
  }

  private canActivateSceneScripts(scene: Scene | null): scene is Scene {
    return !!scene?.player && !this.restoringSavedScenes && !this.isEditorActiveOrRequested();
  }

  private isEditorActiveOrRequested(): boolean {
    return !!(
      this.game.isEditorModeRequested ||
      this.game.editor?.enabled ||
      (this.game as any).spriteEditor?.active
    );
  }

  getSceneScriptProgress(): SceneScriptProgress {
    return {
      gameStarted: this.gameStarted,
      firstEnteredSceneIds: [...this.firstEnteredSceneIds],
      completedGameStartSceneIds: [...this.completedGameStartSceneIds],
    };
  }

  private activateSceneScripts(scene: Scene): void {
    if (this.startingGame) return;
    if (!this.gameStarted) {
      this.gameStarted = true;
      const scriptId = scene.scripts?.gameStart;
      if (scriptId) {
        this.startingGame = true;
        try {
          if (ScriptRegistry.executeSync(scriptId, { game: this.game, scene }) === true) {
            this.completedGameStartSceneIds.add(scene.id);
          }
        } finally {
          this.startingGame = false;
        }
      }
    }
    if (this.currentScene !== scene) {
      const currentScene = this.currentScene;
      if (currentScene?.player) this.activateSceneScripts(currentScene);
      return;
    }
    if (
      this.firstEnteredSceneIds.has(scene.id) ||
      this.activatingFirstEnterSceneIds.has(scene.id) ||
      this.quarantinedFirstEnterSceneIds.has(scene.id)
    )
      return;
    const scriptId = scene.scripts?.firstEnter;
    if (!scriptId) {
      this.firstEnteredSceneIds.add(scene.id);
      return;
    }
    this.activatingFirstEnterSceneIds.add(scene.id);
    try {
      const result = ScriptRegistry.executeSync(scriptId, { game: this.game, scene });
      if (result === true) {
        this.firstEnteredSceneIds.add(scene.id);
      } else if (result === 'async') {
        // A non-async function may return a live promise; quarantine it for this session only.
        this.quarantinedFirstEnterSceneIds.add(scene.id);
      }
    } finally {
      this.activatingFirstEnterSceneIds.delete(scene.id);
    }
  }

  transferActorToScene(
    actor: Actor,
    targetSceneId: string,
    options: ActorSceneTransferOptions = {}
  ): Scene | null {
    // Autonomous NPCs can move through cached scenes while the player stays in
    // `currentScene`. The actor's owning scene is therefore authoritative;
    // using `currentScene` here would leave the NPC in its real source scene
    // and treat a return to the player's scene as a local teleport.
    const sourceScene = actor.scene ?? this.currentScene;
    const targetScene = this.ensureSceneLoaded(targetSceneId);
    if (!targetScene) {
      console.error(`Scene ${targetSceneId} not found!`);
      return null;
    }

    const removeExistingPlayer = options.removeExistingPlayer ?? !!(actor as any).isPlayer;
    const setAsScenePlayer = options.setAsScenePlayer ?? !!(actor as any).isPlayer;
    const transfersPlayerActor =
      setAsScenePlayer || !!(actor as any).isPlayer || sourceScene?.player === actor;
    const preserveSpatialChildren = options.preserveSpatialChildren ?? true;
    const activateScene = options.activateScene ?? setAsScenePlayer;
    const transferEntities = preserveSpatialChildren
      ? this.collectActorTransferEntities(actor, sourceScene)
      : [actor];

    if (removeExistingPlayer) {
      const existingPlayer = targetScene.entities.find((e) => (e as any).isPlayer && e !== actor);
      if (existingPlayer) {
        this.discardReplacedPlayer(targetScene, existingPlayer);
      }
    }

    if (sourceScene && sourceScene !== targetScene) {
      actor.spatial = {};
      for (const entity of transferEntities) {
        this.detachEntityForSceneTransfer(sourceScene, entity);
      }
      for (const entity of transferEntities) {
        this.attachEntityForSceneTransfer(targetScene, entity);
        entity.applySceneCorrectionalScale?.(targetScene);
      }
    } else if (!targetScene.entities.includes(actor)) {
      this.attachEntityForSceneTransfer(targetScene, actor);
    }

    if (setAsScenePlayer) {
      targetScene.player = actor;
    }
    const targetEntryId =
      options.targetEntryId ??
      (sourceScene !== targetScene ? this.findFirstEntryId(targetScene) : null);
    const positionBeforePlacement = { x: actor.x, y: actor.y };
    const entryPlacement = this.applyEntryPlacement(targetScene, actor, targetEntryId);
    if (entryPlacement) {
      traceNavigation(this.game, 'scene_transfer_entry_placement', {
        actorId: actor.name,
        sourceSceneId: sourceScene?.id ?? null,
        destinationSceneId: targetScene.id,
        entryId: targetEntryId,
        positionBeforePlacement,
        positionAfterPlacement: { x: actor.x, y: actor.y },
        localTeleportRevision: actor.getLocalTeleportRevision(),
        actorCollider: { width: actor.colliderWidth, height: actor.colliderHeight },
        placementDiagnostics: targetScene.getWalkabilityDiagnostics(actor.x, actor.y, actor),
      });
    }
    if (sourceScene === targetScene && entryPlacement) {
      const resumed = actor.resumePlannedMovementAfterLocalTeleport();
      traceNavigation(this.game, 'local_exit_replanned', {
        actorId: actor.name,
        sceneId: targetScene.id,
        entryId: targetEntryId,
        positionBeforePlacement,
        positionAfterPlacement: { x: actor.x, y: actor.y },
        previousRouteLength: resumed?.previousRouteLength ?? 0,
        target: resumed?.target ?? null,
        result: resumed?.result.status ?? 'not_walking',
      });
    }
    if (transfersPlayerActor && sourceScene !== targetScene && targetScene.defaultCamera) {
      targetScene.camera.zoom = targetScene.defaultCamera.zoom;
    }
    if (setAsScenePlayer && targetScene.autoCenter) {
      targetScene.snapCameraToPlayer();
    }
    if (activateScene) {
      this.finalizeSceneActivation(sourceScene, targetScene);
    }

    return targetScene;
  }

  switchTo(sceneId: string, activator?: Actor, activateScripts = true): void {
    const oldScene = this.currentScene;
    const scene = this.ensureSceneLoaded(sceneId);
    if (!scene) {
      console.error(`Scene ${sceneId} not found!`);
      return;
    }

    if (activator) {
      this.transferActorToScene(activator, sceneId, {
        targetEntryId: this.pendingEntryId,
        activateScene: false,
      });
    } else {
      this.pendingEntryId = null;
    }
    this.pendingEntryId = null;
    this.finalizeSceneActivation(oldScene, scene, activateScripts);
  }

  exposeEntitiesToWindow(): void {
    if (!this.currentScene) return;
    const shouldExpose =
      typeof window !== 'undefined' &&
      (window as { __QUEST_EXPOSE_GLOBALS__?: boolean }).__QUEST_EXPOSE_GLOBALS__ === true;
    if (!shouldExpose) return;

    this.currentScene.entities.forEach((entity) => {
      if (entity.name) {
        (window as unknown as Record<string, unknown>)[entity.name] = entity;
      }
    });
  }

  update(deltaTime: number): void {
    if (!this.currentScene) return;
    const scene = this.currentScene;
    scene.update(deltaTime);
    if (this.currentScene === scene && this.pendingSceneEnter === scene) {
      this.pendingSceneEnter = null;
      ScriptEventSystem.dispatchOnSceneEnter(this.game, scene);
      this.sceneEnterDispatchedFor = scene;
    }
    for (const scene of this.scenes.values()) {
      if (scene !== this.currentScene) {
        scene.updateAutonomousNpcs(deltaTime);
      }
    }
    this.refreshCurrentSceneGraphWeight();
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.currentScene) {
      this.currentScene.render(ctx);
    }
  }

  dispose(): void {
    this.disposed = true;
  }

  async loadScene(filename: string, activateScripts = true): Promise<void> {
    if (this.disposed) return;
    try {
      const idFromPath = filename.replace('.json', '').replace(/\//g, '\\');
      const { isTauriRuntime, readProjectFileExisting } = await import('../platform/fileApi');
      let data: any = null;
      if (isTauriRuntime()) {
        const content = await readProjectFileExisting(`public/scenes/${filename}`);
        data = JSON.parse(content);
      } else {
        const response = await fetch(`/scenes/${filename}?t=${Date.now()}`);
        if (!response.ok) throw new Error('File not found');
        data = await response.json();
      }
      await this.loadSceneData(data, idFromPath, filename, activateScripts);
    } catch (e) {
      if (this.disposed) return;
      console.error(e);
      this.game.showNotification?.('Failed to load scene');
    }
  }

  async loadSceneData(
    data: any,
    filename?: string,
    explicitPath?: string,
    activateScripts = true
  ): Promise<void> {
    if (this.disposed) return;
    try {
      const sceneId = filename || data.id || 'loaded_scene';

      // If we are hot-reloading or entirely replacing this scene, clean up any old scripts bound to it
      if (this.scenes.has(sceneId)) {
        ScriptRegistry.stopSceneScripts(sceneId);
      }

      const pathValue = explicitPath || `${sceneId.replace(/\\/g, '/')}.json`;
      this.sceneRuntimeSnapshots.delete(sceneId);
      const newScene = this.instantiateScene(sceneId, data, pathValue);
      const hasLifecycleScripts = !!(newScene.scripts?.gameStart || newScene.scripts?.firstEnter);

      this.syncSceneRegistration(newScene, undefined, data);
      this.cacheScene(newScene, false);
      this.switchTo(newScene.id, undefined, activateScripts);
      await Promise.all([
        this.preloadSwitchSounds(newScene),
        this.game.textAssets.preloadScene(newScene),
      ]);
      if (this.disposed) return;
      StateEventSystem.syncSceneStateParserNotes(this.game, newScene);
      this.syncSceneRegistration(newScene, undefined, newScene.toJSON(), !hasLifecycleScripts);
      await this.refreshSceneFootprint(newScene.id);

      if (!this.disposed && this.game.editor) {
        this.game.editor.refreshHierarchy();
      }
    } catch (e) {
      if (this.disposed) return;
      console.error('Failed to load scene:', e);
      if (this.game.showNotification) this.game.showNotification('Error loading JSON');
    }
  }

  private async preloadSwitchSounds(scene: Scene): Promise<void> {
    const sounds = new Set<string>();
    const soundManager = SoundManager.getInstance();
    for (const obj of [...scene.entities, ...scene.triggerboxes]) {
      for (const comp of obj.components ?? []) {
        if (comp.type !== 'Switch') continue;
        if (comp.sound1) sounds.add(comp.sound1);
        if (comp.sound2) sounds.add(comp.sound2);
      }
    }

    await Promise.all([...sounds].map((name) => soundManager.loadSound(name, `/sounds/${name}`)));
  }

  syncSceneRegistration(
    scene: Scene,
    previousId?: string,
    sourceData?: any,
    updateAuthored: boolean = true
  ): void {
    const sceneId = scene.id;
    const pathValue = this.getScenePathFromScene(scene);
    const existingMeta = this.sceneCacheMeta.get(sceneId);
    const descriptor: SceneDescriptor = {
      id: sceneId,
      path: pathValue,
      name: scene.name,
      title: this.game.textAssets.getResolvedSceneField(scene, 'title') || scene.name || sceneId,
      sourceData: sourceData ? JSON.parse(JSON.stringify(sourceData)) : null,
      lastIndexed: Date.now(),
      graphWeightUnits: existingMeta?.graphWeightUnits,
      textureBytes: existingMeta?.textureBytes,
      textureWeightUnits: existingMeta?.textureWeightUnits,
      totalWeightUnits: existingMeta?.totalWeightUnits,
    };

    if (previousId && previousId !== sceneId) {
      const previousAuthored = this.authoredSceneData.get(previousId);
      if (previousAuthored && !this.authoredSceneData.has(sceneId)) {
        this.authoredSceneData.set(sceneId, previousAuthored);
      }
      this.authoredSceneData.delete(previousId);
      const previousRuntime = this.sceneRuntimeSnapshots.get(previousId);
      if (previousRuntime) this.sceneRuntimeSnapshots.set(sceneId, previousRuntime);
      this.sceneRuntimeSnapshots.delete(previousId);
    }

    if (sourceData && (updateAuthored || !this.authoredSceneData.has(sceneId))) {
      this.authoredSceneData.set(sceneId, JSON.parse(JSON.stringify(sourceData)));
    }

    if (previousId && previousId !== sceneId) {
      this.sceneRegistry.delete(previousId);
      const previousScene = this.scenes.get(previousId);
      const previousMeta = this.sceneCacheMeta.get(previousId);
      if (previousScene) {
        this.scenes.delete(previousId);
        this.scenes.set(sceneId, previousScene);
      }
      if (previousMeta) {
        this.sceneCacheMeta.delete(previousId);
        this.sceneCacheMeta.set(sceneId, { ...previousMeta, scene });
      }
      this.game.assets.renameSceneSpriteRefs(previousId, sceneId);
      this.syncAssetCacheState();
    }

    this.sceneRegistry.set(sceneId, descriptor);
  }

  getSceneCacheStats(): SceneCacheStats {
    let estimatedMemory = 0;
    let graphUnits = 0;
    let textureBytes = 0;

    for (const entry of this.sceneCacheMeta.values()) {
      estimatedMemory += entry.totalWeightUnits;
      graphUnits += entry.graphWeightUnits;
      textureBytes += entry.textureBytes;
    }

    return {
      estimatedMemory: Math.round(estimatedMemory),
      loadedScenes: this.scenes.size,
      budget: this.sceneCacheBudget,
      graphUnits: Math.round(graphUnits),
      textureMb: this.bytesToMb(textureBytes),
      imageBudgetMb: this.bytesToMb(this.game.assets.getImageCacheStats().budgetBytes),
    };
  }

  estimateSceneGraphWeight(scene: Scene): number {
    let weight = 16;

    weight += (scene.walkbox?.length || 0) * 6;
    weight += (scene.triggerboxes?.length || 0) * 8;

    for (const entity of scene.entities || []) {
      switch (entity.type) {
        case 'Actor':
          weight += 24;
          break;
        case 'Quad':
          weight += 18 + ((entity as any).vertices?.length || 0) * 3;
          break;
        default:
          weight += 12;
          break;
      }

      weight += ((entity.components || []).length || 0) * 4;
      weight += Object.keys(entity.interactions || {}).length * 2;
      if ((entity as any).animSets) {
        weight += Object.keys((entity as any).animSets).length * 4;
      }
    }

    for (const wb of scene.walkbox || []) {
      weight += (wb.poly?.length || 0) * 2;
    }

    for (const tb of scene.triggerboxes || []) {
      weight += (tb.poly?.length || 0) * 2;
      weight += ((tb.components || []).length || 0) * 4;
    }

    return weight;
  }

  async refreshSceneRegistry(): Promise<void> {
    try {
      const files = await this.listSceneFiles('public/scenes');
      const seenIds = new Set<string>();

      for (const file of files) {
        const sceneId = file.replace('.json', '').replace(/\//g, '\\');
        seenIds.add(sceneId);
        const response = await fetch(`/scenes/${file}?t=${Date.now()}`);
        if (!response.ok) continue;
        const data = await response.json();
        const existingMeta = this.sceneCacheMeta.get(sceneId);
        const descriptor: SceneDescriptor = {
          id: sceneId,
          path: file,
          name: data.name || sceneId,
          title: (await this.readSceneTitle(sceneId)) || data.name || sceneId,
          sourceData: data,
          lastIndexed: Date.now(),
          graphWeightUnits: existingMeta?.graphWeightUnits,
          textureBytes: existingMeta?.textureBytes,
          textureWeightUnits: existingMeta?.textureWeightUnits,
          totalWeightUnits: existingMeta?.totalWeightUnits,
        };
        this.authoredSceneData.set(sceneId, JSON.parse(JSON.stringify(data)));
        this.sceneRegistry.set(sceneId, descriptor);
      }

      for (const [sceneId, descriptor] of [...this.sceneRegistry.entries()]) {
        if (!seenIds.has(sceneId) && !this.scenes.has(sceneId)) {
          this.sceneRegistry.delete(sceneId);
        } else if (!seenIds.has(sceneId) && this.scenes.has(sceneId)) {
          this.sceneRegistry.set(sceneId, {
            ...descriptor,
            lastIndexed: Date.now(),
          });
        }
      }
    } catch (error) {
      console.warn('[SceneManager] Failed to refresh scene registry:', error);
    }
  }

  async profileCurrentSceneMemory(): Promise<SceneMemoryProfile | null> {
    const scene = this.currentScene;
    if (!scene) {
      console.warn('[SceneManager] profileCurrentSceneMemory(): no current scene');
      return null;
    }

    await this.waitForSceneToSettle();
    await this.refreshSceneFootprint(scene.id);
    const heapBytes = this.readUsedJsHeapBytes();
    const entry = this.sceneCacheMeta.get(scene.id);
    const stats = this.getSceneCacheStats();
    const imageStats = this.game.assets.getImageCacheStats();
    const profile = this.buildMemoryProfile(
      scene,
      entry,
      stats.estimatedMemory,
      heapBytes,
      null,
      imageStats.estimatedBytes
    );

    console.table([this.formatMemoryProfileForConsole(profile)]);
    return profile;
  }

  async profileScenes(sceneIds: string[]): Promise<SceneMemoryProfile[]> {
    const requested = [
      ...new Set((sceneIds || []).map((id) => String(id || '').trim()).filter(Boolean)),
    ];
    if (requested.length === 0) {
      console.warn('[SceneManager] profileScenes(): no scene ids provided');
      return [];
    }

    const results: SceneMemoryProfile[] = [];
    const originalSceneId = this.currentScene?.id ?? null;

    for (const sceneId of requested) {
      const beforeHeap = this.readUsedJsHeapBytes();
      await this.loadProfileScene(sceneId);
      await this.waitForSceneToSettle();
      await this.refreshSceneFootprint(sceneId);

      const scene = this.currentScene;
      if (!scene || scene.id !== sceneId) {
        console.warn(`[SceneManager] profileScenes(): failed to load scene '${sceneId}'`);
        continue;
      }

      const afterHeap = this.readUsedJsHeapBytes();
      const imageStats = this.game.assets.getImageCacheStats();
      const profile = this.buildMemoryProfile(
        scene,
        this.sceneCacheMeta.get(scene.id),
        this.getSceneCacheStats().estimatedMemory,
        afterHeap,
        beforeHeap !== null && afterHeap !== null ? Math.max(0, afterHeap - beforeHeap) : null,
        imageStats.estimatedBytes
      );
      results.push(profile);
    }

    if (originalSceneId && originalSceneId !== this.currentScene?.id) {
      this.switchTo(originalSceneId, undefined, false);
      await this.waitForSceneToSettle();
    }

    console.table(results.map((profile) => this.formatMemoryProfileForConsole(profile)));
    return results;
  }

  updateAuthoredSceneData(sceneId: string, data: unknown): void {
    this.authoredSceneData.set(sceneId, JSON.parse(JSON.stringify(data)));
  }

  getSaveSceneSources(): Array<{
    id: string;
    path: string;
    authored: any;
    current: any;
    scene: Scene | null;
    runtime: SceneRuntimeSnapshot | undefined;
  }> {
    const ids = new Set([...this.sceneRegistry.keys(), ...this.scenes.keys()]);
    const result: Array<{
      id: string;
      path: string;
      authored: any;
      current: any;
      scene: Scene | null;
      runtime: SceneRuntimeSnapshot | undefined;
    }> = [];

    for (const id of ids) {
      const scene = this.scenes.get(id) || null;
      const descriptor = this.sceneRegistry.get(id);
      const authored = this.authoredSceneData.get(id) || descriptor?.sourceData || scene?.toJSON();
      const current = scene?.toJSON() || descriptor?.sourceData;
      if (!authored || !current) continue;
      result.push({
        id,
        path: descriptor?.path || `${id.replace(/\\/g, '/')}.json`,
        authored: JSON.parse(JSON.stringify(authored)),
        current: JSON.parse(JSON.stringify(current)),
        scene,
        runtime: scene
          ? this.captureSceneRuntimeSnapshot(scene)
          : this.cloneSceneRuntimeSnapshot(this.sceneRuntimeSnapshots.get(id)),
      });
    }
    return result;
  }

  restoreSavedScenes(
    savedScenes: Array<{ id: string; path: string; data: any }>,
    currentSceneId: string,
    progress?: SceneScriptProgress
  ): void {
    const preparedScenes = savedScenes.map((saved) => ({
      saved,
      scene: this.instantiateScene(saved.id, saved.data, saved.path),
    }));
    if (
      !preparedScenes.some(({ saved }) => saved.id === currentSceneId) &&
      !this.sceneRegistry.get(currentSceneId)?.sourceData
    ) {
      throw new Error(`Save references unavailable current scene '${currentSceneId}'.`);
    }

    ScriptRegistry.stopAll();
    this.currentScene = null;
    this.scenes.clear();
    this.sceneCacheMeta.clear();
    this.sceneRuntimeSnapshots.clear();

    for (const [id, authored] of this.authoredSceneData) {
      const descriptor = this.sceneRegistry.get(id);
      if (descriptor) descriptor.sourceData = JSON.parse(JSON.stringify(authored));
    }

    for (const { saved, scene } of preparedScenes) {
      this.syncSceneRegistration(scene, undefined, saved.data, false);
      this.cacheScene(scene, false);
    }

    const restoredProgress = progress ?? {
      gameStarted: true,
      firstEnteredSceneIds: [currentSceneId],
      completedGameStartSceneIds: [],
    };
    this.gameStarted = restoredProgress.gameStarted;
    this.firstEnteredSceneIds = new Set(restoredProgress.firstEnteredSceneIds);
    this.completedGameStartSceneIds = new Set(restoredProgress.completedGameStartSceneIds);
    this.restoringSavedScenes = true;
    try {
      this.switchTo(currentSceneId);
    } finally {
      this.restoringSavedScenes = false;
    }
  }

  restoreSceneRuntimeSnapshot(sceneId: string, runtime: SceneRuntimeSnapshot): void {
    const snapshot = this.cloneSceneRuntimeSnapshot(runtime);
    if (!snapshot) return;
    this.sceneRuntimeSnapshots.set(sceneId, snapshot);
    const scene = this.scenes.get(sceneId);
    if (!scene) return;
    scene.revealedHiddenEntities = new Set(snapshot.revealedHiddenEntities);
    scene.revealedHiddenEntitiesByActor = new Map(
      Object.entries(snapshot.revealedHiddenEntitiesByActor || {}).map(([actorId, ids]) => [
        actorId,
        new Set(ids),
      ])
    );
    scene.parserNote = snapshot.parserNote;
    scene.parserNoteNeedsCheck = snapshot.parserNoteNeedsCheck;
    scene.entityParserNotes = { ...snapshot.entityParserNotes };
    scene.entityParserNoteNeedsCheck = { ...snapshot.entityParserNoteNeedsCheck };
    scene.restoreParserRecentTurns(snapshot.parserRecentTurns);
    scene.activeSubscene = snapshot.activeSubscene;
    const propAnchors = scene.entities.map((entity) =>
      ThreeDParallaxSystem.getSavedPropAnchor(scene, entity)
    );
    scene.camera = { ...snapshot.camera };
    scene.entities.forEach((entity, index) => {
      if (propAnchors[index]) {
        ThreeDParallaxSystem.restorePropAnchor(scene, entity, propAnchors[index]);
      }
    });
    // Older v1 saves have no SceneLog snapshot; they must not retain a live session's events.
    scene.sceneLog.load(snapshot.sceneLog || {});
  }

  private captureSceneRuntimeSnapshot(scene: Scene): SceneRuntimeSnapshot {
    return {
      revealedHiddenEntities: [...scene.revealedHiddenEntities],
      revealedHiddenEntitiesByActor: Object.fromEntries(
        [...scene.revealedHiddenEntitiesByActor].map(([actorId, ids]) => [actorId, [...ids]])
      ),
      parserNote: scene.parserNote,
      parserNoteNeedsCheck: scene.parserNoteNeedsCheck,
      entityParserNotes: { ...scene.entityParserNotes },
      entityParserNoteNeedsCheck: { ...scene.entityParserNoteNeedsCheck },
      parserRecentTurns: scene.getParserRecentTurns(),
      activeSubscene: scene.activeSubscene,
      camera: { ...scene.camera },
      sceneLog: scene.sceneLog.toJSON(),
    };
  }

  private cloneSceneRuntimeSnapshot(
    runtime: SceneRuntimeSnapshot | undefined
  ): SceneRuntimeSnapshot | undefined {
    return runtime ? JSON.parse(JSON.stringify(runtime)) : undefined;
  }

  dryRunInstantiateScene(sceneId: string, data: any, pathValue?: string): Scene {
    return this.instantiateScene(sceneId, data, pathValue);
  }

  private instantiateScene(sceneId: string, data: any, pathValue?: string): Scene {
    assertSceneData(data);
    const newScene = new Scene(this.game, sceneId, data.name || 'Untitled');
    const propAnchors = new Map<Entity, unknown>();
    newScene.opticalZoom = data.opticalZoom === true;
    newScene.autoZoom = data.autoZoom === true;
    const minHeight =
      typeof data.autoZoomMinHeight === 'number' &&
      Number.isFinite(data.autoZoomMinHeight) &&
      data.autoZoomMinHeight > 0
        ? data.autoZoomMinHeight
        : 32;
    const maxHeight =
      typeof data.autoZoomMaxHeight === 'number' &&
      Number.isFinite(data.autoZoomMaxHeight) &&
      data.autoZoomMaxHeight > 0
        ? data.autoZoomMaxHeight
        : 96;
    const minZoom =
      typeof data.autoZoomMin === 'number' &&
      Number.isFinite(data.autoZoomMin) &&
      data.autoZoomMin > 0
        ? data.autoZoomMin
        : 0.75;
    const maxZoom =
      typeof data.autoZoomMax === 'number' &&
      Number.isFinite(data.autoZoomMax) &&
      data.autoZoomMax > 0
        ? data.autoZoomMax
        : 1.5;
    if (minHeight < maxHeight) {
      newScene.autoZoomMinHeight = minHeight;
      newScene.autoZoomMaxHeight = maxHeight;
    }
    if (minZoom < maxZoom) {
      newScene.autoZoomMin = minZoom;
      newScene.autoZoomMax = maxZoom;
    }
    if (
      typeof data.autoZoomThreshold === 'number' &&
      Number.isFinite(data.autoZoomThreshold) &&
      data.autoZoomThreshold >= 0
    ) {
      newScene.autoZoomThreshold = data.autoZoomThreshold;
    }

    if (pathValue) {
      newScene.filename = pathValue.replace('.json', '');
    } else if (data.filename) {
      newScene.filename = data.filename;
    }

    newScene.id = sceneId;
    if (data.description !== undefined) newScene.description = data.description;
    if (data.textRedirects) newScene.textRedirects = { ...data.textRedirects };
    if (data.scripts) newScene.scripts = { ...data.scripts };
    if (Array.isArray(data.components))
      newScene.components = JSON.parse(JSON.stringify(data.components));
    if (data.interactions && typeof data.interactions === 'object') {
      newScene.interactions = { ...data.interactions };
    }
    if (data.interactionParams && typeof data.interactionParams === 'object') {
      newScene.interactionParams = { ...data.interactionParams };
    }

    if (data.camera) {
      newScene.defaultCamera = { ...data.camera };
      newScene.camera = { ...data.camera };
    }

    if (data.autoCenter !== undefined) newScene.autoCenter = data.autoCenter;
    if (data.cameraSpeed !== undefined) newScene.cameraSpeed = data.cameraSpeed;
    if (data.camDeadzoneX !== undefined) newScene.camDeadzoneX = data.camDeadzoneX;
    if (data.camDeadzoneY !== undefined) newScene.camDeadzoneY = data.camDeadzoneY;
    if (data.camMinX !== undefined) newScene.camMinX = data.camMinX;
    if (data.camMaxX !== undefined) newScene.camMaxX = data.camMaxX;
    if (data.camMinY !== undefined) newScene.camMinY = data.camMinY;
    if (data.camMaxY !== undefined) newScene.camMaxY = data.camMaxY;
    if (
      typeof data.box3dPerspective === 'number' &&
      Number.isFinite(data.box3dPerspective) &&
      data.box3dPerspective >= 0
    )
      newScene.box3dPerspective = data.box3dPerspective;
    if (data.box3dOcclusionMode === 'fast' || data.box3dOcclusionMode === 'exact')
      newScene.box3dOcclusionMode = data.box3dOcclusionMode;
    if (data.scaling) newScene.scaling = { ...newScene.scaling, ...data.scaling };

    if (data.soundEnv) {
      newScene.soundEnv = { ...newScene.soundEnv, ...data.soundEnv };
    }

    if (data.walkbox) {
      (data.walkbox || []).forEach((wb: any) => {
        const poly = wb.poly.map((p: any) => ({ x: Number(p.x), y: Number(p.y) }));
        const w = new Walkbox(poly, wb.name || 'Walkbox');
        w.load(wb);
        newScene.addWalkbox(w);
      });
    }

    if (data.triggerboxes) {
      (data.triggerboxes || []).forEach((t: any) => {
        const poly = t.poly.map((p: any) => ({ x: Number(p.x), y: Number(p.y) }));
        const tb = new Triggerbox(poly, t.name || 'Triggerbox', t.script || '');
        tb.load(t);
        newScene.addTriggerbox(tb);
      });
    }

    if (data.entities) {
      data.entities.forEach((entityData: any) => {
        try {
          if (entityData.type === 'Folder') {
            const folder = Folder.fromData(this.game, entityData);
            newScene.addFolder(folder);
            return;
          }

          let entity: Entity | Box3DObject;

          const hasActorComponent = Array.isArray(entityData.components)
            ? entityData.components.some((component: any) => component?.type === 'Actor')
            : false;

          if (entityData.type === 'Player') {
            entity = Actor.fromJSON(this.game, { ...entityData, type: 'Actor', isPlayer: true });
          } else if (entityData.type === 'Actor' || hasActorComponent) {
            entity = Actor.fromJSON(this.game, { ...entityData, type: 'Actor' });
          } else if (entityData.type === 'Quad' || entityData.type === 'Rect') {
            entity = QuadObject.fromJSON(this.game, entityData);
          } else if (entityData.type === 'Box3D') {
            entity = Box3DObject.fromJSON(this.game, entityData);
          } else {
            entity = Entity.fromJSON(this.game, entityData);
          }

          newScene.addEntity(entity as any);
          if (entity instanceof Entity && entityData.surfaceAnchor !== undefined) {
            propAnchors.set(entity, entityData.surfaceAnchor);
          }
        } catch (e: any) {
          newScene.loadWarnings.push(
            `Failed to load object "${entityData.name || entityData.id}": ${e.message}`
          );
          console.warn(
            `Failed to instantiate entity ${entityData.name || entityData.id}: ${e.message}`
          );
        }
      });
      for (const box of (newScene.entities as any[]).filter(
        (entity) => entity instanceof Box3DObject
      ) as Box3DObject[]) {
        const present = new Set(
          (newScene.entities as any[])
            .filter(
              (entity) =>
                entity instanceof QuadObject &&
                entity.spatial?.parentNodeId === box.name &&
                Number.isInteger(entity.box3dFaceIndex)
            )
            .map((entity) => entity.box3dFaceIndex)
        );
        for (let index = 0; index < 6; index++) {
          if (present.has(index)) continue;
          const face = QuadObject.fromJSON(this.game, {
            type: 'Quad',
            name: `${box.name}_face_${index}`,
            vertices: [],
            parallax: 1,
            ignoreScaling: true,
            perspective: true,
            perspectiveAmount: 1,
            spatial: { parentNodeId: box.name, relation: 'in' },
            box3dFaceIndex: index,
          });
          newScene.addEntity(face);
          newScene.loadWarnings.push(`Restored missing Box3D face ${index} for ${box.name}`);
        }
        box.syncFaces(newScene);
      }
    }

    if (data.folders) {
      data.folders.forEach((folderData: any) => {
        const folder = Folder.fromData(this.game, folderData);
        newScene.addFolder(folder);
      });
    }

    if (Array.isArray(data.displayOrder)) {
      newScene.displayOrder = data.displayOrder.filter((n: any) => typeof n === 'string');
    }

    // Auto-repair spatial relations and components
    const validationResult = SceneSpatialValidator.validate(newScene, this.game);
    if (validationResult.errors.length > 0) {
      for (const issue of validationResult.errors) {
        if (issue.objectId) {
          const obj = newScene.getObjectByName(issue.objectId);
          if (obj) {
            if (
              issue.code === 'missing_related_object' ||
              issue.code === 'missing_spatial_parent' ||
              issue.code === 'relation_cycle'
            ) {
              if (obj.spatial) {
                delete (obj as any).spatial;
                newScene.loadWarnings.push(
                  `Repaired object "${obj.name}": removed invalid spatial relation.`
                );
              }
            } else if (
              issue.code === 'missing_component_inventory' ||
              issue.code === 'missing_component_surface'
            ) {
              if (obj.spatial) {
                delete (obj as any).spatial;
                newScene.loadWarnings.push(
                  `Repaired object "${obj.name}": removed spatial relation to non-container.`
                );
              }
            } else {
              if (obj instanceof Triggerbox) {
                newScene.removeTriggerbox(obj);
                newScene.loadWarnings.push(
                  `Removed broken triggerbox "${obj.name}": ${issue.message}`
                );
              } else if (obj instanceof Walkbox) {
                newScene.removeWalkbox(obj);
                newScene.loadWarnings.push(
                  `Removed broken walkbox "${obj.name}": ${issue.message}`
                );
              } else if (obj instanceof Folder) {
                newScene.folders = newScene.folders.filter((f) => f.name !== obj.name);
                newScene.loadWarnings.push(`Removed broken folder "${obj.name}": ${issue.message}`);
              } else if (obj instanceof Entity) {
                newScene.removeEntity(obj);
                newScene.loadWarnings.push(`Removed broken object "${obj.name}": ${issue.message}`);
              } else {
                newScene.loadWarnings.push(
                  `Removed broken object "${(obj as any).name}": ${issue.message}`
                );
              }
              if (Array.isArray(newScene.displayOrder)) {
                newScene.displayOrder = newScene.displayOrder.filter((n) => n !== obj.name);
              }
            }
          }
        }
      }
    }

    for (const entity of newScene.entities) {
      ThreeDParallaxSystem.restorePropAnchor(newScene, entity, propAnchors.get(entity));
    }
    return newScene;
  }

  isBackgroundPortalScene(scene: Scene): boolean {
    return (
      !this.disposed &&
      this.currentScene !== scene &&
      this.portalSceneIds.has(scene.id) &&
      this.scenes.get(scene.id) === scene
    );
  }

  private preloadPortalScenes(scene: Scene): void {
    this.portalSceneIds = new Set(
      scene.getAllSceneObjects().flatMap((object) =>
        object.components
          .filter((component) => component.type === 'Portal')
          .map((component) => (component.type === 'Portal' ? component.targetSceneId?.trim() : ''))
          .filter((id): id is string => !!id && id !== scene.id)
      )
    );
    if (!this.portalSceneIds.size) return;
    void this.registryReady.then(() => {
      const targets = [...this.portalSceneIds];
      const loadNext = () => {
        if (this.disposed || this.currentScene !== scene) return;
        const id = targets.shift();
        if (!id) return;
        this.ensureSceneLoaded(id);
        this.pinCurrentScene();
        this.evictScenesIfNeeded();
        if (targets.length) globalThis.setTimeout(loadNext, 0);
      };
      if (this.currentScene === scene) globalThis.setTimeout(loadNext, 0);
    });
  }

  async loadPortalScene(sceneId: string): Promise<Scene | null> {
    await this.registryReady;
    await new Promise<void>((resolve) => globalThis.setTimeout(resolve, 0));
    if (this.disposed) return null;
    this.portalLoading.add(sceneId);
    try {
      return this.ensureSceneLoaded(sceneId);
    } finally {
      this.portalLoading.delete(sceneId);
    }
  }

  releasePortalScene(): void {
    this.pinCurrentScene();
    this.evictScenesIfNeeded();
  }

  waitForSceneRegistry(): Promise<void> {
    return this.registryReady;
  }

  private ensureSceneLoaded(sceneId: string): Scene | null {
    const cached = this.scenes.get(sceneId);
    if (cached) return cached;

    const descriptor = this.sceneRegistry.get(sceneId);
    if (!descriptor?.sourceData) return null;

    const scene = this.instantiateScene(sceneId, descriptor.sourceData, descriptor.path);
    const runtime = this.sceneRuntimeSnapshots.get(sceneId);
    this.cacheScene(scene, this.portalSceneIds.has(sceneId) || this.portalLoading.has(sceneId));
    if (runtime) this.restoreSceneRuntimeSnapshot(sceneId, runtime);
    const textPreload = this.game.textAssets
      .preloadScene(scene)
      .then(() => StateEventSystem.syncSceneStateParserNotes(this.game, scene));
    this.sceneTextPreloads.set(scene.id, textPreload);
    void this.refreshSceneFootprint(scene.id);
    return scene;
  }

  waitForTextAssets(scene: Scene): Promise<void> {
    return this.sceneTextPreloads.get(scene.id) || Promise.resolve();
  }

  private cacheScene(scene: Scene, pinned: boolean): void {
    this.scenes.set(scene.id, scene);
    const existing = this.sceneCacheMeta.get(scene.id);
    const graphWeightUnits = this.estimateSceneGraphWeight(scene);
    const spriteKeys = this.collectSceneSpriteNames(scene);
    this.game.assets.markSceneSpriteRefs(scene.id, spriteKeys);

    const textureBytes = existing?.textureBytes || 0;
    const textureWeightUnits =
      existing?.textureWeightUnits || this.textureBytesToUnits(textureBytes);

    this.sceneCacheMeta.set(scene.id, {
      scene,
      graphWeightUnits,
      textureBytes,
      textureWeightUnits,
      totalWeightUnits: this.computeTotalWeightUnits(graphWeightUnits, textureBytes),
      spriteKeys,
      lastAccessed: Date.now(),
      pinned: existing?.pinned || pinned,
    });

    this.syncAssetCacheState();
    void this.refreshSceneFootprint(scene.id);
    // The caller still has to activate the destination or finish an actor transfer.
    // Activation trims the cache after updating pins. Also cover background loads
    // and interrupted switches without leaving a permanent pin on the new scene.
    if (!this.evictionQueued) {
      this.evictionQueued = true;
      queueMicrotask(() => {
        this.evictionQueued = false;
        if (!this.disposed) this.evictScenesIfNeeded();
      });
    }
  }

  private touchScene(sceneId: string): void {
    const entry = this.sceneCacheMeta.get(sceneId);
    if (!entry) return;
    entry.lastAccessed = Date.now();
  }

  private pinCurrentScene(): void {
    for (const [sceneId, entry] of this.sceneCacheMeta.entries()) {
      entry.pinned = this.currentScene?.id === sceneId || this.portalSceneIds.has(sceneId);
    }
    this.syncAssetCacheState();
  }

  private refreshCurrentSceneGraphWeight(): void {
    if (!this.currentScene) return;
    const entry = this.sceneCacheMeta.get(this.currentScene.id);
    if (!entry) return;
    entry.graphWeightUnits = this.estimateSceneGraphWeight(this.currentScene);
    entry.totalWeightUnits = this.computeTotalWeightUnits(
      entry.graphWeightUnits,
      entry.textureBytes
    );
  }

  private async refreshSceneFootprint(sceneId: string): Promise<void> {
    const entry = this.sceneCacheMeta.get(sceneId);
    const scene = this.scenes.get(sceneId);
    if (!entry || !scene) return;

    const spriteKeys = this.collectSceneSpriteNames(scene);
    this.game.assets.markSceneSpriteRefs(sceneId, spriteKeys);
    const textureEstimate = await this.game.assets.estimateSpritesTextureBytes(spriteKeys);
    if (this.sceneCacheMeta.get(sceneId) !== entry) return;
    entry.spriteKeys = spriteKeys;
    entry.graphWeightUnits = this.estimateSceneGraphWeight(scene);
    entry.textureBytes = textureEstimate.bytes;
    entry.textureWeightUnits = this.textureBytesToUnits(textureEstimate.bytes);
    entry.totalWeightUnits = this.computeTotalWeightUnits(
      entry.graphWeightUnits,
      entry.textureBytes
    );

    const descriptor = this.sceneRegistry.get(sceneId);
    if (descriptor) {
      descriptor.graphWeightUnits = entry.graphWeightUnits;
      descriptor.textureBytes = entry.textureBytes;
      descriptor.textureWeightUnits = entry.textureWeightUnits;
      descriptor.totalWeightUnits = entry.totalWeightUnits;
      descriptor.lastIndexed = Date.now();
    }

    this.syncAssetCacheState();
    this.evictScenesIfNeeded();
  }

  private evictScenesIfNeeded(): void {
    let stats = this.getSceneCacheStats();
    if (stats.estimatedMemory <= this.sceneCacheBudget) return;

    const candidates = [...this.sceneCacheMeta.entries()]
      .filter(([sceneId, entry]) => {
        const scene = this.scenes.get(sceneId);
        return sceneId !== this.currentScene?.id && !entry.pinned && !scene?.hasAutonomousNpcs();
      })
      .sort((a, b) => a[1].lastAccessed - b[1].lastAccessed);

    for (const [sceneId] of candidates) {
      if (stats.estimatedMemory <= this.sceneCacheBudget) break;
      this.evictScene(sceneId);
      stats = this.getSceneCacheStats();
    }

    const hardOverBudgetThreshold = Math.round(this.sceneCacheBudget * HARD_OVER_BUDGET_FACTOR);
    if (stats.estimatedMemory > hardOverBudgetThreshold) {
      const autonomousCandidates = [...this.sceneCacheMeta.entries()]
        .filter(([sceneId, entry]) => {
          const scene = this.scenes.get(sceneId);
          return (
            sceneId !== this.currentScene?.id &&
            !entry.pinned &&
            Boolean(scene?.hasAutonomousNpcs())
          );
        })
        .sort((a, b) => a[1].lastAccessed - b[1].lastAccessed);

      for (const [sceneId] of autonomousCandidates) {
        if (stats.estimatedMemory <= this.sceneCacheBudget) break;
        this.evictScene(sceneId);
        stats = this.getSceneCacheStats();
      }
    }
  }

  private evictScene(sceneId: string): void {
    const scene = this.scenes.get(sceneId);
    if (!scene) return;

    const entry = this.sceneCacheMeta.get(sceneId);
    const descriptor = this.sceneRegistry.get(sceneId) || {
      id: sceneId,
      path: this.getScenePathFromScene(scene),
      name: scene.name,
      title: this.game.textAssets.getResolvedSceneField(scene, 'title') || scene.name,
      sourceData: null,
      lastIndexed: Date.now(),
    };

    descriptor.name = scene.name;
    descriptor.title = this.game.textAssets.getResolvedSceneField(scene, 'title') || scene.name;
    descriptor.sourceData = scene.toJSON();
    this.sceneRuntimeSnapshots.set(sceneId, this.captureSceneRuntimeSnapshot(scene));
    descriptor.lastIndexed = Date.now();
    descriptor.graphWeightUnits = entry?.graphWeightUnits;
    descriptor.textureBytes = entry?.textureBytes;
    descriptor.textureWeightUnits = entry?.textureWeightUnits;
    descriptor.totalWeightUnits = entry?.totalWeightUnits;
    this.sceneRegistry.set(sceneId, descriptor);

    this.scenes.delete(sceneId);
    this.sceneCacheMeta.delete(sceneId);
    this.game.assets.releaseSceneSpriteRefs(sceneId);
    this.syncAssetCacheState();
  }

  private getScenePathFromScene(scene: Scene): string {
    const filename = scene.filename || scene.id.replace(/\\/g, '/');
    return `${filename.replace(/\.json$/i, '')}.json`;
  }

  private async listSceneFiles(relativeDir: string): Promise<string[]> {
    const files: string[] = [];

    for (const item of await listProjectFiles(relativeDir)) {
      const joined = `${relativeDir}/${item.name}`.replace(/\\/g, '/');
      if (item.isDir) {
        const nested = await this.listSceneFiles(joined);
        files.push(...nested);
      } else if (item.name.toLowerCase().endsWith('.json')) {
        files.push(joined.replace(/^public\/scenes\//, ''));
      }
    }

    return files;
  }

  private async readSceneTitle(sceneId: string): Promise<string | null> {
    try {
      const scenePath = sceneId.replace(/\\/g, '/');
      const { isTauriRuntime, readProjectFileExisting } = await import('../platform/fileApi');
      let data: any = null;
      if (isTauriRuntime()) {
        const content = await readProjectFileExisting(`public/text/scenes/${scenePath}.json`);
        data = JSON.parse(content);
      } else {
        const response = await fetch(`/text/scenes/${scenePath}.json?t=${Date.now()}`);
        if (!response.ok) return null;
        data = await response.json();
      }
      return typeof data.title === 'string' ? data.title : null;
    } catch {
      return null;
    }
  }

  private detectDeviceMemoryProfile(): DeviceMemoryProfile {
    const navigatorLike =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { deviceMemory?: number })
        : null;
    const deviceMemoryRaw =
      navigatorLike && typeof navigatorLike.deviceMemory === 'number'
        ? navigatorLike.deviceMemory
        : null;
    const deviceMemoryGb =
      deviceMemoryRaw && Number.isFinite(deviceMemoryRaw) ? deviceMemoryRaw : null;

    if (deviceMemoryGb === null) {
      return {
        className: 'unknown',
        deviceMemoryGb: null,
        sceneCacheBudget: 2700,
        imageCacheBudgetBytes: 256 * 1024 * 1024,
      };
    }

    if (deviceMemoryGb <= 4) {
      return {
        className: 'low-memory',
        deviceMemoryGb,
        sceneCacheBudget: 2700,
        imageCacheBudgetBytes: 256 * 1024 * 1024,
      };
    }

    if (deviceMemoryGb <= 8) {
      return {
        className: 'mid-memory',
        deviceMemoryGb,
        sceneCacheBudget: 4500,
        imageCacheBudgetBytes: 512 * 1024 * 1024,
      };
    }

    if (deviceMemoryGb <= 16) {
      return {
        className: 'high-memory',
        deviceMemoryGb,
        sceneCacheBudget: 7200,
        imageCacheBudgetBytes: 1024 * 1024 * 1024,
      };
    }

    return {
      className: 'very-high-memory',
      deviceMemoryGb,
      sceneCacheBudget: 9600,
      imageCacheBudgetBytes: 1536 * 1024 * 1024,
    };
  }

  private async loadProfileScene(sceneId: string): Promise<void> {
    const descriptor = this.sceneRegistry.get(sceneId);
    if (descriptor) {
      this.switchTo(descriptor.id, undefined, false);
      return;
    }

    const guessedFile = `${sceneId.replace(/\\/g, '/')}.json`;
    await this.loadScene(guessedFile, false);
  }

  private collectSceneSpriteNames(scene: Scene): Set<string> {
    const spriteNames = new Set<string>();

    for (const entity of scene.entities || []) {
      if (entity.spriteName) {
        spriteNames.add(entity.spriteName);
      }

      const animSets = (entity as any).animSets as
        | Record<string, Record<string, string | null>>
        | undefined;
      if (!animSets) continue;

      for (const set of Object.values(animSets)) {
        for (const key of ['up', 'down', 'left', 'right'] as const) {
          const spriteName = set?.[key];
          if (typeof spriteName === 'string' && spriteName.trim()) {
            spriteNames.add(spriteName);
          }
        }
      }
    }

    return spriteNames;
  }

  private syncAssetCacheState(): void {
    this.game.assets.syncSceneCacheState(this.currentScene?.id || null, [...this.scenes.keys()]);
  }

  private computeTotalWeightUnits(graphWeightUnits: number, textureBytes: number): number {
    return Math.max(
      1,
      Math.round(this.textureBytesToUnits(textureBytes) + graphWeightUnits * GRAPH_WEIGHT_FACTOR)
    );
  }

  private textureBytesToUnits(textureBytes: number): number {
    return textureBytes / TEXTURE_BYTES_PER_UNIT;
  }

  private buildMemoryProfile(
    scene: Scene,
    entry: CachedSceneEntry | undefined,
    estimatedCacheUnits: number,
    heapBytes: number | null,
    deltaBytes: number | null,
    imageCacheBytes: number
  ): SceneMemoryProfile {
    const graphWeightUnits = Math.round(
      entry?.graphWeightUnits ?? this.estimateSceneGraphWeight(scene)
    );
    const textureBytes = entry?.textureBytes ?? 0;
    const totalWeightUnits = Math.round(
      entry?.totalWeightUnits ?? this.computeTotalWeightUnits(graphWeightUnits, textureBytes)
    );
    const bytesPerUnit =
      heapBytes !== null && totalWeightUnits > 0 ? heapBytes / totalWeightUnits : null;

    return {
      sceneId: scene.id,
      sceneName: scene.name,
      weightUnits: totalWeightUnits,
      graphWeightUnits,
      textureWeightUnits: Math.round(
        entry?.textureWeightUnits ?? this.textureBytesToUnits(textureBytes)
      ),
      loadedScenes: this.scenes.size,
      estimatedCacheUnits,
      jsHeapUsedBytes: heapBytes,
      jsHeapUsedMb: heapBytes !== null ? this.bytesToMb(heapBytes) : null,
      jsHeapDeltaBytes: deltaBytes,
      jsHeapDeltaMb: deltaBytes !== null ? this.bytesToMb(deltaBytes) : null,
      bytesPerUnit,
      estimatedTextureBytes: textureBytes,
      estimatedTextureMb: this.bytesToMb(textureBytes),
      textureCount: entry?.spriteKeys.size ?? this.collectSceneSpriteNames(scene).size,
      imageCacheBytes,
      imageCacheMb: this.bytesToMb(imageCacheBytes),
    };
  }

  private readUsedJsHeapBytes(): number | null {
    const performanceLike =
      typeof performance !== 'undefined'
        ? (performance as Performance & { memory?: { usedJSHeapSize?: number } })
        : null;
    const used = performanceLike?.memory?.usedJSHeapSize;
    return typeof used === 'number' && Number.isFinite(used) ? used : null;
  }

  private async waitForSceneToSettle(delayMs: number = 300): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  private bytesToMb(bytes: number): number {
    return Math.round((bytes / (1024 * 1024)) * 100) / 100;
  }

  private formatMemoryProfileForConsole(
    profile: SceneMemoryProfile
  ): Record<string, string | number | null> {
    return {
      sceneId: profile.sceneId,
      sceneName: profile.sceneName,
      weightUnits: profile.weightUnits,
      graphUnits: profile.graphWeightUnits,
      textureUnits: profile.textureWeightUnits,
      loadedScenes: profile.loadedScenes,
      cacheUnits: profile.estimatedCacheUnits,
      jsHeapMb: profile.jsHeapUsedMb,
      deltaMb: profile.jsHeapDeltaMb,
      textureMb: profile.estimatedTextureMb,
      imageCacheMb: profile.imageCacheMb,
      textureCount: profile.textureCount,
      kbPerUnit:
        profile.bytesPerUnit !== null
          ? Math.round((profile.bytesPerUnit / 1024) * 100) / 100
          : null,
    };
  }
}
