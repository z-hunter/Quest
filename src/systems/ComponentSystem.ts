import { SceneObject } from '../entities/SceneObject';
import { Entity } from '../entities/Entity';
import { PolygonObject } from '../entities/PolygonObject';
import { QuadObject, type QuadVertexBinding } from '../entities/QuadObject';
import type { SpatialRelationType } from '../scene/spatialTypes';
import { Actor } from '../entities/Actor';
import { Geometry } from '../utils/Geometry';
import { toVisualPosition } from '../utils/Parallax';
import {
  normalizeNpcMemory,
  normalizeNpcObjectives,
  type NpcObjective,
} from '../mechanics/npcState';

import { ShadowSystem, type ShadowComponent } from './ShadowSystem';

import { BackfaceSystem, type BackfaceComponent } from './BackfaceSystem';
import { traceNavigation } from './navigation/navigationDebug';
import { playPortalSound } from './PortalSound';
import type { VisualModComponent } from './VisualModTypes';
import { normalizeMirrorWetSurface } from './MirrorWetSurface';
import type { MirrorWetSurface } from './MirrorWetSurface';
export { DEFAULT_MIRROR_WET_SURFACE, normalizeMirrorWetSurface } from './MirrorWetSurface';
export type { MirrorWetSurface, MirrorWetSurfaceMapRef } from './MirrorWetSurface';

export interface SubsceneComponent {
  type: 'Subscene';
  targetGroupId: string;
  itemScale?: number;
  title?: string;
  description?: string | null;
}

export interface SwitchComponent {
  type: 'Switch';
  idKey?: string;
  keyId?: string;
  state?: number;
  sound1?: string;
  sound2?: string;
  groupId1?: string;
  groupId2?: string;
  transparent?: boolean;
  clearlyOpenable?: boolean;
  blockedRelation?: Exclude<SpatialRelationType, 'near'> | 'none';
}

export interface BlockerComponent {
  type: 'Blocker';
  transparent?: boolean;
  inspectionOnly?: boolean;
  blockedRelation?: Exclude<SpatialRelationType, 'near'> | 'none';
}

export interface SubtriggerComponent {
  type: 'Subtrigger';
  target: string;
}

export interface ExitComponent {
  type: 'Exit';
  targetSceneId: string;
  targetEntryId: string;
  collider?: boolean;
  portal?: boolean;
  /** Maximum effective parallax delta (P) allowed when approaching/activating this Exit. */
  depthTolerance?: number;
  /** Keeps a local Exit available to navigation without exposing it to text systems. */
  navigationOnly?: boolean;
}

const DEFAULT_DEPTH_TOLERANCE = 0.15;

export interface EntryComponent {
  type: 'Entry';
  direction?: 'up' | 'down' | 'left' | 'right';
}

export interface PortalComponent {
  type: 'Portal';
  targetSceneId: string;
  targetPortalId: string;
  collider?: boolean;
  portal?: boolean;
  depthTolerance?: number;
  entryOffsetX?: number;
  entryOffsetY?: number;
  entryParallax?: number;
  entryLayer?: number;
  entryDirection?: 'up' | 'down' | 'left' | 'right';
  exitSound?: string;
  entrySound?: string;
}

export interface ItemComponent {
  type: 'Item';
  ignoreDistance?: boolean;
}

export interface ActorComponent {
  type: 'Actor';
}

export interface NpcComponent {
  type: 'NPC';
  enabled?: boolean;
  /** Legacy scalar/string-list values are accepted at the persisted-scene boundary. */
  memory?: string[] | string;
  /** Runtime-only one-turn facts, such as a just-completed scene arrival. */
  transientMemory?: string[] | string;
  objectives?: NpcObjective[] | string[];
  memoryInitializedFromTA?: boolean;
  memoryTARevision?: string;
  objectivesInitializedFromTA?: boolean;
  objectivesTARevision?: string;
  knownEntities?: Record<string, NpcKnownEntityMemory>;
}

export interface NpcKnownEntityMemory {
  id: string;
  title: string;
  kind: 'item' | 'actor' | 'object';
  lastSeenSceneId: string;
  lastSeenAt: number;
  lastSeenLocation?: {
    sceneId: string;
    relation: Exclude<SpatialRelationType, 'near'>;
    targetId: string;
    targetTitle?: string;
  };
}

export interface InventoryComponent {
  type: 'Inventory';
  relation?: Exclude<SpatialRelationType, 'near'>;
  capacity?: number;
  groups?: string[];
  protected?: boolean;
  items?: string[];
}

export interface SurfaceItemPlacement {
  id: string;
  /** Legacy scene data. Runtime placement comes from the entity transform. */
  x?: number;
  y?: number;
}

export interface SurfaceComponent {
  type: 'Surface';
  relation?: Exclude<SpatialRelationType, 'near'>;
  capacity?: number;
  groups?: string[];
  items?: SurfaceItemPlacement[];
}

export type StateValueType = 'string' | 'number' | 'boolean';
export type StateValue = string | number | boolean;
export type StateComponentHost = Pick<SceneObject, 'components'> | null | undefined;

export interface StateComponent {
  type: 'State';
  id: string;
  valueType: StateValueType;
  initialValue: StateValue;
  value?: StateValue;
  parserNoteTextAssets?: Record<string, string>;
}

import { ThreeDParallaxSystem, type ThreeDParallaxComponent } from './ThreeDParallaxSystem';
import type { ActivationSceneContext } from './types';

export interface WalkBoxComponent {
  type: 'WalkBox';
  mode?: 'Invert' | 'Add' | 'Subtract';
  perspectiveWalk3D?: boolean;
}

export interface DepthScalingControllerComponent {
  type: 'Depth scaling controller';
  min?: number;
  max?: number;
}

export interface MirrorViewportVertex {
  x: number;
  y: number;
  p: number;
  binding?: QuadVertexBinding;
  /** Offset of a bound corner in reconstructed camera-relative space. */
  offset?: { x?: number; y?: number; z?: number };
}

