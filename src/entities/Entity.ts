import { Animator } from '../core/Animator';
import type { IGame } from '../core/IGame';
import { SceneObject } from './SceneObject';
import { Theme } from '../utils/Theme';
import type { SpatialPlacement } from '../scene/spatialTypes';
import { createCanvasFilter } from '../graphics/CanvasVisuals';

export type EntityDepthSortMode = 'manual' | 'parallax' | 'y';

/** Static scene props serialize as Entity; Static remains accepted for legacy data. */
export function isStaticEntityType(type: string): boolean {
  return type === 'Static' || type === 'Entity';
}

export interface EntityData {
  type: string;
  name: string;
  groupID?: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  baseWidth?: number; // Added
  baseHeight?: number; // Added
  colliderWidth?: number; // Added: Collision Box Width
  colliderHeight?: number; // Added: Collision Box Height
  spriteName: string | null;
  color: string;
  filled?: boolean;
  scale: number;
  refScale?: number;
  modelScale?: number; // User defined scale
  layer: number;
  parallax?: number;
  surfaceAnchor?: { parentNodeId: string; u: number; v: number };
  depthSortMode?: EntityDepthSortMode;
  ignoreScaling?: boolean;
  isPlayer?: boolean;
  speed?: number;
  direction?: string;
  state?: string;
  animationSpeed?: number;
  locked?: boolean;
  disabled?: boolean;
  customName?: string; // Display Name for Parser/UI
  components?: any[];
  interactions?: Record<string, string>;
  visible?: boolean;
  opacity?: number; // Added
  blendMode?: string; // Added
  blur?: number; // Added
  brightness?: number; // Added
  saturation?: number; // Added
  contrast?: number; // Added
  hueShift?: number; // Added
  flipX?: boolean;
  flipY?: boolean;
  spatial?: SpatialPlacement;
}

export class Entity extends SceneObject {
  private _x: number = 0;
  private inventoryPositionOwner: Entity | null = null;
  private _baseColliderWidth: number = 0;
  private _baseColliderHeight: number = 0;

  get x(): number {
    if (this.inventoryPositionOwner) return this.inventoryPositionOwner.x;
    return this._x;
  }
  set x(val: number) {
    if (this._x === val) return;
    this._x = val;
    if (this.game.editor && this.game.editor.enabled) {
      this.game.editor.selectionManager?.notifyObjectChanged?.(this);
    }
  }

  private _y: number = 0;
  get y(): number {
    if (this.inventoryPositionOwner) return this.inventoryPositionOwner.y;
    return this._y;
  }
  set y(val: number) {
    if (this._y === val) return;
    this._y = val;
    if (this.game.editor && this.game.editor.enabled) {
      this.game.editor.selectionManager?.notifyObjectChanged?.(this);
    }
  }

  // Smart Properties: Width/Height are derived from Base * Scale
  get width(): number {
    return this.baseWidth * this.scale;
  }
  set width(value: number) {
    if (this.isLoading) return;
    const s = this.scale !== 0 ? this.scale : 1;
    this.baseWidth = value / s;
  }

  get height(): number {
    return this.baseHeight * this.scale;
  }
  set height(value: number) {
    if (this.isLoading) return;
    const s = this.scale !== 0 ? this.scale : 1;
    this.baseHeight = value / s;
  }

  protected getBoundSurfaceZoomScale(): number {
    if (!this.scene?.camera || this.scene.camera.zoom === 1) return 1;
    const binding = (this as any).__surfaceParallaxBinding as
      | { quadName: string; v: number }
      | undefined;
    if (!binding) return 1;
    const surface = this.scene.getNearestSpatialQuadWithComponent(this, '3d-parallax');
    return surface?.name === binding.quadName ? surface.getSurfaceZoomScale(binding.v) : 1;
  }

  getRenderedHeight(): number {
    return this.height * this.getBoundSurfaceZoomScale();
  }

  getRenderedSize(): { width: number; height: number } {
    const zoomScale = this.getBoundSurfaceZoomScale();
    return { width: this.width * zoomScale, height: this.height * zoomScale };
  }

