---
type: C4 Component
title: Actor-aware game semantics
status: stable
groma:
  id: gamesemanticapi
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/GameSemanticAPI.ts
  color: blue
description: Implements actor-aware semantic game operations used by player commands and NPC actions.
---

Unified actor-aware semantic verb layer (look, examine, take, put, open, close, use) shared by player commands (Parser) and autonomous NPC actions (ActorPlanExecutor). Resolves targets and spatial descriptions via SceneTextLayer, validates actor reachability, delegates inventory/container transfers to InventoryManager, and emits structured action results.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/GameSemanticAPI.ts](../../../../../../src/systems/GameSemanticAPI.ts) | [src/scene/SceneTextLayer.ts](../../../../../../src/scene/SceneTextLayer.ts) | Resolves actor-aware spatial actions | Scene text projection |
| [src/systems/GameSemanticAPI.ts](../../../../../../src/systems/GameSemanticAPI.ts) | [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | Executes actor-aware semantic verbs | TypeScript |
| [src/systems/GameSemanticAPI.ts](../../../../../../src/systems/GameSemanticAPI.ts) | [src/scene/spatialTypes.ts](../../../../../../src/scene/spatialTypes.ts) | Uses spatial relation types | TypeScript types |
| [src/systems/GameSemanticAPI.ts](../../../../../../src/systems/GameSemanticAPI.ts) | [src/systems/InventoryManager.ts](../../../../../../src/systems/InventoryManager.ts) | Executes take and put actions | TypeScript |
