---
id: TASK-18.8
title: Keep shallowly crossing Quad geometry visible in Mirror
status: Done
assignee: []
created_date: '2026-12-31T01:44:17Z'
updated_date: '2026-12-31T01:57:34Z'
labels: []
dependencies: []
references:
  - src/graphics/MirrorCandidates.ts
  - src/graphics/MirrorPlaneSide.ts
  - src/graphics/MirrorCommands.ts
  - tests/graphics/mirror-candidates.test.ts
  - output/playwright/mirror-quad-final-probe-2026-12-31.json
  - output/playwright/mirror-quad-fix-browser-2026-12-31.json
modified_files:
  - src/graphics/MirrorCandidates.ts
  - src/graphics/MirrorViewport.ts
  - tests/graphics/mirror-candidates.test.ts
  - tests/graphics/mirror-commands.test.ts
  - tests/graphics/mirror-commands-extra.test.ts
parent_task_id: TASK-18
priority: high
type: bug
ordinal: 39000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In wtest1, Quad_634 slightly crosses the fitted optical plane where it shares a seam with the mirror host. Candidate selection tolerates the small negative distance as contact and marks the Quad unclipped, but later ray-plane validation rejects one corner and drops the whole Quad. Deeper crossings in wtest3 enter the clip path and remain visible.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A Quad with visible area on the front side is clipped when it strictly crosses the optical plane, even if the behind-plane distance falls within contact tolerance.
- [x] #2 The original four source corners remain intact for texture mapping; the plane clip is used as the visible mask.
- [x] #3 Wholly behind and coplanar Quad sources remain excluded, and unrelated Mirror/source behavior is unchanged.
- [x] #4 Regression coverage reproduces the shallow crossing failure and verifies full command construction across camera movement.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Trace strict sign crossing independently from tolerant front-side classification. For Quad candidates, apply the existing visible-side clip mask when signed distances contain both negative and positive values; preserve original corners for UVs and preserve existing rejection when no front area remains. Add candidate and full command regression cases, then validate authored scenes in browser.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Strict mixed signed-distance Quad crossings now take the existing clipped-mask path even when the behind-plane distance is within contact tolerance; the candidate still retains its original four corners. Optical-plane orientation also falls back to authored winding/origin only when the linked viewport centroid is grazing within the shared scale × 1e-8 threshold; non-grazing planes continue using the viewport centroid. Browser verification loaded wtest1, wtest3, wtest, and cor3_ through the app pipeline; no scene was saved.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed shallow Quad plane crossings by clipping strict sign crossings before reflection projection, retaining the original four corners for texture mapping. Preserved fully behind/coplanar rejection. Fixed linked viewport centroid grazing so it cannot invert the mirror side at the plane tolerance. Validation: 29 focused mirror tests passed; ESLint on changed files and npm run typecheck passed. Headless Chromium full buildMirrorCommands checks confirmed wtest1 Quad_634 remains clipped/present at camera Y -150/-100/-50 and wtest3 remains present; wtest and cor3_ control scenes also build reflection commands. No commit was created.
<!-- SECTION:FINAL_SUMMARY:END -->