export interface MirrorComponent {
  type: 'Mirror';
  enabled?: boolean;
  /** Select artwork for the screen-reversed side view when the mirror lies obliquely to the Actor. */
  actorSideMode?: 'observer' | 'mirroredScreen';
  /** Use the projected aperture as the artwork observer, while keeping the physical billboard unchanged. */
  actorView?: 'reflectedObserver' | 'cameraObserver' | 'apertureObserver';
  /** Half-width in degrees of the side-artwork window around a profile view. */
  actorProfileAngle?: number;
  /** Optional viewport-aligned reflection for authored oblique approaches. */
  approachAxis?: 'viewportU' | 'viewportV' | 'edgeConvergence';
  opticalPlane?:
    | { kind: 'viewportEdge'; edge: 0 | 1 | 2 | 3 }
    | { kind: 'linkedQuad'; targetName: string };
  viewport:
    | { kind: 'manual'; vertices: MirrorViewportVertex[] }
    | { kind: 'linked'; targetName: string };
  vertexMap: [number, number, number, number];
  /** Logical-canvas calibration applied to reflected content before aperture clipping. */
  registrationOffset?: { x?: number; y?: number };
  /** Scales reflected Actor and Static billboards from 0.01× to 2× around their projected feet. */
  reflectionScale?: number;
  /** Reverses the source Depth scaling response while preserving mirror orientation correction. */
  invertDepthScaling?: boolean;
  /** Fades sources by their authored X/Y coordinate distance from the Mirror center. */
  distanceFadeEnabled?: boolean;
  /** Maximum authored X/Y coordinate distance, in engine pixels, before sources disappear. */
  maxDistancePx?: number;
  /** Matches reflected Actor and Static screen width to their source billboard aspect. */
  preserveSpriteAspect?: boolean;
  heightOffset: number;
  reflectActors: boolean;
  reflectStatics: boolean;
  reflectQuads: boolean;
  renderScale: number;
  updateMode: 'everyFrame' | 'onChange' | 'fps30' | 'fps15';
  wetSurface?: MirrorWetSurface;
}

export type AnyComponent = (
  | SubsceneComponent
  | SwitchComponent
  | BlockerComponent
  | SubtriggerComponent
  | ExitComponent
  | PortalComponent
  | EntryComponent
  | ItemComponent
  | ActorComponent
  | NpcComponent
  | InventoryComponent
  | SurfaceComponent
  | StateComponent
  | WalkBoxComponent
  | DepthScalingControllerComponent
  | MirrorComponent
  | ShadowComponent
  | BackfaceComponent
  | ThreeDParallaxComponent
  | VisualModComponent
) & { mode?: string };

import type { IGame } from '../core/IGame';

export class ComponentSystem {
  private static pendingPortalActors = new WeakSet<Actor>();

  static normalizeMirrorWetSurface(value: unknown) {
    return normalizeMirrorWetSurface(value);
  }

  static isNavigationOnlyExit(object: SceneObject | null | undefined): boolean {
    return !!object?.components?.some(
      (component: any) => component?.type === 'Exit' && component.navigationOnly === true
    );
  }

  static isStateValueType(value: unknown): value is StateValueType {
    return value === 'string' || value === 'number' || value === 'boolean';
  }

  static isStateValueOfType(value: unknown, valueType: StateValueType): value is StateValue {
    if (valueType === 'string') return typeof value === 'string';
    if (valueType === 'number') return typeof value === 'number' && Number.isFinite(value);
    return typeof value === 'boolean';
  }

  static getDefaultStateValue(valueType: StateValueType): StateValue {
    if (valueType === 'string') return '';
    if (valueType === 'number') return 0;
    return false;
  }

  static normalizeStateValue(value: unknown, valueType: StateValueType): StateValue {
    return this.isStateValueOfType(value, valueType) ? value : this.getDefaultStateValue(valueType);
  }

  static isStateInteractionKey(key: string): boolean {
    return /^state:/i.test(String(key || '').trim());
  }

  static hasClickInteractionKeys(entity: SceneObject | null | undefined): boolean {
    const interactions = (entity as any)?.interactions;
    if (!interactions || typeof interactions !== 'object') return false;
    return Object.keys(interactions).some(
      (key) => !this.isStateInteractionKey(key) && key.trim().toLowerCase() !== 'onactormove'
    );
  }

  static normalizeStateComponent(component: any): StateComponent | null {
    if (!component || typeof component !== 'object' || component.type !== 'State') return null;

    const valueType = this.isStateValueType(component.valueType) ? component.valueType : 'boolean';
    const initialValue = this.normalizeStateValue(component.initialValue, valueType);
    const normalized: StateComponent = {
      type: 'State',
      id: typeof component.id === 'string' ? component.id.trim() : '',
      valueType,
      initialValue,
    };

    if (component.value !== undefined) {
      normalized.value = this.normalizeStateValue(component.value, valueType);
    } else {
      normalized.value = initialValue;
    }

    const parserNoteTextAssets =
      component.parserNoteTextAssets && typeof component.parserNoteTextAssets === 'object'
        ? Object.entries(component.parserNoteTextAssets).reduce<Record<string, string>>(
            (acc, [rawValue, rawField]) => {
              const valueKey = String(rawValue || '').trim();
              const field = typeof rawField === 'string' ? rawField.trim() : '';
              if (valueKey && field) acc[valueKey] = field;
              return acc;
            },
            {}
          )
        : {};
    if (Object.keys(parserNoteTextAssets).length > 0) {
      normalized.parserNoteTextAssets = parserNoteTextAssets;
    }

    return normalized;
  }

  static normalizeInventoryRelation(
    component: InventoryComponent | null | undefined
  ): Exclude<SpatialRelationType, 'near'> {
    const relation = component?.relation;
    return relation === 'in' || relation === 'on' || relation === 'under' || relation === 'behind'
      ? relation
      : 'in';
  }

  static normalizeSurfaceRelation(
    component: SurfaceComponent | null | undefined
  ): Exclude<SpatialRelationType, 'near'> {
    const relation = component?.relation;
    return relation === 'in' || relation === 'on' || relation === 'under' || relation === 'behind'
      ? relation
      : 'on';
  }

  static getInventoryComponents(entity: SceneObject | null | undefined): InventoryComponent[] {
    if (!entity?.components) return [];
    return entity.components.filter(
      (component: any): component is InventoryComponent => component?.type === 'Inventory'
    );
  }

