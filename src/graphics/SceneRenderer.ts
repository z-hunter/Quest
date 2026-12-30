import { Scene } from '../scene/Scene';
import { Entity } from '../entities/Entity';
import type { IGame } from '../core/IGame';
import { toVisualScalar } from '../utils/Parallax';
import {
  Box3DObject,
  buildBox3DRenderFragments,
  getBox3DAttachedEntityFaces,
  getVisibleBox3DFaces,
  isBox3DFaceInFrontOfPoint,
  type Box3DFragment,
} from '../entities/Box3DObject';
import { expandPolygonForCoverage, QuadObject } from '../entities/QuadObject';
import { resolveVisualMods } from '../systems/VisualModSystem';
import type { VisualValues } from '../systems/VisualModTypes';
import { getStaticImageCacheToken } from './staticImageCache';
import { MirrorRenderer } from './MirrorRenderer';
import { captureMirrorFrameCorners, getMirrorFrameFocalLength } from './MirrorFrame';
import { resolveMirrorOpticalPlane, resolveMirrorViewport } from './MirrorViewport';
import type { MirrorComponent } from '../systems/ComponentSystem';

export interface Box3DLayerDiagnostics {
  layer: number;
  cached: boolean;
  fallbackReason: string | null;
  visibleFacesCount: number;
  bspFragmentsCount: number;
  staticBitmapCommandsCount: number;
  surfaceEntityCommandsCount: number;
  commandSequence: string[];
  commandSequenceSummary: string;
}

export interface Box3DRenderDiagnostics {
  bitmapCacheHits: number;
  bitmapCacheMisses: number;
  totalVisibleFaces: number;
  totalBspFragments: number;
  totalStaticBitmapCommands: number;
  totalSurfaceEntityCommands: number;
  layers: Box3DLayerDiagnostics[];
}

export interface Box3DRenderProfile {
  enabled: boolean;
  frames: number;
  fragmentBuildCalls: number;
  fragmentBuildMs: number;
  fragmentRenderCalls: number;
  fragmentRenderMs: number;
  texturedFragments: number;
  texturedFragmentMs: number;
  textureMeshCells: number;
  textureMeshBuildMs: number;
  textureMeshBuildCalls: number;
  textureMeshCacheHits: number;
  textureTriangleCalls: number;
  textureTriangleMs: number;
  gridFragments: number;
  gridFragmentMs: number;
  gridPasses: number;
  gridPreparationMs: number;
  gridHomographyCalls: number;
  gridLineSegments: number;
}

const MAX_RETAINED_BITMAP_COMMANDS_PER_LAYER = 8;
const MAX_RETAINED_BITMAP_VARIANTS_PER_LAYER = 4;
const MIN_RETAINED_FLAT_QUADS = 32;
const MAX_RETAINED_FLAT_QUAD_BITMAPS = 4;

type RetainedFlatQuadBitmap = {
  scene: Scene;
  quads: QuadObject[];
  key: string;
  canvas: HTMLCanvasElement;
};

type Box3DBitmapCacheEntry = {
  key: string;
  baseKey: string;
  dynamicKey?: string;
  dynamicEntityNames?: string[];
  commands: Array<{ canvas?: HTMLCanvasElement; fragment?: Box3DFragment }>;
};

export class SceneRenderer {
  private readonly mirrorRenderer = new MirrorRenderer();
  private mirrorHosts = new Set<Entity>();
  private visualMods = new Map<Entity, VisualValues>();
  private sharedQuadEdges = new Map<QuadObject, number>();
  private blurCanvas: HTMLCanvasElement | null = null;
  private quadBlurCanvas: HTMLCanvasElement | null = null;
  private box3dBitmapCache = new Map<number, Map<string, Box3DBitmapCacheEntry>>();
  private box3dStaticFaceBitmaps = new Map<
    number,
    { key: string; sources: Map<string, HTMLCanvasElement> }
  >();
  private retainedFlatQuadBitmaps: RetainedFlatQuadBitmap[] = [];
  private box3dCanvasPool: HTMLCanvasElement[] = [];
  private box3dHits = 0;
  private box3dMisses = 0;
  private box3dLayerDiagnostics = new Map<number, Box3DLayerDiagnostics>();
  private box3dRenderFrame = 0;
  game: IGame | null = null;
  private box3dProfile: Box3DRenderProfile = {
    enabled: false,
    frames: 0,
    fragmentBuildCalls: 0,
    fragmentBuildMs: 0,
    fragmentRenderCalls: 0,
    fragmentRenderMs: 0,
    texturedFragments: 0,
    texturedFragmentMs: 0,
    textureMeshCells: 0,
    textureMeshBuildMs: 0,
    textureMeshBuildCalls: 0,
    textureMeshCacheHits: 0,
    textureTriangleCalls: 0,
    textureTriangleMs: 0,
    gridFragments: 0,
    gridFragmentMs: 0,
    gridPasses: 0,
    gridPreparationMs: 0,
    gridHomographyCalls: 0,
    gridLineSegments: 0,
  };

  constructor(game: IGame) {
    this.game = game;
  }

  getBox3DDiagnostics(): Box3DRenderDiagnostics {
    const layers = Array.from(this.box3dLayerDiagnostics.values()).sort(
      (a, b) => a.layer - b.layer
    );
    let totalVisibleFaces = 0;
    let totalBspFragments = 0;
    let totalStaticBitmapCommands = 0;
    let totalSurfaceEntityCommands = 0;

    for (const l of layers) {
      totalVisibleFaces += l.visibleFacesCount;
      totalBspFragments += l.bspFragmentsCount;
      totalStaticBitmapCommands += l.staticBitmapCommandsCount;
      totalSurfaceEntityCommands += l.surfaceEntityCommandsCount;
    }

    return {
      bitmapCacheHits: this.box3dHits,
      bitmapCacheMisses: this.box3dMisses,
      totalVisibleFaces,
      totalBspFragments,
      totalStaticBitmapCommands,
      totalSurfaceEntityCommands,
      layers,
    };
  }

  getMirrorMapStatus(host: Entity): ReturnType<MirrorRenderer['getMapStatus']> {
    return this.mirrorRenderer.getMapStatus(host);
  }

  setBox3DProfilingEnabled(enabled: boolean): void {
    this.box3dProfile.enabled = enabled;
  }

  resetBox3DProfile(): void {
    const enabled = this.box3dProfile.enabled;
    this.box3dProfile = {
      enabled,
      frames: 0,
      fragmentBuildCalls: 0,
      fragmentBuildMs: 0,
      fragmentRenderCalls: 0,
      fragmentRenderMs: 0,
      texturedFragments: 0,
      texturedFragmentMs: 0,
      textureMeshCells: 0,
      textureMeshBuildMs: 0,
      textureMeshBuildCalls: 0,
      textureMeshCacheHits: 0,
      textureTriangleCalls: 0,
      textureTriangleMs: 0,
      gridFragments: 0,
      gridFragmentMs: 0,
      gridPasses: 0,
      gridPreparationMs: 0,
      gridHomographyCalls: 0,
      gridLineSegments: 0,
    };
  }

  getBox3DProfile(): Box3DRenderProfile {
    return { ...this.box3dProfile };
  }

  private buildRenderFragments(scene: Scene, faces: any[]): Box3DFragment[] {
    if (!this.box3dProfile.enabled) return buildBox3DRenderFragments(scene, faces);
    const started = performance.now();
    const fragments = buildBox3DRenderFragments(scene, faces);
    this.box3dProfile.fragmentBuildCalls++;
    this.box3dProfile.fragmentBuildMs += performance.now() - started;
    return fragments;
  }

