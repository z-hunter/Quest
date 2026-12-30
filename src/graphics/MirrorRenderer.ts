import { Entity, isStaticEntityType } from '../entities/Entity';
import { QuadObject } from '../entities/QuadObject';
import type { Scene } from '../scene/Scene';
import type { MirrorComponent } from '../systems/ComponentSystem';
import type { VisualValues } from '../systems/VisualModTypes';
import {
  captureMirrorFrameCorners,
  getMirrorFrameFocalLength,
  type MirrorFrameCorner,
  type MirrorFrameView,
} from './MirrorFrame';
import { buildMirrorCommands } from './MirrorCommands';
import { computeMirrorCrop, type MirrorCrop } from './MirrorCrop';
import { MirrorSourceRenderer } from './MirrorSourceRenderer';
import { createCanvasFilter } from './CanvasVisuals';
import { MirrorActorVisuals } from './MirrorActorVisuals';
import { resolveMirrorOpticalPlane, resolveMirrorViewport } from './MirrorViewport';

const NEUTRAL_VISUALS: VisualValues = {
  opacity: 1,
  blur: 0,
  brightness: 1,
  saturation: 1,
  contrast: 1,
  hueShift: 0,
};

interface MirrorTarget {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
}

export interface MirrorRendererDiagnostics {
  updates: number;
  cacheSkips: number;
  candidateCount: number;
  drawnCount: number;
  targetPixels: number;
  lastCpuMs: number;
  failureReason: MirrorRenderFailureReason | null;
}

export type MirrorRenderFailureReason =
  | 'invalid-input'
  | 'host-geometry-invalid'
  | 'crop-invalid'
  | 'cache-target-unavailable'
  | 'cache-composite-failed'
  | 'command-build-failed'
  | 'invalid-frame'
  | 'target-unavailable'
  | 'invalid-host-visuals'
  | 'target-render-failed'
  | 'host-composite-failed';

interface MirrorCacheState {
  signature: string;
  hostGeometry: string;
  urgentSignature: string;
  nextUpdateAt: number;
  diagnostics: MirrorRendererDiagnostics;
  renderedFrameId: number | null;
}

export interface MirrorDrawOptions {
  frameId?: number;
  aperture?: MirrorFrameCorner[];
  clipPolygon?: readonly { x: number; y: number }[];
}

export interface MirrorRendererOptions {
  createCanvas?: () => HTMLCanvasElement | null;
  sourceRenderer?: Pick<MirrorSourceRenderer, 'render'>;
}

/** Composites one bounded, read-only reflection pass for a host object. */
export class MirrorRenderer {
  private readonly targets = new WeakMap<Entity, MirrorTarget>();
  private readonly cacheStates = new WeakMap<Entity, MirrorCacheState>();
  private readonly imageIds = new WeakMap<object, number>();
  private nextImageId = 1;
  private readonly actorVisuals = new MirrorActorVisuals();
  private readonly createCanvas: () => HTMLCanvasElement | null;
  private readonly sourceRenderer: Pick<MirrorSourceRenderer, 'render'>;

  constructor(options: MirrorRendererOptions = {}) {
    this.createCanvas =
      options.createCanvas ??
      (() => (typeof document === 'undefined' ? null : document.createElement('canvas')));
    this.sourceRenderer =
      options.sourceRenderer ??
      new MirrorSourceRenderer(() => {
        const canvas = this.createCanvas();
        if (!canvas) throw new Error('Mirror target canvas is unavailable');
        return canvas;
      });
  }

  /** Releases a host's retained crop target when its Mirror component is removed. */
  release(host: Entity): boolean {
    this.cacheStates.delete(host);
    return this.targets.delete(host);
  }

  /** Returns a copy of the last per-host update counters, or aggregate counters. */
  getDiagnostics(host?: Entity): Readonly<MirrorRendererDiagnostics> | null {
    if (!host) return null;
    const state = this.cacheStates.get(host);
    return state ? { ...state.diagnostics } : null;
  }

