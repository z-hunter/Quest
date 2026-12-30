---
id: TASK-18.6
title: 'Mirror F: Box3D face reflections'
status: Done
assignee:
  - '@codex'
created_date: '2026-12-30T03:14:00Z'
updated_date: '2026-12-30T13:52:44Z'
labels: []
dependencies: []
references:
  - src/graphics/MirrorFrame.ts
  - src/graphics/SceneRenderer.ts
  - src/entities/Box3DObject.ts
  - src/graphics/MirrorCandidates.ts
  - src/graphics/MirrorCommands.ts
  - src/graphics/MirrorProjection.ts
  - src/graphics/MirrorViewport.ts
  - src/graphics/MirrorRenderer.ts
  - src/utils/Parallax.ts
  - tests/graphics/mirror-frame.test.ts
  - tests/graphics/mirror-candidates.test.ts
  - tests/graphics/mirror-commands-extra.test.ts
  - tests/graphics/mirror-renderer.test.ts
  - tests/graphics/scene-renderer.test.ts
  - tests/browser/mirror-probe.ts
  - GDD.md
  - tech-spec.md
modified_files:
  - src/entities/Box3DObject.ts
  - src/graphics/MirrorCandidates.ts
  - src/graphics/MirrorCommands.ts
  - src/graphics/MirrorFrame.ts
  - src/graphics/MirrorProjection.ts
  - src/graphics/MirrorRenderer.ts
  - src/graphics/MirrorViewport.ts
  - src/graphics/SceneRenderer.ts
  - src/utils/Parallax.ts
  - tests/graphics/mirror-candidates.test.ts
  - tests/graphics/mirror-commands-extra.test.ts
  - tests/graphics/mirror-frame.test.ts
  - tests/graphics/mirror-renderer.test.ts
  - tests/graphics/scene-renderer.test.ts
  - tests/browser/mirror-probe.ts
  - tests/scene/scene-mirror-serialization.test.ts
  - tests/editor/mirror-properties.test.ts
  - tests/editor/mirror-transfer.test.ts
  - public/scenes/wtest4.json
  - GDD.md
  - tech-spec.md
parent_task_id: TASK-18
ordinal: 30000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Extend Mirror to Box3D hosts and sources using live physical vertices and fragment ordering. Use wtest4 as the integration fixture.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A Box3D face reflects eligible non-mirror faces using the current parent transform and camera projection.
- [x] #2 BSP clipping and host ordering are preserved. Mirror content is not baked into static bitmaps or recursively reflected.
- [x] #3 Verify wtest4 in the browser, regression tests and typecheck. Document limitations.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
AC #1 verified in browser wtest4: after a shared Folder_173 Z rotation of +15 degrees, physical world and reconstructed mirror angles both remained 90 degrees; eligible source commands increased from 3 to 6. Pixel probes confirmed live mirror changes on Box3D_1_face_4 (128 pixels) and Box3D_1_floor (1,522 pixels), with failureReason null. AC #2 verified against renderer integration and candidate selection: the Box3D Mirror host is rendered across multiple BSP fragments, with one source-buffer render and one composite per host fragment; each composite receives the fragment projected polygon as its clip. SceneRenderer flushes pending static fragments before inserting a Mirror fragment, preserving host painter order and excluding mirror output from retained static bitmap commands. Candidate tests exclude other Mirror hosts as sources, preventing recursion. Limitation: reflected source faces do not reproduce exact source-side BSP occlusion ordering. AC #3 verified: 18 focused test files passed (136 tests) and npm run typecheck passed; GDD.md and tech-spec.md document limitations. Box3D perspective=0 and near-plane-clamped face geometry use safe fallback.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added Box3D Mirror host and source support from physical face vertices with per-host focal reconstruction, BSP-fragment host compositing, clipping and painter ordering. wtest4 browser probes verified live reflection changes and preserved the 90-degree world/reconstructed angle after a shared Folder_173 Z rotation; 18 focused test files passed (136 tests) and typecheck passed. GDD.md and tech-spec.md document limitations. Remaining limitation: reflected source faces do not reproduce exact source-side BSP occlusion ordering; perspective=0 and near-plane-clamped face geometry use safe fallback.
<!-- SECTION:FINAL_SUMMARY:END -->
