---
id: TASK-18.2
title: 'Mirror B: geometry, viewport and reflection pass'
status: In Progress
assignee:
  - '@codex'
created_date: '2026-12-19T02:13:25Z'
updated_date: '2026-12-30T01:44:25Z'
labels: []
dependencies:
  - TASK-18.1
references:
  - docs/specifications/Quest_Mirror_TZ_Codex.md
  - src/graphics/SceneRenderer.ts
  - src/entities/QuadObject.ts
  - src/entities/Entity.ts
  - src/systems/ComponentSystem.ts
  - src/utils/Parallax.ts
  - mirrorrenderer
  - mirrorcommands
  - mirrorviewport
  - mirroractorvisuals
  - canvasvisuals
modified_files:
  - src/graphics/MirrorCandidates.ts
  - tests/graphics/mirror-candidates.test.ts
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/mirrorrenderer.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/mirrorsourcerenderer.md
  - .groma/systems/quest/containers/scanline-web-app/components/mirrorcrop.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/projectedsprite.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/mirrorcommands.md
  - .groma/systems/quest/containers/scanline-web-app/components/mirrorframe.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/mirrorprojection.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/mirrorplaneside.md
  - .groma/systems/quest/containers/scanline-web-app/components/mirrormath.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/mirrorcandidates.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/mirrorviewport.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/mirrorviewportgeometry.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/mirroractorvisuals.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/mirroractordirection.md
  - .groma/groups/scanline-web-app-scene-model-and-rendering.md
  - src/systems/ComponentSystem.ts
  - src/graphics/MirrorProjection.ts
  - src/graphics/MirrorCommands.ts
  - tests/graphics/mirror-projection.test.ts
  - src/components/editor/properties/SectionComponents.tsx
  - tech-spec.md
  - GDD.md
  - src/graphics/MirrorRenderer.ts
  - src/utils/MirrorMath.ts
  - tests/editor/mirror-properties.test.ts
  - tests/graphics/mirror-commands-extra.test.ts
  - public/scenes/wtest.json
  - src/graphics/MirrorFrame.ts
parent_task_id: TASK-18
ordinal: 12000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Stage B: create the first geometrically consistent reflection, using a finite author-defined source region and a read-only scene snapshot. The full mathematical, ordering and invalid-input contract is in sections 2 and 3 of the specification.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Automated math tests cover plane and reflection, aperture clipping, source overlap, winding, vertex mapping, invalid depths, nonplanarity and degenerate cases.
- [x] #2 Manual and linked viewports select partially overlapping eligible sources including off-screen objects; excluded, hidden, behind-plane, helper and recursive sources are handled as specified.
- [ ] #3 Static, textured or filled Quad and an Actor billboard appear on wall, floor and oblique mirrors with correct clipping, ordering and camera pan/zoom, without simulation mutation.
- [ ] #4 Invalid or unsupported geometry produces a safe host fallback and diagnostic; no full scene render recursion or unbounded allocation occurs.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Establish tested pure mirror plane, reflection, aperture and viewport geometry using the existing projection contract. 2. Integrate serializable manual/linked viewport resolution and read-only frame snapshots with existing component conventions. 3. Render reflected scene geometry into bounded reusable targets in host painter order, preserving visibility and runtime state. 4. Validate wall, floor and oblique fixtures, invalid geometry, clipping, sorting and regression behavior; record limitations.

Add dependency-free Vite browser probe at tests/browser/mirror-probe.html and mirror-probe.ts; use existing sceneFactory/SceneRenderer and real canvas pixels for reflection, clipping, occlusion, pan/zoom, and state invariance.

MirrorRenderer scope: implement update scheduling for everyFrame, onChange, fps30, fps15 with immediate redraw for host/viewport geometry and visibility changes; include conservative onChange signatures where source dependencies are not reliable. Expose read-only per-renderer diagnostics (visible/attempted updates, cache skips, candidate/drawn counts, target pixels, CPU duration) and focused tests. Own only src/graphics/MirrorRenderer.ts and tests/graphics/mirror-renderer.test.ts; coordinate SceneRenderer/editor integration with parent.

