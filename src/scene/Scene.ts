import { Entity } from '../entities/Entity';
import { QuadObject } from '../entities/QuadObject';
import { Box3DObject } from '../entities/Box3DObject';
import { ComponentSystem } from '../systems/ComponentSystem';
import { SceneObject } from '../entities/SceneObject';
import { Actor } from '../entities/Actor';
import type { EntityData } from '../entities/Entity';
import { Folder } from '../entities/Folder';
import { Walkbox } from '../entities/Walkbox';
import { Triggerbox } from '../entities/Triggerbox';
import { Geometry } from '../utils/Geometry';
import { SceneRenderer } from '../graphics/SceneRenderer';
import type { IGame } from '../core/IGame';
import { toVisualPosition } from '../utils/Parallax';
import {
  ThreeDParallaxSystem,
  type ThreeDParallaxComponent,
} from '../systems/ThreeDParallaxSystem';
import { getPlayerCameraOffsetY, updateSceneCamera } from './SceneCamera';
import { resolveSceneTargets, cleanupClosingSubscene } from './SceneSubscene';
import {
  handleSceneClick,
  activateSceneObject,
  getHoverCursorAtScreenPoint,
  type HoverCursor,
} from './SceneInteraction';
import { useEditorStore } from '../store/editorStore';
import type {
  SpatialIndex,
  SpatialNodeDescriptor,
  SpatialPlacement,
  SpatialRelationType,
} from './spatialTypes';
import type { AnyComponent, SubsceneComponent } from '../systems/ComponentSystem';
import type { ParserSceneTurnContext } from '../mechanics/parserTypes';
import type { SceneSoundEnv } from '../systems/SoundManager';
import { SceneLog } from './SceneLog';
import { ScriptEventSystem } from '../systems/ScriptEventSystem';

const WALKBOX_SEAM_TOLERANCE = 2;

interface PickupAnimation {
  entity: Entity;
  startY: number;
  lift: number;
  duration: number;
  elapsed: number;
  baseModelScale: number;
}

interface DropAnimation {
  entity: Entity;
  targetY: number;
  lift: number;
  duration: number;
  elapsed: number;
  baseModelScale: number;
  targetOpacity: number;
}

const PARSER_SCENE_HISTORY_LIMIT = 8;
const PARSER_SCENE_HISTORY_RESPONSE_LIMIT = 340;

export interface SceneScaling {
  enabled: boolean;
  min: number;
  max: number;
  horizon: number;
  front: number;
  correctionalScale?: number;
}

export interface DepthScaleResolution {
  scale: number;
  minimum: number;
  maximum: number;
  source: 'quad' | 'scene';
}

export type Box3DOcclusionMode = 'exact' | 'fast';

export interface SceneData {
  id: string;
  name: string;
  description?: string;
  textRedirects?: Record<string, string>;
  scripts?: { gameStart?: string; firstEnter?: string };
  components?: AnyComponent[];
  interactions?: Record<string, string>;
  interactionParams?: Record<string, string>;
  filename?: string;
  walkbox: {
    poly: { x: number; y: number }[];
    name: string;
    mode?: 'Invert' | 'Add' | 'Subtract';
  }[];
  triggerboxes: {
    poly: { x: number; y: number }[];
    name: string;
    script: string;
    components?: any[];
  }[];
  scaling: SceneScaling;
  entities: EntityData[];
  folders?: any[];
  displayOrder?: string[];
  camera?: { x: number; y: number; zoom: number };
  autoCenter?: boolean;
  cameraSpeed?: number;
  camDeadzoneX?: number;
  camDeadzoneY?: number;
  box3dPerspective?: number;
  opticalZoom?: boolean;
  autoZoom?: boolean;
  autoZoomMinHeight?: number;
  autoZoomMaxHeight?: number;
  autoZoomMin?: number;
  autoZoomMax?: number;
  autoZoomThreshold?: number;
  box3dOcclusionMode?: Box3DOcclusionMode;
  camMinX?: number;
  camMaxX?: number;
  camMinY?: number;
  camMaxY?: number;
  soundEnv?: Partial<SceneSoundEnv>;
}

export class Scene {
  game: IGame;
  renderer: SceneRenderer;

  id: string;
  name: string;
  description: string;
  filename: string;
  background: HTMLImageElement | null;
  entities: Entity[];
  components: AnyComponent[] = [];
  interactions: Record<string, string> = {};
  interactionParams: Record<string, string> = {};
  folders: Folder[] = [];
  displayOrder: string[] = [];
  loadWarnings: string[] = [];
  pickupAnimations: PickupAnimation[] = [];
  dropAnimations: DropAnimation[] = [];
  walkbox: Walkbox[];
  triggerboxes: Triggerbox[];
  scaling: SceneScaling;
  player: Actor | null;

  // Runtime Camera (used for rendering)
  camera: { x: number; y: number; zoom: number };
  collisionCamera: { x: number; y: number } | null;
  autoCenter: boolean;
  cameraSpeed: number;
  camDeadzoneX: number = 50;
  camDeadzoneY: number = 30;
  box3dPerspective: number = 1;
  opticalZoom = false;
  autoZoom = false;
  autoZoomMinHeight = 32;
  autoZoomMaxHeight = 96;
  autoZoomMin = 0.75;
  autoZoomMax = 1.5;
  autoZoomThreshold = 8;
  box3dOcclusionMode: Box3DOcclusionMode = 'exact';
  editorCameraSuspended: boolean = false;
  editorCameraAnchorPlayerPos: { x: number; y: number } | null = null;

  soundEnv: SceneSoundEnv = {
    audioMaxDistance: 10000,
    reverbMaxDist: 1750,
    reverbMinPercent: 0.2,
    zoomSensitivity: 0.7,
    pannerRefDistance: 100,
    pannerRolloffFactor: 0.7,
    panningModel: 'HRTF',
    distanceModel: 'linear',
  };

  // Camera Bounds (undefined = infinite)
  camMinX?: number;
  camMaxX?: number;
  camMinY?: number;
  camMaxY?: number;

  // Internal state for "Smart Deadzone" (Catch-up mode)
  private _centeringDirX: number = 0;
  private _centeringDirY: number = 0;

  // Default Camera (saved to scene file, restored on load/reset)
  defaultCamera: { x: number; y: number; zoom: number };
  textRedirects: Record<string, string> = {};
  scripts: SceneData['scripts'] = undefined;

  // Subscene State
  private _activeSubscene: string | null = null;
  public subsceneEntities: Set<SceneObject> = new Set();
  public revealedHiddenEntities: Set<string> = new Set();
  public revealedHiddenEntitiesByActor: Map<string, Set<string>> = new Map();
  public parserNote: string = '';
  public entityParserNotes: Record<string, string> = {};
  public parserNoteNeedsCheck: boolean = false;
  public entityParserNoteNeedsCheck: Record<string, boolean> = {};
  public sceneLog: SceneLog = new SceneLog();
  private parserRecentTurns: ParserSceneTurnContext[] = [];

  private _walkboxEntitiesCache: Entity[] | null = null;
  private _physicalExitsCache: Triggerbox[] | null = null;
  private surfaceRelationsInitialized = false;
  private actorsMoving = new Set<Actor>();

  getWalkboxEntities(): Entity[] {
    if (!this._walkboxEntitiesCache) {
      this._walkboxEntitiesCache = this.entities.filter(
        (e) => !e.disabled && e.components?.some((c) => c.type === 'WalkBox')
      );
    }
    return this._walkboxEntitiesCache;
  }

