---
id: TASK-12
title: Share scene target lookup between world model builders
status: To Do
assignee: []
created_date: '2026-12-17T22:33:08Z'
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
- [ ] #1 The two builders share the duplicated target-object lookup and coordinate-resolution behavior.
- [ ] #2 NPC and parser exit-context outputs retain their existing field and missing-value semantics.
- [ ] #3 Focused tests cover loaded-scene lookup, source-data fallback, direct coordinates, polygon coordinates, and reference-point fallback.
- [ ] #4 Relevant NPC and parser world-model tests pass.
<!-- AC:END -->
