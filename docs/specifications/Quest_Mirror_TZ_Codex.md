# Quest / Scanline Engine — Mirror component

**Тип задачи:** проектирование, реализация и регрессионная проверка.  
**Область:** 2.5D, Canvas2D, TypeScript, существующий редактор сцен.  
**Reference baseline:** `main`, commit `56626281520aa465d25685ec74f9c15429f1bbf9` (статический анализ). Перед работой проверить актуальную локальную ветку и расхождения с baseline.

## 0. Задание для Codex

Реализовать компонент `Mirror` для `Quad` и `Static`, отображающий динамическое отражение объектов текущей сцены. Система должна использовать существующую модель X/Y/P, существующие directional sprites, правила масштабирования, Quad texture mapping и visual properties. Это не физически полноценный 3D-рендерер, а управляемая автором сцены, геометрически согласованная 2.5D-имитация.

Делать по этапам, каждый этап должен иметь проверяемый результат. Не проводить масштабный рефакторинг без необходимости. Не менять существующее поведение сцены без Mirror. Не менять игровой runtime ради дополнительного рендера. Не вводить универсальные абстракции для гипотетических будущих потребителей: общий механизм динамических текстур допустим, отдельный SurfaceView/Portal framework — нет.

Перед изменением кода изучить `tech-spec.md`, разделы «Сцена и объекты сцены», Quad, Actor и компоненты в `GDD.md`, актуальную реализацию файлов ниже и тесты. Проверить реальные имена, сигнатуры, формат хранения ссылок и порядок вызовов. Приведённые далее имена новых типов и функций — рабочие предложения, не обязательные архитектурные интерфейсы.

### Точки входа в код

- `src/utils/Parallax.ts`: `getParallaxFocalLength`, `unprojectParallaxPoint`, `projectParallaxPoint`, visual/world conversions.
- `src/entities/QuadObject.ts`: `getVisualVertices`, `getEffectiveVertices`, `projectPerspectiveQuad`, `getGridPointAt`, `getSurfaceMetricsAt`, `getParallaxAtGrid`, `resolveBindings`, `renderTexture`, `QuadRenderOptions`.
- `src/entities/Entity.ts`: `render`, `setSprite`, `getRenderedHeight`, размеры, depth scale, visual effects.
- `src/entities/Actor.ts`: `direction`, `state`, `overrideAnimSet`, `updateSpriteForState`, `applySpriteFromSet`.
- `src/core/Animator.ts`: current frame, frame timer, animation frames, duration, loop/playing.
- `src/graphics/SceneRenderer.ts`: `render`, `renderLayer`, `renderEntity`, retained bitmap caches, blur batches, Box3D fragment path.
- `src/graphics/QuadTextureRaster.ts`: CPU inverse homography rasterizer, image/mip caching.
- `src/systems/ThreeDParallaxSystem.ts`, `src/scene/Scene.ts`: resolved surface bindings, depth scaling and camera synchronization.
- `src/systems/ComponentSystem.ts`, `src/entities/SceneObject.ts`: component union, serialization and load conventions.
- `src/components/editor/properties/SectionComponents.tsx`, Quad/Entity properties, existing vertex handles, bindings and selection/copy/paste mechanisms.
- Existing tests under `tests/graphics`, `tests/entities`, `tests/systems`, `tests/scene`, `tests/editor`.

## 1. Scope

Required:

- Mirror on Quad and Static (legacy Entity corresponding to Static where applicable).
- Reflect Actor/Player, Static/Entity and ordinary Quad; honor visibility, disabled state, applicable visual mods, animation and layer rules. Static is assumed to look the same from every direction. No alternative directional sprites for Static.
- Source viewport with four ordered vertices, manually authored or linked to an existing Quad or Static/Entity. Geometry follows references; per-vertex bindings to scene objects/vertices/grid points where appropriate.
- Explicit ordered vertex correspondence, height offset, arbitrary orientation of the mirror and source region; horizontal, vertical and oblique surfaces.
- Dynamic texture clipped to carrier boundaries, correct ordinary scene compositing; standard carrier visual properties apply to reflected image.
- Directional sprite selection for Actor by reflected observer angle; phase synchronization with source animation.
- Visible-mirror culling, reusable buffers, render scale, update mode, diagnostics in editor, serialization and tests.