  /** Current visual polygons for authored and component WalkBoxes. */
  getActiveWalkboxes(): Array<{
    name: string;
    poly: { x: number; y: number }[];
    mode: 'Invert' | 'Add' | 'Subtract';
    disabled: boolean;
  }> {
    const active = (this.walkbox || [])
      .filter((walkbox) => !walkbox.disabled)
      .map((walkbox) => ({
        name: walkbox.name,
        poly: walkbox.poly.map((point) => ({ x: point.x, y: point.y })),
        mode: (walkbox.mode === 'Subtract' || walkbox.mode === 'Add' ? walkbox.mode : 'Invert') as
          | 'Invert'
          | 'Add'
          | 'Subtract',
        disabled: false,
      }));
    for (const entity of this.getWalkboxEntities()) {
      const component = entity.components?.find(
        (candidate: any) => candidate.type === 'WalkBox'
      ) as { mode?: 'Invert' | 'Add' | 'Subtract' } | undefined;
      if (!component || entity.disabled || !(entity instanceof QuadObject)) continue;
      active.push({
        name: entity.name,
        poly: entity.getVisualVertices(),
        mode: component.mode === 'Subtract' || component.mode === 'Add' ? component.mode : 'Invert',
        disabled: false,
      });
    }
    return active;
  }

  getPhysicalExits(): Triggerbox[] {
    if (!this._physicalExitsCache) {
      this._physicalExitsCache = this.triggerboxes.filter((tb) => {
        if (tb.disabled || !tb.poly || tb.poly.length < 3) return false;
        const exit = tb.components?.find(
          (c: any) => c.type === 'Exit' || c.type === 'Portal'
        ) as any;
        return exit && !ComponentSystem.isNavigationOnlyExit(tb as any);
      });
    }
    return this._physicalExitsCache;
  }

  get activeSubscene(): string | null {
    return this._activeSubscene;
  }

  // Unified Target Resolution (Groups & Objects)
  resolveTarget(targetStr: string): SceneObject[] {
    return resolveSceneTargets(this, targetStr);
  }

  set activeSubscene(value: string | null) {
    // If changing from a valid subscene to something else (or null), perform cleanup
    if (this._activeSubscene && this._activeSubscene !== value) {
      cleanupClosingSubscene(this, this._activeSubscene);
    }

    this._activeSubscene = value;
  }

  /**
   * Instantly centers camera on player without smoothing/deadzones,
   * respecting min/max bounds.
   */
  snapCameraToPlayer(): void {
    if (!this.player || !this.autoCenter) return;

    // Use current coordinates directly
    const pX = this.player.x;
    const pY = this.player.y;
    let targetX = pX;
    let targetY = pY - getPlayerCameraOffsetY(this.player);

    if (this.camMinX !== undefined && targetX < this.camMinX) targetX = this.camMinX;
    if (this.camMaxX !== undefined && targetX > this.camMaxX) targetX = this.camMaxX;
    if (this.camMinY !== undefined && targetY < this.camMinY) targetY = this.camMinY;
    if (this.camMaxY !== undefined && targetY > this.camMaxY) targetY = this.camMaxY;

    this.camera.x = targetX;
    this.camera.y = targetY;

    // Explicitly reset any cached centering state
    this._centeringDirX = 0;
    this._centeringDirY = 0;
  }

  suspendEditorCameraFollow(): void {
    this.editorCameraSuspended = true;
    if (this.player) {
      this.editorCameraAnchorPlayerPos = { x: this.player.x, y: this.player.y };
    } else {
      this.editorCameraAnchorPlayerPos = null;
    }
  }

  resumeEditorCameraFollow(): void {
    this.editorCameraSuspended = false;
    this.editorCameraAnchorPlayerPos = null;
  }

  private normalizeSpatialPlacement(
    value: SpatialPlacement | undefined | null
  ): SpatialPlacement | null {
    if (!value) return null;
    const parentNodeId = typeof value.parentNodeId === 'string' ? value.parentNodeId.trim() : '';
    const relation =
      value.relation === 'in' ||
      value.relation === 'on' ||
      value.relation === 'under' ||
      value.relation === 'behind'
        ? value.relation
        : parentNodeId
          ? 'in'
          : null;
    if (!parentNodeId && !relation) return null;
    return {
      parentNodeId: parentNodeId || null,
      relation,
      ...(value.surfaceSide === 'back' ? { surfaceSide: 'back' as const } : {}),
    };
  }

  getSubsceneComponents(): Array<{ triggerbox: Triggerbox; component: SubsceneComponent }> {
    const result: Array<{ triggerbox: Triggerbox; component: SubsceneComponent }> = [];
    for (const triggerbox of this.triggerboxes) {
      for (const component of triggerbox.components || []) {
        if (component?.type === 'Subscene') {
          result.push({ triggerbox, component: component as SubsceneComponent });
        }
      }
    }
    return result;
  }

  getSpatialNodeDescriptors(): SpatialNodeDescriptor[] {
    const entityNodes: SpatialNodeDescriptor[] = this.entities.map((entity) => ({
      id: entity.name,
      kind: 'entity',
      title: this.game.textAssets.getResolvedObjectField(entity, 'title')?.trim() || null,
      placement: this.normalizeSpatialPlacement((entity as any).spatial),
      sourceName: entity.name,
    }));

    const subsceneNodes: SpatialNodeDescriptor[] = this.getSubsceneComponents().map(
      ({ triggerbox, component }) => ({
        id: (triggerbox.name || component.targetGroupId || '').trim(),
        kind: 'subscene' as const,
        title: component.title?.trim() || null,
        placement: this.normalizeSpatialPlacement((triggerbox as any).spatial),
        sourceName: triggerbox.name,
      })
    );

    return [...entityNodes, ...subsceneNodes].filter((node) => !!node.id);
  }

  getSpatialIndex(): SpatialIndex {
    const nodeById = new Map<string, SpatialNodeDescriptor>();
    const childrenByParentId = new Map<string, SpatialNodeDescriptor[]>();
    const childrenByParentAndRelation = new Map<
      string,
      Map<SpatialRelationType, SpatialNodeDescriptor[]>
    >();

    for (const node of this.getSpatialNodeDescriptors()) {
      nodeById.set(node.id, node);
      const parentId = node.placement?.parentNodeId?.trim();
      const relation = node.placement?.relation || null;
      if (!parentId || !relation) continue;

      const existingChildren = childrenByParentId.get(parentId) || [];
      existingChildren.push(node);
      childrenByParentId.set(parentId, existingChildren);

      const relationMap = childrenByParentAndRelation.get(parentId) || new Map();
      const relationChildren = relationMap.get(relation) || [];
      relationChildren.push(node);
      relationMap.set(relation, relationChildren);
      childrenByParentAndRelation.set(parentId, relationMap);
    }

    return {
      nodeById,
      childrenByParentId,
      childrenByParentAndRelation,
    };
  }

  getSpatialNode(id: string): SpatialNodeDescriptor | null {
    const normalizedId = String(id || '').trim();
    if (!normalizedId) return null;
    return this.getSpatialIndex().nodeById.get(normalizedId) || null;
  }

  getDirectSpatialChildren(nodeId: string, relation?: SpatialRelationType): SceneObject[] {
    const normalizedId = String(nodeId || '').trim();
    if (!normalizedId) return [];

    const result = new Set<SceneObject>();
    const allObjects: SceneObject[] = [...this.entities, ...this.walkbox, ...this.triggerboxes];

    for (const obj of allObjects) {
      const placement = this.normalizeSpatialPlacement((obj as any).spatial);
      if (!placement?.parentNodeId || placement.parentNodeId !== normalizedId) continue;
      if (relation && placement.relation !== relation) continue;
      result.add(obj);
    }

    return Array.from(result);
  }

  getNearestSpatialQuadWithComponent(
    entity: SceneObject,
    componentType: string
  ): QuadObject | null {
    const visited = new Set<string>([entity.name]);
    let parentId = this.normalizeSpatialPlacement((entity as any).spatial)?.parentNodeId || null;

    for (let depth = 0; parentId && depth < 16; depth++) {
      if (visited.has(parentId)) return null;
      visited.add(parentId);
      const parent = this.getObjectByName(parentId);
      if (!parent) return null;
      if (
        parent.type === 'Quad' &&
        !parent.disabled &&
        parent.components?.some((component: any) => component?.type === componentType)
      ) {
        return parent as QuadObject;
      }
      parentId = this.normalizeSpatialPlacement((parent as any).spatial)?.parentNodeId || null;
    }

    return null;
  }