  draw(
    ctx: CanvasRenderingContext2D,
    scene: Scene,
    host: Entity,
    component: MirrorComponent,
    visualMods: ReadonlyMap<Entity, VisualValues> = new Map(),
    options: MirrorDrawOptions = {}
  ): boolean {
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const diagnosticState = host instanceof Entity ? this.getCacheState(host) : null;
    const fail = (reason: MirrorRenderFailureReason) => {
      if (diagnosticState) diagnosticState.diagnostics.failureReason = reason;
      return false;
    };
    if (diagnosticState) diagnosticState.diagnostics.failureReason = null;
    const canvas = ctx?.canvas;
    const camera = scene?.camera;
    if (
      !scene ||
      !(host instanceof Entity) ||
      (!(host instanceof QuadObject) && !isStaticEntityType(host.type)) ||
      !component ||
      component.type !== 'Mirror' ||
      component.enabled === false ||
      !host.components?.includes(component) ||
      host.disabled ||
      host.visible === false ||
      !canvas ||
      !camera ||
      ![canvas.width, canvas.height, camera.x, camera.y, camera.zoom].every(Number.isFinite) ||
      canvas.width <= 0 ||
      canvas.height <= 0 ||
      camera.zoom <= 0
    )
      return fail('invalid-input');

    const state = diagnosticState!;
    const focalLength = getMirrorFrameFocalLength(host, scene);
    if (focalLength === null) return fail('host-geometry-invalid');

    const view: MirrorFrameView = {
      center: { x: canvas.width / 2, y: canvas.height / 2 },
      camera: { x: camera.x, y: camera.y },
      zoom: camera.zoom,
      focalLength,
    };
    let aperture: MirrorFrameCorner[] | null;
    try {
      aperture = options.aperture ?? captureMirrorFrameCorners(host, view, scene);
    } catch {
      return fail('host-geometry-invalid');
    }
    if (!aperture) return fail('host-geometry-invalid');
    const crop = computeMirrorCrop(
      aperture.map(({ screen }) => screen),
      canvas.width,
      canvas.height,
      component?.renderScale
    );
    if (!crop) return fail('crop-invalid');

    if (options.frameId !== undefined && state.renderedFrameId === options.frameId) {
      const cached = this.targets.get(host);
      if (!cached) return fail('cache-target-unavailable');
      try {
        this.composite(
          ctx,
          cached.canvas,
          crop,
          aperture,
          host,
          visualMods.get(host) ?? this.getHostVisuals(host),
          view,
          options.clipPolygon
        );
      } catch {
        return fail('cache-composite-failed');
      }
      state.diagnostics.failureReason = null;
      return true;
    }

    const mode = component.updateMode ?? 'everyFrame';
    const signature =
      mode === 'onChange'
        ? this.createSignature(scene, host, component, view, crop, aperture, visualMods)
        : null;
    const changed = signature === null || signature !== state.signature;
    const urgentSignature =
      mode === 'fps30' || mode === 'fps15'
        ? this.urgentSignature(scene, host, component, view, crop, aperture)
        : null;
    const geometryChanged =
      state.urgentSignature === '' ||
      urgentSignature === null ||
      urgentSignature !== state.urgentSignature;
    const now = startedAt;
    const interval = mode === 'fps30' ? 1000 / 30 : mode === 'fps15' ? 1000 / 15 : 0;
    if (mode === 'onChange' && !changed) {
      state.diagnostics.cacheSkips++;
      const cached = this.targets.get(host);
      if (!cached) return fail('cache-target-unavailable');
      try {
        this.composite(
          ctx,
          cached.canvas,
          crop,
          aperture,
          host,
          visualMods.get(host) ?? this.getHostVisuals(host),
          view,
          options.clipPolygon
        );
      } catch {
        return fail('cache-composite-failed');
      }
      state.diagnostics.failureReason = null;
      return true;
    }
    if (interval > 0 && !geometryChanged && now < state.nextUpdateAt) {
      state.diagnostics.cacheSkips++;
      const target = this.targets.get(host);
      if (!target) return fail('cache-target-unavailable');
      try {
        this.composite(
          ctx,
          target.canvas,
          crop,
          aperture,
          host,
          visualMods.get(host) ?? this.getHostVisuals(host),
          view,
          options.clipPolygon
        );
      } catch {
        return fail('cache-composite-failed');
      }
      state.diagnostics.failureReason = null;
      return true;
    }

    // Crop validity is established before command construction can walk scene candidates.
    let frame: ReturnType<typeof buildMirrorCommands>;
    try {
      frame = buildMirrorCommands(scene, host, component, view, (actor, direction) =>
        this.actorVisuals.resolve(actor, direction)
      );
    } catch {
      return fail('command-build-failed');
    }
    if (!frame) return fail('invalid-frame');
    state.diagnostics.candidateCount = frame.commands.length;
    state.diagnostics.drawnCount = frame.commands.length;
    state.diagnostics.targetPixels = crop.targetWidth * crop.targetHeight;
    let target: MirrorTarget | null;
    try {
      target = this.getTarget(host, crop);
    } catch {
      return fail('target-unavailable');
    }
    if (!target) return fail('target-unavailable');

    const screenTransform = this.createScreenTransform(crop);
    const hostValues = visualMods.get(host) ?? this.getHostVisuals(host);
    if (!this.isValidVisuals(hostValues)) return fail('invalid-host-visuals');

    try {
      this.renderIntoTarget(target.context, target.canvas, screenTransform, aperture, () => {
        if (host instanceof QuadObject) {
          host.render(target.context, {
            screenVertices: aperture.map(({ screen }) => screen),
            pass: 'base',
            skipViewportCulling: true,
            skipFilters: true,
            opacity: 1,
            blendMode: 'source-over',
            visualMods: NEUTRAL_VISUALS,
          });
        } else {
          this.setEntityTransform(target.context, host, crop, view);
          host.render(target.context, NEUTRAL_VISUALS, {
            skipViewportCulling: true,
            skipEditor: true,
            blendMode: 'source-over',
          });
          target.context.setTransform(...screenTransform);
        }

        target.context.setTransform(...screenTransform);
        this.clipToAperture(target.context, aperture);
        this.sourceRenderer.render(target.context, frame.commands, visualMods);

        if (host instanceof QuadObject) {
          target.context.setTransform(...screenTransform);
          this.clipToAperture(target.context, aperture);
          host.render(target.context, {
            screenVertices: aperture.map(({ screen }) => screen),
            pass: 'overlay',
            lineWidthScale: view.zoom,
            skipViewportCulling: true,
            skipFilters: true,
            opacity: 1,
            blendMode: 'source-over',
            visualMods: NEUTRAL_VISUALS,
          });
        }
      });
    } catch {
      return fail('target-render-failed');
    }

    try {
      if (options.frameId !== undefined) state.renderedFrameId = options.frameId;
      this.composite(
        ctx,
        target.canvas,
        crop,
        aperture,
        host,
        hostValues,
        view,
        options.clipPolygon
      );
      if (mode === 'onChange') state.signature = signature ?? '';
      state.hostGeometry = this.hostGeometrySignature(host, view);
      if (interval > 0) state.urgentSignature = urgentSignature ?? '';
      state.nextUpdateAt = now + interval;
      state.diagnostics.updates++;
      state.diagnostics.lastCpuMs =
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
      state.diagnostics.failureReason = null;
      return true;
    } catch {
      return fail('host-composite-failed');
    }
  }