  getDynamicCanvasSource(): HTMLCanvasElement | OffscreenCanvas | null {
    const source = this.dynamicCanvasSource;
    return source &&
      Number.isFinite(source.width) &&
      source.width > 0 &&
      Number.isFinite(source.height) &&
      source.height > 0
      ? source
      : null;
  }

  get colliderWidth(): number {
    return this._baseColliderWidth * this.scale * this.getBoundSurfaceZoomScale();
  }
  set colliderWidth(value: number) {
    if (this.isLoading) return;
    const s = this.scale * this.getBoundSurfaceZoomScale() || 1;
    this._baseColliderWidth = value / s;
  }

  get colliderHeight(): number {
    return this._baseColliderHeight * this.scale * this.getBoundSurfaceZoomScale();
  }

  protected getColliderDimensionsAtScale(scale: number): { width: number; height: number } {
    return { width: this._baseColliderWidth * scale, height: this._baseColliderHeight * scale };
  }
  set colliderHeight(value: number) {
    if (this.isLoading) return;
    const s = this.scale * this.getBoundSurfaceZoomScale() || 1;
    this._baseColliderHeight = value / s;
  }

  // name: string; // Inherited from SceneObject
  description: string;
  interactions: Record<string, string>; // Maps VERB -> ScriptID
  isTakeable: boolean;
  color: string;
  filled: boolean = true;
  visible: boolean;
  spriteName: string | null;
  image: HTMLImageElement | null;
  dynamicCanvasSource: HTMLCanvasElement | OffscreenCanvas | null = null;
  scale: number;
  refScale: number;
  modelScale: number;
  depthSortMode: EntityDepthSortMode;
  // layer: number; // Inherited
  baseWidth: number;
  baseHeight: number;
  animator: Animator | null;
  flipX: boolean;
  flipY: boolean;

  /**
   * Override parallax to notify editor on change.
   */
  override get parallax(): number {
    return this._parallax;
  }
  override set parallax(val: number) {
    if (this._parallax === val) return;
    this._parallax = val;
    if (this.game.editor && this.game.editor.enabled) {
      this.game.editor.selectionManager.notifyObjectChanged(this);
    }
  }
  ignoreScaling: boolean;
  subsceneItemScale: number;
  // locked: boolean; // Inherited from SceneObject
  // readonly type: string = 'Static'; // Inherited

  private loadingRefCount: number = 0;

  get isLoading(): boolean {
    return this.loadingRefCount > 0;
  }

  startLoading() {
    this.loadingRefCount++;
  }

  // Visual Properties
  opacity: number = 1.0;
  blendMode: GlobalCompositeOperation = 'source-over';
  blur: number = 0;
  brightness: number = 1.0;
  saturation: number = 1.0;
  contrast: number = 1.0;
  hueShift: number = 0;

  endLoading() {
    if (this.loadingRefCount > 0) this.loadingRefCount--;
  }

  // Layer needs accessors too since it's common
  // Note: Layer is on SceneObject base, but usually safe to override or we should update SceneObject?
  // SceneObject defines: layer: number;
  // To override as accessor, we need to change SceneObject OR just use defineProperty in constructor?
  // Actually typescript allows override if compatible.
  // But to keep it simple, let's start with x, y, parallax.
  // If we need layer reactive, we should move it to SceneObject accessor or override here.
  // Let's stick to x,y,parallax,width,height for now.

  animationSpeed: number; // Added
  game: IGame;

  getInventoryPositionOwner(): Entity | null {
    return this.inventoryPositionOwner;
  }

  setInventoryPositionOwner(owner: Entity | null): void {
    if (owner === this) owner = null;
    let current = owner;
    while (current) {
      if (current === this) {
        owner = null;
        break;
      }
      current = current.getInventoryPositionOwner();
    }

    if (this.inventoryPositionOwner === owner) return;
    this.inventoryPositionOwner = owner;
    if (this.game.editor && this.game.editor.enabled) {
      this.game.editor.selectionManager.notifyObjectChanged(this);
    }
  }

