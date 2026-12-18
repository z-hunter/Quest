---
id: TASK-12
title: Share scene target lookup between world model builders
status: Done
assignee: []
created_date: '2026-12-17T22:33:08Z'
updated_date: '2026-12-17T22:57:14Z'
labels: []
dependencies: []
references:
  - src/mechanics/NpcWorldModelBuilder.ts
  - src/mechanics/ParserWorldModelBuilder.ts
documentation:
  - src/mechanics/NpcWorldModelBuilder.ts
  - src/mechanics/ParserWorldModelBuilder.ts
priority: medium
type: enhancement
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
NpcWorldModelBuilder and ParserWorldModelBuilder duplicate target-object lookup and coordinate resolution for scene exits and portals. Separate copies can drift and produce inconsistent world-model context, even though each builder still needs to shape its own output.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The two builders share the duplicated target-object lookup and coordinate-resolution behavior.
- [x] #2 NPC and parser exit-context outputs retain their existing field and missing-value semantics.
- [x] #3 Focused tests cover loaded-scene lookup, source-data fallback, direct coordinates, polygon coordinates, and reference-point fallback.
- [x] #4 Relevant NPC and parser world-model tests pass.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Verify both private lookup/coordinate helpers and their exit-context callers, including runtime and source-data fallback behavior.
2. Extract only the identical object-resolution and coordinate logic into one narrowly scoped helper while keeping NPC/parser context projection separate.
3. Add focused tests for loaded scene, source data, direct and polygon coordinates, and reference-point fallback.
4. Run relevant NPC/parser world-model tests and TypeScript checks; report any unrelated failures.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Root integration validation: `npx vitest run tests/utils/geometry.test.ts tests/game/navigation-and-spatial.test.ts tests/systems/navigation-worker-client.test.ts tests/systems/navigation-planner.test.ts tests/mechanics/world-model-target.test.ts tests/parser/world-model-context.test.ts tests/npc/puppet-master.test.ts` passed: 7 files, 224 tests. `npm run typecheck` passed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Extracted shared target-object lookup and coordinate resolution into `src/mechanics/worldModelTarget.ts`; both world-model builders use it while retaining their separate context-output mappings. Added focused coverage for missing IDs and scene-reference-point fallback. Parser context and Puppet Master suites cover loaded/unloaded scene fallback and direct/polygon coordinates. Combined integration suite passed (224 tests); typecheck passed.
<!-- SECTION:FINAL_SUMMARY:END -->