  static getSurfaceComponents(entity: SceneObject | null | undefined): SurfaceComponent[] {
    if (!entity?.components) return [];
    return entity.components.filter(
      (component: any): component is SurfaceComponent => component?.type === 'Surface'
    );
  }

  static getStateComponents(entity: StateComponentHost): StateComponent[] {
    if (!entity?.components) return [];
    return entity.components
      .filter((component: any): component is StateComponent => component?.type === 'State')
      .map((component) => this.normalizeStateComponent(component))
      .filter((component): component is StateComponent => !!component && !!component.id);
  }

  static getNpcComponent(entity: SceneObject | null | undefined): NpcComponent | null {
    if (!entity?.components) return null;
    const component = entity.components.find(
      (candidate: any): candidate is NpcComponent => candidate?.type === 'NPC'
    );
    if (!component) return null;
    // Migrate persisted v1 cognition lazily at the component boundary so saves and
    // authored scenes may still contain scalar memory or string-list objectives.
    if (component.memory !== undefined) component.memory = normalizeNpcMemory(component.memory);
    if (component.transientMemory !== undefined) {
      component.transientMemory = normalizeNpcMemory(component.transientMemory);
    }
    if (Array.isArray(component.objectives)) {
      component.objectives = normalizeNpcObjectives(component.objectives);
    }
    return {
      type: 'NPC',
      enabled: component.enabled !== false,
      memory: normalizeNpcMemory(component.memory),
      transientMemory: normalizeNpcMemory(component.transientMemory),
      objectives: component.objectives,
      memoryInitializedFromTA: component.memoryInitializedFromTA === true,
      memoryTARevision:
        typeof component.memoryTARevision === 'string' ? component.memoryTARevision : undefined,
      objectivesInitializedFromTA: component.objectivesInitializedFromTA === true,
      objectivesTARevision:
        typeof component.objectivesTARevision === 'string'
          ? component.objectivesTARevision
          : undefined,
      knownEntities: (() => {
        if (!component.knownEntities || typeof component.knownEntities !== 'object') {
          return undefined;
        }
        const cleaned: Record<string, NpcKnownEntityMemory> = {};
        for (const [key, entry] of Object.entries(component.knownEntities)) {
          if (entry && typeof entry === 'object') {
            const rawId = (entry as any).id;
            const rawTitle = (entry as any).title;
            const rawKind = (entry as any).kind;
            const id = typeof rawId === 'string' ? rawId.trim() : '';
            const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
            const kind =
              rawKind === 'item' || rawKind === 'actor' || rawKind === 'object'
                ? rawKind
                : 'object';

            const rawSceneId = (entry as any).lastSeenSceneId;
            const rawAt = (entry as any).lastSeenAt;
            const lastSeenSceneId = typeof rawSceneId === 'string' ? rawSceneId : '';
            const lastSeenAt = typeof rawAt === 'number' ? rawAt : 0;
            const rawLocation = (entry as any).lastSeenLocation;
            const relation = rawLocation?.relation;
            const targetId =
              typeof rawLocation?.targetId === 'string' ? rawLocation.targetId.trim() : '';
            const locationSceneId =
              typeof rawLocation?.sceneId === 'string'
                ? rawLocation.sceneId.trim()
                : lastSeenSceneId;
            const targetTitle =
              typeof rawLocation?.targetTitle === 'string' ? rawLocation.targetTitle.trim() : '';
            const lastSeenLocation =
              rawLocation &&
              (relation === 'in' ||
                relation === 'on' ||
                relation === 'under' ||
                relation === 'behind') &&
              targetId &&
              locationSceneId
                ? {
                    sceneId: locationSceneId,
                    relation,
                    targetId,
                    ...(targetTitle ? { targetTitle } : {}),
                  }
                : undefined;

            if (id && title) {
              cleaned[key] = {
                id,
                title,
                kind,
                lastSeenSceneId,
                lastSeenAt,
                ...(lastSeenLocation ? { lastSeenLocation } : {}),
              };
            }
          }
        }
        return Object.keys(cleaned).length > 0 ? cleaned : undefined;
      })(),
    };
  }

  static getSwitchComponent(entity: SceneObject | null | undefined): SwitchComponent | null {
    if (!entity?.components) return null;
    const component = entity.components.find(
      (candidate: any): candidate is SwitchComponent => candidate?.type === 'Switch'
    );
    return component || null;
  }

  static isNpc(entity: SceneObject | null | undefined): boolean {
    return !!this.getNpcComponent(entity)?.enabled;
  }

  static getStateComponent(entity: StateComponentHost, stateId: string): StateComponent | null {
    const normalizedId = String(stateId || '').trim();
    if (!normalizedId) return null;
    const component = entity?.components?.find(
      (candidate: any) =>
        candidate?.type === 'State' && String(candidate?.id || '').trim() === normalizedId
    );
    return this.normalizeStateComponent(component);
  }

  static getStateValue(entity: StateComponentHost, stateId: string): StateValue | undefined {
    const component = this.getStateComponent(entity, stateId);
    if (!component) return undefined;
    return component.value !== undefined ? component.value : component.initialValue;
  }

  static setStateValue(entity: StateComponentHost, stateId: string, value: unknown): boolean {
    const normalizedId = String(stateId || '').trim();
    if (!normalizedId || !entity?.components) return false;
    const component = entity.components.find(
      (candidate: any) =>
        candidate?.type === 'State' && String(candidate?.id || '').trim() === normalizedId
    ) as StateComponent | undefined;
    if (!component) return false;

    const normalized = this.normalizeStateComponent(component);
    if (!normalized || !this.isStateValueOfType(value, normalized.valueType)) return false;

    component.id = normalized.id;
    component.valueType = normalized.valueType;
    component.initialValue = normalized.initialValue;
    component.value = value;
    if (normalized.parserNoteTextAssets) {
      component.parserNoteTextAssets = normalized.parserNoteTextAssets;
    } else {
      delete component.parserNoteTextAssets;
    }
    return true;
  }

