---
id: TASK-18.9
title: Clip mirror source geometry before perspective projection
status: Done
assignee:
  - '@codex'
created_date: '2026-12-31T04:12:41Z'
updated_date: '2026-12-31T04:50:11Z'
labels: []
dependencies: []
references:
  - src/graphics/MirrorProjection.ts
  - src/graphics/MirrorCommands.ts
  - src/graphics/MirrorSourceRenderer.ts
  - src/graphics/QuadTextureRaster.ts
modified_files:
  - src/graphics/MirrorProjection.ts
  - src/graphics/MirrorCommands.ts
  - src/graphics/MirrorSourceRenderer.ts
  - tests/graphics/mirror-projection.test.ts
  - tests/graphics/mirror-source-renderer.test.ts
parent_task_id: TASK-18
priority: high
type: bug
ordinal: 40000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A Quad source that crosses the optical plane remains visible when its original reflected corners straddle the camera near plane.
- [x] #2 Clipped Quads carry interpolated UVs and preserve tile, offset, rotation, grid and fill material; if the original four-corner projection crosses the camera horizon, the clipped path uses physical camera perspective instead of the output-space perspectiveAmount blend.
- [x] #3 Fully behind-camera and coplanar geometry does not leak into the reflection, and near-plane output remains finite.
- [x] #4 Unclipped mirror sources retain their existing projection and rendering behavior.
- [x] #5 Focused regression tests cover clipping, UV/material interpolation, invalid geometry, and the unchanged unclipped path.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Keep the existing valid four-corner Mirror path unchanged.
2. Add pre-projection optical-side and camera near-plane clipping for straddling Quad source polygons, interpolating source UV at clip intersections.
3. Carry the clipped convex polygon and UVs through an optional Mirror command payload; render it using a dedicated N-vertex textured path with the existing sprite/Quad material conventions.
4. Add focused regression tests for crossing, hidden/coplanar rejection, finite near-plane output, UV/material mapping, and unchanged unclipped output.
5. Run touched-file lint/typecheck and practical browser regression checks; do not save scene files.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementation: candidates marked clipped now intersect the optical half-space before projecting; reflected 3D geometry is clipped against a focal-relative positive near plane while UVs interpolate at both cut boundaries. The N-vertex mesh is carried in the Mirror command and rendered through a UV-space bake of the existing Quad renderer plus bounded adaptive triangle subdivision. The normal four-corner path is unchanged. For clipped-only geometry crossing the camera horizon, perspectiveAmount output-space blending cannot be preserved because it depends on four finite projected corners; this fallback uses physical camera perspective. UV bake is capped at 1,048,576 pixels, mesh subdivision depth at 5, and triangle budget at 2048.

Validation: npm run typecheck passed; 41 focused Mirror tests passed across projection, command construction and source rendering; touched-file ESLint passed with formatting fixed, and git diff --check reported only existing LF→CRLF working-copy notices. Independent Chromium on street.json confirmed buildMirrorCommands returns Quad_849 with a four-vertex clippedMesh; normal MirrorRenderer target produced the clipped source region (420×123, 4,442 nontransparent source pixels; diagnostics failure=null). Toggling Mirror off with everyFrame removes the reflected output; page screenshot pixel diff also includes CRT/cursor animation. No scene save.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented pre-projection optical and camera near-plane clipping for crossing Quad reflection sources. UVs interpolate at both cut boundaries, then the clipped mesh uses the existing Quad material renderer via a UV-space bake and bounded depth-adaptive triangles. Existing valid four-corner rendering is unchanged. For clipped geometry crossing the camera horizon, the fallback uses physical camera perspective instead of the output-space perspectiveAmount blend. Verified with 41 focused Mirror tests, typecheck, lint, diff-check and a street.json Chromium runtime check; no scene was saved.
<!-- SECTION:FINAL_SUMMARY:END -->