Out of scope:

- Box3D mode, true 3D meshes, skeletal models, ray tracing, recursive mirrors, multiple bounces, portal rendering, another scene's runtime, new Portal component, changes to existing Portal teleport behavior, gameplay/AI/parser integration, replacement of Canvas2D or CRT. Existing managed Box3D faces/anchors are not supported reflection sources/hosts in this iteration; don't treat them as ordinary Quad silently. No global scene geometry or simulation changes.

## 2. Geometry contract

### 2.1 Coordinate spaces

Use distinct types or documented conversion boundaries for:

1. Authored scene `(x,y,p)` where Quad effective reference P = vertex local P × Quad global P.
2. Resolved visual space (engine-specific; Quad `getVisualVertices()` is *inner* draw space, not final screen space).
3. Main logical canvas pixels, before CRT and UI overlays.
4. Local reconstructed camera-relative pseudo-space `(X,Y,Z)` for Mirror geometry only.
5. Mirror target pixel space / texture coordinates.

At unit perspective strength, for ordinary positive P:

```
F = getParallaxFocalLength()
Q = (x/P, y/P, F/P)
C = (camera.x, camera.y, 0)
q = Q - C
screen = center + camera.zoom * F * (q.x, q.y) / q.z
```

This reduces to the engine's normal `center + zoom * (authored - camera * P)` formula. X right, Y down, Z away from viewer. The reconstruction is not a new game-world coordinate system. `P<=0` or nonfinite is invalid for this model; exclude such objects from spatial reflection (optional authored fill/background remains available). Never divide by zero or substitute a guessed P.

At nonunit perspective strength the current `projectPerspectiveQuad()` uses `d=1/P0-1`, `P_eff=1/(1+s*d)` and limits `s` for the whole Quad near the projection pole. For ordinary Entities, the actual draw path uses runtime P and dimensions, including surface-binding adjustments. Do not mix authored P with projected Quad corners or apply camera/parallax/zoom twice. Extract a small read-only projection helper from existing code if needed to expose final pre-CRT screen position and the effective P **actually used** for each corner. For an Entity use its actual runtime P and draw anchor. For a Quad use its resolved effective vertices, actual outer camera transform and actual effective projection P. At unit strength use existing fast paths and preserve their behavior.

A frame-local reconstruction from actual draw coordinates is:

```
q.x = (screen.x - center.x)/(zoom * P_eff)
q.y = (screen.y - center.y)/(zoom * P_eff)
q.z = F/P_eff
project(q) = center + zoom*F*(q.x,q.y)/q.z
```

The main camera is `(0,0,0)` in this reconstructed space. The helper must round-trip every valid corner/anchor to its main-pass location. Use one immutable frame snapshot after current scene geometry, bindings, camera, scale and animations are resolved. No second update pass. Perspective strength, opticalZoom, per-Quad clamping and arbitrary authored P may make the reconstruction not globally metric-consistent. It is an approximation, not a proof of physical correctness. Verify panning/zoom behavior empirically and document unsupported/inconsistent cases; never silently present unstable results as exact.

### 2.2 Mirror surface

Use the carrier's actual four corners, ordered as in Quad (0,1,2,3; conventional TL,TR,BR,BL), or derive the four corners from Static's actual draw rectangle (bottom-center anchor, rendered width/height, P). The mask follows carrier geometry, not the sprite's alpha contour; a decorative frame can be a separate object. For Static equal P gives a front-parallel pseudo-plane. Oblique physical orientation requires an authored Quad with varying P; merely rotating UVs cannot turn a front-parallel Static into a spatially tilted surface.

