# Scanline Engine вЂ” Technical Specification

> **Last audited**: 2026-12-17 (targeted review of the source map and platform/3D entries).

---

## 1. Architecture Overview

The Scanline Engine is a 2.5D retro-style adventure game engine built on a modern web stack. It emulates the aesthetics of early Sierra / LucasArts games while supporting complex semantic gameplay, AI-driven NPC behaviour, and an integrated visual editor.

### 1.1 Core Stack

| Layer | Technology |
| ------- | ----------- |
| Framework | **React 19 + Vite 7** |
| Language | **TypeScript ~5.9** |
| Rendering | HTML5 Canvas (game) + React DOM (editor UI) |
| State вЂ” Engine | Direct mutation of `Game` singleton + domain-specific service singletons |
| State вЂ” UI | Local React state + **Zustand 5** for ephemeral editor state |
| Styling | Vanilla CSS (no Tailwind) |
| Local ML Inference | **onnxruntime-web 1.27** (WASM backend) |
| NLP helpers | **@nlpjs** (noun phrase extraction, language detection) |
| Build output | Vite SPA в†’ `/dist`; optional Tauri native shell |
| Tests | **Vitest 4** |

### 1.2 Design Patterns

- **Domain Service Decomposition**: Core logic extracted from the `Game` monolith into dedicated services (`GameSemanticAPI`, `InventoryManager`, `ActorNavigationService`, `ComponentSystem`, `StateEventSystem`, `SoundManager`, etc.).
- **IGame Interface**: All runtime services depend on `src/core/IGame.ts`, not the concrete `Game` class, enabling isolated unit testing without a full engine context.
- **Semantic-Driven World Model**: The game world's behaviour is driven by Text Assets (TA) вЂ” external `.json` files that define descriptions, synonyms, tags, relation facts, authored commands, and failure messages. Engine code is decoupled from authored text.
- **Facade Pattern**: `SceneEditor` / `vetool.tsx` acts as a central editor facade, delegating operations to specialized managers.
- **Descriptive Renderer**: `SceneRenderer` renders the current `Scene + Context` and keeps invalidation-safe caches for static Box3D layers.
- **Platform Adapter**: `src/platform/fileApi.ts` transparently routes file I/O to either the Vite dev middleware or Tauri's native Rust commands.

---

## 2. Source Map (`src/`)

For new developers or AI agents вЂ” functional map of the `src/` directory:

### `src/core/` вЂ” Engine Core

| File | Role |
| ------ | ------ |
| `Game.ts` | Central game loop, systems wiring, global state holder; ACC completion/title insertion API |
| `IGame.ts` | Interface contract consumed by all services (enables testability) |
| `Console.ts` | In-game text console UI and message queue |
| `TextAssetManager.ts` | Loads and caches `.json` text assets; drives TA-Driven world model |
| `ScriptAPI.ts` | Public scripting surface for authored event scripts |
| `ScriptRegistry.ts` | Registers and invokes authored game scripts |
| `AssetLoader.ts` | Image, audio, and scene asset loading pipeline |
| `Input.ts` | Keyboard, mouse, pointer input abstraction |
| `displaySettings.ts` | Настройка `commandAutocompletion` (по умолчанию включена) |

### `src/mechanics/` вЂ” Parser, LLM, NPC

| File / Dir | Role |
| ------------ | ------ |
| `Parser.ts` | Stage-1 deterministic text parser; rule-based verb + NLP cascade |
| `NlpCascade.ts` | NLP.js integration (noun phrase extraction, synonym matching) |
| `LlmCascade.ts` | Stage-2 LLM Game Master cascade (parser fallback, post-API recovery) |
| `ParserWorldModelBuilder.ts` | Builds the semantic world model snapshot for the LLM parser prompt |
| `NpcPuppetMaster.ts` | Autonomous NPC planning system (batch + individual wake triggers, multi-step plans, strategy, hybrid SLM routing) |
| `NpcWorldModelBuilder.ts` | Builds `NpcWorldModel` / `NpcActorContext` for each NPC |
| `ActorPlanExecutor.ts` | Executes typed `NpcPlanStep[]` (MOVE_TO, TAKE, PUT, COMMAND, SAY, вЂ¦) |
| `ActorCommandExecutor.ts` | Runs authored commands defined in Text Assets |
| `CommandKnowledge.ts` | Изученные выражения и шаблоны, а также раскрытые названия с идентичностью сцены/объекта |
| `CommandCompletion.ts`, `CommandCompletionSession.ts` | Контекстные варианты и сессия перебора, восстановления и замены фрагмента |
| `parserTypes.ts` | Parser DSL type definitions |
| `npcTypes.ts` | NPC plan, world model, and trigger type definitions |
| `llm/ILlmProvider.ts` | LLM provider abstraction interface |
| `llm/AnthropicProvider.ts` | Claude API via `/api/llm` proxy |
| `llm/OllamaProvider.ts` | Local Ollama OpenAI-compatible endpoint |
| `slm/` | **Hybrid SLM subsystem** вЂ” see В§4.3 and `docs/npc-pm-slm.md` |

### `src/systems/` вЂ” Gameplay Services

| File | Role |
| ------ | ------ |
| `GameSemanticAPI.ts` | Actor-aware semantic verbs: `look`, `examine`, `take`, `put`, `open`, `close`, `use` |
| `InventoryManager.ts` | Player + NPC inventory, container logic, spatial rules |
| `ActorNavigationService.ts` | A* approach planning, reachability checks, teleport plans |
| `ActorWorldQuery.ts` | Read-only spatial queries used by NPC and parser world models |
| `ComponentSystem.ts` | Component lifecycle: State, Switch, Subscene, InventoryContainer, Exit |
| `StateEventSystem.ts` | Type-safe state mutation + script dispatch on state change |
| `SoundManager.ts` | Spatial audio pipeline (Web Audio API, reverb, proximity EQ) |
| `ShadowSystem.ts` | Actor shadow depth-scaling and shape caching |
| `ThreeDParallaxSystem.ts` | Maps managed Box3D Quad surface points to physical positions and depth for attached entities |
| `BackfaceSystem.ts` | Sprite backface flipping for directional actors |