  private getPooledCanvas(width: number, height: number): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    let canvas = this.box3dCanvasPool.pop();
    if (!canvas) {
      canvas = document.createElement('canvas');
    }
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    } else {
      const cCtx = canvas.getContext('2d');
      if (cCtx) cCtx.clearRect(0, 0, width, height);
    }
    return canvas;
  }

  private releaseCachedCanvases(cached: Box3DBitmapCacheEntry): void {
    for (const cmd of cached.commands) {
      if (cmd.canvas) this.box3dCanvasPool.push(cmd.canvas);
    }
  }

  private retainBox3DBitmapCache(layer: number, cached: Box3DBitmapCacheEntry): void {
    let variants = this.box3dBitmapCache.get(layer);
    if (!variants) {
      variants = new Map();
      this.box3dBitmapCache.set(layer, variants);
    }
    const previous = variants.get(cached.key);
    if (previous) this.releaseCachedCanvases(previous);
    variants.set(cached.key, cached);
    while (variants.size > MAX_RETAINED_BITMAP_VARIANTS_PER_LAYER) {
      const oldestKey = variants.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = variants.get(oldestKey);
      if (oldest) this.releaseCachedCanvases(oldest);
      variants.delete(oldestKey);
    }
  }

  private findBox3DBitmapCache(
    layer: number,
    baseKey: string,
    getDynamicKey: (names: readonly string[]) => string
  ): Box3DBitmapCacheEntry | undefined {
    for (const cached of this.box3dBitmapCache.get(layer)?.values() || []) {
      if (cached.baseKey !== baseKey) continue;
      const key = cached.dynamicEntityNames?.length
        ? `${baseKey}|${getDynamicKey(cached.dynamicEntityNames)}`
        : baseKey;
      if (cached.key === key) return cached;
    }
    return undefined;
  }

  private renderStaticFaceBitmapFragments(
    ctx: CanvasRenderingContext2D,
    scene: Scene,
    layer: number,
    staticFaces: any[],
    staticFragments: Box3DFragment[],
    fragments: Box3DFragment[],
    halfW: number,
    halfH: number
  ): void {
    const key = this.getBox3DBitmapCacheKey(scene, staticFragments, '');
    let cached = this.box3dStaticFaceBitmaps.get(layer);
    if (!cached || cached.key !== key) {
      if (cached) cached.sources.forEach((canvas) => this.box3dCanvasPool.push(canvas));
      cached = { key, sources: new Map() };
      for (const face of staticFaces) {
        if (cached.sources.has(face.quad.name)) continue;
        const source = this.getPooledCanvas(ctx.canvas.width, ctx.canvas.height);
        const sourceFragment = this.buildRenderFragments(scene, [face])[0];
        if (!source || !sourceFragment) continue;
        const sourceCtx = source.getContext('2d');
        if (!sourceCtx) continue;
        this.renderBox3DFragment(sourceCtx, sourceFragment, scene, halfW, halfH);
        cached.sources.set(face.quad.name, source);
      }
      this.box3dStaticFaceBitmaps.set(layer, cached);
    }

    for (const fragment of fragments) {
      if (fragment.entity) {
        this.renderBox3DFragment(ctx, fragment, scene, halfW, halfH, true);
        continue;
      }
      const source = cached.sources.get(fragment.quad.name);
      if (!source) {
        this.renderBox3DFragment(ctx, fragment, scene, halfW, halfH);
        continue;
      }
      ctx.save();
      ctx.translate(halfW, halfH);
      ctx.scale(scene.camera.zoom, scene.camera.zoom);
      ctx.translate(-scene.camera.x, -scene.camera.y);
      const clipPoints = expandPolygonForCoverage(fragment.projected, 1.25 / scene.camera.zoom);
      ctx.beginPath();
      clipPoints.forEach((point, index) =>
        index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)
      );
      ctx.closePath();
      ctx.clip();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(source, 0, 0);
      ctx.restore();
    }
  }

  render(ctx: CanvasRenderingContext2D, scene: Scene): void {
    this.box3dRenderFrame++;
    if (this.box3dProfile.enabled) this.box3dProfile.frames++;
    this.box3dLayerDiagnostics.clear();
    (scene.entities as any[])
      .filter((entity) => entity instanceof Box3DObject)
      .forEach((box: Box3DObject) => box.syncFaces(scene));
    this.visualMods = resolveVisualMods(scene);
    const { camera, entities, activeSubscene, subsceneEntities, pickupAnimations } = scene;
    const activeMirrors = new Set(
      entities.filter((entity) =>
        entity.components?.some(
          (component) => component.type === 'Mirror' && component.enabled !== false
        )
      )
    );
    for (const host of this.mirrorHosts)
      if (!activeMirrors.has(host)) this.mirrorRenderer.release(host);
    this.mirrorHosts = activeMirrors;
    const inventoryPreviewActive = !!this.game?.getInventoryPreviewEntity();
    const focusOverlayActive = !!activeSubscene || inventoryPreviewActive;

    // Sorting Logic moved from Scene.render
    // Sort by Y (Depth) and Parallax
    // Sorting Logic moved from Scene.render
    // Sort by Y (Depth) and Parallax
    // FIX: Sort by VISUAL Y (Screen Space Y) to ensure consistent depth regardless of Parallax
    const sortedEntities = [...entities]
      .filter((entity: any) => !entity.box3dHidden)
      .sort((a, b) => compareEntitiesForRender(a, b, camera));

    const halfW = ctx.canvas.width / 2;
    const halfH = ctx.canvas.height / 2;

    // SPLIT RENDER: Background/Normal vs Subscene
    const subsceneLayer: Entity[] = [];
    const normalLayer: Entity[] = [];

    sortedEntities.forEach((entity) => {
      const gID = entity.groupID ? entity.groupID.trim() : null;
      const target = activeSubscene ? activeSubscene.trim() : null;

      if (target && (gID === target || subsceneEntities.has(entity))) {
        subsceneLayer.push(entity);
      } else {
        normalLayer.push(entity);
      }
    });

    // 1. Render Normal Layer
    this.renderLayer(ctx, normalLayer, scene, halfW, halfH);

    // 2. Dimmer / Blur (if active)
    if (focusOverlayActive) {
      this.renderBlurEffect(ctx);

      // Optional Dimmer Overlay
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }

    // 3. Render Subscene Layer
    this.renderLayer(ctx, subsceneLayer, scene, halfW, halfH);

    // 3.5. Render transient pickup effects above scene objects.
    if (pickupAnimations.length > 0) {
      this.renderLayer(
        ctx,
        pickupAnimations.map((anim) => anim.entity),
        scene,
        halfW,
        halfH
      );
    }

    // 4. Debug Rendering (Walkboxes/Triggers)
    if (this.game && this.game.editor && this.game.editor.enabled) {
      const selected = this.game.editor.selectedObject;

      // Walkboxes - Render Full Complex Logic
      if (activeSubscene || (selected && selected.type === 'Walkbox')) {
        // We show all walkboxes if a walkbox is selected, OR if we want to debug the scene?
        // Original logic was "Show if Walkbox selected". But filtering was "activeBoxes".
        // Let's stick to showing if a Walkbox is selected to avoid clutter.
        if (selected && selected.type === 'Walkbox') {
          this.renderWalkboxes(ctx, scene);
        }
      }

      // Triggerboxes - Show only if a Triggerbox is selected
      if (selected && selected.type === 'Triggerbox' && scene.triggerboxes) {
        scene.triggerboxes.forEach((tb) => {
          const fill = tb.disabled ? 'transparent' : 'rgba(255, 0, 0, 0.3)';
          const stroke = tb.disabled ? 'rgba(255, 0, 0, 0.4)' : 'rgba(255, 0, 0, 0.8)';
          this.renderDebugPolygon(ctx, tb, scene, fill, stroke);
        });
      }

      if (selected instanceof Entity) {
        const mirror = selected.components?.find((component) => component.type === 'Mirror') as
          | MirrorComponent
          | undefined;
        if (mirror) this.renderMirrorEditorOverlay(ctx, scene, selected, mirror);
      }
    }
  }

  private renderMirrorEditorOverlay(
    ctx: CanvasRenderingContext2D,
    scene: Scene,
    host: Entity,
    component: MirrorComponent
  ): void {
    const view = {
      center: { x: ctx.canvas.width / 2, y: ctx.canvas.height / 2 },
      camera: { x: scene.camera.x, y: scene.camera.y },
      zoom: scene.camera.zoom,
      focalLength: getMirrorFrameFocalLength(host, scene) ?? undefined,
    };
    const viewport = resolveMirrorViewport(component, scene, view);
    const carrier = captureMirrorFrameCorners(host, view);
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ff8a24';
    ctx.fillStyle = '#ff8a24';
    ctx.font = '12px sans-serif';
    if (viewport) {
      ctx.beginPath();
      viewport.forEach(({ screen }, index) => {
        if (index === 0) ctx.moveTo(screen.x, screen.y);
        else ctx.lineTo(screen.x, screen.y);
      });
      ctx.closePath();
      ctx.stroke();
      viewport.forEach(({ screen }, index) => {
        ctx.beginPath();
        ctx.arc(screen.x, screen.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(`V${index}`, screen.x + 5, screen.y - 5);
      });
    }
    ctx.setLineDash([]);
    const plane =
      carrier && resolveMirrorOpticalPlane(component, host, carrier, scene, view)?.plane;
    if (carrier && plane) {
      const center = carrier.reduce(
        (sum, { screen }) => ({
          x: sum.x + screen.x / carrier.length,
          y: sum.y + screen.y / carrier.length,
        }),
        { x: 0, y: 0 }
      );
      // Substituting (X/P, Y/P, F/P) into the plane equation gives
      // n.x * X + n.y * Y - dot(n, plane.point) * P + n.z * F = 0.
      // Its XY normal is the orthographic direction, independent of camera pan.
      const { x, y } = center;
      const { x: nx, y: ny } = plane.normal;
      const length = Math.hypot(nx, ny);
      ctx.strokeStyle = ctx.fillStyle = '#50eaff';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      if (length > 1e-6) {
        const u = nx / length;
        const v = ny / length;
        const tipX = x + 48 * u;
        const tipY = y + 48 * v;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tipX, tipY);
        ctx.moveTo(tipX - 9 * u + 5 * v, tipY - 9 * v - 5 * u);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(tipX - 9 * u - 5 * v, tipY - 9 * v + 5 * u);
        ctx.stroke();
      }
    }
    const diagnostics = this.mirrorRenderer.getDiagnostics(host);
    const summary = viewport
      ? diagnostics?.failureReason
        ? `Mirror render failed: ${diagnostics.failureReason}`
        : diagnostics
          ? `Mirror ${diagnostics.drawnCount}/${diagnostics.candidateCount} drawn · ${diagnostics.targetPixels} px · ${diagnostics.cacheSkips} skips`
          : 'Mirror viewport valid · waiting for render diagnostics'
      : 'Mirror viewport invalid · host visual fallback';
    ctx.fillStyle = '#ff8a24';
    ctx.fillText(summary, 8, 18);
    ctx.restore();
  }

  private walkboxCanvas: HTMLCanvasElement | null = null;

  private renderWalkboxes(ctx: CanvasRenderingContext2D, scene: Scene): void {
    if (!scene.walkbox) return;
    const activeBoxes = scene.walkbox.filter((wb) => !wb.disabled);
    if (activeBoxes.length === 0) return;

    if (!this.walkboxCanvas) {
      this.walkboxCanvas = document.createElement('canvas');
    }
    if (
      this.walkboxCanvas.width !== ctx.canvas.width ||
      this.walkboxCanvas.height !== ctx.canvas.height
    ) {
      this.walkboxCanvas.width = ctx.canvas.width;
      this.walkboxCanvas.height = ctx.canvas.height;
    }

    const wbCtx = this.walkboxCanvas.getContext('2d');
    if (!wbCtx) return;

    wbCtx.clearRect(0, 0, this.walkboxCanvas.width, this.walkboxCanvas.height);

    const halfW = ctx.canvas.width / 2;
    const halfH = ctx.canvas.height / 2;

    wbCtx.save();
    wbCtx.translate(halfW, halfH);
    wbCtx.scale(scene.camera.zoom, scene.camera.zoom);
    wbCtx.translate(-scene.camera.x, -scene.camera.y);

    const inverts = activeBoxes.filter((wb) => !wb.mode || wb.mode === 'Invert');
    const adds = activeBoxes.filter((wb) => wb.mode === 'Add');
    const subtracts = activeBoxes.filter((wb) => wb.mode === 'Subtract');

    // 1. Inverts (Green, Even-Odd)
    wbCtx.fillStyle = '#00FF00';
    if (inverts.length > 0) {
      wbCtx.beginPath();
      inverts.forEach((wb) => {
        if (wb.poly.length > 0) {
          wbCtx.moveTo(wb.poly[0].x, wb.poly[0].y);
          for (let i = 1; i < wb.poly.length; i++) wbCtx.lineTo(wb.poly[i].x, wb.poly[i].y);
          wbCtx.closePath();
        }
      });
      wbCtx.fill('evenodd');
    }

    // 2. Adds
    if (adds.length > 0) {
      wbCtx.beginPath();
      adds.forEach((wb) => {
        if (wb.poly.length > 0) {
          wbCtx.moveTo(wb.poly[0].x, wb.poly[0].y);
          for (let i = 1; i < wb.poly.length; i++) wbCtx.lineTo(wb.poly[i].x, wb.poly[i].y);
          wbCtx.closePath();
        }
      });
      wbCtx.fill();
    }

    // 3. Subtracts
    if (subtracts.length > 0) {
      wbCtx.globalCompositeOperation = 'destination-out';
      wbCtx.beginPath();
      subtracts.forEach((wb) => {
        if (wb.poly.length > 0) {
          wbCtx.moveTo(wb.poly[0].x, wb.poly[0].y);
          for (let i = 1; i < wb.poly.length; i++) wbCtx.lineTo(wb.poly[i].x, wb.poly[i].y);
          wbCtx.closePath();
        }
      });
      wbCtx.fill();
      wbCtx.globalCompositeOperation = 'source-over';
    }

    wbCtx.restore();

    // 4. Draw to Main Screen
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); // Identity to match offscreen 1:1
    ctx.globalAlpha = 0.2;
    ctx.drawImage(this.walkboxCanvas, 0, 0);
    ctx.globalAlpha = 1.0;

    // 5. Outlines
    ctx.translate(halfW, halfH);
    ctx.scale(scene.camera.zoom, scene.camera.zoom);
    ctx.translate(-scene.camera.x, -scene.camera.y);
    ctx.lineWidth = 2; // / scene.camera.zoom;

    // Helper for outlines
    const drawOutline = (boxes: any[], color: string) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      boxes.forEach((wb) => {
        if (wb.poly.length > 0) {
          ctx.moveTo(wb.poly[0].x, wb.poly[0].y);
          for (let i = 1; i < wb.poly.length; i++) ctx.lineTo(wb.poly[i].x, wb.poly[i].y);
          ctx.closePath();
        }
      });
      ctx.stroke();
    };

    drawOutline(inverts, '#00FF00');
    drawOutline(adds, '#00FF00'); // Blue? No, standard is Green for walkboxes in this engine usually.
    drawOutline(subtracts, '#FF0000'); // Red for subtract logic?

    ctx.restore();
  }

  private collectSharedQuadEdges(entities: Entity[], scene: Scene): void {
    this.sharedQuadEdges.clear();
    const edges = new Map<string, { quad: QuadObject; index: number }>();
    for (const quad of entities) {
      if (!(quad instanceof QuadObject) || quad.disabled || quad.visible === false) continue;
      const mods = this.visualMods.get(quad);
      if (
        (mods?.opacity ?? quad.runtimeOpacity ?? quad.opacity) < 1 ||
        (mods?.blur ?? quad.blur) > 0 ||
        quad.blendMode !== 'source-over' ||
        (!quad.image &&
          (!quad.filled || !/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{6}ff)$/i.test(quad.color)))
      )
        continue;
      const points = quad.getVisualVertices();
      const winding = points.reduce((area, p, i) => {
        const q = points[(i + 1) % points.length];
        return area + p.x * q.y - p.y * q.x;
      }, 0);
      if (!Number.isFinite(winding) || winding === 0) continue;
      const shiftX = scene.camera.x * (quad.parallax ?? 1);
      const shiftY = scene.camera.y * (quad.parallax ?? 1);
      const keys = points.map(
        ({ x, y }) => `${Math.round((x - shiftX) * 1e6)},${Math.round((y - shiftY) * 1e6)}`
      );
      for (let i = 0; i < keys.length; i++) {
        const p = keys[i];
        const q = keys[(i + 1) % keys.length];
        if (p === q) continue;
        const [start, end] = winding > 0 ? [p, q] : [q, p];
        const reverse = `${end}|${start}`;
        const earlier = edges.get(reverse);
        if (earlier && earlier.quad !== quad) {
          // Extend the earlier draw underneath its neighbor to preserve painter order.
          const mask = this.sharedQuadEdges.get(earlier.quad) ?? 0;
          this.sharedQuadEdges.set(earlier.quad, mask | (1 << earlier.index));
        }
        edges.set(`${start}|${end}`, { quad, index: i });
      }
    }
  }

  private renderLayer(
    ctx: CanvasRenderingContext2D,
    entities: Entity[],
    scene: Scene,
    halfW: number,
    halfH: number
  ) {
    const getLayer = (entity: any) => entity.__box3dSurfaceAnchor?.quad.layer ?? entity.layer ?? 0;
    const entitiesByLayer = new Map<number, Entity[]>();
    for (const entity of entities) {
      const layer = getLayer(entity);
      const layerEntities = entitiesByLayer.get(layer);
      if (layerEntities) layerEntities.push(entity);
      else entitiesByLayer.set(layer, [entity]);
    }
    for (const [layer, layerEntities] of [...entitiesByLayer].sort(([a], [b]) => a - b)) {
      const flatEntities = layerEntities.filter(
        (entity: any) => !entity.box3dWorldVertices && !entity.__box3dSurfaceAnchor
      );
      this.collectSharedQuadEdges(flatEntities, scene);
      for (let index = 0; index < flatEntities.length; ) {
        const entity = flatEntities[index];
        if (this.canRetainFlatQuadBitmap(entity)) {
          const batch = [entity];
          index++;
          while (index < flatEntities.length && this.canRetainFlatQuadBitmap(flatEntities[index])) {
            batch.push(flatEntities[index] as QuadObject);
            index++;
          }
          if (
            batch.length >= MIN_RETAINED_FLAT_QUADS ||
            batch.some(
              (quad) =>
                quad.image ||
                (quad.isGrid &&
                  (quad.gridLinesX > 0 || quad.gridLinesY > 0 || quad.checkerboard)) ||
                quad.blur > 0
            )
          ) {
            this.renderRetainedFlatQuadBitmap(ctx, batch as QuadObject[], scene, halfW, halfH);
          } else {
            for (const quad of batch) this.renderEntity(ctx, quad, scene, halfW, halfH);
          }
          continue;
        }
        const batchKey = this.getQuadBlurBatchKey(entity);
        if (!batchKey) {
          this.renderEntity(ctx, entity, scene, halfW, halfH);
          index++;
          continue;
        }

        const batch = [entity as QuadObject];
        index++;
        while (
          index < flatEntities.length &&
          this.getQuadBlurBatchKey(flatEntities[index]) === batchKey
        ) {
          batch.push(flatEntities[index] as QuadObject);
          index++;
        }
        this.renderQuadBlurBatch(ctx, batch, scene, halfW, halfH);
      }

      const faces = [...getVisibleBox3DFaces(scene, layerEntities)];
      const attachedFaces = getBox3DAttachedEntityFaces(scene, layerEntities);
      if (this.renderCachedBox3DLayer(ctx, scene, layer, faces, attachedFaces, halfW, halfH)) {
        continue;
      }
      for (const fragment of this.buildRenderFragments(scene, [...faces, ...attachedFaces]))
        this.renderBox3DFragment(ctx, fragment, scene, halfW, halfH);
    }
  }

  private renderCachedBox3DLayer(
    ctx: CanvasRenderingContext2D,
    scene: Scene,
    layer: number,
    staticFaces: any[],
    attachedFaces: any[],
    halfW: number,
    halfH: number
  ): boolean {
    const staticFragments = this.buildRenderFragments(scene, staticFaces);
    const attachedFragments = this.buildRenderFragments(scene, attachedFaces);
    const dynamicFragments = new Map(
      attachedFragments
        .filter((fragment) => fragment.entity)
        .map((fragment) => [fragment.entity!.name, fragment])
    );
    const mirrorFaces = new Set(
      staticFragments
        .filter((fragment) =>
          fragment.quad.components?.some(
            (component) => component.type === 'Mirror' && component.enabled !== false
          )
        )
        .map((fragment) => fragment.quad)
    );
    const bspFragmentsCount = staticFragments.length + attachedFragments.length;
    const visibleFacesCount = staticFaces.length + attachedFaces.length;

    let fallbackReason: string | null = null;
    if (!staticFaces.length) {
      fallbackReason = 'no static faces';
    } else if (typeof document === 'undefined') {
      fallbackReason = 'unavailable canvas';
    } else if (staticFaces.some((face) => face.quad.blendMode !== 'source-over')) {
      fallbackReason = 'unsupported blend mode';
    }

    if (fallbackReason !== null) {
      const commandSequence = [...staticFragments, ...attachedFragments].map(
        (f) => f.entity?.name || f.quad?.name || 'fragment'
      );
      this.box3dLayerDiagnostics.set(layer, {
        layer,
        cached: false,
        fallbackReason,
        visibleFacesCount,
        bspFragmentsCount,
        staticBitmapCommandsCount: 0,
        surfaceEntityCommandsCount: attachedFragments.length,
        commandSequence,
        commandSequenceSummary: commandSequence.join(' → '),
      });
      return false;
    }

    const surfaceTopology = attachedFaces
      .map((face) => {
        const anchor = face.entity?.__box3dSurfaceAnchor;
        const frontFaces = anchor
          ? staticFragments
              .filter((fragment) => isBox3DFaceInFrontOfPoint(scene, fragment, anchor.point))
              .map((fragment) => `${fragment.boxId}:${fragment.faceIndex}`)
              .join(';')
          : '';
        return `${face.entity?.name}:${face.boxId}:${face.faceIndex}:${frontFaces}`;
      })
      .join(',');
    const baseKey = this.getBox3DBitmapCacheKey(scene, staticFragments, surfaceTopology);
    const getDynamicKey = (names: readonly string[]) =>
      attachedFaces
        .filter((face) => face.entity && names.includes(face.entity.name))
        .map((face) =>
          [
            face.entity?.name,
            ...face.vertices.flatMap((vertex: { x: number; y: number; z: number }) => [
              vertex.x,
              vertex.y,
              vertex.z,
            ]),
          ].join(',')
        )
        .join(';');
    let cached = this.findBox3DBitmapCache(layer, baseKey, getDynamicKey);
    const key = cached?.key || baseKey;
    const isHit =
      cached &&
      cached.key === key &&
      !cached.commands.some(
        (command) =>
          command.canvas &&
          (command.canvas.width !== ctx.canvas.width || command.canvas.height !== ctx.canvas.height)
      );

    if (isHit) {
      this.box3dHits++;
    } else {
      this.box3dMisses++;
      const fragments = this.buildRenderFragments(scene, [...staticFaces, ...attachedFaces]);
      const entityFragmentCounts = new Map<string, number>();
      for (const fragment of fragments) {
        if (!fragment.entity) continue;
        const name = fragment.entity.name;
        entityFragmentCounts.set(name, (entityFragmentCounts.get(name) || 0) + 1);
      }
      const dynamicEntityNames = [...entityFragmentCounts]
        .filter(([, count]) => count !== 1)
        .map(([name]) => name);
      if (
        dynamicEntityNames.some((name) =>
          attachedFaces.some(
            (face) => face.entity?.name === name && (face.entity as any).state === 'walk'
          )
        ) &&
        mirrorFaces.size === 0
      ) {
        this.renderStaticFaceBitmapFragments(
          ctx,
          scene,
          layer,
          staticFaces,
          staticFragments,
          fragments,
          halfW,
          halfH
        );
        this.box3dHits++;
        this.box3dLayerDiagnostics.set(layer, {
          layer,
          cached: true,
          fallbackReason: null,
          visibleFacesCount,
          bspFragmentsCount: fragments.length,
          staticBitmapCommandsCount: staticFaces.length,
          surfaceEntityCommandsCount: dynamicEntityNames.length,
          commandSequence: fragments.map((fragment) => fragment.entity?.name || 'bitmap'),
          commandSequenceSummary: 'static face bitmaps → live BSP entities',
        });
        return true;
      }
      const commands: Array<{ canvas?: HTMLCanvasElement; fragment?: Box3DFragment }> = [];
      let pendingStaticFragments: Box3DFragment[] = [];
      let staticBitmapCount = 0;

      const releaseAcquiredCanvases = () => {
        for (const cmd of commands) {
          if (cmd.canvas) {
            this.box3dCanvasPool.push(cmd.canvas);
          }
        }
      };

      const flushStaticFragments = (): boolean => {
        if (!pendingStaticFragments.length) return true;
        if (staticBitmapCount >= MAX_RETAINED_BITMAP_COMMANDS_PER_LAYER) {
          return false;
        }
        const canvas = this.getPooledCanvas(ctx.canvas.width, ctx.canvas.height);
        if (!canvas) return false;
        const staticCtx = canvas.getContext('2d');
        if (!staticCtx) return false;
        for (const fragment of pendingStaticFragments)
          this.renderBox3DFragment(staticCtx, fragment, scene, halfW, halfH);
        commands.push({ canvas });
        staticBitmapCount++;
        pendingStaticFragments = [];
        return true;
      };

      for (const fragment of fragments) {
        if (
          mirrorFaces.has(fragment.quad) &&
          fragment.quad.components?.some(
            (component) => component.type === 'Mirror' && component.enabled !== false
          )
        ) {
          if (!flushStaticFragments()) {
            releaseAcquiredCanvases();
            this.box3dLayerDiagnostics.set(layer, {
              layer,
              cached: false,
              fallbackReason:
                staticBitmapCount >= MAX_RETAINED_BITMAP_COMMANDS_PER_LAYER
                  ? 'retained bitmap command limit exceeded'
                  : 'unavailable canvas',
              visibleFacesCount,
              bspFragmentsCount,
              staticBitmapCommandsCount: 0,
              surfaceEntityCommandsCount: fragments.filter((item) => item.entity).length,
              commandSequence: fragments.map((item) => item.entity?.name || item.quad.name),
              commandSequenceSummary: fragments
                .map((item) => item.entity?.name || item.quad.name)
                .join(' → '),
            });
            return false;
          }
          commands.push({ fragment });
          continue;
        }
        if (!fragment.entity) {
          pendingStaticFragments.push(fragment);
          continue;
        }
        if (!flushStaticFragments()) {
          releaseAcquiredCanvases();
          const fallbackReason =
            staticBitmapCount >= MAX_RETAINED_BITMAP_COMMANDS_PER_LAYER
              ? 'retained bitmap command limit exceeded'
              : 'unavailable canvas';
          this.box3dLayerDiagnostics.set(layer, {
            layer,
            cached: false,
            fallbackReason,
            visibleFacesCount,
            bspFragmentsCount,
            staticBitmapCommandsCount: 0,
            surfaceEntityCommandsCount: fragments.filter((f) => f.entity).length,
            commandSequence: fragments.map((f) => f.entity?.name || f.quad?.name || 'fragment'),
            commandSequenceSummary: fragments
              .map((f) => f.entity?.name || f.quad?.name || 'fragment')
              .join(' → '),
          });
          return false;
        }
        commands.push({ fragment });
      }
      if (!flushStaticFragments()) {
        releaseAcquiredCanvases();
        const fallbackReason =
          staticBitmapCount >= MAX_RETAINED_BITMAP_COMMANDS_PER_LAYER
            ? 'retained bitmap command limit exceeded'
            : 'unavailable canvas';
        this.box3dLayerDiagnostics.set(layer, {
          layer,
          cached: false,
          fallbackReason,
          visibleFacesCount,
          bspFragmentsCount,
          staticBitmapCommandsCount: 0,
          surfaceEntityCommandsCount: fragments.filter((f) => f.entity).length,
          commandSequence: fragments.map((f) => f.entity?.name || f.quad?.name || 'fragment'),
          commandSequenceSummary: fragments
            .map((f) => f.entity?.name || f.quad?.name || 'fragment')
            .join(' → '),
        });
        return false;
      }
      cached = {
        key: dynamicEntityNames.length
          ? `${baseKey}|${getDynamicKey(dynamicEntityNames)}`
          : baseKey,
        baseKey,
        dynamicKey: dynamicEntityNames.length ? getDynamicKey(dynamicEntityNames) : undefined,
        dynamicEntityNames: dynamicEntityNames.length ? dynamicEntityNames : undefined,
        commands,
      };
      this.retainBox3DBitmapCache(layer, cached);
    }

    const commandSequence = cached!.commands.map((c) =>
      c.canvas ? 'bitmap' : c.fragment?.entity?.name || 'entity'
    );

    this.box3dLayerDiagnostics.set(layer, {
      layer,
      cached: true,
      fallbackReason: null,
      visibleFacesCount,
      bspFragmentsCount,
      staticBitmapCommandsCount: cached!.commands.filter((c) => c.canvas).length,
      surfaceEntityCommandsCount: cached!.commands.filter((c) => c.fragment?.entity).length,
      commandSequence,
      commandSequenceSummary: commandSequence.join(' → '),
    });

    for (const command of cached!.commands) {
      if (command.canvas) ctx.drawImage(command.canvas, 0, 0);
      else if (
        command.fragment &&
        (command.fragment.entity ||
          command.fragment.quad.components?.some(
            (component) => component.type === 'Mirror' && component.enabled !== false
          ))
      ) {
        const fragment = command.fragment.fragmented
          ? command.fragment
          : command.fragment.entity
            ? dynamicFragments.get(command.fragment.entity.name) || command.fragment
            : command.fragment;
        this.renderBox3DFragment(ctx, fragment, scene, halfW, halfH, command.fragment.fragmented);
      }
    }
    return true;
  }

  private getBox3DBitmapCacheKey(
    scene: Scene,
    fragments: Box3DFragment[],
    surfaceTopology: string
  ): string {
    const camera = scene.camera;
    return [
      camera.x,
      camera.y,
      camera.zoom,
      scene.box3dPerspective,
      scene.opticalZoom,
      scene.box3dOcclusionMode,
      surfaceTopology,
      ...fragments.map((fragment) => {
        const quad = fragment.quad;
        const mods = this.visualMods.get(fragment.entity || quad);
        return [
          fragment.entity?.name || '',
          ...(mods ? Object.values(mods) : []),
          quad.name,
          quad.components?.some(
            (component) => component.type === 'Mirror' && component.enabled !== false
          ),
          quad.spriteName,
          quad.image?.complete,
          quad.image?.naturalWidth,
          quad.color,
          quad.runtimeOpacity ?? quad.opacity,
          quad.blur,
          quad.brightness,
          quad.saturation,
          quad.contrast,
          quad.hueShift,
          quad.filled,
          quad.isGrid,
          quad.gridLinesX,
          quad.gridLinesY,
          quad.lineWidth,
          quad.gridColor,
          quad.checkerboard,
          quad.secondColor,
          quad.textureMode,
          quad.textureOffsetX,
          quad.textureOffsetY,
          quad.tileScaleX,
          quad.tileScaleY,
          quad.affineTexture,
          quad.separateTextureFiltering,
          quad.farTextureBlurStart,
          quad.farTextureBlur,
          ...fragment.vertices.flatMap((vertex) => [vertex.x, vertex.y, vertex.z]),
        ].join(',');
      }),
    ].join('|');
  }

  private renderBox3DFragment(
    ctx: CanvasRenderingContext2D,
    fragment: Box3DFragment,
    scene: Scene,
    halfW: number,
    halfH: number,
    clipEntity = true
  ): void {
    const entity = fragment.entity || fragment.quad;
    const mirrorHost = fragment.entity || fragment.quad;
    const mirror = mirrorHost.components?.find(
      (component) => component.type === 'Mirror' && component.enabled !== false
    );
    if (mirror?.type === 'Mirror') {
      const clipPolygon = fragment.projected.map((point) => ({
        x: halfW + (point.x - scene.camera.x) * scene.camera.zoom,
        y: halfH + (point.y - scene.camera.y) * scene.camera.zoom,
      }));
      if (
        this.mirrorRenderer.draw(ctx, scene, mirrorHost, mirror, this.visualMods, {
          frameId: this.box3dRenderFrame,
          ...(!fragment.entity || fragment.fragmented ? { clipPolygon } : {}),
        })
      )
        return;
    }
    const profileStarted = this.box3dProfile.enabled ? performance.now() : 0;
    if (this.box3dProfile.enabled) {
      this.box3dProfile.fragmentRenderCalls++;
      if (fragment.quad.spriteName) this.box3dProfile.texturedFragments++;
      if (fragment.quad.isGrid) this.box3dProfile.gridFragments++;
    }
    ctx.save();
    ctx.translate(halfW, halfH);
    ctx.scale(scene.camera.zoom, scene.camera.zoom);
    ctx.translate(-scene.camera.x, -scene.camera.y);
    if (fragment.fragmented || (fragment.entity && clipEntity)) {
      const clipPoints =
        !fragment.entity &&
        (this.visualMods.get(entity)?.opacity ?? entity.runtimeOpacity ?? entity.opacity) >= 1 &&
        (this.visualMods.get(entity)?.blur ?? entity.blur) <= 0 &&
        entity.blendMode === 'source-over'
          ? expandPolygonForCoverage(fragment.projected, 1.25 / scene.camera.zoom)
          : fragment.projected;
      ctx.beginPath();
      clipPoints.forEach((point, index) =>
        index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)
      );
      ctx.closePath();
      ctx.clip();
    }
    if (fragment.entity) {
      const p = fragment.entity.parallax !== undefined ? fragment.entity.parallax : 1;
      ctx.translate(scene.camera.x * (1 - p), scene.camera.y * (1 - p));
    }
    if (this.box3dProfile.enabled) (ctx as any).__box3dProfile = this.box3dProfile;
    if (entity instanceof QuadObject) {
      entity.render(ctx, {
        textureMeshFrameId: this.box3dRenderFrame,
        visualMods: this.visualMods.get(entity),
      });
    } else {
      entity.render(ctx, this.visualMods.get(entity));
    }
    if (this.box3dProfile.enabled) delete (ctx as any).__box3dProfile;
    ctx.restore();
    if (this.box3dProfile.enabled) {
      const elapsed = performance.now() - profileStarted;
      this.box3dProfile.fragmentRenderMs += elapsed;
      if (fragment.quad.spriteName) this.box3dProfile.texturedFragmentMs += elapsed;
      if (fragment.quad.isGrid) this.box3dProfile.gridFragmentMs += elapsed;
    }
  }

  private getQuadBlurBatchKey(entity: Entity): string | null {
    const mods = this.visualMods.get(entity);
    const blur = mods?.blur ?? entity.blur;
    const opacity = mods?.opacity ?? entity.runtimeOpacity ?? entity.opacity;
    const brightness = mods?.brightness ?? entity.brightness;
    const saturation = mods?.saturation ?? entity.saturation;
    const contrast = mods?.contrast ?? entity.contrast;
    const hueShift = mods?.hueShift ?? entity.hueShift;
    if (
      !(entity instanceof QuadObject) ||
      !!entity.dynamicCanvasSource ||
      entity.components?.some(
        (component) => component.type === 'Mirror' && component.enabled !== false
      ) ||
      entity.disabled ||
      entity.visible === false ||
      blur <= 0 ||
      entity.blendMode !== 'screen' ||
      brightness !== 1 ||
      saturation !== 1 ||
      contrast !== 1 ||
      hueShift !== 0
    ) {
      return null;
    }
    return `${blur}:${opacity}`;
  }

  private canRetainFlatQuadBitmap(entity: Entity): entity is QuadObject {
    const frame = entity instanceof QuadObject ? entity.animator?.getCurrentFrame() : null;
    if (
      !(entity instanceof QuadObject) ||
      !!entity.dynamicCanvasSource ||
      entity.components?.some(
        (component) => component.type === 'Mirror' && component.enabled !== false
      ) ||
      typeof document === 'undefined' ||
      entity.disabled ||
      entity.visible === false ||
      entity.box3dHidden ||
      entity.box3dWorldVertices ||
      entity.box3dFaceIndex !== undefined ||
      entity.box3dCameraProjected ||
      entity.receive3DParallax ||
      (!entity.filled && !entity.isGrid && !entity.spriteName) ||
      entity.blendMode !== 'source-over' ||
      ((entity.spriteName || entity.image || entity.animator) &&
        (!entity.spriteName ||
          !entity.image ||
          !frame ||
          ![frame.x, frame.y, frame.w, frame.h, entity.tileScaleX, entity.tileScaleY].every(
            Number.isFinite
          ) ||
          frame.w <= 0 ||
          frame.h <= 0 ||
          getStaticImageCacheToken(entity.image) === null)) ||
      (entity.runtimeOpacity ?? entity.opacity) < 0 ||
      (entity.runtimeOpacity ?? entity.opacity) > 1 ||
      (entity.filled && !/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(entity.color)) ||
      (entity.isGrid && !/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(entity.gridColor)) ||
      (entity.filled &&
        entity.isGrid &&
        entity.checkerboard &&
        !/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(entity.secondColor)) ||
      ![
        entity.scale,
        entity.modelScale,
        entity.subsceneItemScale,
        entity.parallax,
        entity.lineWidth,
        entity.runtimeOpacity ?? entity.opacity,
        entity.blur,
        entity.brightness,
        entity.saturation,
        entity.contrast,
        entity.hueShift,
        entity.perspectiveAmount,
        entity.gridLinesX,
        entity.gridLinesY,
      ].every(Number.isFinite) ||
      (entity.isGrid && entity.lineWidth <= 0) ||
      entity.vertices.length !== 4 ||
      entity.vertices.some(
        ({ x, y, p }) =>
          !Number.isFinite(x) || !Number.isFinite(y) || (p !== undefined && !Number.isFinite(p))
      )
    ) {
      return false;
    }
    return true;
  }

  private getRetainedFlatQuadBitmapKey(
    ctx: CanvasRenderingContext2D,
    scene: Scene,
    quads: QuadObject[]
  ): string | null {
    const transform = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
    const attributes = ctx.getContextAttributes?.();
    if (
      !transform ||
      ![scene.camera.x, scene.camera.y, scene.camera.zoom].every(Number.isFinite) ||
      transform.a !== 1 ||
      transform.b !== 0 ||
      transform.c !== 0 ||
      transform.d !== 1 ||
      (transform.e ?? 0) !== 0 ||
      (transform.f ?? 0) !== 0 ||
      attributes?.willReadFrequently === true ||
      (attributes?.colorSpace && attributes.colorSpace !== 'srgb') ||
      ctx.filter !== 'none' ||
      ctx.globalAlpha !== 1 ||
      ctx.globalCompositeOperation !== 'source-over' ||
      ctx.shadowBlur !== 0 ||
      ctx.shadowColor !== 'rgba(0, 0, 0, 0)' ||
      ctx.shadowOffsetX !== 0 ||
      ctx.shadowOffsetY !== 0
    ) {
      return null;
    }
    return JSON.stringify([
      ctx.canvas.width,
      ctx.canvas.height,
      [transform.a, transform.b, transform.c, transform.d, transform.e ?? 0, transform.f ?? 0],
      ctx.lineCap,
      ctx.lineJoin,
      ctx.miterLimit,
      ctx.lineDashOffset,
      typeof ctx.getLineDash === 'function' ? ctx.getLineDash() : [],
      ctx.imageSmoothingEnabled,
      ctx.imageSmoothingQuality,
      scene.camera.x,
      scene.camera.y,
      scene.camera.zoom,
      scene.opticalZoom,
      scene.box3dPerspective,
      quads.map((quad) => [
        quad.name,
        quad.x,
        quad.y,
        quad.layer,
        quad.sortMode,
        quad.scale,
        quad.modelScale,
        quad.subsceneItemScale,
        quad.parallax,
        quad.color,
        quad.secondColor,
        quad.gridColor,
        quad.lineWidth,
        quad.perspective,
        quad.perspectiveAmount,
        quad.spriteName,
        quad.image ? getStaticImageCacheToken(quad.image) : null,
        quad.animator?.getCurrentFrame(),
        quad.textureMode,
        quad.textureOffsetX,
        quad.textureOffsetY,
        quad.tileScaleX,
        quad.tileScaleY,
        quad.affineTexture,
        quad.separateTextureFiltering,
        quad.farTextureBlurStart,
        quad.farTextureBlur,
        quad.flipX,
        quad.flipY,
        quad.runtimeOpacity ?? quad.opacity,
        quad.blur,
        quad.brightness,
        quad.saturation,
        quad.contrast,
        quad.hueShift,
        quad.blendMode,
        this.visualMods.get(quad),
        quad.filled,
        quad.isGrid,
        quad.gridLinesX,
        quad.gridLinesY,
        quad.checkerboard,
        quad.visible,
        quad.disabled,
        this.sharedQuadEdges.get(quad),
        quad.vertices.map(({ x, y, p }) => [x, y, p ?? 1]),
      ]),
    ]);
  }

  private renderRetainedFlatQuadBitmap(
    ctx: CanvasRenderingContext2D,
    quads: QuadObject[],
    scene: Scene,
    halfW: number,
    halfH: number
  ): void {
    const key = this.getRetainedFlatQuadBitmapKey(ctx, scene, quads);
    if (key === null) {
      for (const quad of quads) this.renderEntity(ctx, quad, scene, halfW, halfH);
      return;
    }

    let cached = this.retainedFlatQuadBitmaps.find(
      (entry) =>
        entry.scene === scene &&
        entry.quads.length === quads.length &&
        entry.quads.every((quad, index) => quad === quads[index])
    );
    if (!cached) {
      cached = { scene, quads: [...quads], key: '', canvas: document.createElement('canvas') };
      this.retainedFlatQuadBitmaps.push(cached);
      if (this.retainedFlatQuadBitmaps.length > MAX_RETAINED_FLAT_QUAD_BITMAPS)
        this.retainedFlatQuadBitmaps.shift();
    }

    if (
      cached.key !== key ||
      cached.canvas.width !== ctx.canvas.width ||
      cached.canvas.height !== ctx.canvas.height
    ) {
      cached.canvas.width = ctx.canvas.width;
      cached.canvas.height = ctx.canvas.height;
      const bitmapCtx = cached.canvas.getContext('2d');
      if (!bitmapCtx) {
        for (const quad of quads) this.renderEntity(ctx, quad, scene, halfW, halfH);
        return;
      }
      bitmapCtx.setTransform(1, 0, 0, 1, 0, 0);
      bitmapCtx.clearRect(0, 0, cached.canvas.width, cached.canvas.height);
      bitmapCtx.lineCap = ctx.lineCap;
      bitmapCtx.lineJoin = ctx.lineJoin;
      bitmapCtx.miterLimit = ctx.miterLimit;
      bitmapCtx.lineDashOffset = ctx.lineDashOffset;
      bitmapCtx.setLineDash(typeof ctx.getLineDash === 'function' ? ctx.getLineDash() : []);
      bitmapCtx.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
      bitmapCtx.imageSmoothingQuality = ctx.imageSmoothingQuality;
      // shortcut: SceneManager renders scenes to unclipped canvases; track clip state if clipped callers are added.
      for (const quad of quads) this.renderEntity(bitmapCtx, quad, scene, halfW, halfH);
      cached.key = key;
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    ctx.drawImage(cached.canvas, 0, 0);
    ctx.restore();
  }

  private renderEntity(
    ctx: CanvasRenderingContext2D,
    entity: Entity,
    scene: Scene,
    halfW: number,
    halfH: number,
    quadOptions?: { skipFilters: boolean; opacity: number; blendMode: GlobalCompositeOperation }
  ): void {
    if (entity.disabled || (entity as any).box3dHidden || entity.visible === false) return;
    const mirror = entity.components?.find(
      (component) => component.type === 'Mirror' && component.enabled !== false
    );
    if (
      mirror?.type === 'Mirror' &&
      this.mirrorRenderer.draw(ctx, scene, entity, mirror, this.visualMods)
    )
      return;
    const p = entity.parallax !== undefined ? entity.parallax : 1;
    ctx.save();
    ctx.translate(halfW, halfH);
    ctx.scale(scene.camera.zoom, scene.camera.zoom);
    ctx.translate(-scene.camera.x * p, -scene.camera.y * p);
    if (entity instanceof QuadObject)
      entity.render(ctx, {
        ...quadOptions,
        sharedEdgeMask: entity.getDynamicCanvasSource()
          ? undefined
          : this.sharedQuadEdges.get(entity),
        visualMods: this.visualMods.get(entity),
      });
    else entity.render(ctx, this.visualMods.get(entity));
    ctx.restore();
  }

  private renderQuadBlurBatch(
    ctx: CanvasRenderingContext2D,
    quads: QuadObject[],
    scene: Scene,
    halfW: number,
    halfH: number
  ): void {
    if (!this.quadBlurCanvas) this.quadBlurCanvas = document.createElement('canvas');
    if (
      this.quadBlurCanvas.width !== ctx.canvas.width ||
      this.quadBlurCanvas.height !== ctx.canvas.height
    ) {
      this.quadBlurCanvas.width = ctx.canvas.width;
      this.quadBlurCanvas.height = ctx.canvas.height;
    }
    const batchCtx = this.quadBlurCanvas.getContext('2d');
    if (!batchCtx) {
      for (const quad of quads) this.renderEntity(ctx, quad, scene, halfW, halfH);
      return;
    }

    batchCtx.setTransform(1, 0, 0, 1, 0, 0);
    batchCtx.clearRect(0, 0, this.quadBlurCanvas.width, this.quadBlurCanvas.height);
    for (const quad of quads) {
      this.renderEntity(batchCtx, quad, scene, halfW, halfH, {
        skipFilters: true,
        opacity: 1,
        blendMode: 'source-over',
      });
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha =
      this.visualMods.get(quads[0])?.opacity ?? quads[0].runtimeOpacity ?? quads[0].opacity;
    ctx.globalCompositeOperation = 'screen';
    ctx.filter = `blur(${(this.visualMods.get(quads[0])?.blur ?? quads[0].blur) * scene.camera.zoom}px)`;
    ctx.drawImage(this.quadBlurCanvas, 0, 0);
    ctx.restore();
  }

  private renderBlurEffect(ctx: CanvasRenderingContext2D) {
    if (!this.blurCanvas) {
      this.blurCanvas = document.createElement('canvas');
    }

    const downsample = 0.1;
    const targetW = Math.floor(ctx.canvas.width * downsample);
    const targetH = Math.floor(ctx.canvas.height * downsample);

    if (this.blurCanvas.width !== targetW || this.blurCanvas.height !== targetH) {
      this.blurCanvas.width = targetW;
      this.blurCanvas.height = targetH;
    }

    const bCtx = this.blurCanvas.getContext('2d');
    if (bCtx) {
      bCtx.imageSmoothingEnabled = true;
      bCtx.drawImage(ctx.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height, 0, 0, targetW, targetH);

      ctx.save();
      ctx.globalAlpha = 1.0;
      ctx.imageSmoothingEnabled = true;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(
        this.blurCanvas,
        0,
        0,
        targetW,
        targetH,
        0,
        0,
        ctx.canvas.width,
        ctx.canvas.height
      );
      ctx.restore();
    }
  }

  private renderDebugPolygon(
    ctx: CanvasRenderingContext2D,
    obj: any,
    scene: Scene,
    fill: string,
    stroke: string
  ) {
    if (!obj.poly || obj.poly.length < 3) return;

    const halfW = ctx.canvas.width / 2;
    const halfH = ctx.canvas.height / 2;
    const p = (obj as any).parallax !== undefined ? (obj as any).parallax : 1.0;

    ctx.save();
    ctx.translate(halfW, halfH);
    ctx.scale(scene.camera.zoom, scene.camera.zoom);
    ctx.translate(-scene.camera.x * p, -scene.camera.y * p);

    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = obj?.disabled ? 1 : 2;

    ctx.beginPath();
    obj.poly.forEach((pt: any, i: number) => {
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    if (fill !== 'transparent') {
      ctx.fill();
    }
    ctx.stroke();

    ctx.restore();
  }
}

/**
 * Returns an entity's Y-ordering anchor in the visual P=1 coordinate space.
 * `null` means a Quad explicitly opted out of depth sorting.
 */
export function getEntityRenderSortY(entity: Entity, camera: { y: number }): number | null {
  let y = entity.y;
  let parallax = entity.parallax !== undefined ? entity.parallax : 1.0;

  if ((entity as any).type === 'Quad') {
    const quad = entity as any;
    if (quad.sortMode === 'ignore') return null;

    const vertexIndex =
      quad.sortMode === 'v0'
        ? 0
        : quad.sortMode === 'v1'
          ? 1
          : quad.sortMode === 'v2'
            ? 2
            : quad.sortMode === 'v3'
              ? 3
              : undefined;
    const vertex =
      vertexIndex !== undefined
        ? (quad.getEffectiveVertices?.() || quad.vertices)[vertexIndex]
        : null;
    if (vertex) {
      y = vertex.y;
      const quadParallax = quad.parallax !== undefined ? quad.parallax : 1.0;
      // Quad vertices render with their local P relative to the Quad's global
      // parallax layer, so depth sorting must use the same effective P.
      parallax = (vertex.p !== undefined ? vertex.p : 1.0) * quadParallax;
    }
  }

  return toVisualScalar(y, camera.y, parallax);
}

function usesManualDepthSort(entity: Entity): boolean {
  return (entity as any).type !== 'Quad' && (entity as any).depthSortMode === 'manual';
}

function usesParallaxDepthSort(entity: Entity): boolean {
  return (
    ((entity as any).type === 'Quad' && (entity as any).sortMode === 'parallax') ||
    ((entity as any).type !== 'Quad' && (entity as any).depthSortMode === 'parallax')
  );
}

function getEntityDepthParallax(entity: Entity): number {
  const parallax = entity.parallax !== undefined ? entity.parallax : 1;
  return Number.isFinite(parallax) ? parallax : 1;
}

export function compareEntitiesForRender(a: Entity, b: Entity, camera: { y: number }): number {
  if (a.layer !== b.layer) return a.layer - b.layer;

  // Box3D faces are a painter's algorithm subset: positive Z is farther, so
  // it must be painted first inside the authored Layer.
  const aBoxDepth = (a as any).box3dDepth;
  const bBoxDepth = (b as any).box3dDepth;
  if (
    Number.isFinite(aBoxDepth) &&
    Number.isFinite(bBoxDepth) &&
    Math.abs(aBoxDepth - bBoxDepth) > 0.000001
  ) {
    return bBoxDepth - aBoxDepth;
  }

  // Manual means Layer is the only authored ordering criterion. Returning zero
  // preserves scene order through the stable render sort.
  if (usesManualDepthSort(a) || usesManualDepthSort(b)) return 0;

  // A parallax-sorted object defines depth independently of screen Y. Lower P
  // is farther away and renders first; higher P is closer and renders over it.
  if (usesParallaxDepthSort(a) || usesParallaxDepthSort(b)) {
    const parallaxDelta = getEntityDepthParallax(a) - getEntityDepthParallax(b);
    if (Math.abs(parallaxDelta) > 0.000001) return parallaxDelta;
  }

  const aSortY = getEntityRenderSortY(a, camera);
  const bSortY = getEntityRenderSortY(b, camera);
  if (aSortY === null && bSortY === null) return 0;
  if (aSortY === null) return -1;
  if (bSortY === null) return 1;
  return aSortY - bSortY;
}