  getSpatialPlacementForObject(obj: SceneObject): SpatialPlacement | null {
    return this.normalizeSpatialPlacement((obj as any).spatial);
  }

  getRevealedHiddenEntities(actor?: Actor | null): Set<string> {
    if (!actor) return this.revealedHiddenEntities;
    let revealed = this.revealedHiddenEntitiesByActor.get(actor.name);
    if (!revealed) {
      revealed = new Set();
      this.revealedHiddenEntitiesByActor.set(actor.name, revealed);
    }
    return revealed;
  }

  isHiddenEntityRevealed(object: SceneObject | null | undefined, actor?: Actor | null): boolean {
    if (!object) return false;
    return this.getRevealedHiddenEntities(actor).has(object.name);
  }

  revealHiddenEntity(object: SceneObject | null | undefined, actor?: Actor | null): boolean {
    if (!object) return false;
    const revealed = this.getRevealedHiddenEntities(actor);
    if (revealed.has(object.name)) return false;
    revealed.add(object.name);
    if (actor === this.player) this.revealedHiddenEntities.add(object.name);
    return true;
  }

  forgetHiddenEntityReveal(id: string): void {
    this.revealedHiddenEntities.delete(id);
    this.revealedHiddenEntitiesByActor.forEach((revealed) => revealed.delete(id));
  }

  getParserNote(): string {
    return this.parserNote;
  }

  setParserNote(note: string): void {
    this.parserNote = note;
    this.parserNoteNeedsCheck = false;
  }

  getParserNoteNeedsCheck(): boolean {
    return !!this.parserNote && !!this.parserNoteNeedsCheck;
  }

  markParserNoteNeedsCheck(): boolean {
    if (!this.parserNote.trim()) return false;
    const changed = !this.parserNoteNeedsCheck;
    this.parserNoteNeedsCheck = true;
    return changed;
  }

  getEntityParserNote(entityId: string): string {
    return this.entityParserNotes[String(entityId || '').trim()] || '';
  }

  getEntityParserNoteNeedsCheck(entityId: string): boolean {
    const normalizedId = String(entityId || '').trim();
    return (
      !!this.entityParserNotes[normalizedId] && !!this.entityParserNoteNeedsCheck[normalizedId]
    );
  }

  setEntityParserNote(entityId: string, note: string): void {
    const normalizedId = String(entityId || '').trim();
    if (!normalizedId) return;
    if (note) {
      this.entityParserNotes[normalizedId] = note;
      delete this.entityParserNoteNeedsCheck[normalizedId];
    } else {
      delete this.entityParserNotes[normalizedId];
      delete this.entityParserNoteNeedsCheck[normalizedId];
    }
  }

  markEntityParserNoteNeedsCheck(entityId: string): boolean {
    const normalizedId = String(entityId || '').trim();
    if (!normalizedId || !this.entityParserNotes[normalizedId]?.trim()) return false;
    const changed = !this.entityParserNoteNeedsCheck[normalizedId];
    this.entityParserNoteNeedsCheck[normalizedId] = true;
    return changed;
  }

  getParserRecentTurns(): ParserSceneTurnContext[] {
    return this.parserRecentTurns.map((turn) => ({ ...turn }));
  }

  clearParserRecentTurns(): void {
    this.parserRecentTurns = [];
  }

  restoreParserRecentTurns(turns: ParserSceneTurnContext[]): void {
    this.parserRecentTurns = [];
    for (const turn of Array.isArray(turns) ? turns : []) {
      this.addParserRecentTurn(turn?.command || '', turn?.response || '');
    }
  }

  addParserRecentTurn(command: string, response: string): void {
    const normalizedCommand = this.normalizeParserTurnText(command);
    const normalizedResponse = this.truncateParserTurnResponse(
      this.normalizeParserTurnText(response)
    );
    if (!normalizedCommand || !normalizedResponse) return;

    this.parserRecentTurns = [
      ...this.parserRecentTurns,
      {
        command: normalizedCommand,
        response: normalizedResponse,
      },
    ].slice(-PARSER_SCENE_HISTORY_LIMIT);
  }

