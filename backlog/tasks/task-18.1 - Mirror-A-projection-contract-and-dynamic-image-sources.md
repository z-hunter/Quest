---
id: TASK-18.1
title: 'Mirror A: projection contract and dynamic image sources'
status: Done
assignee:
  - '@codex'
created_date: '2026-12-19T02:13:15Z'
updated_date: '2026-12-19T02:54:53Z'
labels: []
dependencies: []
references:
  - docs/specifications/Quest_Mirror_TZ_Codex.md
  - src/entities/Entity.ts
  - src/entities/QuadObject.ts
  - src/graphics/SceneRenderer.ts
  - src/graphics/QuadTextureRaster.ts
modified_files:
  - src/utils/Parallax.ts
  - tests/utils/canvas-parallax.test.ts
  - src/entities/Entity.ts
  - tests/entities/entity-dynamic-canvas.test.ts
  - src/entities/QuadObject.ts
  - tests/entities/quad-projected-visual-vertices.test.ts
  - src/graphics/SceneRenderer.ts
  - tests/entities/quad-dynamic-canvas.test.ts
  - tests/graphics/scene-renderer.test.ts
  - tests/entities/entity-canvas-projection.test.ts
parent_task_id: TASK-18
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Stage A of the Mirror specification. Reconcile the current branch with the reference baseline, then establish a reliable foundation for rendering changing images on existing carriers without changing scenes that lack Mirror.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Actual Entity anchors and Quad corners round-trip through the frame projection at varied P, camera, zoom, optical zoom and perspective-strength clamping, with invalid inputs handled safely.
- [x] #2 A changing Canvas image renders on Static and rectangular or trapezoidal Quad with carrier clipping and effects, without stale retained or HQ caches; existing rendering behavior and tests remain intact.
- [x] #3 A brief implementation note records current projection and cache paths and any divergence from the specification.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Verify current projection and render/cache paths against baseline and document actual behavior. 2. Add read-only frame geometry and effective-depth access, preserving existing projection and invalid-input behavior. 3. Add a minimal transient dynamic canvas source through Entity and Quad rendering, bypassing incompatible caches. 4. Cover round-trips, dynamic updates, clipping/effects and existing rendering with focused tests, then run typecheck and adjacent checks.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Baseline 5662628 is an ancestor of current HEAD 81e5bdb; Quad, Entity, SceneRenderer and QuadTextureRaster have changed since that baseline. Current SceneRenderer applies center, camera zoom and -camera*entity.parallax around entity rendering. Quad.getVisualVertices is inner space, applies per-corner perspective and whole-quad near-pole strength clamp; scene opticalZoom selects box3dPerspective instead of camera zoom. Flat Quad retained bitmap and QuadTextureRaster caches require explicit treatment for changing content. Verify exact code and tests when integrating.

Dynamic source is transient canvas shared by Entity and Quad; dynamic Quad bypasses retained bitmap, screen-blur batch, and HQ raster/mip cache, while shifted textures reuse and refresh their canvas. Browser pixel probe with a live Canvas confirmed red-to-blue updates, trapezoid clipping and Entity/Quad opacity plus blur clipping. Focused Vitest suite: 70 passed; adjacent projection/depth/raster suite: 49 passed. Browser app startup emitted /api/read-file-existing 404s under the standalone Vite server; pixel probe used isolated fixture objects rather than a full scene.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added read-only current Quad corner depths and Entity rendered dimensions, camera-relative Canvas projection helpers, and transient dynamic Canvas rendering on Entity and Quad. Dynamic Quad sources bypass pixel and retained-bitmap caches and incompatible blur batching. Verified 74 focused tests, 49 adjacent projection/depth/raster tests, typecheck and targeted ESLint; Chromium pixel probes confirmed changing colors, clipping, opacity and blur on isolated fixtures. Dynamic HQ rasterization intentionally uses mesh fallback; standalone Vite game startup returned file API 404 responses, with baseline not investigated.
<!-- SECTION:FINAL_SUMMARY:END -->