  /**
   * List of properties to be serialized to/from JSON.
   * Extends SceneObject.SERIALIZABLE_PROPS.
   */
  static override SERIALIZABLE_PROPS: string[] = [
    ...SceneObject.SERIALIZABLE_PROPS,
    'x',
    'y',
    'width',
    'height',
    'baseWidth',
    'baseHeight',
    'spriteName',
    'color',
    'filled',
    'scale',
    'refScale',
    'modelScale',
    'parallax',
    'depthSortMode',
    'ignoreScaling',
    'animationSpeed',
    'opacity',
    'blendMode',
    'blur',
    'brightness',
    'saturation',
    'contrast',
    'hueShift',
    'flipX',
    'flipY',
  ];

  constructor(
    game: IGame,
    x: number,
    y: number,
    width: number = 30,
    height: number = 30,
    name: string = 'Entity'
  ) {
    super(name, 'Static');
    this.game = game;
    this.x = x;
    this.y = y;

    // Initialize defaults BEFORE setting width/height (which now rely on scale)
    this.scale = 1.0;
    this.refScale = 1.0;
    this.baseWidth = width;
    this.baseHeight = height;

    // this.width = width; // No longer needed directly if base set above, but setter works too
    // this.name = name; // Super handles it

    this.description = 'You see nothing special.';
    this.interactions = {};
    this.isTakeable = false;

    this.color = '#AAAAAA'; // Default Neutral Gray
    this.visible = true;
    this.spriteName = null;
    this.image = null;
    this.modelScale = 1.0;
    this.opacity = 1.0;
    // this.layer = 0; // Inherited
    this._parallax = 1.0; // 1.0 = normal move, 0.5 = half speed (far), 0.0 = fixed
    this.depthSortMode = 'y';
    this.ignoreScaling = false;
    this.subsceneItemScale = 1.0;
    this.animationSpeed = 150; // Default 150ms
    // this.locked = false; // Inherited

    // this.baseWidth = this.width; // Handled above
    // this.baseHeight = this.height; // Handled above
    this._baseColliderWidth = 0;
    this._baseColliderHeight = 0;
    this.animator = null;
    this.flipX = false;
    this.flipY = false;
    this.scene = null;
    this.loadingRefCount = 0;
  }

  applySceneCorrectionalScale(_scene: any = this.scene): void {
    const ref =
      typeof this.refScale === 'number' && Number.isFinite(this.refScale) && this.refScale > 0
        ? this.refScale
        : typeof this.modelScale === 'number' &&
            Number.isFinite(this.modelScale) &&
            this.modelScale > 0
          ? this.modelScale
          : 1;
    this.refScale = ref;
    this.modelScale = ref;
    this.update(0);
  }

  protected onSpriteReady?(): void;

  setSprite(filename: string, keepSize: boolean = false): void {
    // Auto-detect loading state if not explicitly set
    if (this.isLoading) keepSize = true;

    // Delegate to AssetLoader
    // Note: AssetLoader handles extension and path resolution

    // Update spriteName immediately so other systems (SceneManager) know what we are loading
    this.spriteName = filename;

    // Capture current dimensions target if we need to preserve them

    // Capture current dimensions target if we need to preserve them

    this.game.assets
      .loadSprite(filename, this.type === 'Quad')
      .then((data) => {
        const { json, image } = data;

        // Check if the request is still valid (Basic race check - though AssetLoader handles some concurrency,
        // we still need to check if *this* entity changed its mind)
        // However, since we don't store "pendingSpriteName", we assume latest is winner?
        // Or we should update spriteName immediately?
        // The original code set this.spriteName = filename at start.
        this.spriteName = filename; // Ensure consistency

        // 1. Dimensions
        const newBaseWidth = json.width;
        const newBaseHeight = json.height;

        // 2. Animator
        const newAnimator = new Animator(this);
        newAnimator.frameDuration = this.animationSpeed;

        const frames = [];
        for (let i = 0; i < (json.frames || 1); i++) {
          frames.push({
            x: json.x,
            y: json.y + i * json.height,
            w: json.width,
            h: json.height,
          });
        }
        newAnimator.addAnimation('default', frames, true);
        newAnimator.play('default');

        // 3. Apply
        // console.log(`[Entity] Applying sprite: ${filename} | keepSize: ${keepSize}`);

        if (keepSize) {
          // Preserve existing visual dimensions
        } else {
          this.baseWidth = newBaseWidth;
          this.baseHeight = newBaseHeight;
          // Force immediate update - No longer needed, getters handle it
          // this.width = this.baseWidth * this.scale;
          // this.height = this.baseHeight * this.scale;
        }

        this.image = image;
        this.animator = newAnimator;
        this.onSpriteReady?.();
      })
      .catch((err) => {
        console.error(`[Entity] Sprite load error for ${filename}:`, err);
      });
  }