  private getTarget(host: Entity, crop: MirrorCrop): MirrorTarget | null {
    let target = this.targets.get(host);
    if (!target) {
      const canvas = this.createCanvas();
      if (!canvas) return null;
      const context = canvas.getContext('2d');
      if (!context) return null;
      target = { canvas, context };
      this.targets.set(host, target);
    }
    if (target.canvas.width !== crop.targetWidth) target.canvas.width = crop.targetWidth;
    if (target.canvas.height !== crop.targetHeight) target.canvas.height = crop.targetHeight;
    return target;
  }

  private getCacheState(host: Entity): MirrorCacheState {
    let state = this.cacheStates.get(host);
    if (!state) {
      state = {
        signature: '',
        hostGeometry: '',
        urgentSignature: '',
        nextUpdateAt: 0,
        diagnostics: {
          updates: 0,
          cacheSkips: 0,
          candidateCount: 0,
          drawnCount: 0,
          targetPixels: 0,
          lastCpuMs: 0,
          failureReason: null,
        },
        renderedFrameId: null,
      };
      this.cacheStates.set(host, state);
    }
    return state;
  }

  private hostGeometrySignature(host: Entity, view: MirrorFrameView): string {
    return JSON.stringify([
      host.x,
      host.y,
      host.parallax,
      host.visible,
      host.disabled,
      (host as QuadObject).vertices,
      host.components,
      view.camera,
      view.zoom,
      view.focalLength,
      view.center,
    ]);
  }