### `src/scene/` вЂ” Scene & Spatial Hierarchy

| File | Role |
| ------ | ------ |
| `Scene.ts` | Main scene data structure; `isWalkable` вЂ” the single collision oracle |
| `SceneManager.ts` | Scene transitions, cross-scene continuations, active scene lifecycle |
| `SceneInteraction.ts` | Interaction distance checks and entity picking |
| `SceneSpatialValidator.ts` | Topology enforcement (no recursive containment, relation rules) |
| `SceneLog.ts` | Per-scene event log (speech + action entries); NPC read cursor per actor |
| `SceneTextLayer.ts` | Subscene hierarchy resolution and text layer access |
| `SceneCamera.ts` | Camera position and viewport math |
| `SceneSubscene.ts` | Subscene open/close lifecycle |

### `src/entities/` вЂ” Visual Objects

| File | Role |
| ------ | ------ |
| `Entity.ts` | Base class: Transform, Visuals, Parallax, serialization |
| `Actor.ts` | `Entity` + pathfinding (`moveTo`), animation sets, directional sprites |
| `QuadObject.ts` | Perspective polygon objects (walls, floors) with per-vertex parallax |
| `Box3DObject.ts` | Shared-XYZ frustum geometry, Scene camera projection, managed Quad faces, BSP fragments, raycast and surface anchors |
| `Box3D.template.json` | Default serialized `Box3D` plus the fixed six numeric face indices |
| `Walkbox.ts` | Walkable floor area polygon |
| `Triggerbox.ts` | Script-triggering overlap zone |
| `Folder.ts` | Logical grouping entity |

### `src/platform/` вЂ” Platform Abstraction

| File | Role |
|------|------|
| `fileApi.ts` | Routes file operations to Vite development middleware, Node.js filesystem in tests, or Tauri Rust commands; emits file changes for live reload |

### `src/editor/`, `src/components/`, `vetool.tsx` вЂ” Editor UI

React-based visual editor: scene tree (HierarchyPanel), properties inspector (PropertiesPanel), sprite sheet editor, walkbox/triggerbox painting tools.

### Box3D / 3D System Code Guide

The detailed subsystem contract is [`3dSys.md`](3dSys.md). Start with these integration points:

| File | 3D responsibility |
| ------ | ------------------- |
| `src/entities/Box3DObject.ts` | Eight-vertex frustum, `Z → Y → X` transform, shared Scene projection, face synchronization, cached BSP fragments, raycast and attached-surface anchors |
| `src/entities/QuadObject.ts` | Managed-face metadata, per-frame reuse of full-face projective texture meshes across BSP fragments, and the `box3dCameraProjected` path that prevents a second Quad parallax pass |
| `src/scene/Scene.ts` | Serializable `box3dPerspective` and `box3dOcclusionMode`; face sync before components and after Camera update |
| `src/scene/SceneManager.ts` | `Box3D` JSON loading and restoration of missing numeric faces |
| `src/graphics/SceneRenderer.ts` | Per-Layer Box3D batching, exact/fast occlusion, retained static bitmap layers, BSP drawing, per-frame profiling and texture-mesh frame tokens, alpha/open-face behavior and direct Quad render for unsplit faces |
| `src/scene/SceneInteraction.ts` | Runtime picking through the shared physical 3D raycast |
| `src/systems/ThreeDParallaxSystem.ts` | Grid-to-physical-plane anchors and true-depth rendering of Entity attached to managed faces |
| `src/tools/SceneEditor.ts` | Unified creation/deletion, vertex/axis overlay |
| `src/tools/editor/EditorTransformManager.ts` | Box/face mouse manipulation and editor raycast selection |
| `src/tools/editor/EditorSelectionManager.ts` | Recursive Box/faces/descendants copy, duplicate, paste and prefab remapping |
| `src/components/editor/properties/Box3DProperties.tsx` | Parent Transform 3D / Frustum and per-Box occlusion controls |
| `src/components/editor/properties/SceneProperties.tsx` | Shared Scene `3D Perspective` and `3D Occlusion` controls |
| `tests/entities/box3d-object.test.ts` | Main geometry, projection, BSP, raycast and degenerate-shape regression suite |

---

## 3. Engine Systems

### 3.1 Navigation & Pathfinding

Actor movement (`Actor.moveTo`) uses **A\* grid pathfinding** via `ActorNavigationService`.

- **Single Collision Oracle**: `Scene.isWalkable(x, y)` вЂ” the only source of truth for walkbox and obstacle checks.
- **Approach Planning**: `planApproach(actor, target)` returns `already_reachable | route_available | unreachable` before committing movement.
- **Teleport Plans**: `planLocalTeleport` finds the nearest scene Exit and pre-plans a two-leg route (approach в†’ traverse) for cross-scene NPC movement.
- **Failure Reporting**: Impossible destinations are reported immediately; mid-route blockage is detected and reported as `route_invalidated`.

### 3.2 Rendering Pipeline

`SceneRenderer.ts` renders the current runtime state from the `Scene`. It does not own a separate scene model, but retains invalidation-safe bitmap caches for static Box3D layers.

### Mirror component

`MirrorRenderer` draws an enabled `Mirror` component on a `QuadObject` or `Static` host as a bounded canvas reflection pass, clipped to the host's front-facing aperture. A Box3D-managed Quad face can be a host. Its physical world corners are converted to the shared parallax frame with `Fframe = Fbox / perspective`, where `Fbox` includes the current camera and optical-zoom state. This reproduces Box3D screen projection while preserving physical depth for reflection math; perspective `0` is unsupported because orthographic projection loses the needed depth and the host falls back to its ordinary visual. Box3D host approach axes retain XYZ, while ordinary hosts use horizontal XZ axes. It clips crossing Quads to the front of the optical plane while retaining the four original texture corners. It reflects eligible scene objects in the authored viewport and composites the cached crop with the host's visual effects and blend mode. Reflection rendering is read-only: it does not advance source animation or mutate scene objects. For Actors and Statics standing on a Quad, the mirror samples inverse depth at the base from the projected support triangles. With a Depth scaling controller, the reflection axis blends the walking scale for lateral reflection with the minimum reference scale for frontal reflection. The configured approach axis takes precedence over the optical plane normal. The ratio of support depth to reflected depth scales the result. Preserve Sprite Aspect projects the full sprite dimensions around the reflected base. When the support and mirror normals have absolute dot product at least 0.98, a base behind the mirror by up to 5% of the longest support edge is projected onto the mirror along the camera ray. This precedes visibility checks. Contact with the mirror plane is allowed for Actor feet. The walking state is unchanged. Actors, Statics, and Quads can be included independently; the default flags include all three. The component defaults are an identity corner map, zero height offset, render scale `1`, and `everyFrame` updates.