  refreshDepthScale(): void {
    // Dynamic Depth Scaling
    let depthFactor = 1.0;

    const scene =
      this.scene ||
      (this.game && this.game.sceneManager ? this.game.sceneManager.currentScene : null);
    if (scene) depthFactor = scene.getDepthScaleFor(this);

    // Final Scale = User Model Scale * Depth Factor
    this.scale = this.modelScale * this.subsceneItemScale * depthFactor;
  }

  update(deltaTime: number): void {
    this.refreshDepthScale();
    if (this.animator) {
      this.animator.update(deltaTime);
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    visualMods?: Partial<
      Pick<Entity, 'opacity' | 'blur' | 'brightness' | 'saturation' | 'contrast' | 'hueShift'>
    >,
    options?: {
      skipViewportCulling?: boolean;
      skipEditor?: boolean;
      blendMode?: GlobalCompositeOperation;
    }
  ): void {
    if (!this.visible) return;

    const { width, height } = this.getRenderedSize();
    const canvasSource = this.getDynamicCanvasSource();

    // Save Context State
    ctx.save();

    // Apply Visual Properties
    const opacity = visualMods?.opacity ?? this.runtimeOpacity ?? this.opacity;
    const blur = visualMods?.blur ?? this.blur;
    const brightness = visualMods?.brightness ?? this.brightness;
    const saturation = visualMods?.saturation ?? this.saturation;
    const contrast = visualMods?.contrast ?? this.contrast;
    const hueShift = visualMods?.hueShift ?? this.hueShift;
    if (opacity < 1.0) ctx.globalAlpha = opacity;
    const blendMode = options?.blendMode ?? this.blendMode;
    if (options?.blendMode !== undefined || blendMode !== 'source-over')
      ctx.globalCompositeOperation = blendMode;

    const filterStr = createCanvasFilter(blur, brightness, saturation, contrast, hueShift);
    if (filterStr) ctx.filter = filterStr;

    // Viewport Culling
    if (!options?.skipViewportCulling && this.scene && this.scene.camera && ctx.canvas) {
      const cam = this.scene.camera;
      const zoom = cam.zoom;
      // Parallax P
      const p = this.parallax !== undefined ? this.parallax : 1.0;

      // Viewport in World Space for this Parallax Layer
      // Center is (CamX * P, CamY * P)
      // Dimensions are Canvas / Zoom
      const vHW = ctx.canvas.width / 2 / zoom;
      const vHH = ctx.canvas.height / 2 / zoom;

      const cX = cam.x * p;
      const cY = cam.y * p;

      const vL = cX - vHW;
      const vR = cX + vHW;
      const vT = cY - vHH;
      const vB = cY + vHH;

      // Entity Bounds
      // Drawn at x - w/2, y - h
      const halfW = width / 2;
      const eL = this.x - halfW;
      const eR = this.x + halfW;
      const eT = this.y - height;
      const eB = this.y;

      // Safety Padding (Shadows, Particles, etc)
      const pad = 100;

      // Check Disjoint
      if (eR + pad < vL || eL - pad > vR || eB + pad < vT || eT - pad > vB) {
        ctx.restore();
        return;
      }
    }

    if (canvasSource) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(this.x - width / 2, this.y - height, width, height);
      ctx.clip();
      ctx.translate(this.x, this.y - height / 2);
      ctx.scale(this.flipX ? -1 : 1, this.flipY ? -1 : 1);
      ctx.drawImage(canvasSource, -width / 2, -height / 2, width, height);
      ctx.restore();
    } else if (this.animator && this.animator.getCurrentFrame()) {
      const frame = this.animator.getCurrentFrame();
      if (frame && this.image && this.image.complete) {
        ctx.save();
        ctx.translate(this.x, this.y - height / 2);
        ctx.scale(this.flipX ? -1 : 1, this.flipY ? -1 : 1);
        ctx.drawImage(
          this.image,
          frame.x,
          frame.y,
          frame.w,
          frame.h,
          -width / 2,
          -height / 2,
          width,
          height
        );
        ctx.restore();
      } else if (this.filled) {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x - width / 2, this.y - height, width, height);
      }
    } else if (this.image && this.image.complete && this.image.naturalWidth !== 0) {
      ctx.save();
      ctx.translate(this.x, this.y - height / 2);
      ctx.scale(this.flipX ? -1 : 1, this.flipY ? -1 : 1);
      ctx.drawImage(this.image, -width / 2, -height / 2, width, height);
      ctx.restore();
    } else if (this.filled) {
      ctx.fillStyle = this.color;
      ctx.fillRect(this.x - width / 2, this.y - height, width, height);
    }

