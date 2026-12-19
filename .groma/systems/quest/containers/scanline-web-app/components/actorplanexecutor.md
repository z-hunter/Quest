---
type: C4 Component
title: ActorPlanExecutor
status: stable
groma:
  id: actorplanexecutor
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/ActorPlanExecutor.ts
description: Validates and executes structured NPC plans through game, command, navigation, and component APIs.
---

Puppet Master submits normalized plans here. The executor checks actor and action preconditions, runs authored commands through ActorCommandExecutor, requests movement through ActorNavigationService, and returns typed outcomes for Puppet Master continuation or replanning.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/ActorPlanExecutor.ts](../../../../../../src/mechanics/ActorPlanExecutor.ts) | [src/mechanics/ActorCommandExecutor.ts](../../../../../../src/mechanics/ActorCommandExecutor.ts) | Executes planned commands | Actor command API |
| [src/mechanics/ActorPlanExecutor.ts](../../../../../../src/mechanics/ActorPlanExecutor.ts) | [src/systems/ActorNavigationService.ts](../../../../../../src/systems/ActorNavigationService.ts) | Moves actors to targets | Navigation API |
| [src/mechanics/ActorPlanExecutor.ts](../../../../../../src/mechanics/ActorPlanExecutor.ts) | [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | Applies component actions | Component system |
| [src/mechanics/ActorPlanExecutor.ts](../../../../../../src/mechanics/ActorPlanExecutor.ts) | [src/core/Game.ts](../../../../../../src/core/Game.ts) | Runs deterministic game actions | Game API |
| [src/mechanics/ActorPlanExecutor.ts](../../../../../../src/mechanics/ActorPlanExecutor.ts) | [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | Reports action outcomes | Completion callbacks |
| [src/mechanics/ActorPlanExecutor.ts](../../../../../../src/mechanics/ActorPlanExecutor.ts) | [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | Executes NPC plan steps | TypeScript |
| [src/mechanics/ActorPlanExecutor.ts](../../../../../../src/mechanics/ActorPlanExecutor.ts) | [src/mechanics/npcState.ts](../../../../../../src/mechanics/npcState.ts) | Updates NPC execution state | TypeScript |
| [src/mechanics/ActorPlanExecutor.ts](../../../../../../src/mechanics/ActorPlanExecutor.ts) | [src/mechanics/npcTypes.ts](../../../../../../src/mechanics/npcTypes.ts) | Executes typed NPC plan steps | TypeScript |
| [src/mechanics/ActorPlanExecutor.ts](../../../../../../src/mechanics/ActorPlanExecutor.ts) | [src/systems/GameSemanticAPI.ts](../../../../../../src/systems/GameSemanticAPI.ts) | Executes NPC semantic actions | TypeScript |
