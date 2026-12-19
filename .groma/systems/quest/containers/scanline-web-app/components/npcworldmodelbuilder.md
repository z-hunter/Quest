---
type: C4 Component
title: NpcWorldModelBuilder
status: stable
groma:
  id: npcworldmodelbuilder
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/NpcWorldModelBuilder.ts
      symbol: NpcWorldModelBuilder
  color: violet
description: Builds NPC-specific world context, perception, memory, objectives, inventory, and command affordances.
---

Projects the current scene into actor-specific context for Puppet Master planning. It reads actor perception and known entities through ActorWorldQuery, queries available commands through ActorCommandExecutor, and includes NPC state held by ComponentSystem.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/NpcWorldModelBuilder.ts](../../../../../../src/mechanics/NpcWorldModelBuilder.ts) | [src/systems/ActorWorldQuery.ts](../../../../../../src/systems/ActorWorldQuery.ts) | Builds actor perception | World query API |
| [src/mechanics/NpcWorldModelBuilder.ts](../../../../../../src/mechanics/NpcWorldModelBuilder.ts) | [src/mechanics/ActorCommandExecutor.ts](../../../../../../src/mechanics/ActorCommandExecutor.ts) | Collects command affordances | Actor command API |
| [src/mechanics/NpcWorldModelBuilder.ts](../../../../../../src/mechanics/NpcWorldModelBuilder.ts) | [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | Reads NPC memory and components | Component system |
| [src/mechanics/NpcWorldModelBuilder.ts](../../../../../../src/mechanics/NpcWorldModelBuilder.ts) | [src/core/TextAssetManager.ts](../../../../../../src/core/TextAssetManager.ts) | Resolves NPC cognition and context | Text asset fields |
| [src/mechanics/NpcWorldModelBuilder.ts](../../../../../../src/mechanics/NpcWorldModelBuilder.ts) | [src/scene/SceneLog.ts](../../../../../../src/scene/SceneLog.ts) | Builds NPC context from log | TypeScript |
| [src/mechanics/NpcWorldModelBuilder.ts](../../../../../../src/mechanics/NpcWorldModelBuilder.ts) | [src/mechanics/compactRecord.ts](../../../../../../src/mechanics/compactRecord.ts) | Compacts NPC world snapshot | TypeScript |
| [src/mechanics/NpcWorldModelBuilder.ts](../../../../../../src/mechanics/NpcWorldModelBuilder.ts) | [src/mechanics/worldModelTarget.ts](../../../../../../src/mechanics/worldModelTarget.ts) | Resolves exit targets | TypeScript |
| [src/mechanics/NpcWorldModelBuilder.ts](../../../../../../src/mechanics/NpcWorldModelBuilder.ts) | [src/mechanics/npcState.ts](../../../../../../src/mechanics/npcState.ts) | Normalizes NPC cognition state | TypeScript |
