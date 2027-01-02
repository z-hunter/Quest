---
id: TASK-18.11
title: 'Mirror: invert depth size response and fade distant sources'
status: Done
assignee: []
created_date: '2027-01-01T23:30:40Z'
updated_date: '2027-01-01T23:46:16Z'
labels: []
dependencies: []
modified_files:
  - src/graphics/MirrorFrame.ts
  - tests/graphics/mirror-frame.test.ts
  - src/systems/ComponentSystem.ts
  - src/components/editor/properties/SectionComponents.tsx
  - tests/editor/mirror-properties.test.ts
  - tests/scene/scene-mirror-serialization.test.ts
  - src/graphics/MirrorCommands.ts
  - tests/graphics/mirror-commands.test.ts
  - src/graphics/MirrorSourceRenderer.ts
  - tests/graphics/mirror-source-renderer.test.ts
  - src/graphics/MirrorRenderer.ts
  - tests/graphics/mirror-renderer.test.ts
  - src/graphics/MirrorCandidates.ts
  - GDD.md
  - tech-spec.md
parent_task_id: TASK-18
priority: high
type: enhancement
ordinal: 42000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Mirror sprites can grow or shrink with Depth scaling in a way that does not suit every reflected surface, and distant sources can remain visible after they no longer belong in the apparent reflected region. Add component controls so each Mirror can reverse the Depth scaling size response and optionally fade sources as they move away from the Mirror, without scene-specific assumptions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Mirror can optionally reverse the reflected size response to its source Depth scaling controller while preserving the existing orientation correction and geometric perspective.
- [x] #2 Mirror can optionally fade Actor, Static, and Quad reflections based on authored object-center distance to the Mirror center, using the maximum absolute X/Y coordinate delta in engine pixels.
- [x] #3 Distance fade begins in the final 20% of the configured maximum distance and reaches zero at or beyond that maximum; disabled or invalid/nonpositive limits preserve existing rendering.
- [x] #4 Both options default off for existing scenes and are editable and serialized through the Mirror component.
- [x] #5 Focused tests cover inverted depth response, fade boundaries, and source opacity application across Mirror rendering.
- [x] #6 Mirror component documentation describes the new controls and their coordinate semantics.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add `invertDepthScaling` handling in `alignMirrorFeet`: derive the support controller’s current depth factor D, invert it around the controller’s L/H limits, then apply the existing orientation blend toward L; preserve the geometric `target.z / br.z` projection and leave disabled/invalid cases unchanged.
2. Add a reusable per-source distance-to-Mirror helper based on source authored x/y and the authored center of the mirror aperture. Use `max(abs(dx), abs(dy))`; convert configured max distance M to alpha 1 through 0.8M and 0 at or beyond M.
3. Carry the resulting alpha on `MirrorDrawCommand` and multiply it by resolved source opacity at the existing `MirrorSourceRenderer` composite point, without mutating sources. Keep WetSurface composition downstream of this source alpha.
4. Extend focused Mirror frame, command, source-renderer, and component/serialization tests for inversion, disabled/default behavior, distance boundaries, and source opacity.
5. Update GDD/tech-spec Mirror documentation, and record task/file progress in Backlog as files are first changed. Coordinate schema/editor/persistence files and tests with the assigned Luna agent, then run focused tests and typecheck.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Validation: editor and serialization focused tests passed (2 files, 9 tests); combined Mirror focused run passed 48 tests and failed only the Box3D shared-group-rotation signed-distance assertion in `mirror-renderer.test.ts`, including isolated reproduction. New depth-inversion, fade-boundary, source-alpha, cache-invalidation, editor, and serialization tests all passed. `npm run typecheck` passed and `git diff --check` reported no whitespace errors (only unrelated line-ending warnings).

Follow-up tracked as TASK-18.6.1: investigate the existing Box3D optical-plane front-side failure after shared group rotation; it is outside this feature’s size/fade paths.

Baseline verification: detached committed HEAD `dcee8b95b4f9377e81ab89555f1ce81930e234cb` reproduces the same Box3D shared-group-rotation signed-distance failure (`-47.16446420597822`), confirming it predates TASK-18.11.

Targeted ESLint was attempted for touched TS/TSX files but could not start because the installed Babel package is incomplete: `Cannot find module './tools/build-external-helpers.js'` from `node_modules/@babel/core`. No source lint results were produced.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added per-Mirror `invertDepthScaling` and optional max-axis distance fade for Actors, Statics, and Quads. Depth response inversion preserves the existing optical-axis blend, geometric perspective, and explicit reflection scale. Distance fade compares source anchors with the authored host center in engine pixels and linearly reduces alpha over the last 20% of the configured range; both features default off, with new Mirrors defaulting to a 300 px range. Component controls, serialization compatibility, renderer cache invalidation, GDD and tech-spec documentation, and focused tests are included. Validation: 48 focused tests passed; the existing Box3D shared-group-rotation signed-distance assertion failed in isolated rerun and is tracked separately as TASK-18.6.1. `npm run typecheck` passed; `git diff --check` reported no whitespace errors.
<!-- SECTION:FINAL_SUMMARY:END -->
