---
id: TASK-13
title: Define a safe shared contract for resolving an object's scene
status: To Do
assignee: []
created_date: '2026-12-17T22:33:10Z'
labels: []
dependencies: []
references:
  - src/core/Game.ts
  - src/systems/GameSemanticAPI.ts
  - src/mechanics/ActorPlanExecutor.ts
  - src/mechanics/NpcPuppetMaster.ts
  - src/systems/InventoryManager.ts
documentation:
  - src/core/Game.ts
  - src/systems/GameSemanticAPI.ts
  - src/mechanics/ActorPlanExecutor.ts
  - src/mechanics/NpcPuppetMaster.ts
  - src/systems/InventoryManager.ts
priority: medium
type: spike
ordinal: 12000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Several runtime services resolve actors, NPC IDs, or scene objects to scenes using similar scans, but their rules differ: some honor a validated object.scene reference, some prefer the current scene, and Puppet Master resolves by NPC ID and Actor type. Blind consolidation could change ownership or select the wrong same-named object.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Current actor, NPC-ID, and scene-object lookup variants and their callers are inventoried.
- [ ] #2 The investigation records a shared resolution contract and its exceptions, or explains why the variants should remain separate.
- [ ] #3 If a shared contract is justified, affected callers use it and focused tests cover valid and stale references, current and non-current scenes, and mismatched object types or IDs.
- [ ] #4 If consolidation is not justified, the task records the concrete behavioral differences and leaves runtime behavior unchanged.
<!-- AC:END -->