The viewport can link to a named Static/Quad or store four manual corners. Manual corners may bind to another Quad's vertex or grid point and carry per-corner XYZ offsets; the component height offset applies to bound corners. Missing, invalid, cyclic, or unsupported bindings invalidate the viewport and cause the host visual fallback. Linked viewport targets are resolved by scene entity name at render time. The editor exposes these settings, warns about missing or cyclic Quad references, and draws a selected-host overlay with the viewport, optical plane, and per-host render/cache diagnostics. If the last reflection pass failed, the overlay shows `Mirror render failed: <failureReason>`; a successful draw or cache composite clears that reason. Stable reasons are `invalid-input`, `host-geometry-invalid`, `crop-invalid`, `cache-target-unavailable`, `cache-composite-failed`, `command-build-failed`, `invalid-frame`, `target-unavailable`, `invalid-host-visuals`, `target-render-failed`, and `host-composite-failed`. In manual mode, dragging an unbound viewport handle edits its X/Y while preserving P; bound handles stay read-only, and the gesture is routed before ordinary object movement.

The host front face is the visible aperture and clipping boundary. It is independent of both the source viewport (which selects candidate scene geometry) and the optical plane (which determines reflection). With `opticalPlane` absent, the host aperture geometry supplies the plane. `{ kind: 'viewportEdge', edge }` selects edge 0–3 in the resolved viewport corner order (V0–V1, V1–V2, V2–V3, V3–V0) and extrudes it vertically in world Y to form a plane. `{ kind: 'linkedQuad', targetName }` derives the plane from the named Quad's geometry; the linked Quad must be distinct from the host. This supports a floor viewport and a separate wall Quad as the optical plane. Candidate polygons wholly coplanar with the optical plane are rejected using a scale-relative tolerance of 0.5% of the polygon's longest edge; front-side polygons that touch the plane, such as a floor meeting a wall mirror, remain eligible. Optional `registrationOffset: { x, y }` calibrates projected reflection placement in logical-canvas pixels after physical reflection and before aperture clipping; omitted values default to zero and never alter the host aperture or source geometry. The visible host still clips the final image in every mode.

Optional `wetSurface` stores wet-reflection settings on the Mirror component. Old scenes may omit the block; when present, `enabled` defaults to false. The Wet Asphalt preset uses reflection opacity `0.45`, blur radii `(0, 6)`, distortion amplitudes `(3, 1)`, and unit UV scales. Blur and distortion values are logical pixels and are bounded to 0–64; opacity is bounded to 0–1; UV scales are bounded to 0.01–64. `distortionMap` and `wetnessMap` independently accept `builtin`, `none`, or a project resource path. If a resource cannot be loaded or read, the renderer uses the corresponding built-in map and reports a warning while retaining the authored path. The effect is opt-in and does not change ordinary Mirror output when disabled.

The `cor3` `elevator-door` example uses `cor_floor_right` as its linked source viewport and `Quad_95` as its linked optical plane. In authoring, keep `elevator-door` as the visible host, choose the floor Quad for viewport content, then choose the separate vertical Quad for plane orientation.

Reflection reverses only displacement normal to the optical plane; displacement tangent to the plane is preserved. Therefore an actor approaching an oblique mirror along a path with a tangential component can move in the same projected screen direction as its reflection, even while the signed plane distance shrinks. `actorSideMode` selects observer-facing or mirrored-screen directional artwork; it does not change this geometric motion law. `actorView: 'reflectedObserver'` (default) reflects actor placement and selects artwork from the reflected observer, `'cameraObserver'` selects artwork from the camera observer, and `'apertureObserver'` selects artwork from the center of the visible host aperture. All modes keep actor placement reflected. In camera-observer mode, `actorSideMode` and `actorProfileAngle` have no effect. `actorProfileAngle` sets the profile transition window in degrees around the side direction, from 1 to 89 (default 45). Directional transitions can read DOWN → side → UP when crossing alignment facing the camera. `registrationOffset: { x, y }` shifts the projected reflection in logical canvas pixels after geometric reflection and before aperture clipping; omitted axes are zero.

Optional `approachAxis: 'viewportU' | 'viewportV'` selects a reflection basis reconstructed from the authored viewport (U is V0→V1; V is V0→V3). Ordinary hosts use its horizontal XZ direction; Box3D hosts use the full XYZ direction so rotation of a Box3D group preserves the actual approach angle. Omission keeps normal optical-plane reflection. Use this only for pseudo-perspective scenes where the intended walk axis is perpendicular despite the reconstructed viewport basis; the override preserves the authored aperture and optical plane.

**Continue viewport edges** (`approachAxis: 'edgeConvergence'`) uses the projected side edges adjacent to a viewport edge on the optical plane. Their vanishing direction defines a shared reflection axis for Quad geometry and sprite anchors. With unit scale and zero registration offset, each side continues along its original screen line. An adjoining Quad keeps shared viewport vertices on that projection and extends its free edges from their contacts with the optical plane. An adjoining wall with a shared endpoint and an equal-depth far edge can limit the reflected depth for the entire pass to keep that edge vertical. For a floor or ceiling mirror without a viewport edge on its plane, the direction comes from eligible wall edges, prioritizing shared seams. Missing or degenerate configurations use normal reflection.

