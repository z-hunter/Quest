---
id: TASK-11
title: Share polygon geometry calculations across systems
status: Done
assignee: []
created_date: '2026-12-17T22:33:07Z'
updated_date: '2026-12-17T22:57:14Z'
labels: []
dependencies: []
references:
  - src/utils/Geometry.ts
  - src/systems/ComponentSystem.ts
  - src/systems/ActorNavigationService.ts
documentation:
  - src/utils/Geometry.ts
  - src/systems/ComponentSystem.ts
  - src/systems/ActorNavigationService.ts
priority: medium
type: enhancement
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
ComponentSystem and ActorNavigationService contain repeated polygon distance and nearest-point calculations, while Geometry already provides related shared primitives. Keeping multiple copies risks their edge-case behavior diverging in interaction-distance and navigation checks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 ComponentSystem and ActorNavigationService use one shared implementation for overlapping point-to-segment distance, point-to-polygon distance, and nearest-point-on-polygon calculations.
- [x] #2 Focused tests cover ordinary polygons, empty polygons, and degenerate edges without changing existing gameplay behavior.
- [x] #3 Relevant geometry, interaction, and navigation tests pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Compare Geometry with both system-local implementations, including callers and edge cases. 2. Reuse shared Geometry methods for identical calculations and add nearest-point polygon helper only if required by both callers. 3. Add focused tests for ordinary/empty polygons and degenerate edges. 4. Run relevant geometry, interaction, navigation tests and typecheck.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Root integration validation: `npx vitest run tests/utils/geometry.test.ts tests/game/navigation-and-spatial.test.ts tests/systems/navigation-worker-client.test.ts tests/systems/navigation-planner.test.ts tests/mechanics/world-model-target.test.ts tests/parser/world-model-context.test.ts tests/npc/puppet-master.test.ts` passed: 7 files, 224 tests. `npm run typecheck` passed. The unrelated NpcPuppetMaster continuation-transition diagnostic appeared on stderr in its passing suite.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Centralized point-to-polygon distance and nearest-point calculations in Geometry, reused shared point-to-segment logic, and removed duplicate helpers from ComponentSystem and ActorNavigationService. Focused geometry, interaction, and navigation tests passed, including empty polygons and degenerate edges. Combined integration suite passed (224 tests); typecheck passed. Empty nearest-point lookup preserves prior runtime behavior of returning undefined for an empty polygon.
<!-- SECTION:FINAL_SUMMARY:END -->
