---
id: TASK-13
title: Define a safe shared contract for resolving an object's scene
status: Done
assignee: []
created_date: '2026-12-17T22:33:10Z'
updated_date: '2026-12-17T22:52:36Z'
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
- [x] #1 Current actor, NPC-ID, and scene-object lookup variants and their callers are inventoried.
- [x] #2 The investigation records a shared resolution contract and its exceptions, or explains why the variants should remain separate.
- [ ] #3 If a shared contract is justified, affected callers use it and focused tests cover valid and stale references, current and non-current scenes, and mismatched object types or IDs.
- [x] #4 If consolidation is not justified, the task records the concrete behavioral differences and leaves runtime behavior unchanged.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Inventory all actor/NPC/object-to-scene lookup variants and inspect callers, especially the ActorCommandExecutor overlap discovered in the repository. 2. Compare reference validation, current-scene preference, ID/type checks, and fallback scans. 3. If one contract safely covers the variants, implement the smallest shared resolver and focused tests; otherwise leave runtime code unchanged and record the precise exceptions and recommendation in task notes.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Spike result (2026-12-18): Do not consolidate all scene lookup variants behind one generic helper. GameSemanticAPI and ActorPlanExecutor validate identity in current scene then scan loaded scenes; Game first trusts actor.scene without validation, then validates/scans; ActorCommandExecutor simply returns actor.scene or currentScene (no membership validation); NpcPuppetMaster accepts a scene by NPC ID plus Actor type, not object identity; InventoryManager handles arbitrary SceneObject and validates its declared scene before scanning by identity. ActorCommandExecutor.ts was discovered as an omitted variant but was read-only inventory evidence; no task scope or files changed. These lookup contracts differ materially, so a shared generic resolver would either erase intentional behavior or require options that recreate each variant. Keep current runtime behavior unchanged; consider a narrowly scoped follow-up only if a concrete bug/contract is identified.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Investigation found that the scene lookup variants enforce materially different identity, ownership, current-scene, and type checks. No generic resolver was introduced; runtime behavior remains unchanged. The inventory includes Game, GameSemanticAPI, ActorPlanExecutor, ActorCommandExecutor, NpcPuppetMaster, and InventoryManager. Criteria for implementing a shared resolver were not applicable because the investigation found no safe common contract. No tests were needed because no code changed.
<!-- SECTION:FINAL_SUMMARY:END -->