Update modes are `everyFrame`, `onChange`, `fps30`, and `fps15`. The latter two throttle updates unless geometry or viewport state changes. `onChange` compares a serialized scene signature, but dynamic canvas sources and other mutable visual sources without a shared dirty signal disable reuse for that frame; actor and Quad sources also force refresh. This is a conservative cache, not a guarantee of skipped work for animated scenes. Box3D host faces are dispatched from the main BSP fragment stream: the reflection target is refreshed once per host/frame, then each face fragment composites through its logical-canvas clip polygon. This preserves host-face depth ordering and bypasses static bitmap baking for active Mirror faces; camera, perspective, optical zoom and host geometry changes invalidate the relevant render state. The reflection target itself does not reproduce the full renderer's BSP/Box3D occlusion pipeline, so source reflection ordering remains layer then reflected depth. Visible Box3D face Quads with four physical world corners can be reflected as Quad sources, but their source rendering does not receive main-scene BSP occlusion ordering. Recursive mirrors are unsupported. Only supported Static, Quad, and Actor visuals are candidates. Invalid geometry, including orthographic Box3D hosts, canvas/context failure, or rendering exceptions skip the reflection and retain the host's ordinary visual. Mirror is serialized as an entity component; authoring controls and lifecycle handling are described with the editor and scene persistence code.

1. **Sort** — by `layer`, then depth (normally visual Y). A Quad may instead select `Depth sort mode: By Parallax`: lower global P is farther away and renders first; higher P renders in front. Equal values fall back to the ordinary sorting rule.
2. **Entity transform** — for each visible entity the renderer establishes the camera transform:

   ```text
   canvas = viewportCenter + zoom * (entityLocalCoordinate - camera * entity.globalP)
   ```

   `globalP` is `entity.parallax`, with `1` as the default. This transform applies to every entity, including Quads.
3. **Entity draw** — `Entity.render()` draws sprites at their authored geometry. `QuadObject.render()` supplies its own per-vertex geometry (described below), including Retro Grid and texture projection.
4. **Passes and overlays** — normal scene layer, optional subscene/focus layer, transient pickup effects, CRT/post-processing, and editor/debug overlays.

Entity and Quad fill are independent of pointer bounds. `Entity.filled` defaults to `true`; disabling it hides only Entity's fallback color rectangle when no sprite is rendered. `hitTest()` on either type first rejects effective opacity `runtimeOpacity ?? opacity` when it is `0` or lower, then checks the object's geometry; textured objects additionally use the current sprite pixel alpha (values at or below `10/255` pass through). An empty object with positive opacity still catches clicks. `containsPoint()` remains a geometry query and ignores opacity.

The important implementation consequence is that `QuadObject.getVisualVertices()` returns coordinates in the Quad's *inner* draw space, before step 2's outer global-P camera transform. It is not, by itself, the final canvas coordinate.

#### Box3D occlusion and retained layers

`Scene.box3dOcclusionMode` defaults to `exact`: overlapping Box3D faces are split by BSP, preserving geometric occlusion. `fast` depth-sorts whole faces for cheaper rendering; an individual Box3D may override the Scene mode when it can be approximated safely.

For unchanged `source-over` Box3D content, `SceneRenderer.renderCachedBox3DLayer` supports any number of attached entities: it walks fragments in painter order, groups contiguous static fragments into bitmap commands, and retains each entity fragment as a live command between them. Up to four valid topology variants are retained per Layer. If a moving attached Entity is continuously BSP-split, static faces are instead cached individually and clipped from those source bitmaps each frame; only Entity fragments are rendered live. Camera movement and relevant static Box3D/face geometry or visual changes invalidate the cache. Fallback occurs only for no static faces, unavailable canvas, or unsupported blend mode; multiple attached entities must not force live rendering.

### 3.3 Camera, Parallax, and Quad Coordinates (2.5D)

All authored positions use world coordinates. Camera motion, not assignment of a P value, is what should make an object move relative to the screen.

Mirror **Reflected sprite scale** (`reflectionScale`, 0.01–2, default 1) scales reflected Actor and Static billboards around their projected feet. Changing it does not amplify their movement or detach them from projected support; reflected Quad geometry, clipping geometry, and the aperture remain unscaled. **Preserve sprite proportions** (`preserveSpriteAspect`, default off) corrects reflected Actor/Static billboard aspect ratio while keeping the feet anchor fixed; it does not change Quad projection or floor perspective. The host frame, source viewport and optical plane retain their geometry. **Render scale** controls the resolution of the reflection texture. Sprite aspect preservation is separate from reflected sprite scale.

**Invert depth scaling** (`invertDepthScaling`, default off) reverses how a reflected Actor or Static responds to active Depth scaling. The response range comes from the source's applicable Quad Depth scaling controller, when it resolves successfully, or from the scene-level Depth scaling range otherwise. Scene-level inversion mirrors the factor across that range; Quad-controller inversion also retains the existing optical-axis blend toward the controller minimum. The setting does not mutate the source scale or anchor and leaves the geometric reflected-depth projection and explicit `reflectionScale` unchanged. **Distance fade** (`distanceFadeEnabled`, default off) compares each reflected source's authored anchor `(source.x, source.y)` with the Mirror center in engine-coordinate pixels using `max(abs(dx), abs(dy))`; the source anchor convention is preserved (Actor `y` is its feet). A Quad host uses the centroid of its effective authored vertices, including Box3D physical face vertices when present; an ordinary Entity host uses its horizontal center and the midpoint of its rendered height. With `maxDistancePx` set to a positive finite value `M` (default 300), source opacity remains 1 through `0.8M`, then falls linearly to 0 at `M`; sources at or beyond `M` are omitted. The distance is camera-independent. A missing, nonpositive, or non-finite maximum disables the fade safely.

#### Ordinary Entity / Actor / Static

Ctrl-S creates a Static prop, which uses the ordinary `Entity` runtime/serialized type; consumers that accept Static props must accept both `Entity` and legacy `Static` through `isStaticEntityType`.

For an ordinary object with authored point `R`, camera `C`, and global parallax `G`:

```text
finalWorldBeforeZoom = R - C * G
finalCanvas          = viewportCenter + zoom * finalWorldBeforeZoom
```

Thus P=1 follows the camera's base world plane. Smaller P moves less with camera motion and appears farther away; larger P moves more and appears closer. Actor movement speed is a separate gameplay concern: on a 3d-parallax surface it uses only the resolved surface P (`0.2 + 0.8 * P`), never Depth Scaling.