  private static getDirectSpatialChildren(
    rootIds: string[],
    scene: ActivationSceneContext
  ): SceneObject[] {
    const roots = new Set(
      rootIds.map((value) => String(value || '').trim()).filter((value) => !!value)
    );
    if (roots.size === 0) return [];

    const allObjects: SceneObject[] = [
      ...scene.entities,
      ...(scene.walkbox || []),
      ...scene.triggerboxes,
    ];
    const result = new Set<SceneObject>();

    for (const obj of allObjects) {
      const objectParentId =
        typeof (obj as any).spatial?.parentNodeId === 'string'
          ? (obj as any).spatial.parentNodeId.trim()
          : '';

      if (objectParentId && roots.has(objectParentId)) {
        result.add(obj);
        continue;
      }
    }

    return Array.from(result);
  }

  private static collectSubsceneSpatialTargets(
    rootIds: string[],
    scene: ActivationSceneContext
  ): SceneObject[] {
    const result = new Set<SceneObject>();
    const visitedParentIds = new Set<string>();
    const queue = rootIds.map((value) => String(value || '').trim()).filter((value) => !!value);

    while (queue.length > 0) {
      const parentId = queue.shift();
      if (!parentId || visitedParentIds.has(parentId)) continue;
      visitedParentIds.add(parentId);

      const children = this.getDirectSpatialChildren([parentId], scene);
      for (const child of children) {
        if (!result.has(child)) {
          result.add(child);
        }

        const isNestedSubscene = child.components?.some(
          (component: any) => component?.type === 'Subscene'
        );
        if (!isNestedSubscene) {
          queue.push(child.name);
        }
      }
    }

    return Array.from(result);
  }

  private static syncSubsceneSwitchStates(
    targets: SceneObject[],
    scene: ActivationSceneContext
  ): void {
    for (const target of targets) {
      const switchComponent = target.components?.find(
        (component: any) => component?.type === 'Switch'
      ) as SwitchComponent | undefined;
      if (!switchComponent) continue;
      const currentState = switchComponent.state === 2 ? 2 : 1;
      this.applySwitchState(target, switchComponent, scene, currentState, { playSound: false });
    }
  }

  private static isDetachedFromSubsceneRoot(
    target: SceneObject,
    subsceneRootId: string | null | undefined
  ): boolean {
    const normalizedRoot = String(subsceneRootId || '').trim();
    if (!normalizedRoot) return false;
    const detached = Array.isArray((target as any).__detachedSubsceneRootIds)
      ? ((target as any).__detachedSubsceneRootIds as string[])
      : [];
    return detached.includes(normalizedRoot);
  }

  private static getPlayerFacingTitle(game: IGame | undefined, entity: SceneObject): string | null {
    const title = game?.textAssets.getResolvedObjectField(entity, 'title');
    return title && title.trim() ? title.trim() : null;
  }

  static update(context: ActivationSceneContext | SceneObject, dt: number) {
    if ((context as ActivationSceneContext).entities) {
      const scene = context as ActivationSceneContext;
      const allObjects: SceneObject[] = [
        ...scene.entities,
        ...(scene.walkbox || []),
        ...scene.triggerboxes,
      ];
      for (const entity of allObjects) {
        this.updateSingleObject(entity, dt);
      }
      return;
    }

    this.updateSingleObject(context as SceneObject, dt);
  }

  private static updateSingleObject(entity: SceneObject, _dt: number) {
    if (!entity.components) return;

    for (const comp of entity.components) {
      if (comp.type === 'Shadow') {
        // We assume Shadow is only on Actors for now, or entities with x/y/width/height
        // We logic relies on 'Actor' properties.
        // We can check type or cast.
        if (entity.type === 'Actor' || entity.type === 'Player') {
          ShadowSystem.update(entity as unknown as Actor, comp as ShadowComponent);
        }
      } else if (comp.type === 'Backface') {
        if (entity.type === 'Quad') {
          BackfaceSystem.update(entity as unknown as QuadObject, comp as BackfaceComponent);
        }
      } else if (comp.type === '3d-parallax') {
        if (entity.type === 'Quad') {
          ThreeDParallaxSystem.update(
            entity as unknown as QuadObject,
            comp as ThreeDParallaxComponent
          );
        }
      }
    }
  }

  // Called on Interaction/Activation (Click or Trigger)
  // Returns TRUE if component handled the activation (blocking default)
  static handleActivation(
    entity: SceneObject,
    scene: ActivationSceneContext,
    depth: number = 0,
    activator?: Actor
  ): boolean {
    if (!entity.components) return false;

    for (const comp of entity.components) {
      if (comp.type === 'Exit' || comp.type === 'Portal') {
        return this.handleExit(entity, comp, scene, activator);
      } else if (comp.type === 'Subtrigger') {
        return this.handleSubtrigger(entity, comp as SubtriggerComponent, scene, depth, activator);
      } else if (comp.type === 'Subscene') {
        return this.handleSubscene(entity, comp as SubsceneComponent, scene, activator);
      } else if (comp.type === 'Switch') {
        return this.handleSwitch(entity, comp as SwitchComponent, scene, activator);
      }
    }
    return false;
  }

