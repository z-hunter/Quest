---
id: TASK-18.7
title: Keep support-bound Actors visible at Mirror viewport edges
status: Done
assignee: []
created_date: '2026-12-31T01:31:27Z'
updated_date: '2026-12-31T01:42:36Z'
labels: []
dependencies: []
references:
  - src/graphics/MirrorCandidates.ts
  - src/graphics/MirrorViewportGeometry.ts
  - tests/graphics/mirror-candidates.test.ts
  - output/playwright/actor-mirror-edge-diagnostic.md
modified_files:
  - src/graphics/MirrorViewportGeometry.ts
  - src/graphics/MirrorCandidates.ts
  - tests/graphics/mirror-candidates.test.ts
parent_task_id: TASK-18
priority: high
type: bug
ordinal: 38000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In wtest1, Miles walks on floor and reaches the far edge while his foot remains on the mirror optical plane, but selectMirrorCandidates rejects him because the original Actor polygon lies just outside the linked source viewport. The same movement in wtest3 remains selected. Fix this globally for Actors attached to a support Quad, preserving viewport filtering for other source types and the final host aperture clip.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A support-bound Actor whose aligned feet meet or narrowly cross the resolved Mirror viewport boundary remains eligible for reflection across scenes.
- [x] #2 An Actor meaningfully outside the viewport remains excluded, and Static/Quad source selection behavior is unchanged.
- [x] #3 The final reflected Actor remains clipped by the visible host aperture.
- [x] #4 Regression coverage exercises actual surface waypoint movement and update, including wtest1-style edge contact and an outside case.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add a viewport-overlap padding helper in MirrorViewportGeometry, used only for Actor sources with a valid `spatial.relation === 'on'` support and aligned feet. 2. Bound the padding by a small fraction of the resolved viewport edge scale and keep the final host aperture clipping unchanged. 3. Add tests for support-bound Actor edge contact, meaningful outside rejection, and unchanged Static/Quad behavior. 4. Replay actual `moveToVisual`/scene.update in wtest1 and wtest3 with the live actor visual resolver; run focused tests and typecheck. 5. Update the implementation task and record only the files changed.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Validation: focused Vitest passed 11/11; npm run typecheck passed. Independent Playwright on the current Vite build exercised Actor.moveToVisual plus scene.update on floor: wtest1 v=.05 and v=.02 arrived and full buildMirrorCommands included Miles; v=0 was unreachable and clamped at the same v=.02 boundary pose, which remained included. wtest3 v=.02 arrived and was included. Tests also reject a source beyond the padded boundary, keep Static unpadded, and reject padding when the support Quad does not overlap the viewport. The host aperture clipping path is unchanged.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added a bounded 5%-of-longest-viewport-edge overlap allowance for Actors attached to a Quad whose projected support overlaps the viewport. This prevents reachable edge positions in wtest1 from being rejected while preserving outside filtering and leaving Static/Quad selection unchanged. Verified with 11 focused tests, typecheck, and live wtest1/wtest3 movement probes using the runtime Actor visual resolver.
<!-- SECTION:FINAL_SUMMARY:END -->