#### Quad: global P plus per-vertex P

A Quad has two P levels:

- **global P** (`QuadObject.parallax`, `G`) is the Quad's outer render-layer parallax and the value used by `Depth sort mode: By Parallax`;
- **local vertex P** (`vertex.p`, `L`) describes depth across the Quad surface. The effective P of that vertex is `E = L * G`.

Before the renderer's outer transform, `QuadObject.getVisualVertices()` produces:

```text
quadInnerVertex = authoredVertex - camera * (E - G)
```

The renderer then applies `-camera * G`. Therefore the final pre-zoom result is:

```text
finalQuadVertex = authoredVertex - camera * (L * G)
```

This two-stage calculation is intentional: it lets one Quad carry a surface whose vertices have different P while still participating in the common entity renderer.

#### Editing P without an on-screen jump

Changing P in the editor must preserve the final canvas coordinate at the *current* camera position. It must not be implemented as a bare assignment to `QuadObject.parallax`.

When global P changes from `G0` to `G1`, each authored Quad vertex is compensated independently:

```text
authoredVertex' = authoredVertex + camera * (G1 - G0) * localVertexP
```

and only then is `globalP` set to `G1`. Substitution in the final formula above shows that the final vertex remains unchanged. `QuadObject.setParallaxPreservingVisualPosition()` is the single editor-facing API for this operation; `QuadProperties` must use it.

This was verified in Playwright against `t-quad`: changing `Quad_408` from P=1 to P=0.5 left all four final screen-space vertices unchanged. A common error is to preserve only `getVisualVertices()`; that omits the renderer's outer `-camera * G` transform and still visibly moves the Quad.

#### Visual-space consumers and bindings

Selection, snapping, Retro Grid lookup, controller containment, and surface metrics use visual-space Quad geometry. A direct vertex binding keeps the source authored X/Y equal to the target's authored X/Y and converts only local P so both Quads resolve the same effective P. A Grid binding converts from the target's inner visual grid point back to authored source coordinates while accounting for the target's outer global-P transform. These rules prevent a binding resolver from undoing the global-P compensation on the next update.

Bindings are directed and allow many incoming links: several vertices may bind to the same target vertex or Grid node. When an editor vertex is rebound, only its previous matching reciprocal vertex-link is detached before the new binding is stored; no reverse link is created automatically. This prevents a stale reciprocal link from restoring an old Quad-vertex relationship while keeping the graph unrestricted on incoming connections.

### 3.4 Surface Metrics, Perspective Correction, and 3d-parallax

`QuadObject.getSurfaceMetricsAt()` is the shared surface-depth resolver. Given a point, it returns corrected local coordinates `(u, v)`, interpolated effective parallax, and local surface axes.

- It uses the same `perspective` / `perspectiveAmount` projection as Retro Grid and textured Quads.
- With Perspective correction, `v` is non-linear in visible space: the same corrected coordinate controls grid-line spacing, P interpolation, controller scale, and speed variation on the surface.
- Without correction, P interpolation remains the normal bilinear interpolation over the Quad.
- Degenerate geometry has safe fallbacks rather than emitting invalid coordinates.

The `3d-parallax` component applies this resolved P to both Actors and Static entities on the matching Quad surface. It compensates their authored position when P changes, so a camera move keeps the object attached to the same visual grid/surface point. If multiple eligible 3d-parallax Quads contain an object, the last matching Quad in `scene.entities` wins.

`3d-perspective walk` belongs to the WalkBox component. It changes only the mapping of keyboard directions onto the corrected local surface axes; it does not alter speed. Keyboard movement, click-to-walk, and NPC routes share the same P-based speed calculation.

### 3.5 Depth Scaling

Depth Scaling is visual size scaling and is deliberately independent from parallax and movement speed. `Entity.update()` sets:

```text
effectiveScale = modelScale * subsceneItemScale * scene.getDepthScaleFor(entity)
```

`Scene.getDepthScaleFor()` is the sole resolver used at runtime and by editor normalization. Code must not directly bake `Scene.getScaling(y)` into an object's base dimensions.

#### Scene fallback

For an uncontrolled object, scene scaling is the existing linear, clamped interpolation between the scene `horizon`/`front` Y coordinates and `min`/`max` scale values. It is used only when scene scaling is enabled.

#### Depth scaling controller Quad

A Quad with the `Depth scaling controller` component supersedes the scene fallback for objects whose **visual anchor** lies inside it:

- controller top edge = horizon; bottom edge = foreground;
- `min` is the scale at corrected `v=0`, `max` at corrected `v=1` (defaults: 0.5 and 1.0);
- scale is `min + correctedV * (max - min)`;
- Perspective correction therefore affects controller scale exactly as it affects Retro Grid spacing and surface P;
- the controller applies to visible, enabled Entities and Quads; its own authored geometry is not mutated;
- overlapping controllers resolve deterministically in reverse `scene.entities` order: the last matching controller wins;
- a matching controller wins even when scene Depth Scaling is disabled.

`ignoreScaling` excludes an Entity or Quad from both controller and scene scaling. New Quads default to `ignoreScaling=true` to retain historical behaviour; legacy-loaded Quads are migrated to that default through `depthScalingVersion: 1`. A Quad that opts in uses effective runtime vertices scaled about its centroid. Authored vertices and bindings remain unchanged; render, hit testing, WalkBox containment, grid lookup, controller containment, and movement all use the same effective geometry.

### 3.6 Component System

`ComponentSystem` manages typed components attached to scene objects:

| Component | Purpose |
| ----------- | --------- |
| `State` | Named state slot (string, number, boolean) with typed initial/current value |
| `Switch` | Toggleable state machine; supports key requirements and locking |
| `Subscene` | Modal close-up view with its own entity hierarchy |
| `InventoryContainer` | Capacity, spatial relation rules, access control for item storage |
| `Exit` | Scene transition trigger; used by `TRAVERSE_EXIT` NPC steps |
| `TriggerBox` | Script-executing overlap zone |
| `NPC` | NPC metadata, objectives, memory, and history |