  private static handleExit(
    exitObject: SceneObject,
    exit: ExitComponent | PortalComponent,
    scene: ActivationSceneContext,
    activator?: Actor
  ): boolean {
    if (activator && !this.isWithinExitDepth(exitObject, activator, scene, exit)) return false;
    const sceneManager = scene.game?.sceneManager;
    const targetSceneId = exit.targetSceneId?.trim() || scene.id;
    if (!sceneManager || !targetSceneId) return false;
    if (exit.type === 'Portal') {
      if (!sceneManager.scenes.has(targetSceneId) && activator && sceneManager.loadPortalScene) {
        if (!this.pendingPortalActors.has(activator)) {
          this.pendingPortalActors.add(activator);
          void sceneManager
            .loadPortalScene(targetSceneId)
            .then((targetScene) => {
              if (targetScene && activator.scene === scene)
                this.handleExit(exitObject, exit, scene, activator);
            })
            .catch((error) => console.error('[Portal] Failed to load target scene:', error))
            .finally(() => {
              this.pendingPortalActors.delete(activator);
              sceneManager.releasePortalScene();
            });
        }
        return true;
      }
      const target = sceneManager.scenes.get(targetSceneId)?.getObjectByName(exit.targetPortalId);
      const reverse = target?.components?.find((component: any) => component.type === 'Portal') as
        | PortalComponent
        | undefined;
      if (
        !target ||
        target === exitObject ||
        !reverse ||
        reverse.targetPortalId !== exitObject.name ||
        (reverse.targetSceneId?.trim() || targetSceneId) !== scene.id
      )
        return false;
    }
    const targetEntryId = exit.type === 'Portal' ? exit.targetPortalId : exit.targetEntryId;
    if (!sceneManager.scenes.has(targetSceneId) && !sceneManager.sceneRegistry.has(targetSceneId)) {
      return false;
    }

    if (activator) {
      traceNavigation(scene.game, 'exit_activated', {
        actorId: activator.name,
        exitId: exitObject.name,
        sourceSceneId: scene.id,
        targetSceneId,
        targetEntryId: targetEntryId?.trim() || null,
        navigationOnly: ComponentSystem.isNavigationOnlyExit(exitObject),
        actorPosition: { x: activator.x, y: activator.y },
      });
      if (ComponentSystem.isNavigationOnlyExit(exitObject)) {
        scene.game?.emitActorAction?.(activator, 'left_immediate_area');
      } else {
        scene.game?.emitActorAction?.(activator, 'traverse_exit', exitObject, {
          targetId: exitObject.name,
        });
      }
      if (ComponentSystem.getNpcComponent(activator)) {
        scene.game?.recordNpcExitTransition?.({
          npcId: activator.name,
          sourceSceneId: scene.id,
          destinationSceneId: targetSceneId,
          exitId: exitObject.name,
        });
      }
      const playerLeaving =
        activator === sceneManager.currentScene?.player && targetSceneId !== scene.id;
      if (exit.type === 'Portal' && !playerLeaving)
        playPortalSound(scene as any, exitObject, exit.exitSound);
      const destination = sceneManager.transferActorToScene(activator, targetSceneId, {
        targetEntryId: targetEntryId?.trim() || null,
        activateScene: activator === sceneManager.currentScene?.player,
      });
      if (exit.type === 'Portal' && destination) {
        const target = destination.getObjectByName(exit.targetPortalId);
        const targetPortal = target?.components?.find((item: any) => item.type === 'Portal') as
          | PortalComponent
          | undefined;
        if (target && targetPortal) playPortalSound(destination, target, targetPortal.entrySound);
      }
      return true;
    }

    sceneManager.switchTo(targetSceneId);
    return true;
  }

  static checkTriggerboxCollisions(scene: ActivationSceneContext): void {
    const actors = scene.entities.filter(
      (entity): entity is Actor => entity instanceof Actor && !entity.disabled && entity.visible
    );
    if (actors.length === 0) return;

    const exitObjects = [...scene.entities, ...scene.triggerboxes].filter(
      (obj) =>
        !obj.disabled &&
        obj.components?.some(
          (component) =>
            (component.type === 'Exit' || component.type === 'Portal') &&
            component.collider !== false
        )
    );
    if (exitObjects.length === 0) return;

    for (const actor of actors) {
      for (const exitObject of exitObjects) {
        const exit = exitObject.components?.find(
          (component) => component.type === 'Exit' || component.type === 'Portal'
        ) as ExitComponent | PortalComponent | undefined;
        if (exit && !this.isWithinExitDepth(exitObject, actor, scene, exit)) continue;
        if (!this.exitObjectIntersectsActor(exitObject, actor, scene)) continue;
        scene.activateObject(exitObject, 0, actor);
        return;
      }
    }
  }

  private static exitObjectIntersectsActor(
    exitObject: SceneObject,
    actor: Actor,
    scene: ActivationSceneContext
  ): boolean {
    const actorRect = this.getActorVisualColliderRect(actor, scene);
    if (!actorRect) {
      const point = this.getActorVisualPoint(actor, scene);
      return exitObject.containsPoint(point.x, point.y);
    }

    if (exitObject instanceof QuadObject) {
      const poly = this.getQuadVisualPolygon(exitObject, scene);
      return Geometry.rectIntersectsPolygon(actorRect, poly);
    }

    if (exitObject instanceof PolygonObject) {
      const poly = this.getPolygonVisualPolygon(exitObject, scene);
      return Geometry.rectIntersectsPolygon(actorRect, poly);
    }

    if (exitObject instanceof Entity) {
      const targetRect = this.getEntityVisualRect(exitObject, scene);
      return Geometry.rectIntersectsRect(actorRect, targetRect);
    }

    return this.getRectProbePoints(actorRect).some((point) =>
      exitObject.containsPoint(point.x, point.y)
    );
  }

  private static getActorVisualPoint(
    actor: Actor,
    scene: ActivationSceneContext
  ): { x: number; y: number } {
    const p = actor.parallax !== undefined ? actor.parallax : 1.0;
    const visualOffset = (actor as any).visualOffset || { x: 0, y: 0 };
    return toVisualPosition({ x: actor.x, y: actor.y }, scene.camera, p, visualOffset);
  }

  private static getActorVisualColliderRect(
    actor: Actor,
    scene: ActivationSceneContext
  ): { x: number; y: number; w: number; h: number } | null {
    if (actor.colliderWidth <= 0 || actor.colliderHeight <= 0) return null;

    const visual = this.getActorVisualPoint(actor, scene);
    return {
      x: visual.x - actor.colliderWidth / 2,
      y: visual.y - actor.colliderHeight,
      w: actor.colliderWidth,
      h: actor.colliderHeight,
    };
  }

  private static getQuadVisualPolygon(
    quad: QuadObject,
    _scene: ActivationSceneContext
  ): { x: number; y: number }[] {
    return quad.getVisualVertices();
  }

  private static getPolygonVisualPolygon(
    polygon: PolygonObject,
    scene: ActivationSceneContext
  ): { x: number; y: number }[] {
    const p = polygon.parallax !== undefined ? polygon.parallax : 1.0;
    return polygon.poly.map((v) => toVisualPosition(v, scene.camera, p));
  }