Fix fps30/fps15 scheduling to compare current geometry against the previous urgent signature and verify stationary skips plus urgent camera refresh with a deterministic clock in tests/graphics/mirror-renderer.test.ts.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Work in progress: frame geometry and manual/linked viewport resolution added; no Mirror rendering or editor integration yet. Best-fit plane work and viewport tests require review and validation; subagents stopped due to provider usage limit.

Latest validation: 14 focused frame/viewport/math tests pass and npm run typecheck passes. Best-fit changes were interrupted by subagent usage limit and need code review and dedicated mild-nonplanarity tests; reflection renderer and editor remain unimplemented.

Reviewed best-fit math and fixed Jacobi eigenvector rotation; added oblique and overlap regressions. Added screen-space reflected polygon projection and read-only Quad corner override. Latest focused geometry/render suite: 53 tests passed. Reflection pass and editor remain outstanding.

SceneRenderer now invokes the mirror compositor at the host painter position, falls back to the ordinary render path on failure and releases the host buffer when its component is removed. Focused integration and compositor tests: 31 passed. Full visual reflection, actor direction, editor and broader validation remain outstanding.

Integration review identified two remaining correctness issues: full-crop source compositing can affect pixels outside a reflected source for Porter-Duff blend modes; authored front-side/back-face behavior is not yet enforced. Fixed live dynamic Canvas sources for reflected Static objects and corrected reflected Quad grid width at nonunit camera zoom; focused tests (36) and typecheck pass. Real Chromium validation is in progress.

Chromium SceneRenderer fixture passed: a Static mirror reflected a green Static source (240 pixels), retained the outside background, was fully occluded by a foreground object, and did not mutate host/source/camera. Review fixed dynamic Canvas sources and grid width at nonunit zoom. Authored clockwise screen winding now provides one-sided backface rejection; focused geometry tests pass. Porter-Duff source blend behavior remains unresolved and needs pixel-level comparison with ordinary source rendering.

Added tests/browser/mirror-probe.html and mirror-probe.ts, a dependency-free Vite/Chromium fixture using createSceneFixture and SceneRenderer. Playwright result passed: baseline Static reflection 1,779 green pixels (336 in the 10px aperture edge band), Actor billboard 242 yellow pixels, 0 green outside; pan (30,18)/zoom 1.4 reflection 3,143 green pixels, 0 outside dynamic host bounds; foreground layer fully occluded reflection (0 green, 56,816 red); host/source/camera and actor animator snapshots remained identical across renders. Commands: npm run dev -- --host 127.0.0.1; open http://127.0.0.1:5173/tests/browser/mirror-probe.html and read window.__MIRROR_PROBE__. Validation: npm run typecheck, Prettier check and ESLint passed. Wall/static fixture only; floor and oblique geometry are not covered by this probe.

Chromium browser fixture tests Static and Actor reflections, partial clipping, pan/zoom, occlusion and unchanged camera/actor/animator state. Candidate selection now respects the active subscene render layer and excludes box3dHidden sources; focused tests pass. Floor/oblique browser fixtures and diagnostics remain outstanding.

Resolved earlier Porter-Duff concern: Chromium pixel comparisons for 11 blend modes found no differences between ordinary direct drawing and the source scratch pass. Aperture-clip variant was not separately compared.

Fixed fps30/fps15 scheduling to compare the current geometry against state.urgentSignature, which is populated after each successful render. Added deterministic-clock coverage for stationary interval skips and immediate camera-change redraws for both modes. Focused test: `npm test -- --run tests/graphics/mirror-renderer.test.ts` (6 passed).

Authored viewport approach-axis mode supports pseudo-perspective scenes without screen-X hardcoding. cor3 saved viewportU; live surface-bound test moves Miles right while reflected pixel centroid moves left, retaining floor and excluding Quad_95.

Curated Mirror Groma ownership and relationships under Scene model and rendering.

Verified math, filtering, viewport resolution and overlap in the 154-test focused run. Chromium mirror-probe passed Static/Actor wall reflection, pan/zoom, occlusion and floor/oblique Quad aperture probes. Remaining: full source matrix on floor/oblique hosts and explicit invalid geometry diagnostics (current fallback returns false without an error reason).
<!-- SECTION:NOTES:END -->