### 3.7 State Event System

`StateEventSystem.setState(game, entity, stateId, value, source)` provides:

- **Type-safe mutation** вЂ” validates value type against `State` component's `valueType`.
- **Script dispatch** вЂ” automatically fires authored scripts attached to state transitions.
- **Source tracking** вЂ” `source: 'parser' | 'script-api' | 'llm' | 'custom-command'` for diagnostics.

### 3.8 Scene Log

`SceneLog` is the engine's shared event bus for NPC awareness:

- Records `speech` and `action` entries with `knownByActorIds` visibility.
- Maintains per-NPC read cursors (`lastPmProcessedAtByNpc`) so each NPC independently processes unread events.
- Entries expire after `SCENE_LOG_RETENTION_MS` (10 minutes).

### 3.9 Shadow System

`ShadowSystem` manages `Actor` drop shadows:

- **Shape Caching**: Captures the "Base Visual Shape" on assignment вЂ” prevents Parallax Drift (skewing) while maintaining authored shapes.
- Handles depth scaling and floor slope distortion.

### 3.10 3D Spatial Audio

Built on the Web Audio API, mapping 2.5D parallax to 3D coordinates:

- **Coordinate Mapping**: Parallax 1.1 = Z=0 (listener plane); higher parallax в†’ behind listener (+Z).
- **Proximity EQ**: Dynamic peaking filter (+6 dB at 250 Hz) within 100 px radius.
- **Convolution Reverb**: Scene-default IR; dynamic graph rebuild during IR hot-swap; distance-based dry/wet mix.
- **Gain Staging**: `REVERB_WET_OUTPUT_GAIN` trim + 120 ms fade-in on attachment.

---

## 4. Gameplay & AI Systems

### 4.1 Text Parser — subsystem boundary

`Parser.ts` serializes player inputs, applies the deterministic rule/command layer, invokes `NlpCascade` on handoff, then optionally invokes `LlmCascade` for an unresolved input or recoverable post-API outcome. All branches return a common envelope to Parser Core; only the engine confirms world changes. The current NLP.js cascade classifies a **fixed set of intents** from input text with a code-defined confidence threshold; it does not reason over `ParserContext` (its context argument is currently unused).

**Owner:** [`Parser.md`](Parser.md), with authoritative runtime paths `src/mechanics/Parser.ts`, `NlpCascade.ts`, `LlmCascade.ts` and `ParserWorldModelBuilder.ts`. The detailed intents, escalation rules, provider defaults and thresholds belong there or in the code, not in this overview.

### Автодополнение команд (ACC)

ACC работает в строке ввода отдельно от каскадов парсера. Изученные выражения регистрируются после получения исполняемого плана; текстовые ответы и команды диагностики не обучают систему. Подсказки используют текущую позицию/выделение и не меняют ввод сами. `Tab` / `Shift+Tab` перебирают кандидатов, `Escape` восстанавливает исходное редактирование; `Ctrl+Click` вставляет раскрытое название доступного объекта сцены или предмета инвентаря.

Публичность названия проверяется по идентичности и текущему проецированию: сценовый объект должен оставаться видимым в активном текстовом слое с тем же title; предмет инвентаря — оставаться у игрока с тем же title. Знание названия не делает скрытый или недоступный объект аргументом парсера. При отключённой настройке `commandAutocompletion` ACC выключено; при недостаточном левом поле скрывается только панель, клавиатурное завершение и `Ctrl+Click` остаются доступны. `SaveStateV1.commandKnowledge` необязательно и хранит знания ACC без изменения версии формата; старое сохранение без поля загружает пустое знание.

**Реализация:** `src/core/Game.ts`, `src/mechanics/CommandKnowledge.ts`, `CommandCompletion.ts`, `CommandCompletionSession.ts`, `src/components/UIOverlay.tsx`, `src/systems/SaveManager.ts` и `saveState.ts`.

### 4.2 LLM Provider Boundary

Both Parser and Puppet Master use `ILlmProvider` with selectable `AnthropicProvider` (remote proxy) or `OllamaProvider` (local service). Provider availability, configuration, request constraints and retry policy are runtime details owned by `src/mechanics/llm/`. **A local Ollama service is not the same as bundling an embedded offline model:** it must be installed/available separately unless packaging is implemented. See [`Parser.md`](Parser.md) and [`Tauri.md`](Tauri.md) for the relevant subsystem contracts.

### 4.3 NPC Puppet Master

`NpcPuppetMaster.ts` is an event-driven scene orchestrator, not a per-frame independent agent for each NPC. It coalesces selected NPC wake-ups into a shared LLM request while keeping per-NPC memory, objectives, inventory, knowledge, and event cursors separate. Results are typed `NpcPlan[]` executed via `ActorPlanExecutor` and shared actor-aware semantic API. Plans run under continuation barriers and validation; cross-NPC GIVE dependencies receive special coordination, but a response is not an atomic scene transaction.

**Owner:** [`NPCsys.md`](NPCsys.md). Batch delay and other adjustable limits live in named `PM_*` constants in `src/mechanics/NpcPuppetMaster.ts`; no duplicate numeric values are maintained here.

### 4.4 Hybrid SLM — Local NPC Inference

The ONNX/WASM SLM infrastructure and shadow-data training pipeline exist, but the checked repository does not contain a published `public/models/slm_routine_v1.onnx` runtime model. In the current PM router the SLM path is considered only when **exactly one NPC** is in the world model and `SlmInferenceEngine.isReady()` is true. The session therefore needs prior initialization; `infer()`'s lazy `init()` does not itself make the PM path reachable. In addition, a provider-availability guard before `processWorldModel()` can prevent SLM use when the LLM provider is unavailable.

**Owner:** [`docs/npc-pm-slm.md`](docs/npc-pm-slm.md) for tokenizer, inference adapter, manifest, training and known implementation limitations. Source: `src/mechanics/slm/` and `src/mechanics/NpcPuppetMaster.ts`. No guaranteed inference latency or coverage is implied without measured results.

### 4.5 Text Asset System (TA-Driven Model)

`TextAssetManager` loads external `.json` files from `public/text/` that define:

- Object titles, descriptions, synonyms, and failure messages
- `semanticTags` and `relationFacts` for LLM world model enrichment
- `parserCommands` вЂ” authored command definitions with `requires`, `effects`, and step plans
- NPC `objectives` and character lore
- Scene-level event scripts

Decouples authored text from engine code. Supports hot-reload in dev and Tauri environments.

### 4.6 Spatial Model & Semantic API

- **`GameSemanticAPI`**: Handles gameplay outcomes of actor-aware semantic actions (`lookEntityForActor`, `examineEntityForActor`, `takeEntityForActor`, `putEntityForActor`, `openEntityForActor`, `closeEntityForActor`). Manages reveal mechanics, access states, item manipulation.
- **Spatial Relations**: `in`, `on`, `under`, `behind`. `SceneSpatialValidator` enforces topology rules вЂ” no recursive containment, correct relation semantics per container type.
- **`ActorWorldQuery`**: Read-only spatial queries (visibility, reachability, containment lookups) shared by the NPC and parser world model builders.

---

## 5. Entities & Components

### 5.1 Entity Hierarchy

```
SceneObject (base)
├── Box3DObject      ← transform-only 3D frustum; owns six managed Quad surfaces
├── Entity           ← most scene objects; Transform + Visuals + Parallax
│   ├── Actor        ← Entity + pathfinding + animation sets + NPC component
│   ├── QuadObject   ← perspective polygon; also used for Box3D surfaces
│   └── Folder       ← logical hierarchy container
└── PolygonObject
    ├── Walkbox      ← floor polygon
    └── Triggerbox   ← overlap trigger zone
```

### 5.2 Component Architecture

`ComponentSystem` uses a strict `AnyComponent` discriminated union (no `any[]`), eliminating runtime type errors. Components are serialised as part of the entity's JSON.

Standard components: `State`, `Switch`, `Subscene`, `InventoryContainer`, `Exit`, `TriggerBox`, `NPC`.

---

## 6. Editor Architecture

### 6.1 UI Structure

- **Technology**: React + Zustand; CSS custom properties design system (retro green palette).
- **Main panels**: `HierarchyPanel` (reactive scene tree), `PropertiesPanel` (two-way binding to engine state), `SpriteEditor`.
- **Tools**: Object locking (`Alt+L`), grid and entity-corner snapping, walkbox/triggerbox polygon painting.

### 6.2 Dynamic Tooltip System

Centralized tooltip injection in `PropertiesPanel`:

- **Registry**: All field tooltips defined in `propertiesConstants.ts` в†’ `PROPERTIES_LABEL_TOOLTIPS`.
- **Injection**: Side-effect scans `label.e-label` elements and injects `title` attributes by matching text content.
- **Convention**: Add to the registry, never hardcode `title` in specific property components.
- **Helper**: `normalizeTooltipLabelText` strips prefixes like "Mode:" for fuzzy matching.

### 6.3 Standard Buttons & Hotkey Styling (`.e-btn`)

- Convex 3D bevel: `box-shadow: inset 0 1px 0 rgba(255,255,255,0.05), 0 2px 3px rgba(0,0,0,0.6)`
- Muted border variable: `var(--ui-btn-border-muted, #387d60)`
- Embedded hotkey badges: `<span class="hotkey-accent">[</span>` вЂ” automatically styled dark green inside button, resets to black on `.active-press`
- Keypress feedback: `.active-press` class applied for 150 ms on keyboard trigger

---

## 7. Coding Standards

### 7.1 Serialization

- `fromJSON` / `toJSON` in each class definition вЂ” single source of truth.
- Add property в†’ define field в†’ add to `SERIALIZABLE_PROPS` в†’ add `load(data)` side-effect if needed.

### 7.2 State Management

- **Engine state**: Mutable; modifications check `game.editor.enabled` to trigger UI sync.
- **UI state**: Immutable (React/Zustand); reacts to engine events.

### 7.3 IGame Contract

All services accept `IGame` (interface), not `Game` (class). This is the primary enabler of unit testing without a full engine context вЂ” tests construct minimal `IGame` mocks.

---

## 8. Testing

Tests live in `tests/`, mirroring `src/` structure. Runner: **Vitest 4**.

```bash
npm test              # full suite
npx vitest run tests/npc/    # NPC subsystem only
npx vitest run tests/parser/ # Parser subsystem only
npm run typecheck     # TypeScript type check (no emit)
```

### Test Coverage Areas

| Area | Test files (examples) |
| ------ | ----------------------- |
| Parser + LLM cascade | `llm-cascade`, `llm-parser`, `world-model-context`, `preprocessor` |
| NPC Puppet Master | `puppet-master`, `observed-actor-actions`, `slm-adapters` |
| Semantic API | `semantic-api`, `scene-interaction`, `subscene-*` |
| Inventory | `commands`, `section-script-events` |
| Navigation / Spatial | `navigation-and-spatial`, `actor-movement`, `spatial-index` |
| Component System | `component-system-state`, `state-event-system`, `scene-log` |
| Text Assets | `text-asset-manager`, `section-identity` |
| Scene | `scene-spatial-validator`, `scene-transition`, `scene-parser-history` |
| Audio | `sound-manager` |
| Editor | `vetool`, `scene-editor-object-creation`, `editor-snapping-system` |
| Rendering | `quad-object`, `scene-correctional-scale`, `entity-ref-scale`, `shadow-system` |
| Provider | `ollama-provider`, `nlp-cache` |

---

## 9. Scripting API

The engine supports a hot-reloadable authored scripting system. Scripts are triggered by state changes, TriggerBox overlaps, and scene events.

Full reference: **[ScriptSys.md](ScriptSys.md)**

---

## 10. Native Application Build (Tauri)

### 10.1 Architecture

- **Tauri Shell**: Vite/React project inside a Tauri WebView shell.
- **File System Adapter**: `src/platform/fileApi.ts` вЂ” dynamically switches between Vite dev middleware and Tauri native Rust commands based on `isTauriRuntime()`.
- **File Monitoring**:
  - **Vite**: `chokidar` watcher в†’ WebSocket (`import.meta.hot.on('file-event')`)
  - **Tauri**: Rust `notify` crate в†’ `@tauri-apps/api/event`
  - Both pipelines converge in `FileEventEmitter`; subscribed via `useFileWatcher` hook.