Reconstruct mirror corners `m0..m3`. Find a normal from a nondegenerate ordered triangle, normalize it, and verify remaining corner coplanarity with a scale-relative tolerance. For a nonplanar authored Quad, allow a documented best-fit plane for *mild* nonplanarity only, while retaining actual 2D clip geometry; substantial nonplanarity is unsupported (editor warning and carrier's normal visual fallback). Reject self-intersection, collapse, near-zero area, nonfinite values, invalid depth. Orient the normal toward the main viewer; for one-sided mirrors keep a stable authored winding/front convention and hide reflection from the back. Do not use absolute value of signed distances to mask invalid geometry. Avoid abrupt normal flips at grazing angles.

### 2.3 Source viewport and vertex mapping

The viewport is a finite authored region for selecting potential reflection sources. It is not necessarily the same plane as the mirror; e.g., a floor Quad below a wall mirror. It must NOT be interpreted as a literal source image to stretch from floor plane to mirror plane. The renderer projects reflected geometry independently of the viewport's plane.

Manual viewport: four vertices `(x,y,p)` using existing scene-coordinate conventions. Linked Quad: read four current resolved corners and effective P. Linked Static/Entity: use its draw rectangle and P. Prefer referencing a non-rendering helper Quad or inline vertices, do not require a second visible object. A normal linked Quad may also be reflected if it represents actual scenery; a helper-only viewport must not be drawn in the main pass, reflected, or added to navigation/semantic world by Mirror. Do not use `disabled` as the sole mechanism for helper geometry resolution if it prevents resolving bindings.

For inline vertices reuse existing binding vocabulary (`targetName`, `type: vertex|grid`, `index`, `gridU`, `gridV`) when applicable; support Static/Entity corner targets using the engine's established selection geometry. Validate dangling/cyclic references. A Mirror-specific offset may be added without altering ordinary Quad binding behavior.

`vertexMap[i]` identifies the source viewport corner associated with mirror corner i. E.g. a floor viewport's near/wall edge can be registered with mirror lower edge. This map controls authoring correspondence, local axis labels and corner/edge bindings; it does not override the law of reflection or flatten the source region onto the mirror image. Accept cyclic rotations and reversed cyclic orders (8 non-crossing permutations of 4 vertices), reject duplicate/crossed assignments. Draw correspondence lines in editor. A genuinely stylized UV remap is not required now; never introduce a second automatic horizontal flip through the mapping. Mirror tilt is set by carrier X/Y/P geometry, viewport orientation and mapping specify the capture region/registration, not an independent arbitrary optical normal. This interpretation is a deliberate design choice to avoid contradictory projections.

`heightOffset`: signed distance in reconstructed scene units along the reference vertical (+Y is down), default 0. Used for viewport-to-mirror anchor registration: e.g. derived viewport wall edge = corresponding mirror bottom edge + (0,heightOffset,0). Apply exactly once to bound/derived points; already-authored independent linked floor geometry is used as-is (disable this control or make explicit which bound points it affects). Do not translate all reflected sprites by this offset. The mirror surface's actual plane and aperture determine how much of the actor's body is visible. Height can be edited by moving the mirror and/or its viewport anchors. A per-vertex offset is sufficient for other angled relationships; do not build a general constraint solver.

### 2.4 Selecting reflection candidates

Compute a stable local frame on the source viewport plane from mapped edge axes and normal; use its polygon for conservative overlap in local coordinates. For floor capture use the feet/anchor plus footprint and projected body bounds; for vertical/oblique capture use projected sprite or Quad bounds. Include objects intersecting a boundary, not just objects whose anchor lies strictly inside. Source viewport is an authoring restriction: an object outside it may intentionally be absent even if optical rays would include it. Its normal direction is unbounded in MVP (except mirror front-side and aperture checks); optional source-depth range is future work if needed. No main-screen visibility/culling restriction on reflected candidates.

Candidate test: enabled, effectively visible, allowed type/filter, source bounds overlap (including partial overlap), in the reflecting half-space at least in part, possible overlap of reflected projection with aperture. Exclude host, all Mirror components as reflection sources in MVP (no recursion), debug-only and helper-only objects, UI and unrelated transient overlay content. Honor active subscene visibility policy; do not leak hidden content. Normal candidate geometry and visual state are read only. Handle geometry crossing the mirror plane by clipping where feasible; otherwise conservatively skip with a diagnostic (do not render the behind-plane part as if it were in front).

### 2.5 Reflection and aperture

For unit normal `n`, point `m` on mirror plane, reflection operator:

```
reflectPoint(q) = q - 2*dot(q-m,n)*n
reflectVector(v) = v - 2*dot(v,n)*n
virtualObserver = reflectPoint((0,0,0))
```

Reflect either points/vertices into virtual-image space and project using main view OR render from reflected observer with correct handedness. MVP chooses reflected geometry into main view; virtualObserver is used for sprite view selection. Do not perform both transformations.

For a reflected point `q'`, ray from camera to `q'` intersects mirror at

```
t = dot(m,n)/dot(q',n)
r = t*q'
```

Valid optical point has finite denominator, `0<t<1` (tolerance at boundary), positive projection depth; intersection lies inside finite aperture. This is equivalent to projecting `q'` and clipping to the projected mirror silhouette for geometry entirely on the valid side with positive depths. Do not reject a whole object merely because one corner/anchor is outside. Clip triangles/polygons at near plane where supported, otherwise skip degenerate geometry safely. No unbounded projective transforms or NaN.

For reflected Quad: reconstruct four actual corners, reflect them, project with same frame, draw original fill/grid/texture using existing draw primitives and the reflected vertex order; preserve source UVs and mirror handedness. Recompute reflection-local depth. The actual texture or grid must follow the reflected vertices, not a copy of the main-pass screenshot.

### 2.6 Actor and Static billboard geometry

Entities are upright 2D sprites, with anchor at feet/bottom-center. Do not reflect only feet and then draw a full upright sprite regardless of mirror tilt. Compute actual sprite corners first.

Let `a` be reconstructed draw anchor, `p` its runtime effective P, `w,h` actual rendered dimensions in pre-zoom logical units (include current model scale, depth scale, subscene item scale, bound surface zoom factor exactly once). If reflection-specific sprite has a different native size, use original effective scale with its native dimensions, not current sprite width/height forcibly stretched; preserve feet anchor. A Static uses its current visuals and dimensions. Convert to pseudo lengths `W=w/p`, `H=h/p`.

Use world up `U=(0,-1,0)` and `V=normalize(horizontal(virtualObserver-a))` (horizontal means XZ). Billboard right `R=normalize(cross(U,V))`. Construct source billboard corners:

```
bL = a - R*W/2
bR = a + R*W/2
tL = bL + U*H
tR = bR + U*H
```

Reflect these corners and project. A horizontal reflecting surface naturally reflects the vertical extent downwards; no separate unconditional `flipY`. Vertical/oblique surfaces naturally change projected handedness. When V is degenerate (e.g. viewer directly overhead), keep deterministic fallback orientation using main-view horizontal axis / viewport reference; use stable direction fallback. Sprites cannot represent top/bottom views with only four directions, so this is deliberately approximate for horizontal/strongly tilted mirrors. Use current scale as authoritative art size; do not recompute the original entity's depth scaling at reflected Y or multiply by P twice. Reflected image size changes with reflected depth through projection. For identical sprite and front-facing main view at identity/no mirror transform, geometry must reproduce original dimensions.

### 2.7 Actor direction

Actor has 4 directions and no continuous physical yaw. In the baseline engine direction may come from world XY movement or raw perspective-walk controls. Define explicit default convention in reconstructed horizontal XZ space:

```
right=(+1,0,0), left=(-1,0,0)
up=(0,0,+1), down=(0,0,-1)
```

These are semantic directions, not arbitrary 2D screen vectors reinterpreted as XYZ. If an actual surface-local direction mapping is available and necessary for perspective-walk, use the same local axes as movement, with explicit tests; do not derive yaw from camera motion or from latest velocity (idle actor still has direction). MVP global convention is required and must be documented as approximation for unusual surfaces.

Given semantic heading h, compute view components `front=dot(h,V)`, `side=dot(h,R)`. If `abs(front)>=abs(side)`, choose `down` for front>=0 else `up`; otherwise `right` for side>=0 else `left`. Tie handling deterministic. Optional small hysteresis per mirror/actor if visual testing shows boundary flicker; never change actor.direction. If V invalid use a stable deterministic fallback. These are **source sprite directions before mirror geometry reverses handedness**. The resulting apparent direction can differ. The sprite resolver's normal missing-left/right asset fallback flip is independent of reflection and must be composed exactly once; do not apply another mirror flip after reflecting the billboard corners.

Extract pure directional asset selection from Actor's existing `applySpriteFromSet` logic. Keep existing main behavior unchanged including `overrideAnimSet`, state/idle fallback and missing opposite direction. Load alternate sprite via existing asset loader/cache, preload or cache lazily; no `setSprite`, `setDirection`, new live Actor, source `Animator.play/update` or writes to game state during mirror rendering. Asset load completion must invalidate mirror output; missing asset uses deterministic documented fallback and must not flicker or produce exceptions.

For an active animation with N frames, duration D>0, source frame i, timer t, normalized cycle phase is `phi=(i+clamp(t/D,0,1))/N` (loop wrap where appropriate, clamp completed nonloop at end). Alternate direction frame index `min(Nalt-1,floor(phi*Nalt))`. For same asset prefer original exact frame. For paused/finished animation preserve visual phase; missing/one-frame/invalid durations use safe fallback. Do not maintain a separate walking animation clock. Never change source dimensions or animator.

### 2.8 Sorting and occlusion

Draw into mirror pass using reflected view depth (virtual-image camera Z / view-space depth), far-to-near, stable ties via existing layer/order convention. Authored layers remain semantic draw-priority groups; don't globally resort unrelated layers. For upright sprites use anchor/representative depth, for Quad use appropriate representative vertices or clipped depth. This is approximate painter sorting; intersecting objects, nonplanar quads, billboards and arbitrary manual layers cannot be solved universally without more geometry. No BSP/Box3D dependency. Support basic floor/wall/actor overlap with tests; document counterexamples. A reflection can contain off-main-screen objects. Main-pass occlusion of the *mirror carrier* stays in existing painter order, not a final overlay.

## 3. Render architecture

### 3.1 Dynamic texture source (independent first step)

Introduce minimal internal source abstraction (e.g. `CanvasImageSource` + source dimensions/frame + content revision + dynamic flag). Existing sprite path becomes compatible without changing rendering behavior. Static can use drawImage with existing transform; Quad reuses affine/mesh mapping and clip. Do not encode canvases to PNG/Data URL or create HTMLImageElement every frame. Reuse canvases; image loading remains existing path. Prefer Canvas2D affine/projective mesh for dynamic sources. HQ CPU inverse homography currently accepts HTMLImageElement and caches mips by image/currentSrc/frame; either explicitly bypass HQ for dynamic textures in MVP or implement correct revision-keyed invalidation, with benchmark. Never read old cached pixels from changed canvas.

### 3.2 Render pass context

Existing `Entity.render` and `QuadObject.render` read scene.camera for culling; `SceneRenderer.renderEntity` uses camera transform; editor debug can be drawn inside Entity.render. A separate Canvas alone is insufficient. Add smallest explicit read-only pass context or drawing helpers to render resolved geometry/frame/visual state, suppress main camera culling/debug in mirror pass and support projected corner overrides. Do not swap scene.camera, call Scene.update, re-run ComponentSystem, update animators or clone/mutate entities. Keep original calls as default. Reuse core drawing primitives/effect semantics; don't fork full SceneRenderer.

### 3.3 MirrorRenderer

During current render frame (after geometry synchronization and visualMods resolution) identify valid, visible Mirror hosts. Prepare reflection texture lazily before host is drawn, or in one preparation pass. Use existing main-camera snapshot. For each host resolve geometry, select candidates, build reflection draw commands, sort, render to a reused local Canvas, then supply texture to normal host draw at its painter position. Cache commands/resources only while their dependencies are valid.

MVP target is screen-aligned crop of the actual projected aperture bounding rectangle, clipped to logical canvas. Project mirrored geometry into this local target (`local=(screen-cropOrigin)*renderScale`). Composite as dynamic texture in matching screen-space coordinates, clipped to the actual host silhouette. In Quad pipeline use screen-space source subquad / identity registration rather than stretching entire bounding box to the slanted Quad. If an implementation instead rectifies to unit UV using inverse host homography, apply forward homography exactly once on final draw; avoid double projection and double mirroring. Target should be transparent or use configured carrier base color for uncovered areas, with documented order. Frame/outline/grid behavior follows host existing draw semantics (frame decoration may be separate object). The output need not be a rectangular image squeezed into the whole mirror: its contents are registered to the projected aperture. This is key for spatial correctness.

Apply each reflected entity's ordinary visual properties while building reflection. Apply the host's resolved opacity, blur, brightness, saturation, contrast, hue and blend mode once to the complete mirror result at scene composition. Do not apply host blend per reflected sprite. Final clip after blur prevents spill beyond carrier (pad internal filter source if necessary). No CRT/UI/editor overlays in texture; global CRT applied once after normal scene composition. Transparent regions/base fill must have a consistent contract; tests for transparent and opaque hosts.

### 3.4 Cache and lifecycle

- Explicitly exclude Mirror hosts from retained flat Quad bitmaps and incompatible blur batching or provide revision-aware dynamic command path; ensure texture not frozen while actors animate. Existing static caches unaffected for other objects.
- No recursion; never call full SceneRenderer.render from mirror pass. Reuse canvases per mirror, reallocate only on size change (bucket dimensions if useful). Release references when component/scene removed. Avoid full-frame offscreen targets and per-frame GPU->CPU pixel reads on default path.
- Skip host fully outside main canvas, invisible/disabled/back-facing, invalid or subpixel collapsed. Source entities are independently culled only against reflection region.
- `renderScale` default 1 at logical resolution, options 0.25/0.5/1/2 or sensible numeric range. Clamp dimensions/pixel budget to avoid huge allocations. Use actual crop even at extreme zoom, no full bounding rectangle outside screen allocation. Nearest/smooth according to existing texture policy.
- `reflectionScale` default 1, range 0.5–2. Scales reflected Actor and Static billboards around their projected feet, so changing size does not amplify their movement or detach them from projected support. Reflected Quad geometry, clipping geometry, and the mirror aperture are not scaled. This sprite-size control is distinct from `renderScale`, which controls raster resolution. Existing serialized `reflectionScale` values keep the same field name and range.
- `updateMode`: every frame (default), on change, 30 FPS, 15 FPS. On-change needs dependencies: source visibility/geometry/frame/assets/visual mods/layer, viewport/bindings/host geometry, camera/zoom, target dimensions, effective depth scaling. If reliable dirty tracking unavailable, conservatively redraw; no stale texture. Rate-limited animation may reuse previous image, but current aperture/occlusion must remain valid; on camera/host/viewport transform changes refresh immediately or reproject correctly, no old screen crop pasted at wrong position.
- Missing references/invalid geometry: normal host visual fallback, warning in editor, no runtime exception. Avoid spam logs. Add diagnostics for visible mirrors, candidate/drawn count, target pixels, updates/cache skips and measured CPU pass times where appropriate. CPU submission timings not GPU completion timings; do not invent performance numbers.

## 4. Component and editor

Proposed serializable fields (adapt naming and identifiers to existing component conventions):

```ts
interface MirrorComponent {
  type: 'Mirror';
  enabled?: boolean; // default true, if consistent with existing components
  viewport: {
    kind: 'manual' | 'linked';
    vertices?: MirrorViewportVertex[]; // exactly 4, explicit P convention
    targetId?: string; // actual scene reference format, not a new ID system
  };
  vertexMap: [number, number, number, number];
  heightOffset: number; // default 0; bound/derived anchor offset only
  reflectActors: boolean; // true
  reflectStatics: boolean; // true
  reflectQuads: boolean; // true
  renderScale: number; // 1
  reflectionScale?: number; // 1; reflected Actor/Static billboard size around projected feet, 0.5–2
  updateMode: 'everyFrame' | 'onChange' | 'fps30' | 'fps15';
}
```

`MirrorViewportVertex` uses x/y/effective P and optional existing vertex/grid/Entity-corner reference + explicit offset. For linked targets derive corners read-only; do not modify their geometry. No new fields for standard visual properties. No 3D mode, no reflection toggle that turns Mirror into a visual portal, no recursive flag. Editor-only debug toggle is not runtime semantic state.

Properties: Add Component > Mirror for Quad/Static only; single instance per host. Source viewport (manual / linked Quad or Static), target picker, four corner correspondence controls, height offset, type filters, render scale, update mode; show current diagnostics. Editor draw orange viewport outline, ordered V0..V3 and carrier M0..M3 handles, optional correspondence lines, relevant axes and warning state; selectable/editable when host selected, no interference with game navigation. Reuse vertex/grid snapping and binding UX where possible. Manual viewport can initialize from host rectangle/Quad with editable P; automatic optical capture-volume generation is deferred. Height/offset disabled when not used by independent linked geometry. Persist via existing scene JSON component system, validate legacy scenes unchanged, handle rename/delete, duplicate/prefab/copy-paste reference remapping as existing scene objects do. No parser text assets generated for helper-only viewport.

## 5. Implementation stages and acceptance gates

### Stage A — projection contract + DynamicTextureSource

1. Inspect baseline vs local main, identify exact projection/culling/render and cache paths. Write short implementation note before edits; record deviations from this spec if necessary.
2. Add read-only helpers to obtain actual frame geometry and effective P; test round-trip at zoom=1, nonunit zoom, opticalZoom, nonunit global P and varying vertex P. Confirm proper camera origin and no double compensation.
3. Add dynamic Canvas source to Static and Quad. Small test canvas changes color/pattern every frame, rectangular and trapezoid cases. Demonstrate clipping/effects and absence of stale bitmap/HQ cache. Run existing rendering tests.

### Stage B — Mirror geometry and first visible reflection

1. Implement pure math (plane, reflection, ray/aperture, source overlap, winding, projection, invalid-input handling). Unit tests without Scene/DOM where possible.
2. Implement manual/linked viewport resolution and registration. Add MirrorRenderer using read-only snapshots and regular draw order. Initially Static and simple filled/textured Quad; then Actor billboard even with current sprite to validate geometry.
3. Show test wall mirror and floor mirror, partial body clipping, camera pan/zoom, nonrectangular carrier, arbitrary oblique source/host. Prove no source mutation and no recursive rendering.

### Stage C — Actor direction and animation

Pure sprite resolver preserving main behavior, directional asset load/cache, phase mapping. Demonstrate four directions, side-to-back change from movement with fixed heading, asymmetric sprite marker to catch double flip, walking and custom animation. Multiple mirrors may show different views of one Actor in one frame. Missing direction/unequal frame counts tested.

### Stage D — editor, serialization, complete integration

Add component and viewport editing/bindings, mapping, height registration, runtime preview, filters and settings. Save/reload, move linked viewport/host, rename/delete, duplicate/prefab behavior. Existing scene and Portal semantics unchanged. Update GDD and tech-spec with actual implemented behavior, defaults, limitations and examples.

### Stage E — correctness and optimization

Run repo's actual test/lint/typecheck commands (inspect package.json); add dedicated math and renderer unit tests, editor tests and interactive/Playwright scene if repo supports. Profile same test scene with mirror off/on, camera stationary/moving, actors animated, several mirrors and renderScale/updateMode variations. Report conditions, observed frame times/CPU phase timings, allocation behavior and any unsupported path; no fixed FPS promise. Optimize only measured bottlenecks. No unrelated refactor.

## 6. Required test cases

### Math

- Reflection twice restores original point/vector within tolerance. Point on plane unchanged; signed distance reverses. Unit normal and front-side handling. Invalid/nonfinite/zero P, near plane, zero area, nonplanarity, crossed vertex map.
- Main-view round-trip for Static and Quad corners at P=0.5, 1, 2 (including actual pole/strength clamp behavior), global/local P product, nonzero camera, zoom and opticalZoom. Validate existing tests and no baseline shift.
- Side-to-back example in reconstructed XZ: camera C=(0,0,0); mirror plane X+3Z=20 (normal proportional to (1,0,3)); reflected observer C'=(4,0,12). Actor facing down, h=(0,0,-1), first anchor A=(-3,0,7), then A=(-3,0,2). Both are in camera-facing half-space. First pre-reflection sprite direction left (apparent screen-right in this example); second up. Confirm separately with aperture wide enough and valid positive depth. This is a math fixture, not a claim about exact screenshot geometry.
- Finite aperture clips portions rather than requiring anchor inside. Horizontal plane changes reflected sprite vertical orientation by geometry; oblique plane changes projected corners. No double X/Y flip, no second homography.
- Depth ratio test: when source and reflected billboard are front-parallel, reflected pre-zoom height = source pre-zoom height × source depth / reflected depth. No second depth scale. Different native directional dimensions preserve scale and feet anchor.
- Direction thresholds and tie determinism; missing left/right fallback + reflection handedness with asymmetric marker; phase mapping with unequal frames, paused and finished nonloop animation.

### Scene/rendering

- Recreate user reference scene: wall, grid floor with 3d-parallax and optional Depth scaling controller, orange source viewport, raised mirror, Actor (Linda asset if available). Walk in X/Y and rotate all four directions. Tune authored geometry (not hardcode direction by Y) until side-to-back effect is visible for a relevant camera/actor path; document actual fixture coordinates.
- Same test with mirror height varied, source viewport linked to Quad and then independent manual viewport; correspondence/bindings follow anchors once, no offset double-application.
- Static/Entity mirror, horizontal floor Quad mirror, diagonal/oblique Quad mirror; actual clip including blur, opacity, desaturation, brightness, contrast, hue, blend; moving Quad reflected with texture/grid; transparent and opaque host behavior.
- Main actor may be off-screen but reflected; foreground main object occludes mirror; source floor/actor/basic wall reflected in correct depth order. Check that hiding/disabling source, changing sprite/frame/state or moving source invalidates texture. Hidden subscene/overlay not leaked.
- Actor partly inside source viewport, feet outside but projected bounds overlap; clipping remains continuous. Invalid source reference fallback. Multiple mirrors no recursion. Camera near grazing angle: no NaN, runaway texture size or flicker from invalid matrices.
- Camera pan/zoom does not detach reflection from host or move attached entities. Controller and ignoreScaling behavior respects current rendered size; camera motion alone not mistaken for actor direction. Update rate limitations do not misregister old screen-space crop.
- Compare pre-CRT output, then actual CRT output. CRT and editor overlays applied exactly once/outside reflection. No input event, parser note, NPC wake, collision, animation or simulation side effects from reflection pass. Serialize source runtime state before/after render (allow only existing benign renderer caches), verify Actor direction/sprite/state/animator and camera unchanged.
- Save/reload existing scene and Mirror scene; duplicate/prefab references; remove host, scene reload buffer cleanup. No regression in ordinary Quad retained cache, normal Actor selection, existing Portal teleport or other components. Add regression tests for frozen dynamic textures.

## 7. Definition of done and report

Working Mirror component on Static and Quad with actual live reflection from the same scene, manually editable/linked viewport, vertex mapping/height registration, Actor direction/phase, Static and ordinary Quad, clipping, standard visual properties, resource/cache behavior and test scene. All applicable automated tests pass or any pre-existing failures are identified and isolated. Document implementation and known approximation limits (P not a universal metric depth, optical/zoom special paths, authoring geometry, sprites lack top/bottom view, painter sorting, nonplanar/invalid cases, no recursion/Box3D).

Deliver actual changed files, concise summary per stage, test commands/results, screenshot or recording of fixture if tooling permits, and measured performance observations if executed. State any deviations, unresolved issues or tests not run explicitly. Do not claim physical correctness or measured FPS without evidence. If a geometric assumption fails in the existing engine, isolate a minimal repro and propose the smallest correction; don't silently change projection semantics or add 3D/Portal architecture. Do not push commits without the user's explicit instruction; local changes and tests are the scope.