    // Restore Context State (resets alpha, blend, filter)
    ctx.restore();

    if (!options?.skipEditor && this.game.editor?.enabled) {
      const colliderWidth = this.colliderWidth;
      const colliderHeight = this.colliderHeight;
      const transform = ctx.getTransform?.();
      const zoom = transform
        ? Math.max(Math.hypot(transform.a, transform.b), Math.hypot(transform.c, transform.d))
        : (this.scene?.camera.zoom ?? 1);
      const pixel = 1 / (zoom || 1);
      ctx.save();
      if (
        !canvasSource &&
        !this.animator?.getCurrentFrame() &&
        !(this.image?.complete && this.image.naturalWidth)
      ) {
        ctx.fillStyle = Theme.mainColor;
        ctx.fillRect(this.x - 2 * pixel, this.y - 2 * pixel, 4 * pixel, 4 * pixel);
      }
      if (colliderWidth > 0 && colliderHeight > 0) {
        ctx.strokeStyle = Theme.mainColor;
        ctx.lineWidth = Math.min(pixel, colliderWidth / 4, colliderHeight / 4);
        ctx.strokeRect(
          this.x - colliderWidth / 2,
          this.y - colliderHeight,
          colliderWidth,
          colliderHeight
        );
      }
      ctx.restore();
    }
  }

  toJSON(): any {
    const data = super.toJSON();
    data.type = 'Entity'; // SceneManager expects 'Entity' or 'Actor' etc.
    data.colliderWidth = this._baseColliderWidth;
    data.colliderHeight = this._baseColliderHeight;
    return data;
  }

  load(data: any): void {
    this.startLoading();
    try {
      this.filled = data.filled !== false;
      const hasAuthoredRefScale =
        typeof data.refScale === 'number' && Number.isFinite(data.refScale) && data.refScale > 0;
      // Special handling for missing baseWidth/baseHeight in old JSONs
      if (data.baseWidth === undefined && data.width !== undefined) {
        const scale = data.scale || 1.0;
        this.baseWidth = scale > 0 ? data.width / scale : data.width;
      }
      if (data.baseHeight === undefined && data.height !== undefined) {
        const scale = data.scale || 1.0;
        this.baseHeight = scale > 0 ? data.height / scale : data.height;
      }

      super.load(data);

      if (data.colliderWidth !== undefined) {
        this._baseColliderWidth = data.colliderWidth;
      }
      if (data.colliderHeight !== undefined) {
        this._baseColliderHeight = data.colliderHeight;
      }

      if (!hasAuthoredRefScale) {
        const fallback =
          typeof data.modelScale === 'number' &&
          Number.isFinite(data.modelScale) &&
          data.modelScale > 0
            ? data.modelScale
            : typeof data.scale === 'number' && Number.isFinite(data.scale) && data.scale > 0
              ? data.scale
              : 1;
        this.refScale = fallback;
      }
      if (
        typeof this.modelScale !== 'number' ||
        !Number.isFinite(this.modelScale) ||
        this.modelScale <= 0
      ) {
        this.modelScale = this.refScale;
      }

      if (data.spriteName) {
        this.setSprite(data.spriteName, true);
      }
    } finally {
      this.endLoading();
    }
  }

  static fromJSON(game: IGame, data: EntityData): Entity {
    // Factory pattern should be used here or by caller, but for backward compatibility:
    // Use the instance load method.
    const entity = new Entity(game, data.x, data.y, data.width, data.height, data.name);
    entity.load(data);
    return entity;
  }

  // Shared Canvas for Hit Testing (Lazy Initialized)
  private static _hitTestCanvas: HTMLCanvasElement | null = null;
  private static _hitTestCtx: CanvasRenderingContext2D | null = null;

  hitTest(x: number, y: number): boolean {
    if ((this.runtimeOpacity ?? this.opacity) <= 0) return false;
    return this.hitTestInternal(x, y, false);
  }

  override containsPoint(x: number, y: number): boolean {
    return this.hitTestInternal(x, y, true);
  }

  private hitTestInternal(x: number, y: number, ignoreInteractionLock: boolean): boolean {
    if (this.disabled || !this.visible) return false;
    if (!ignoreInteractionLock && this.interactionLocked) return false;

    // Use this.scene if available, fallback to global scene manager
    // @ts-ignore
    const scene = this.scene || this.game?.sceneManager?.currentScene;
    const camX = scene?.camera?.x || 0;
    const camY = scene?.camera?.y || 0;
    const p = this.parallax !== undefined ? this.parallax : 1.0;

    // 1. Initial AABB Check (Projected to Visual Space)
    // We must compare the input (x,y) with our VISUAL boundaries.
    const visualX = this.x - camX * (p - 1.0);
    const visualY = this.y - camY * (p - 1.0);

    const left = visualX - this.width / 2;
    const right = visualX + this.width / 2;
    const top = visualY - this.height;
    const bottom = visualY;

    // Fast Fail
    if (x < left || x > right || y < top || y > bottom) return false;

    // 2. Pixel Perfect Check (if Image available)
    if (this.image && this.image.complete && this.image.naturalWidth > 0) {
      // Lazy Init Shared Canvas
      if (!Entity._hitTestCanvas) {
        Entity._hitTestCanvas = document.createElement('canvas');
        Entity._hitTestCanvas.width = 1;
        Entity._hitTestCanvas.height = 1;
        Entity._hitTestCtx = Entity._hitTestCanvas.getContext('2d', { willReadFrequently: true });
      }
      const ctx = Entity._hitTestCtx;
      if (!ctx) return true; // Fallback to AABB if no context

      // Calculate Local Coordinates (0,0 to Width,Height)
      // World X -> Local X
      // Local X = (WorldX - Left) / Scale
      // But we need to map to Image Coordinates (Source Sprite)

      // Determine Source Rect (Sprite Frame)
      let srcX = 0,
        srcY = 0,
        srcW = this.image.naturalWidth,
        srcH = this.image.naturalHeight;

      if (this.animator) {
        const frame = this.animator.getCurrentFrame();
        if (frame) {
          srcX = frame.x;
          srcY = frame.y;
          srcW = frame.w;
          srcH = frame.h;
        }
      }

      // Map World Point to Normalized Local (0..1)
      // Do NOT use this.scale here directly, use this.width/height which includes scale
      // normalizedX = (x - left) / this.width
      const normX = (x - left) / this.width;
      const normY = (y - top) / this.height; // Top is y - height, Bottom is y. So (y - (this.y - h)) / h

      // Flip X Support
      const finalNormX = this.flipX ? 1 - normX : normX;
      const finalNormY = this.flipY ? 1 - normY : normY;

      // Map to Source Image Pixels
      const pixelX = Math.floor(srcX + finalNormX * srcW);
      const pixelY = Math.floor(srcY + finalNormY * srcH);

      // Bounds Safety Check (in case of rounding errors)
      if (pixelX < srcX || pixelX >= srcX + srcW || pixelY < srcY || pixelY >= srcY + srcH)
        return false;

      // Read Alpha
      // We clear and draw only the 1x1 pixel we need?
      // No, drawImage can draw a 1x1 slice of source to 1x1 dest.
      ctx.clearRect(0, 0, 1, 1);
      ctx.drawImage(this.image, pixelX, pixelY, 1, 1, 0, 0, 1, 1);

      const pixelData = ctx.getImageData(0, 0, 1, 1).data;
      const alpha = pixelData[3];

      // Threshold: 10/255 (approx 4%) - allow very faint shadows to be "empty"
      return alpha > 10;
    }

    // If no image, AABB is the hit
    return true;
  }
}
