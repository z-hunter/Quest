---
type: C4 Component
title: NPC Puppet Master
status: stable
groma:
  id: npcpuppetmaster
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/NpcPuppetMaster.ts
  color: violet
description: Schedules NPC reactions, builds context, routes inference, validates plans, and manages continuation or replanning.
---

Game schedules the Puppet Master from scene events, player speech, and world changes. It builds a separate NPC world model, tries the local SLM for one NPC when the model is ready, and otherwise requests a structured plan from the shared LLM provider. It normalizes and validates model output before ActorPlanExecutor runs it. Typed action outcomes and scene events drive continuation, recovery, or replanning; NPC plans do not pass through the player text Parser.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/mechanics/ActorPlanExecutor.ts](../../../../../../src/mechanics/ActorPlanExecutor.ts) | Executes NPC plans | Structured plan |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/mechanics/NpcWorldModelBuilder.ts](../../../../../../src/mechanics/NpcWorldModelBuilder.ts) | Builds NPC world context | NPC world model |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/mechanics/slm/SlmInferenceEngine.ts](../../../../../../src/mechanics/slm/SlmInferenceEngine.ts) | Attempts local NPC inference | ONNX Runtime |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/mechanics/llm/ILlmProvider.ts](../../../../../../src/mechanics/llm/ILlmProvider.ts) | Requests NPC plans | LLM provider contract |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/mechanics/slm/ShadowLogger.ts](../../../../../../src/mechanics/slm/ShadowLogger.ts) | Records inference comparisons | Shadow logging |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/systems/ActorWorldQuery.ts](../../../../../../src/systems/ActorWorldQuery.ts) | Observes actor world state | World query API |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | Reads NPC state and objectives | Component system |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/scene/SceneLog.ts](../../../../../../src/scene/SceneLog.ts) | Consumes unread scene events | Scene log |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | Plans autonomous NPC behavior | TypeScript |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [ActorStateComponents](actorstatecomponents.md "actorstatecomponents") | Reads Npc component config | TypeScript |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/mechanics/npcState.ts](../../../../../../src/mechanics/npcState.ts) | Reads and updates NPC state | TypeScript |
| [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | [src/mechanics/npcTypes.ts](../../../../../../src/mechanics/npcTypes.ts) | Uses NPC plan and trigger types | TypeScript |