  private normalizeParserTurnText(value: string): string {
    return String(value || '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private truncateParserTurnResponse(value: string): string {
    if (value.length <= PARSER_SCENE_HISTORY_RESPONSE_LIMIT) return value;
    return value.slice(0, PARSER_SCENE_HISTORY_RESPONSE_LIMIT);
  }

  getSpatialDescendantObjects(nodeId: string): SceneObject[] {
    const normalizedId = String(nodeId || '').trim();
    if (!normalizedId) return [];
    return this.getDirectSpatialChildren(normalizedId);
  }

  constructor(game: IGame, id: string, name: string) {
    this.game = game;
    this.id = id;
    this.name = name;
    this.description = `You are in ${name}.`;
    this.filename = ''; // Default empty
    this.background = null; // Image object
    this.entities = [];
    this.folders = [];
    this.walkbox = [];
    this.triggerboxes = [];
    this.scaling = {
      enabled: true,
      min: 0.5,
      max: 1.0,
      horizon: 150, // Y coordinate for min scale
      front: 300, // Y coordinate for max scale
      correctionalScale: 1,
    };
    this.player = null;
    this.camera = { x: 0, y: 0, zoom: 1.0 };
    this.collisionCamera = null;
    this.defaultCamera = { x: 0, y: 0, zoom: 1.0 };
    this.renderer = new SceneRenderer(game);

    // Load Scene Data
    this.autoCenter = true; // Default to true
    this.cameraSpeed = 5.0; // Default speed
    this.camDeadzoneX = 50;
    this.camDeadzoneY = 30;
  }

  addEntity(entity: Entity): void {
    if (this.entities.includes(entity)) {
      // @ts-ignore
      entity.scene = this;
      if ((entity as any).isPlayer) {
        this.player = entity as Actor;
      }
      return;
    }

    const id = String(entity.name || '').trim();
    if (id) {
      const staleEntities = this.entities.filter((candidate) => candidate.name === id);
      if (staleEntities.length > 0) {
        this.entities = this.entities.filter((candidate) => candidate.name !== id);
        for (const stale of staleEntities) {
          this.forgetHiddenEntityReveal(stale.name);
          this.subsceneEntities.delete(stale);
          if (this.player === stale) {
            this.player = null;
          }
        }
      }
    }

    this.entities.push(entity);
    this._walkboxEntitiesCache = null;
    // @ts-ignore
    entity.scene = this;
    // If this entity is the player, store a reference
    if ((entity as any).isPlayer) {
      this.player = entity as Actor;
    }
  }

  addFolder(folder: Folder): void {
    this.folders.push(folder);
    // @ts-ignore
    folder.scene = this;
  }

  removeFolder(folder: Folder): void {
    const index = this.folders.indexOf(folder);
    if (index > -1) {
      this.folders.splice(index, 1);
    }
  }

  addTriggerbox(triggerbox: Triggerbox): void {
    this.triggerboxes.push(triggerbox);
    // @ts-ignore
    triggerbox.scene = this;
    this._physicalExitsCache = null;
  }

  addWalkbox(walkbox: Walkbox): void {
    this.walkbox.push(walkbox);
    // @ts-ignore
    walkbox.scene = this;
  }

  removeEntity(entity: Entity): void {
    this.game.inventoryManager?.removeEntityFromCurrentStorage?.(entity);
    for (const actor of this.entities) {
      if (
        actor instanceof Actor &&
        actor !== entity &&
        actor.spatial?.relation === 'on' &&
        actor.spatial.parentNodeId === entity.name
      ) {
        actor.spatial = {};
      }
    }
    const index = this.entities.indexOf(entity);
    if (index > -1) {
      this.entities.splice(index, 1);
      this.forgetHiddenEntityReveal(entity.name);
      if (this.subsceneEntities.has(entity)) {
        this.subsceneEntities.delete(entity);
      }
      if (this.player === entity) {
        this.player = null;
      }
      this._walkboxEntitiesCache = null;
    }
  }

  removeTriggerbox(triggerbox: Triggerbox): void {
    const index = this.triggerboxes.indexOf(triggerbox);
    if (index > -1) {
      this.triggerboxes.splice(index, 1);
      this.forgetHiddenEntityReveal(triggerbox.name);
      if (this.subsceneEntities.has(triggerbox)) {
        this.subsceneEntities.delete(triggerbox);
      }
      if (this.activeSubscene && triggerbox.name === this.activeSubscene) {
        this.activeSubscene = null;
      }
      this._physicalExitsCache = null;
    }
  }

  removeWalkbox(walkbox: Walkbox): void {
    const index = this.walkbox.indexOf(walkbox);
    if (index > -1) {
      this.walkbox.splice(index, 1);
      this.forgetHiddenEntityReveal(walkbox.name);
      if (this.subsceneEntities.has(walkbox)) {
        this.subsceneEntities.delete(walkbox);
      }
    }
  }

  getAllSceneObjects(): SceneObject[] {
    return [...this.entities, ...this.walkbox, ...this.triggerboxes];
  }

  getObjectByName(name: string): SceneObject | null {
    const normalized = String(name || '').trim();
    if (!normalized) return null;
    return (
      this.entities.find((obj) => obj.name === normalized) ||
      this.triggerboxes.find((obj) => obj.name === normalized) ||
      this.walkbox.find((obj) => obj.name === normalized) ||
      null
    );
  }

  renameObject(object: SceneObject, name: string): void {
    const previousName = String(object.name || '').trim();
    const nextName = String(name || '').trim();
    if (!nextName || previousName === nextName) return;

    const existing = this.getObjectByName(nextName);
    if (existing && existing !== object) return;

    object.name = nextName;
    const allObjects = [...this.entities, ...this.walkbox, ...this.triggerboxes, ...this.folders];
    allObjects.forEach((candidate) => {
      for (const component of candidate.components ?? []) {
        if (component.type !== 'Mirror') continue;
        const viewport = component.viewport;
        if (viewport?.kind === 'linked' && viewport.targetName === previousName) {
          viewport.targetName = nextName;
        } else if (viewport?.kind === 'manual') {
          for (const vertex of viewport.vertices ?? []) {
            if (vertex.binding?.targetName === previousName) vertex.binding.targetName = nextName;
          }
        }
        if (
          component.opticalPlane?.kind === 'linkedQuad' &&
          component.opticalPlane.targetName === previousName
        ) {
          component.opticalPlane.targetName = nextName;
        }
      }
      if (candidate === object || candidate.spatial?.parentNodeId !== previousName) return;
      candidate.spatial = {
        ...(candidate.spatial || {}),
        parentNodeId: nextName,
      };
    });

    if (object instanceof Entity || this.entities.some((candidate) => candidate === object)) {
      if (previousName in this.entityParserNotes) {
        this.entityParserNotes[nextName] = this.entityParserNotes[previousName];
        delete this.entityParserNotes[previousName];
      }
      if (previousName in this.entityParserNoteNeedsCheck) {
        this.entityParserNoteNeedsCheck[nextName] = this.entityParserNoteNeedsCheck[previousName];
        delete this.entityParserNoteNeedsCheck[previousName];
      }
    }

    if (this.revealedHiddenEntities.delete(previousName)) {
      this.revealedHiddenEntities.add(nextName);
    }
    this.revealedHiddenEntitiesByActor.forEach((revealed) => {
      if (revealed.delete(previousName)) revealed.add(nextName);
    });
    if (this._activeSubscene === previousName) this._activeSubscene = nextName;
  }

  playPickupAnimation(entity: Entity): void {
    const clone = Entity.fromJSON(this.game, entity.toJSON() as EntityData);
    clone.disabled = false;
    clone.visible = true;
    clone.interactionLocked = true;
    clone.groupID = null;
    clone.components = [];
    clone.interactions = {};
    clone.opacity = entity.opacity ?? 1.0;
    clone.subsceneItemScale = entity.subsceneItemScale || 1;
    clone.update(0);
    // @ts-ignore
    clone.scene = this;

    this.pickupAnimations.push({
      entity: clone,
      startY: clone.y,
      lift: 26,
      duration: 260,
      elapsed: 0,
      baseModelScale: clone.modelScale || 1,
    });
  }

  playDropAnimation(entity: Entity): void {
    this.dropAnimations = this.dropAnimations.filter((anim) => anim.entity !== entity);

    const targetOpacity = entity.opacity ?? 1.0;
    const baseModelScale = entity.modelScale || 1;
    const targetY = entity.y;

    entity.interactionLocked = true;
    entity.y = targetY - 26;
    entity.opacity = 0;
    entity.modelScale = baseModelScale * 1.1;
    entity.update(0);

    this.dropAnimations.push({
      entity,
      targetY,
      lift: 26,
      duration: 260,
      elapsed: 0,
      baseModelScale,
      targetOpacity,
    });
  }

  finishDropAnimation(entity: Entity): void {
    const active = this.dropAnimations.find((anim) => anim.entity === entity);
    if (!active) return;

    entity.y = active.targetY;
    entity.opacity = active.targetOpacity;
    entity.modelScale = active.baseModelScale;
    entity.interactionLocked = false;
    entity.update(0);
    this.dropAnimations = this.dropAnimations.filter((anim) => anim.entity !== entity);
  }

  findEntity(name: string, includeDisabled = false): Entity | undefined {
    const normalized = name.toUpperCase();
    return this.entities.find((e) => {
      if (e.disabled && !includeDisabled) return false;
      return (
        e.name.toUpperCase() === normalized ||
        (e.customName && e.customName.toUpperCase() === normalized)
      );
    });
  }

  setTextRedirect(field: string, targetField: string): void {
    const source = String(field || '').trim();
    const target = String(targetField || '').trim();
    if (!source || !target) return;
    this.textRedirects[source] = target;
    this.notifyTextRedirectChanged();
  }

  clearTextRedirect(field: string): void {
    const source = String(field || '').trim();
    if (!source) return;
    if (this.textRedirects[source] === undefined) return;
    delete this.textRedirects[source];
    this.notifyTextRedirectChanged();
  }

  private notifyTextRedirectChanged(): void {
    useEditorStore.getState().incrementObjectVersion();
  }

  getScaling(y: number): number {
    if (!this.scaling.enabled) return 1.0;

    // Define horizon and front line from config
    const horizonY = this.scaling.horizon;
    const frontY = this.scaling.front;

    // Clamp Y
    const clampedY = Math.max(horizonY, Math.min(y, frontY));

    // Normalize Y (0.0 at horizon, 1.0 at front)
    const t = (clampedY - horizonY) / (frontY - horizonY);

    // Lerp scale
    return this.scaling.min + t * (this.scaling.max - this.scaling.min);
  }

  getDepthScaleResolutionFor(
    entity: Entity,
    position?: { surface: QuadObject; u: number; v: number; y: number }
  ): DepthScaleResolution | null {
    if (entity.ignoreScaling) return null;

    const surfaceAnchor =
      entity.type === 'Quad'
        ? (() => {
            const vertices = (entity as QuadObject).vertices;
            return vertices.reduce(
              (sum, vertex) => ({
                x: sum.x + vertex.x / vertices.length,
                y: sum.y + vertex.y / vertices.length,
              }),
              { x: 0, y: 0 }
            );
          })()
        : { x: entity.x, y: entity.y };

    const owner = position
      ? position.surface
      : this.getNearestSpatialQuadWithComponent(entity, 'Depth scaling controller');
    const controller = owner?.components?.find(
      (component: any) => component?.type === 'Depth scaling controller'
    ) as { min?: number; max?: number } | undefined;
    const surfaceBinding = (entity as any).__surfaceParallaxBinding as
      | { quadName?: string; u?: number; v?: number }
      | undefined;
    // The controller uses authored distance even when the binding uses a corrected grid.
    if (controller && owner) {
      const local =
        position ??
        (surfaceBinding?.quadName === owner.name &&
        Number.isFinite(surfaceBinding.u) &&
        Number.isFinite(surfaceBinding.v)
          ? { u: surfaceBinding.u!, v: surfaceBinding.v! }
          : entity instanceof Actor && this.getActorSurfaceQuad(owner)
            ? this.getActorWalkboxCoordinates(entity, owner)
            : null);
      const point = local ? owner.getGridPointAt(local.u, local.v, false, false) : surfaceAnchor;
      let metrics = owner.getSurfaceMetricsAt(point.x, point.y, false, false, false);
      if (!metrics && local) {
        // A stored grid point can lie exactly on an edge the inverse excludes.
        const interior = owner.getGridPointAt(
          local.u + (0.5 - local.u) * 0.000002,
          local.v + (0.5 - local.v) * 0.000002,
          false,
          false
        );
        metrics = owner.getSurfaceMetricsAt(interior.x, interior.y, false, false, false);
      }
      if (metrics) {
        const minimum = Number.isFinite(controller.min) ? controller.min! : 0.5;
        const maximum = Number.isFinite(controller.max) ? controller.max! : 1;
        return {
          scale: minimum + metrics.v * (maximum - minimum),
          minimum,
          maximum,
          source: 'quad',
        };
      }
    }

    // Scene Depth Scaling is world-space fallback behavior. Unlike a Quad
    // controller, it must not react to camera motion or an Entity's P layer.
    const sceneScalingY =
      position?.y ??
      (entity.type === 'Quad'
        ? (entity as QuadObject).vertices.reduce((sum, vertex) => sum + vertex.y, 0) /
          (entity as QuadObject).vertices.length
        : entity.y);
    if (!this.scaling.enabled) return null;
    return {
      scale: this.getScaling(sceneScalingY),
      minimum: this.scaling.min,
      maximum: this.scaling.max,
      source: 'scene',
    };
  }

  getDepthScaleFor(
    entity: Entity,
    position?: { surface: QuadObject; u: number; v: number; y: number }
  ): number {
    return this.getDepthScaleResolutionFor(entity, position)?.scale ?? 1;
  }

  getCorrectionalScale(): number {
    const value = this.scaling?.correctionalScale;
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 1;
  }

  applyCorrectionalScaleChange(nextScale: number): void {
    const oldScale = this.getCorrectionalScale();
    const safeNext = Number.isFinite(nextScale) && nextScale > 0 ? nextScale : 1;
    const factor = oldScale > 0 ? safeNext / oldScale : safeNext;
    this.scaling.correctionalScale = safeNext;

    const objects = this.getAllSceneObjects();
    if (!Number.isFinite(factor) || Math.abs(factor - 1) < 0.000001 || objects.length === 0) {
      this.entities.forEach((entity) => entity.applySceneCorrectionalScale(this));
      return;
    }

    const centers: Array<{ x: number; y: number }> = [];
    for (const object of objects) {
      const vertices = (object as any).vertices as Array<{ x: number; y: number }> | undefined;
      if (Array.isArray(vertices) && vertices.length > 0) {
        centers.push({
          x: vertices.reduce((sum, point) => sum + point.x, 0) / vertices.length,
          y: vertices.reduce((sum, point) => sum + point.y, 0) / vertices.length,
        });
        continue;
      }

      const poly = (object as any).poly as Array<{ x: number; y: number }> | undefined;
      if (Array.isArray(poly) && poly.length > 0) {
        centers.push({
          x: poly.reduce((sum, point) => sum + point.x, 0) / poly.length,
          y: poly.reduce((sum, point) => sum + point.y, 0) / poly.length,
        });
        continue;
      }

      if ('x' in object && 'y' in object) {
        centers.push({ x: (object as any).x, y: (object as any).y });
      }
    }

    if (centers.length === 0) {
      this.entities.forEach((entity) => entity.applySceneCorrectionalScale(this));
      return;
    }

    const originX = centers.reduce((sum, point) => sum + point.x, 0) / centers.length;
    const originY = centers.reduce((sum, point) => sum + point.y, 0) / centers.length;
    const scalePoint = (point: { x: number; y: number }) => ({
      x: Math.round(originX + (point.x - originX) * factor),
      y: Math.round(originY + (point.y - originY) * factor),
    });

    for (const object of objects) {
      const vertices = (object as any).vertices as
        | Array<{ x: number; y: number; p?: number }>
        | undefined;
      if (Array.isArray(vertices) && vertices.length > 0) {
        (object as any).vertices = vertices.map((vertex) => ({
          ...vertex,
          ...scalePoint(vertex),
        }));
        const scaledVertices = (object as any).vertices as Array<{ x: number; y: number }>;
        (object as any).x =
          scaledVertices.reduce((sum, vertex) => sum + vertex.x, 0) / scaledVertices.length;
        (object as any).y =
          scaledVertices.reduce((sum, vertex) => sum + vertex.y, 0) / scaledVertices.length;
        continue;
      }

      const poly = (object as any).poly as Array<{ x: number; y: number }> | undefined;
      if (Array.isArray(poly) && poly.length > 0) {
        (object as any).poly = poly.map(scalePoint);
        continue;
      }

      if ('x' in object && 'y' in object) {
        const scaled = scalePoint({ x: (object as any).x, y: (object as any).y });
        (object as any).x = scaled.x;
        (object as any).y = scaled.y;
      }
    }

    this.entities.forEach((entity) => {
      const ref =
        typeof entity.refScale === 'number' &&
        Number.isFinite(entity.refScale) &&
        entity.refScale > 0
          ? entity.refScale
          : typeof entity.modelScale === 'number' &&
              Number.isFinite(entity.modelScale) &&
              entity.modelScale > 0
            ? entity.modelScale
            : 1;
      entity.refScale = ref * factor;
      entity.applySceneCorrectionalScale(this);
    });
  }

  getWalkabilityDiagnostics(x: number, y: number, sourceEntity?: Entity): Record<string, unknown> {
    const cam = this.collisionCamera || this.camera;
    const collider = sourceEntity
      ? { width: sourceEntity.colliderWidth, height: sourceEntity.colliderHeight }
      : null;
    let sourceRect: { x: number; y: number; w: number; h: number } | null = null;
    if (sourceEntity && sourceEntity.colliderWidth > 0 && sourceEntity.colliderHeight > 0) {
      const parallax = sourceEntity.parallax !== undefined ? sourceEntity.parallax : 1.0;
      const visualOffset = (sourceEntity as any).visualOffset || { x: 0, y: 0 };
      const visual = toVisualPosition({ x, y }, cam, parallax, visualOffset);
      sourceRect = {
        x: visual.x - sourceEntity.colliderWidth / 2,
        y: visual.y - sourceEntity.colliderHeight,
        w: sourceEntity.colliderWidth,
        h: sourceEntity.colliderHeight,
      };
    }
    const entityBlockers = sourceRect
      ? this.entities
          .filter(
            (other) =>
              other !== sourceEntity &&
              !other.disabled &&
              other.colliderWidth > 0 &&
              other.colliderHeight > 0
          )
          .flatMap((other) => {
            const parallax = other.parallax !== undefined ? other.parallax : 1.0;
            const visualOffset = (other as any).visualOffset || { x: 0, y: 0 };
            const visual = toVisualPosition(
              { x: other.x, y: other.y },
              cam,
              parallax,
              visualOffset
            );
            const rect = {
              x: visual.x - other.colliderWidth / 2,
              y: visual.y - other.colliderHeight,
              w: other.colliderWidth,
              h: other.colliderHeight,
            };
            return Geometry.rectIntersectsRect(sourceRect, rect)
              ? [
                  {
                    id: other.name,
                    rect,
                    collider: { width: other.colliderWidth, height: other.colliderHeight },
                  },
                ]
              : [];
          })
      : [];
    const walkboxes = (this.walkbox || [])
      .filter((walkbox) => !walkbox.disabled)
      .map((walkbox) => ({ id: walkbox.name, mode: walkbox.mode || 'Invert' }));
    return {
      point: { x, y },
      walkable: this.isWalkable(x, y, sourceEntity),
      source: sourceEntity?.name,
      collider,
      sourceRect,
      collisionCamera: cam ? { x: cam.x, y: cam.y } : null,
      entityBlockers,
      walkboxes,
    };
  }

  isWalkable(
    x: number,
    y: number,
    sourceEntity?: Entity,
    ignorePhysicalExits: boolean = false,
    projectedCollider?: { x: number; y: number; width: number; height: number }
  ): boolean {
    // console.log(`[Scene] isWalkable(${x}, ${y}) source=${sourceEntity?.name} Collider=${sourceEntity?.colliderWidth}x${sourceEntity?.colliderHeight}`);

    // 0. Zero Collider / Check
    // If entity has explicitly 0 size collider, it's a ghost.
    const width = projectedCollider?.width ?? sourceEntity?.colliderWidth ?? 0;
    const height = projectedCollider?.height ?? sourceEntity?.colliderHeight ?? 0;
    if (sourceEntity && width === 0 && height === 0) {
      // console.log("  -> Ghost (Zero Collider)");
      return true;
    }

    const wbEntities = this.getWalkboxEntities();
    // Quad WalkBox polygons are projected with the current render camera.
    // Using collisionCamera only for the Actor produces two different visual
    // spaces while auto-centering is smoothing, which can falsely reject a
    // player standing near a Quad edge.
    const hasQuadWalkbox = wbEntities.some(
      (entity) =>
        !entity.disabled &&
        !!entity.components?.some((component: any) => component?.type === 'WalkBox') &&
        !!(entity as any).vertices
    );
    let sourceRect = null;
    const cam = hasQuadWalkbox ? this.camera : this.collisionCamera || this.camera;
    if (sourceEntity && width > 0 && height > 0) {
      // Apply Source Parallax & Visual correction to Source Rect (Visual Collider)
      const sp = sourceEntity.parallax !== undefined ? sourceEntity.parallax : 1.0;
      const svOx = (sourceEntity as any).visualOffset ? (sourceEntity as any).visualOffset.x : 0;
      const svOy = (sourceEntity as any).visualOffset ? (sourceEntity as any).visualOffset.y : 0;
      const surfaceBinding = (sourceEntity as any).__surfaceParallaxBinding as
        | { quadName?: string; u?: number; v?: number; worldX?: number; worldY?: number }
        | undefined;
      const surfaceQuad = surfaceBinding?.quadName
        ? (this.getObjectByName(surfaceBinding.quadName) as QuadObject | null)
        : null;
      const surfacePoint =
        surfaceQuad &&
        Number.isFinite(surfaceBinding?.u) &&
        Number.isFinite(surfaceBinding?.v) &&
        Number.isFinite(surfaceBinding?.worldX) &&
        Number.isFinite(surfaceBinding?.worldY)
          ? surfaceQuad.getGridPointAt(surfaceBinding?.u ?? 0, surfaceBinding?.v ?? 0, true)
          : null;
      const sourceVisual = projectedCollider
        ? { x: projectedCollider.x + svOx, y: projectedCollider.y + svOy }
        : surfacePoint
          ? {
              x: surfacePoint.x + (x - (surfaceBinding?.worldX ?? x)) + svOx,
              y: surfacePoint.y + (y - (surfaceBinding?.worldY ?? y)) + svOy,
            }
          : toVisualPosition({ x, y }, cam, sp, { x: svOx, y: svOy });

      sourceRect = {
        x: sourceVisual.x - width / 2,
        y: sourceVisual.y - height,
        w: width,
        h: height,
      };
      // console.log(`  -> SourceRect: ${sourceRect.x},${sourceRect.y} ${sourceRect.w}x${sourceRect.h}`);

      // 1. Entity vs Entity Collision
      for (const other of this.entities) {
        if (other === sourceEntity) continue; // Skip self
        if (other.disabled) continue; // Skip disabled
        if (other.colliderWidth === 0 || other.colliderHeight === 0) continue; // Skip ghosts

        const vOx = (other as any).visualOffset ? (other as any).visualOffset.x : 0;
        const vOy = (other as any).visualOffset ? (other as any).visualOffset.y : 0;
        const p = other.parallax !== undefined ? other.parallax : 1.0;
        const otherVisual = toVisualPosition({ x: other.x, y: other.y }, cam, p, {
          x: vOx,
          y: vOy,
        });

        const otherRect = {
          x: otherVisual.x - other.colliderWidth / 2,
          y: otherVisual.y - other.colliderHeight,
          w: other.colliderWidth,
          h: other.colliderHeight,
        };

        if (Geometry.rectIntersectsRect(sourceRect, otherRect)) {
          // console.log(`  -> Collision with entity ${other.name}`);
          return false;
        }
      }
    }

    if (!ignorePhysicalExits) {
      const isPlayer = !sourceEntity || (sourceEntity as any).isPlayer === true;
      if (!isPlayer) {
        const physicalExits = this.getPhysicalExits();
        for (const tb of physicalExits) {
          if (sourceRect) {
            if (Geometry.rectIntersectsPolygon(sourceRect, tb.poly)) {
              return false;
            }
          } else {
            if (Geometry.isPointInPolygonWithEpsilon({ x, y }, tb.poly)) {
              return false;
            }
          }
        }
      }
    }

    const activeWalkboxes = this.getActiveWalkboxes();

    // If no active walkboxes, everything is walkable (unless blocked by entities or physical exits checked above)
    if (activeWalkboxes.length === 0) return true;

    if (sourceRect) {
      // --- COLLIDER MODE ---

      // 2. Subtract (Holes) - High Priority
      for (const wb of activeWalkboxes) {
        if (wb.mode === 'Subtract') {
          if (Geometry.rectIntersectsPolygon(sourceRect, wb.poly)) {
            return false; // Hit a hole
          }
        }
      }

      // 3. Positive Constraints (Add + Invert)
      // If ANY 'Invert' or 'Add' boxes exist, the default for the world becomes BLOCKED
      // unless we are inside at least one of them.
      const positives = activeWalkboxes.filter(
        (wb) => wb.mode === 'Add' || wb.mode === 'Invert' || !wb.mode
      );

      if (positives.length > 0) {
        let safe = false;

        // Check simple containment in ANY positive box
        for (const wb of positives) {
          if (Geometry.rectInsidePolygon(sourceRect, wb.poly)) {
            safe = true;
            break;
          }
        }

        if (!safe) {
          // If not in a single walkbox, check if the collider is inside the union of positive walkboxes
          if (
            Geometry.rectInsideUnionOfPolygons(
              sourceRect,
              positives.map((wb) => wb.poly)
            )
          ) {
            safe = true;
          }
        }

        if (!safe) {
          return false;
        }
      }

      return true;
    } else {
      // --- POINT MODE (Legacy/Mouse/ZeroCollider) ---

      // 1. Subtract
      for (const wb of activeWalkboxes) {
        if (wb.mode === 'Subtract') {
          if (Geometry.isPointInPolygonWithEpsilon({ x, y }, wb.poly)) {
            return false;
          }
        }
      }

      // 2. Add
      for (const wb of activeWalkboxes) {
        if (wb.mode === 'Add') {
          if (Geometry.isPointInPolygonWithEpsilon({ x, y }, wb.poly)) {
            return true;
          }
        }
      }

      // 3. Invert (Standard Even-Odd)
      let inclusionCount = 0;
      let hasInvert = false;
      for (const wb of activeWalkboxes) {
        if (!wb.mode || wb.mode === 'Invert') {
          hasInvert = true;
          if (Geometry.isPointInPolygonWithEpsilon({ x, y }, wb.poly)) {
            inclusionCount++;
          }
        }
      }

      if (hasInvert) {
        return inclusionCount % 2 !== 0; // Odd = Inside
      } else {
        return false;
      }
    }
  }

  /**
   * Finds the topmost interactive object at the given WORLD coordinates.
   * Uses the exact logic as onClick to determine what "blocks" a click.
   */
  getHitObject(worldX: number, worldY: number): SceneObject | null {
    // 1. Gather Candidates
    const candidates: SceneObject[] = [];
    this.entities.forEach((e) => {
      if (!e.disabled) candidates.push(e);
    });
    if (this.triggerboxes) {
      this.triggerboxes.forEach((t) => {
        if (!t.disabled) candidates.push(t);
      });
    }

    // 2. Sort Candidates (EXACT logic from user requirements / onClick)
    candidates.sort((a, b) => {
      const layerA = a.layer || 0;
      const layerB = b.layer || 0;
      if (layerA !== layerB) {
        return layerB - layerA; // Descending
      }

      const isEntityA = a instanceof Entity;
      const isEntityB = b instanceof Entity;

      if (isEntityA && !isEntityB) return -1;
      if (!isEntityA && isEntityB) return 1;

      return 0;
    });

    // 3. Iterate & Hit Test
    for (const obj of candidates) {
      if (obj.hitTest(worldX, worldY)) {
        // Check Interactivity
        const hasComponents = obj.components && obj.components.length > 0;

        // Unified Interactivity Check (Entity or Triggerbox)
        // Only Specific Components are considered "Interactive" (blocking clicks)
        // Items (pickups) are Passive for clicking - you walk to them.
        // WalkBox IS interactive because it must catch the click (layer blocking)
        const interactiveTypes = ['Switch', 'Subscene', 'Subtrigger', 'WalkBox'];
        let isComponentInteractive = false;

        if (hasComponents) {
          isComponentInteractive = obj.components!.some(
            (c) => c && interactiveTypes.includes(c.type)
          );
        }

        // Triggerboxes are also interactive if they have a script
        // Note: Triggerboxes with WalkBox ONLY should now NOT block (Fixed)
        const isScriptTrigger = obj instanceof Triggerbox && obj.script && obj.script.length > 0;

        const hasInteractions = ComponentSystem.hasClickInteractionKeys(obj);
        const isInteractive = isComponentInteractive || isScriptTrigger || hasInteractions;

        if (isInteractive) {
          return obj; // Found the blocking interactive object
        }

        // Debugging "Absorbed Click" false positives
        // if (hasComponents) {
        //    console.log(`[Scene] PASSTHROUGH ${obj.name} (${obj.type}). Components: ${obj.components.map(c=>c.type).join(',')}`);
        // }

        // Passive -> Continue
      }
    }
    return null;
  }

  checkHover(x: number, y: number): HoverCursor | null {
    return getHoverCursorAtScreenPoint(this, x, y);
  }

  onClick(x: number, y: number): void {
    handleSceneClick(this, x, y);
  }

  activateObject(obj: SceneObject, depth: number = 0, activator?: Actor): void {
    activateSceneObject(this, obj, depth, activator);
  }

  getActiveSubsceneItemScale(): number {
    const activeSubsceneId = String(this.activeSubscene || '').trim();
    if (!activeSubsceneId) return 1;

    const triggerbox = this.triggerboxes.find((candidate) => {
      if (candidate.name === activeSubsceneId) return true;
      return candidate.components?.some(
        (component: any) =>
          component?.type === 'Subscene' &&
          String(component.targetGroupId || '').trim() === activeSubsceneId
      );
    });
    const subsceneComponent = triggerbox?.components?.find(
      (component: any) => component?.type === 'Subscene'
    ) as { itemScale?: number } | undefined;
    const itemScale = subsceneComponent?.itemScale;
    return typeof itemScale === 'number' && Number.isFinite(itemScale) && itemScale > 0
      ? itemScale
      : 1;
  }

  private syncSubsceneItemScales(): void {
    const activeItemScale = this.getActiveSubsceneItemScale();

    for (const entity of this.entities) {
      const isItem = entity.components?.some((component: any) => component?.type === 'Item');
      const nextScale =
        !!this.activeSubscene && isItem && this.subsceneEntities.has(entity) ? activeItemScale : 1;
      if (entity.subsceneItemScale === nextScale) continue;
      entity.subsceneItemScale = nextScale;
      if (entity.disabled) {
        entity.update(0);
      }
    }
  }

  /**
   * Surface tracking has to run at fixed points in the frame, not merely when
   * an individual Quad happens to update. This keeps actor movement independent
   * from the order of entities in the scene array.
   */
  private updateSurfaceParallax(): void {
    for (const entity of this.entities) {
      if (entity.disabled || entity.type !== 'Quad') continue;
      const component = entity.components?.find((item: any) => item?.type === '3d-parallax');
      if (component) {
        ThreeDParallaxSystem.update(entity as QuadObject, component as ThreeDParallaxComponent);
      }
    }
  }

  private getActorSurfaceQuad(object: SceneObject | null | undefined): QuadObject | null {
    if (!object || object.type !== 'Quad' || object.disabled) return null;
    const walkbox = object.components.find(
      (component: any) => component?.type === 'WalkBox'
    ) as any;
    if (walkbox?.mode === 'Subtract') return null;
    return walkbox || this.hasDepthController(object) ? (object as QuadObject) : null;
  }

  private hasDepthController(object: SceneObject): boolean {
    return object.components.some((component) => component.type === 'Depth scaling controller');
  }

  private syncActorSurfaceRelations(): Actor[] {
    const changed: Actor[] = [];
    for (const actor of this.entities) {
      if (!(actor instanceof Actor) || actor.disabled) continue;

      const visual = toVisualPosition(
        { x: actor.x, y: actor.y },
        this.camera,
        actor.parallax !== undefined ? actor.parallax : 1
      );
      const placement = this.normalizeSpatialPlacement(actor.spatial);
      const current =
        placement?.relation === 'on'
          ? this.getActorSurfaceQuad(this.getObjectByName(placement.parentNodeId || ''))
          : null;
      let next =
        current &&
        Geometry.isPointInPolygonWithEpsilon(
          visual,
          current.getVisualVertices(),
          WALKBOX_SEAM_TOLERANCE
        )
          ? current
          : null;

      if (!next || !this.hasDepthController(next)) {
        let seamCandidate: QuadObject | null = null;
        let seamCoverage = 0;
        let depthSeamCoverage = 0;
        for (let index = this.entities.length - 1; index >= 0; index--) {
          const candidate = this.getActorSurfaceQuad(this.entities[index]);
          if (!candidate) continue;
          const vertices = candidate.getVisualVertices();
          const controlled = this.hasDepthController(candidate);
          if (Geometry.isPointInPolygonWithEpsilon(visual, vertices, 0.001)) {
            if (controlled) {
              next = candidate;
              break;
            }
            next ??= candidate;
          }
          if (Geometry.getPointToPolygonDistance(visual, vertices) <= WALKBOX_SEAM_TOLERANCE) {
            if (!seamCandidate || (controlled && !this.hasDepthController(seamCandidate))) {
              seamCandidate = candidate;
            }
            seamCoverage++;
            if (controlled) depthSeamCoverage++;
          }
        }
        if (
          (!next && seamCoverage >= 2) ||
          (next && !this.hasDepthController(next) && depthSeamCoverage >= 2)
        ) {
          next = seamCandidate;
        }
      }

      if (next) {
        if (placement?.parentNodeId === next.name && placement.relation === 'on') continue;
        actor.spatial = { parentNodeId: next.name, relation: 'on' };
        changed.push(actor);
      } else if (current) {
        actor.spatial = {};
        changed.push(actor);
      }
    }
    return changed;
  }

  private getActorWalkboxCoordinates(
    actor: Actor,
    surface: QuadObject
  ): { u: number; v: number } | null {
    const visual = toVisualPosition(actor, this.camera, actor.parallax);
    const metrics = surface.getSurfaceMetricsAt(visual.x, visual.y, true);
    if (metrics) return metrics;

    const vertices = surface.getVisualVertices();
    let nearest: { x: number; y: number } | null = null;
    let distance = WALKBOX_SEAM_TOLERANCE;
    for (let index = 0; index < vertices.length; index++) {
      const point = Geometry.getClosestPointOnSegment(
        visual,
        vertices[index],
        vertices[(index + 1) % vertices.length]
      );
      const separation = Math.hypot(point.x - visual.x, point.y - visual.y);
      if (separation <= distance) {
        nearest = point;
        distance = separation;
      }
    }
    if (!nearest) return null;

    // Sample just inside the retained surface without changing the Actor's position.
    const center = surface.getGridPointAt(0.5, 0.5, true);
    return surface.getSurfaceMetricsAt(
      nearest.x + (center.x - nearest.x) * 0.0001,
      nearest.y + (center.y - nearest.y) * 0.0001,
      true
    );
  }

  update(deltaTime: number): void {
    (this.entities as any[])
      .filter((entity) => entity instanceof Box3DObject)
      .forEach((box: Box3DObject) => box.syncFaces(this));
    // Run Component System Logic (Shadows, Parallax, etc.)
    ComponentSystem.update(this, deltaTime);
    ComponentSystem.checkTriggerboxCollisions(this);
    this.syncSubsceneItemScales();

    const cameraState = updateSceneCamera(this, deltaTime, {
      centeringDirX: this._centeringDirX,
      centeringDirY: this._centeringDirY,
    });
    this._centeringDirX = cameraState.centeringDirX;
    this._centeringDirY = cameraState.centeringDirY;
    (this.entities as any[])
      .filter((entity) => entity instanceof Box3DObject)
      .forEach((box: Box3DObject) => box.syncFaces(this));
    if (!this.surfaceRelationsInitialized) {
      this.syncActorSurfaceRelations();
      this.surfaceRelationsInitialized = true;
    }
    this.updateSurfaceParallax();

    const actorsMovingThisUpdate = new Set<Actor>();
    this.entities.forEach((entity) => {
      if (entity.disabled) return;
      if (entity instanceof Box3DObject) return;
      if (entity instanceof Actor) {
        const previousPosition = { x: entity.x, y: entity.y };
        entity.update(deltaTime, (x: number, y: number) => this.isWalkable(x, y, entity));
        if (entity.x !== previousPosition.x || entity.y !== previousPosition.y) {
          actorsMovingThisUpdate.add(entity);
          if (!this.actorsMoving.has(entity)) {
            ScriptEventSystem.dispatchOnActorMove(this.game, this, entity, previousPosition, {
              x: entity.x,
              y: entity.y,
            });
          }
        }
      } else {
        entity.update(deltaTime);
      }
    });
    this.actorsMoving = actorsMovingThisUpdate;
    const changedSurfaces = this.syncActorSurfaceRelations();
    this.updateSurfaceParallax();
    for (const actor of changedSurfaces) actor.refreshDepthScale();

    if (this.pickupAnimations.length > 0) {
      const nextAnimations: PickupAnimation[] = [];
      for (const anim of this.pickupAnimations) {
        anim.elapsed += deltaTime;
        const progress = Math.min(anim.elapsed / anim.duration, 1);
        const eased = 1 - Math.pow(1 - progress, 2);
        anim.entity.y = anim.startY - anim.lift * eased;
        anim.entity.opacity = Math.max(0, 1 - progress);
        anim.entity.modelScale = anim.baseModelScale * (1 + 0.1 * eased);
        anim.entity.update(deltaTime);
        if (progress < 1) {
          nextAnimations.push(anim);
        }
      }
      this.pickupAnimations = nextAnimations;
    }

    if (this.dropAnimations.length > 0) {
      const nextAnimations: DropAnimation[] = [];
      for (const anim of this.dropAnimations) {
        if (!this.entities.includes(anim.entity)) continue;

        anim.elapsed += deltaTime;
        const progress = Math.min(anim.elapsed / anim.duration, 1);
        const eased = 1 - Math.pow(1 - progress, 2);

        anim.entity.y = anim.targetY - anim.lift * (1 - eased);
        anim.entity.opacity = Math.min(anim.targetOpacity, anim.targetOpacity * progress);
        anim.entity.modelScale = anim.baseModelScale * (1 + 0.1 * (1 - eased));
        anim.entity.update(0);

        if (progress < 1) {
          nextAnimations.push(anim);
        } else {
          anim.entity.y = anim.targetY;
          anim.entity.opacity = anim.targetOpacity;
          anim.entity.modelScale = anim.baseModelScale;
          anim.entity.interactionLocked = false;
          anim.entity.update(0);
        }
      }
      this.dropAnimations = nextAnimations;
    }
  }

  forgetActorMovement(actor: Actor): void {
    this.actorsMoving.delete(actor);
  }

  /**
   * Advance NPC actors in a cached scene that is not currently rendered.
   * Scene-level systems, camera, player input, and visual-only animations stay
   * paused; autonomous NPC movement still needs Actor.update to resolve PM
   * MOVE_TO steps and emit their completion callbacks.
   */
  updateAutonomousNpcs(deltaTime: number): void {
    this.entities.forEach((entity) => {
      if (entity.disabled || !(entity instanceof Actor) || entity.isPlayer) return;
      if (!ComponentSystem.getNpcComponent(entity)?.enabled) return;
      entity.update(deltaTime, (x: number, y: number) => this.isWalkable(x, y, entity));
    });
  }

  hasAutonomousNpcs(): boolean {
    return this.entities.some(
      (entity) =>
        !entity.disabled &&
        entity instanceof Actor &&
        !entity.isPlayer &&
        ComponentSystem.getNpcComponent(entity)?.enabled
    );
  }

  // -----------------------------------------------------
  // RENDER LOOP
  // -----------------------------------------------------
  // -----------------------------------------------------

  render(ctx: CanvasRenderingContext2D): void {
    this.renderer.render(ctx, this);
  }

  toJSON(): SceneData {
    // We include Player in the entities list so state is saved (pos, etc)
    // Loader must handle 'Player' type specially to assign to scene.player
    const box3dNames = new Set(
      this.entities.filter((entity) => entity instanceof Box3DObject).map((box) => box.name)
    );
    const savedEntities = this.entities.map((entity) => {
      const data = entity.toJSON();
      const surfaceAnchor = ThreeDParallaxSystem.getSavedPropAnchor(this, entity);
      if (surfaceAnchor) data.surfaceAnchor = surfaceAnchor;
      if (
        entity instanceof QuadObject &&
        box3dNames.has(entity.spatial?.parentNodeId || '') &&
        Number.isInteger(entity.box3dFaceIndex) &&
        entity.box3dFaceIndex! >= 0 &&
        entity.box3dFaceIndex! < 6
      ) {
        // Box3D face geometry is projected from its parent and the load-time camera.
        delete data.x;
        delete data.y;
        delete data.vertices;
      }
      return data;
    });
    const savedFolders = this.folders.map((f) => f.toJSON());

    return {
      id: this.id,
      name: this.name,
      description: this.description,
      textRedirects: this.textRedirects,
      scripts: this.scripts,
      components: this.components.length ? JSON.parse(JSON.stringify(this.components)) : undefined,
      interactions: Object.keys(this.interactions).length ? { ...this.interactions } : undefined,
      interactionParams: Object.keys(this.interactionParams).length
        ? { ...this.interactionParams }
        : undefined,
      filename: this.filename,
      walkbox: this.walkbox.map((wb) => wb.toJSON()),
      triggerboxes: this.triggerboxes.map((tb) => tb.toJSON()),
      scaling: this.scaling,
      entities: savedEntities,
      folders: savedFolders,
      displayOrder: this.displayOrder.length > 0 ? [...this.displayOrder] : undefined,
      camera: this.defaultCamera, // Save the DEFAULT settings, not the current runtime state
      autoCenter: this.autoCenter,
      cameraSpeed: this.cameraSpeed,
      camDeadzoneX: this.camDeadzoneX,
      camDeadzoneY: this.camDeadzoneY,
      box3dPerspective: this.box3dPerspective,
      ...(this.opticalZoom ? { opticalZoom: true } : {}),
      autoZoom: this.autoZoom,
      autoZoomMinHeight: this.autoZoomMinHeight,
      autoZoomMaxHeight: this.autoZoomMaxHeight,
      autoZoomMin: this.autoZoomMin,
      autoZoomMax: this.autoZoomMax,
      autoZoomThreshold: this.autoZoomThreshold,
      box3dOcclusionMode: this.box3dOcclusionMode,
      camMinX: this.camMinX,
      camMaxX: this.camMaxX,
      camMinY: this.camMinY,
      camMaxY: this.camMaxY,
      soundEnv: this.soundEnv,
    };
  }
}