  private static getEntityVisualRect(
    entity: Entity,
    scene: ActivationSceneContext
  ): { x: number; y: number; w: number; h: number } {
    const p = entity.parallax !== undefined ? entity.parallax : 1.0;
    const visualOffset = (entity as any).visualOffset || { x: 0, y: 0 };
    const visual = toVisualPosition({ x: entity.x, y: entity.y }, scene.camera, p, visualOffset);
    return {
      x: visual.x - entity.width / 2,
      y: visual.y - entity.height,
      w: entity.width,
      h: entity.height,
    };
  }

  private static getRectProbePoints(rect: {
    x: number;
    y: number;
    w: number;
    h: number;
  }): { x: number; y: number }[] {
    return [
      { x: rect.x, y: rect.y },
      { x: rect.x + rect.w, y: rect.y },
      { x: rect.x + rect.w, y: rect.y + rect.h },
      { x: rect.x, y: rect.y + rect.h },
      { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 },
    ];
  }

  static getDepthTolerance(target: SceneObject): number {
    const exit = target.components?.find(
      (component) => component.type === 'Exit' || component.type === 'Portal'
    ) as ExitComponent | PortalComponent | undefined;
    const value = Number(exit?.depthTolerance);
    return Number.isFinite(value) && value >= 0 ? value : DEFAULT_DEPTH_TOLERANCE;
  }

  private static getExitDepthTolerance(exit: ExitComponent | PortalComponent): number {
    const value = Number(exit.depthTolerance);
    return Number.isFinite(value) && value >= 0 ? value : DEFAULT_DEPTH_TOLERANCE;
  }

  private static getTargetParallaxAtVisualPoint(
    target: SceneObject,
    point: { x: number; y: number }
  ): number | null {
    if (target instanceof QuadObject) {
      const polygon = target.getVisualVertices();
      if (polygon.length < 3) return null;
      const nearest = Geometry.isPointInPolygon(point, polygon)
        ? point
        : Geometry.getClosestPointOnPolygon(point, polygon);
      const centroid = polygon.reduce(
        (sum, vertex) => ({
          x: sum.x + vertex.x / polygon.length,
          y: sum.y + vertex.y / polygon.length,
        }),
        { x: 0, y: 0 }
      );
      const interior = {
        x: nearest.x + (centroid.x - nearest.x) * 0.0001,
        y: nearest.y + (centroid.y - nearest.y) * 0.0001,
      };
      return (
        target.getSurfaceMetricsAt(interior.x, interior.y, true)?.parallax ??
        target.getParallaxAt(interior.x, interior.y, true)
      );
    }
    const parallax = (target as any).parallax;
    return Number.isFinite(parallax) ? Number(parallax) : null;
  }

  private static isWithinExitDepth(
    exitObject: SceneObject,
    actor: Actor,
    scene: ActivationSceneContext,
    exit: ExitComponent | PortalComponent
  ): boolean {
    const actorParallax = Number.isFinite(actor.parallax) ? actor.parallax : 1;
    const targetParallax = this.getTargetParallaxAtVisualPoint(
      exitObject,
      this.getActorVisualPoint(actor, scene)
    );
    return (
      targetParallax === null ||
      Math.abs(actorParallax - targetParallax) <= this.getExitDepthTolerance(exit)
    );
  }

  // Called when trying to TAKE an item
  // Returns string (error message) or null (success)
  static getInteractionDistanceError(
    entity: SceneObject,
    player: Actor | null,
    options?: { ignoreDistance?: boolean; ignoreSpatialAncestors?: boolean }
  ): string | null {
    const game = (entity as any).game as IGame | undefined;
    if (!player || options?.ignoreDistance) return null;

    const scene = game?.sceneManager?.currentScene;
    const camera = scene?.camera;
    const actorCenter = camera
      ? toVisualPosition(
          { x: player.x || 0, y: (player.y || 0) - (player.height || 0) / 2 },
          camera,
          player.parallax !== undefined ? player.parallax : 1
        )
      : { x: player.x || 0, y: (player.y || 0) - (player.height || 0) / 2 };

    let distanceTarget = entity;
    const visitedInventoryOwners = new Set<Entity>();
    while (distanceTarget instanceof Entity) {
      if (visitedInventoryOwners.has(distanceTarget)) break;
      visitedInventoryOwners.add(distanceTarget);
      const owner = distanceTarget.getInventoryPositionOwner();
      if (!owner) break;
      distanceTarget = owner;
    }

    let targetX = 0;
    let targetY = 0;
    let dist: number | null = null;
    let targetParallaxPoint: { x: number; y: number } | null = null;
    const surfacePlacement = this.getSurfacePlacementReferencePoint(distanceTarget);

    if (surfacePlacement) {
      const targetPoint = camera
        ? toVisualPosition(
            surfacePlacement,
            camera,
            (distanceTarget as any).parallax !== undefined ? (distanceTarget as any).parallax : 1
          )
        : surfacePlacement;
      targetX = targetPoint.x;
      targetY = targetPoint.y;
      targetParallaxPoint = targetPoint;
    } else if (
      (Array.isArray((distanceTarget as any).poly) && (distanceTarget as any).poly.length > 0) ||
      (Array.isArray((distanceTarget as any).vertices) &&
        (distanceTarget as any).vertices.length > 0)
    ) {
      const rawPoints = (
        Array.isArray((distanceTarget as any).poly)
          ? (distanceTarget as any).poly
          : (distanceTarget as any).vertices
      ) as Array<{ x: number; y: number; p?: number }>;
      const poly =
        distanceTarget instanceof QuadObject
          ? distanceTarget.getVisualVertices()
          : rawPoints.map((vertex) => {
              const parallax = vertex.p ?? (distanceTarget as any).parallax ?? 1;
              return camera
                ? toVisualPosition({ x: vertex.x, y: vertex.y }, camera, parallax)
                : { x: vertex.x, y: vertex.y };
            });
      dist = Geometry.getPointToPolygonDistance(actorCenter, poly);
      targetX = poly.reduce((sum, point) => sum + point.x, 0) / poly.length;
      targetY = poly.reduce((sum, point) => sum + point.y, 0) / poly.length;
      targetParallaxPoint = Geometry.isPointInPolygon(actorCenter, poly)
        ? actorCenter
        : Geometry.getClosestPointOnPolygon(actorCenter, poly);
    } else {
      const e = distanceTarget as unknown as { x?: number; y?: number };
      const targetPoint = camera
        ? toVisualPosition(
            { x: e.x || 0, y: e.y || 0 },
            camera,
            (distanceTarget as any).parallax !== undefined ? (distanceTarget as any).parallax : 1
          )
        : { x: e.x || 0, y: e.y || 0 };
      targetX = targetPoint.x;
      targetY = targetPoint.y;
      targetParallaxPoint = targetPoint;
    }

    dist ??= Math.hypot(actorCenter.x - targetX, actorCenter.y - targetY);
    // A zero collider disables collision, but must not grant interaction range
    // based on an arbitrarily large visual sprite.
    const interactionWidth = player.colliderWidth === 0 ? 30 : player.width || 30;
    const allowedDist = interactionWidth * 2;
    const targetParallax = targetParallaxPoint
      ? this.getTargetParallaxAtVisualPoint(distanceTarget, targetParallaxPoint)
      : null;
    const actorParallax = Number.isFinite(player.parallax) ? player.parallax : 1;
    const tooFarInDepth =
      targetParallax !== null &&
      Math.abs(actorParallax - targetParallax) > this.getDepthTolerance(entity);

    if (dist > allowedDist || tooFarInDepth) {
      if (!tooFarInDepth && !options?.ignoreSpatialAncestors) {
        const scene = game?.sceneManager?.currentScene;
        const visited = new Set<string>([String(entity.name || '')]);
        let parentId = String((entity as any).spatial?.parentNodeId || '').trim();
        for (let depth = 0; scene && parentId && depth < 16; depth++) {
          if (visited.has(parentId)) break;
          visited.add(parentId);
          const parent = scene.getObjectByName(parentId);
          if (!parent) break;
          // A walkbox is the floor/navigation mesh, not a physical parent that
          // can put a distant item within arm's reach.
          if (parent.type === 'Walkbox') break;
          if (
            !this.getInteractionDistanceError(parent, player, {
              ignoreSpatialAncestors: true,
            })
          ) {
            return null;
          }
          parentId = String((parent as any).spatial?.parentNodeId || '').trim();
        }
      }
      const title = this.getPlayerFacingTitle(game, entity);
      if (title) {
        return (
          game?.text('engine.too_far_from_entity', { target: title }) ||
          `You are too far away from the ${title}.`
        );
      }
      return game?.text('engine.too_far_generic') || 'You are too far away.';
    }

    return null;
  }