- **Rust Backend**: `src-tauri/` implements file management and native OS Explorer commands.

### 10.2 Path Resolution & Portability

Tauri resolves the project root in this order: an existing path from `QUEST_PROJECT_ROOT` (expected to be a project directory); in debug builds, the parent of `CARGO_MANIFEST_DIR`; in release builds, the executable's parent directory. Release installs may not be writable, so set `QUEST_PROJECT_ROOT` to a writable project directory. There is no project-folder picker yet. Tauri saves use an atomic file replacement, and append operations use the registered `append_project_file` command.

### 10.3 Windows Build

- **Icon**: `tauri.conf.json` must declare `"icon": ["icons/icon.ico"]` in `bundle`; omitting causes `failed to bundle project`.
- **Artifacts**: `src-tauri\target\release\bundle\` вЂ” `.msi` and `.exe` (NSIS).

### 10.4 Build Commands

```bash
# Development with Tauri shell
npm run tauri:dev

# Production bundle (generates .msi / .exe)
npm run tauri:build
```

### 10.5 Requirements & Limitations

- **Tooling**: Node.js, Rust/Cargo, Tauri CLI (`@tauri-apps/cli ^2.10`).
- **Static Hosting**: Scene and Sprite editor features require a local backend. Non-functional on static web hosts.
- **Workspace Model**: Recommended to adopt an explicit workspace model for robust path handling in packaged player vs. editor builds.

---

## Documentation Ownership and Change Policy

- **`GDD.md`** owns player-facing design intent and gameplay principles; link to a subsystem document rather than copying its runtime algorithms.
- **`Parser.md`** owns parser pipeline, cascade boundaries, parser DSL and recovery. **`NPCsys.md`** owns NPC cognition, orchestration, scene events and plan lifecycle.
- **`docs/npc-pm-slm.md`** owns local SLM integration, model lifecycle and training. **`SpatialSys.md`**, **`TextAssets.md`** and **`Commands.md`** own their respective data and semantic contracts.
- **`tech-spec.md`** is an architectural map and entry point, not a parallel authoritative implementation specification for each subsystem.
- Adjustable delays, thresholds, window sizes, budgets, model identifiers and paths are defined by **named constants/configuration in source code**. Documentation explains their purpose and points to the defining symbol/file, without duplicating volatile numeric defaults.
- Distinguish **implemented behavior**, **known implementation limitations**, and **proposals**. When implementation changes, update its owning document; keep links from overviews stable.

## 12. Documentation Index

| Document | Subject |
| ---------- | --------- |
| [`README.md`](README.md) | Quick start, installation, hosting |
| [`GDD.md`](GDD.md) | Game Design Document вЂ” source of truth for gameplay |
| [`tech-spec.md`](tech-spec.md) | **This file** вЂ” technical architecture reference |
| [`3dSys.md`](3dSys.md) | Box3D, shared 3D Scene camera, perspective, BSP, managed faces and editor lifecycle |
| [`docs/npc-pm-slm.md`](docs/npc-pm-slm.md) | Hybrid SLM subsystem вЂ” architecture, adapters, training pipeline |
| [`Parser.md`](Parser.md) | Parser system deep dive |
| [`NPCsys.md`](NPCsys.md) | NPC system design |
| [`TextAssets.md`](TextAssets.md) | Text Asset schema and authoring guide |
| [`ScriptSys.md`](ScriptSys.md) | Scripting API reference |
| [`InventorySys.md`](InventorySys.md) | Inventory system |
| [`SpatialSys.md`](SpatialSys.md) | Spatial relation system |
| [`SoundSys.md`](SoundSys.md) | Audio system |
| [`Commands.md`](Commands.md) | Authored parser command format |
| [`Autotests.md`](Autotests.md) | Autotest harness and coverage |
| [`Sessions.md`](Sessions.md) | Development session log |
| [`Tauri.md`](Tauri.md) | Tauri build notes |

## Отладочный profiler памяти сцен

В движок встроен debug-profiler для оценки веса сцен и кэшей. Он доступен из DevTools Console через глобальный объект:

```js
window.__QUEST_DEBUG__;
```

Доступные методы:

```js
await __QUEST_DEBUG__.profileCurrentSceneMemory();
await __QUEST_DEBUG__.profileScenes(['test_room', 'home\\room']);
```

`profileCurrentSceneMemory()` снимает снимок по текущей сцене, а `profileScenes([...])` последовательно загружает перечисленные сцены и печатает `console.table(...)` с их метриками.

Основные поля profiler-отчёта:

- `weightUnits` — итоговый вес сцены в условных единицах cache policy.
- `graphWeightUnits` — вклад структуры сцены (объекты, компоненты, полигоны).
- `textureWeightUnits` — вклад текстур, доминирующий в общей оценке.
- `estimatedTextureMb` / `textureMb` — грубая оценка объёма уникальных изображений сцены.
- `jsHeapMb` — текущий объём JS heap после загрузки сцены.
- `jsHeapDeltaMb` / `deltaMb` — прирост JS heap между шагами batch-профилирования.
- `bytesPerUnit` / `kbPerUnit` — приблизительная стоимость одной unit-единицы в JS heap.
- `imageCacheMb` — текущий общий вес image cache.

Пример использования:

```js
const current = await __QUEST_DEBUG__.profileCurrentSceneMemory();
console.log(current.weightUnits, current.estimatedTextureMb);
```

```js
const batch = await __QUEST_DEBUG__.profileScenes(['test_room', 'home\\room']);
console.table(
  batch.map((row) => ({
    scene: row.sceneId,
    units: row.weightUnits,
    texMb: row.estimatedTextureMb,
    heapDeltaMb: row.jsHeapDeltaMb,
  }))
);
```

Profiler предназначен для инженерной оценки и калибровки cache policy. Его числа не являются точным измерением всей RAM приложения: `jsHeap` отражает память JavaScript, а `estimatedTextureMb` является вычисляемой оценкой по размерам изображений.