  private urgentSignature(
    scene: Scene,
    host: Entity,
    component: MirrorComponent,
    view: MirrorFrameView,
    crop: MirrorCrop,
    aperture: readonly MirrorFrameCorner[]
  ): string | null {
    try {
      const opticalPlane = resolveMirrorOpticalPlane(component, host, aperture, scene, view);
      return JSON.stringify([
        component.updateMode,
        component.viewport,
        component.vertexMap,
        component.registrationOffset,
        component.reflectionScale,
        component.preserveSpriteAspect,
        component.heightOffset,
        component.enabled,
        component.actorSideMode,
        component.actorView,
        component.actorProfileAngle,
        component.approachAxis,
        component.opticalPlane,
        opticalPlane,
        host.visible,
        host.disabled,
        host.x,
        host.y,
        host.parallax,
        (host as QuadObject).vertices,
        aperture,
        resolveMirrorViewport(component, scene, view),
        scene.activeSubscene,
        scene.entities.map((entity) => [
          entity.name,
          entity.x,
          entity.y,
          entity.width,
          entity.height,
          entity.parallax,
          entity.spatial,
          (entity as QuadObject).vertices,
          entity.visible,
          entity.disabled,
          entity.layer,
          entity.groupID,
          scene.subsceneEntities.has(entity),
        ]),
        view.camera,
        view.zoom,
        view.focalLength,
        view.center,
        crop,
      ]);
    } catch {
      return null;
    }
  }

  private createSignature(
    scene: Scene,
    host: Entity,
    component: MirrorComponent,
    view: MirrorFrameView,
    crop: MirrorCrop,
    aperture: readonly MirrorFrameCorner[],
    visualMods: ReadonlyMap<Entity, VisualValues>
  ): string | null {
    try {
      const entities = scene.entities.map((entity) => {
        // Dynamic canvases may change pixels in place without identity or size changing.
        if (entity.getDynamicCanvasSource?.()) return null;
        // Actor alternate assets and Quad texture/style mutations have no shared dirty contract yet.
        if (
          entity !== host &&
          (entity instanceof QuadObject || entity.type === 'Actor' || entity.image)
        )
          return null;
        const animator = entity.animator as
          | (typeof entity.animator & { currentFrame?: number; frameTimer?: number })
          | null;
        const image = entity.image as
          | (CanvasImageSource & {
              width?: number;
              height?: number;
              complete?: boolean;
              naturalWidth?: number;
              naturalHeight?: number;
            })
          | null;
        let imageId = 0;
        if (image && typeof image === 'object') {
          imageId = this.imageIds.get(image) ?? this.nextImageId++;
          this.imageIds.set(image, imageId);
        }
        return [
          entity.name,
          entity.x,
          entity.y,
          entity.parallax,
          entity.visible,
          entity.disabled,
          entity.layer,
          entity.width,
          entity.height,
          (entity as QuadObject).vertices,
          entity.spriteName,
          imageId,
          image?.width,
          image?.height,
          image?.complete,
          image?.naturalWidth,
          image?.naturalHeight,
          (entity as Entity & { direction?: unknown; state?: unknown }).direction,
          (entity as Entity & { direction?: unknown; state?: unknown }).state,
          entity.opacity,
          entity.runtimeOpacity,
          entity.blur,
          entity.brightness,
          entity.saturation,
          entity.contrast,
          entity.hueShift,
          animator?.currentFrame,
          animator?.frameTimer,
          animator?.isPlaying,
          entity.components,
          visualMods.get(entity),
        ];
      });
      if (entities.some((item) => item === null)) return null;
      return JSON.stringify([
        component,
        host.x,
        host.y,
        host.parallax,
        host.visible,
        host.disabled,
        host.components,
        aperture,
        resolveMirrorViewport(component, scene, view),
        resolveMirrorOpticalPlane(component, host, aperture, scene, view),
        scene.activeSubscene,
        view,
        crop,
        entities,
      ]);
    } catch {
      return null;
    }
  }

