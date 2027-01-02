---
id: TASK-18.12
title: 'Mirror: invert scene-level Depth scaling response'
status: Done
assignee: []
created_date: '2027-01-02T00:03:35Z'
updated_date: '2027-01-02T00:19:33Z'
labels: []
dependencies: []
references:
  - >-
    backlog/tasks/task-18.11 -
    Mirror-invert-depth-size-response-and-fade-distant-sources.md
  - public/scenes/parking.json
documentation:
  - GDD.md
  - tech-spec.md
modified_files:
  - src/scene/Scene.ts
  - src/graphics/MirrorFrame.ts
  - tests/graphics/mirror-frame.test.ts
  - GDD.md
  - tech-spec.md
parent_task_id: TASK-18
priority: high
type: bug
ordinal: 44000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The Mirror Depth scaling inversion added in TASK-18.11 works only for sources attached to a Quad with a Depth scaling controller. Actors and Statics that use the scene-wide Depth scaling setting can still grow or shrink in the same direction as their originals; an Actor without spatial support also bypasses the existing feet-alignment helper entirely. The component option must reverse the displayed source-size response for all supported depth-scaling paths without scene-specific assumptions or changing the source entity's own scale.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 With invertDepthScaling enabled, an Actor using scene-wide Depth scaling has the opposite reflected size response as its authored depth changes; the original Actor scale and anchor remain unchanged.
- [x] #2 With invertDepthScaling enabled, sources using a Quad Depth scaling controller retain the existing inverted response and optical-axis behavior without applying inversion twice.
- [x] #3 With invertDepthScaling disabled, or when no applicable Depth scaling is active, reflected size and anchor behavior match the existing default.
- [x] #4 Focused tests cover scene-wide and Quad-controller scaling, spatially bound and unbound Actor/Static sources, and the disabled/default path.
- [x] #5 The active depth-scale range is resolved consistently with Scene.getDepthScaleFor precedence.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Centralize resolution of active depth-scale metadata in Scene and make getDepthScaleFor consume the same resolved result, preserving controller precedence and the existing global fallback exactly.
2. Decouple MirrorFrame's size-response inversion from spatial feet alignment: retain current anchor correction only for Actors/Statics spatially on a valid Quad, and independently size reflected frames using resolved scale bounds where active.
3. Preserve existing Quad-controller optical-axis blending, apply the global-scale inverse response around the scene's configured min/max without altering source state, and keep disabled/no-scale/ignoreScaling behavior unchanged.
4. Add focused regressions for parking Hero2/car-refl1 at opposite ends of scene scaling, unbound Actor/Static behavior, supported controller blending, and default/off behavior.
5. Run focused mirror tests and typecheck, then update GDD/tech-spec only if the existing TASK-18.11 text does not accurately describe the broader behavior.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Validation: focused MirrorFrame and Scene correctional-scaling tests passed (11/11). Actual Vite runtime loaded `public/scenes/parking.json`; at saved Hero2 position with `car-refl1`, inversion off/on produced 107.0279 px / 710.0401 px reflected heights while reflected bottom-center and actor scale stayed unchanged. Scene scale factor was 0.35891; inverse factor 2.38109.

Broader mirror/editor/serialization suite: 117 passed, with one failure in the known baseline issue `mirror-renderer.test.ts > preserves the Box3D viewport approach angle under a shared group rotation` (signed distance -47.164...). This failure is unrelated to TASK-18.12 and was already reproduced on baseline under TASK-18.11.

Both TypeScript configs passed using the installed `node_modules/typescript/bin/tsc` directly; `npm run typecheck` cannot find the missing `.bin/tsc` shim. `git diff --check` passed (line-ending warnings only).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Centralized active Depth scaling range resolution in Scene and used it for Mirror inversion independently of spatial feet alignment. Actor and Static reflections using scene-level scaling now reverse their size response; Quad-controller inversion keeps its optical-axis blend. Source scale and reflected anchor remain unchanged. Updated GDD and tech-spec. Focused tests passed (11/11), and actual saved parking-scene runtime comparison confirmed inversion (107.03 px vs 710.04 px) at the same Actor position. The broader suite retains one unrelated, previously baseline-reproduced Box3D approach-angle test failure; both TS configs pass when invoked directly because the local npm tsc shim is missing.
<!-- SECTION:FINAL_SUMMARY:END -->