  private static getSurfacePlacementReferencePoint(
    entity: SceneObject
  ): { x: number; y: number } | null {
    const game = (entity as any).game as IGame | undefined;
    const scene = game?.sceneManager?.currentScene;
    if (!scene) return null;

    const entityId = String(entity.name || '').trim();
    const parentId =
      typeof (entity as any).spatial?.parentNodeId === 'string'
        ? (entity as any).spatial.parentNodeId.trim()
        : '';
    if (!entityId || !parentId) return null;

    for (const candidate of scene.getAllSceneObjects?.() || []) {
      if (candidate.name !== parentId) continue;
      for (const component of this.getSurfaceComponents(candidate)) {
        if (!component.items?.some((item: any) => item?.id === entityId)) continue;
        const placedEntity = scene.getObjectByName(entityId);
        const x = Number((placedEntity as any)?.x);
        const y = Number((placedEntity as any)?.y);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          return { x, y };
        }
      }
    }
    return null;
  }

  static canTakeItem(entity: SceneObject, player: Actor | null): string | null {
    const game = (entity as any).game as IGame | undefined;
    if (!entity.components) return game?.text('parser.take_cannot') || 'You cannot take that.';

    const itemComp = entity.components.find((c: any) => c.type === 'Item') as
      | ItemComponent
      | undefined;
    // Legacy fallback: entity.isTakeable? We'll assume caller checked legacy flags if this returns 'not an item'.
    // But here we strictly check component.

    if (!itemComp) return null; // Not an item component, let caller handle legacy or fail

    const scene = game?.sceneManager?.currentScene as ActivationSceneContext | undefined | null;
    const ignoreDistanceForActiveSubscene =
      !!scene?.activeSubscene && !!scene.subsceneEntities?.has(entity);

    const distanceError = this.getInteractionDistanceError(entity, player, {
      ignoreDistance: !!itemComp.ignoreDistance || ignoreDistanceForActiveSubscene,
    });
    if (distanceError) return distanceError;

    return null; // OK
  }

  static getInventoryComponent(
    entity: SceneObject | null | undefined,
    relation?: Exclude<SpatialRelationType, 'near'> | null
  ): InventoryComponent | null {
    const components = this.getInventoryComponents(entity);
    if (!components.length) return null;
    if (!relation) {
      return components[0] || null;
    }
    return (
      components.find((component) => this.normalizeInventoryRelation(component) === relation) ||
      null
    );
  }

  static getSurfaceComponent(
    entity: SceneObject | null | undefined,
    relation?: Exclude<SpatialRelationType, 'near'> | null
  ): SurfaceComponent | null {
    const components = this.getSurfaceComponents(entity);
    if (!components.length) return null;
    if (!relation) {
      return components[0] || null;
    }
    const exact = components.find(
      (component) => this.normalizeSurfaceRelation(component) === relation
    );
    if (exact) return exact;
    if (entity?.type === 'Walkbox' && relation === 'on') {
      return components[0] || null;
    }
    return null;
  }

  static getGroupIds(entity: SceneObject | null | undefined): string[] {
    const raw = String(entity?.groupID || '').trim();
    if (!raw) return [];
    return Array.from(
      new Set(
        raw
          .split(/[,\s]+/)
          .map((value) => value.trim())
          .filter((value) => value.startsWith('#'))
      )
    );
  }

  private static handleSubtrigger(
    entity: SceneObject,
    sub: SubtriggerComponent,
    scene: ActivationSceneContext,
    depth: number,
    activator?: Actor
  ): boolean {
    const targetName = sub.target;
    if (!targetName) {
      console.warn(`[Subtrigger] No target specified for '${entity.name}'`);
      return false;
    }

    const targetObj =
      scene.triggerboxes.find((t) => t.name === targetName) ||
      scene.entities.find((e) => e.name === targetName);

    if (targetObj) {
      scene.activateObject(targetObj, depth + 1, activator);
    } else {
      console.warn(`[Subtrigger] Target '${targetName}' not found.`);
    }
    return true; // Hanlded
  }

  private static handleSubscene(
    entity: SceneObject,
    sub: SubsceneComponent,
    scene: ActivationSceneContext,
    activator?: Actor
  ): boolean {
    const targetStr = sub.targetGroupId ? sub.targetGroupId.trim() : '';
    if (!targetStr && !entity.name) return false;

    // Proximity Check (if player exists)
    const actor = activator || scene.player;
    if (actor) {
      let cx = 0,
        cy = 0;
      if (entity.type === 'Triggerbox') {
        const poly = (entity as unknown as { poly?: { x: number; y: number }[] }).poly;
        if (poly) {
          poly.forEach((p) => {
            cx += p.x;
            cy += p.y;
          });
          cx /= poly.length;
          cy /= poly.length;
        }
      } else {
        const e = entity as unknown as { x?: number; y?: number; height?: number };
        cx = e.x || 0;
        cy = (e.y || 0) - (e.height || 0) / 2;
      }

      const actorCenterY = actor.y - (actor.height || 0) / 2;
      const dist = Math.hypot(actor.x - cx, actorCenterY - cy);
      const allowedDist = (actor.width || 30) * 4.5;

      if (dist > allowedDist) {
        const game = scene.game as unknown as IGame;
        if (game && typeof game.showMessage === 'function') {
          game.showMessage(game.text('engine.too_far_generic'));
        }
        return true; // Blocked
      }
    }

    const spatialRootIds = Array.from(
      new Set(
        [targetStr, entity.name]
          .map((value) => String(value || '').trim())
          .filter((value) => !!value)
      )
    );
    const spatialTargets = this.collectSubsceneSpatialTargets(spatialRootIds, scene);
    const groupTargets = targetStr ? scene.resolveTarget(targetStr) : [];
    const activeSubsceneId = entity.name || targetStr;
    const targets = Array.from(new Set([...groupTargets, ...spatialTargets])).filter(
      (target) => !this.isDetachedFromSubsceneRoot(target, activeSubsceneId)
    );

    scene.activeSubscene = activeSubsceneId;
    scene.subsceneEntities.clear();
    targets.forEach((t) => {
      t.disabled = false;
      scene.subsceneEntities.add(t);
    });
    this.syncSubsceneSwitchStates(targets, scene);
    return true; // Handled
  }

  private static handleSwitch(
    entity: SceneObject,
    sw: SwitchComponent,
    scene: ActivationSceneContext,
    activator?: Actor
  ): boolean {
    const blocked = this.getSwitchLockError(entity, sw, scene, activator);
    if (blocked) {
      (scene.game as unknown as IGame).showMessage(blocked.message);
      return true;
    }

    const currentState = sw.state === 2 ? 2 : 1;
    const nextState = currentState === 1 ? 2 : 1;
    this.applySwitchState(entity, sw, scene, nextState);
    return true;
  }

  static getSwitchLockError(
    _entity: SceneObject,
    sw: SwitchComponent,
    scene: ActivationSceneContext,
    actor?: Actor | null
  ): { code: 'switch_locked'; message: string } | null {
    const requiredKeyId = String(sw.idKey || sw.keyId || '').trim();
    if (!requiredKeyId) return null;

    const game = scene.game as unknown as IGame;
    const activeActor = actor || scene.player || null;
    if (!game?.inventoryManager || !(activeActor instanceof Entity)) return null;
    const hasKey = game.inventoryManager
      .getInventoryEntities(activeActor, 'in')
      .some(
        (i) => i.name === requiredKeyId || (i as unknown as { id?: string }).id === requiredKeyId
      );
    if (hasKey) return null;

    const keyEntity =
      scene.entities.find(
        (i) => i.name === requiredKeyId || (i as unknown as { id?: string }).id === requiredKeyId
      ) ||
      scene.triggerboxes.find(
        (i) => i.name === requiredKeyId || (i as unknown as { id?: string }).id === requiredKeyId
      );
    const keyTitle = keyEntity ? this.getPlayerFacingTitle(game, keyEntity as SceneObject) : null;

    return {
      code: 'switch_locked',
      message: keyTitle
        ? game.text('engine.locked_needs', { item: keyTitle })
        : game.text('engine.locked_generic'),
    };
  }

  static applySwitchState(
    entity: SceneObject,
    sw: SwitchComponent,
    scene: ActivationSceneContext,
    nextState: 1 | 2,
    options?: { playSound?: boolean; updateVisualTargets?: boolean }
  ): void {
    sw.state = nextState;

    const game = scene.game as unknown as IGame;
    if (options?.playSound !== false) {
      if (nextState === 1 && sw.sound1) game?.playSound(sw.sound1);
      if (nextState === 2 && sw.sound2) game?.playSound(sw.sound2);
    }

    const targetStrShow = nextState === 1 ? sw.groupId1 : sw.groupId2;
    const targetStrHide = nextState === 1 ? sw.groupId2 : sw.groupId1;

    if (!scene.resolveTarget || options?.updateVisualTargets === false) return;

    const toShow = scene.resolveTarget(targetStrShow || '');
    const toHide = scene.resolveTarget(targetStrHide || '');
    const inventory = game?.inventoryManager;
    let inventoryChanged = false;
    const setDisabled = (target: SceneObject, disabled: boolean) => {
      if (target.disabled === disabled) return;
      target.disabled = disabled;
      if (target instanceof Entity && inventory?.isEntityInInventory(target)) {
        inventoryChanged = true;
      }
    };

    toShow.forEach((target) => {
      setDisabled(target, false);
      if (scene.activeSubscene && scene.subsceneEntities) scene.subsceneEntities.add(target);
    });

    toHide.forEach((target) => {
      if (target === entity) return;
      setDisabled(target, true);
      if (scene.activeSubscene && scene.subsceneEntities) scene.subsceneEntities.delete(target);
    });

    if (inventoryChanged) {
      inventory.reconcileInventoryPreview();
      inventory.notifyInventoryUiChange();
    }
  }
}