  private renderIntoTarget(
    target: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    transform: [number, number, number, number, number, number],
    aperture: readonly MirrorFrameCorner[],
    draw: () => void
  ): void {
    target.save();
    try {
      target.setTransform(1, 0, 0, 1, 0, 0);
      target.globalAlpha = 1;
      target.globalCompositeOperation = 'source-over';
      target.filter = 'none';
      target.clearRect(0, 0, canvas.width, canvas.height);
      target.setTransform(...transform);
      this.clipToAperture(target, aperture);
      draw();
    } finally {
      target.restore();
    }
  }

  private createScreenTransform(
    crop: MirrorCrop
  ): [number, number, number, number, number, number] {
    const scale = crop.renderScale;
    return [scale, 0, 0, scale, -crop.x * scale, -crop.y * scale];
  }

  private setEntityTransform(
    target: CanvasRenderingContext2D,
    host: Entity,
    crop: MirrorCrop,
    view: MirrorFrameView
  ): void {
    const scale = crop.renderScale;
    const zoom = view.zoom;
    const parallax = host.parallax ?? 1;
    target.setTransform(
      scale * zoom,
      0,
      0,
      scale * zoom,
      scale * (view.center.x - view.camera.x * parallax * zoom - crop.x),
      scale * (view.center.y - view.camera.y * parallax * zoom - crop.y)
    );
  }

  private clipToAperture(
    ctx: CanvasRenderingContext2D,
    aperture: readonly MirrorFrameCorner[]
  ): void {
    ctx.beginPath();
    aperture.forEach(({ screen }, index) => {
      if (index === 0) ctx.moveTo(screen.x, screen.y);
      else ctx.lineTo(screen.x, screen.y);
    });
    ctx.closePath();
    ctx.clip();
  }

  private composite(
    ctx: CanvasRenderingContext2D,
    source: HTMLCanvasElement,
    crop: MirrorCrop,
    aperture: readonly MirrorFrameCorner[],
    host: Entity,
    values: VisualValues,
    view: MirrorFrameView,
    clipPolygon?: readonly { x: number; y: number }[]
  ): void {
    ctx.save();
    try {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.clipToAperture(ctx, aperture);
      if (clipPolygon?.length) {
        ctx.beginPath();
        clipPolygon.forEach((point, index) =>
          index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)
        );
        ctx.closePath();
        ctx.clip();
      }
      ctx.globalAlpha = values.opacity;
      ctx.globalCompositeOperation = host.blendMode ?? 'source-over';
      ctx.filter =
        createCanvasFilter(
          values.blur,
          values.brightness,
          values.saturation,
          values.contrast,
          values.hueShift,
          view.zoom
        ) || 'none';
      ctx.drawImage(
        source,
        0,
        0,
        crop.width * crop.renderScale,
        crop.height * crop.renderScale,
        crop.x,
        crop.y,
        crop.width,
        crop.height
      );
    } finally {
      ctx.restore();
    }
  }

  private getHostVisuals(host: Entity): VisualValues {
    return {
      opacity: host.runtimeOpacity ?? host.opacity,
      blur: host.blur,
      brightness: host.brightness,
      saturation: host.saturation,
      contrast: host.contrast,
      hueShift: host.hueShift,
    };
  }

  private isValidVisuals(values: VisualValues): boolean {
    return !!values && Object.values(values).every(Number.isFinite);
  }
}
