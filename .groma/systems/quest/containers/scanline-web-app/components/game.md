---
type: C4 Component
title: Game
status: stable
groma:
  id: game
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/core/Game.ts
  color: pink
description: Coordinates the runtime and provides parser, NPC, world, navigation, and semantic APIs.
---

Game constructs the player Parser and NPC Puppet Master with the selected LLM provider, owns scene and runtime services, and schedules NPC work in response to scene events, player speech and world changes. It delegates deterministic actions to GameSemanticAPI and other gameplay systems. For command completion, Game owns the knowledge and temporary session, checks current scene visibility and inventory membership, and passes eligible titles to the suggestion builder. It handles Ctrl+Click through scene picking or inventory selection and draws the command prompt.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | Processes player commands | Parser API |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/systems/GameSemanticAPI.ts](../../../../../../src/systems/GameSemanticAPI.ts) | Provides actor-aware game actions | Semantic API |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/mechanics/NpcPuppetMaster.ts](../../../../../../src/mechanics/NpcPuppetMaster.ts) | Schedules NPC reactions | Runtime event callbacks |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/mechanics/llm/createLlmProvider.ts](../../../../../../src/mechanics/llm/createLlmProvider.ts) | Selects model provider | Provider factory |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/core/Resolution.ts](../../../../../../src/core/Resolution.ts) | Sets active design resolution | TypeScript module |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/scene/SceneManager.ts](../../../../../../src/scene/SceneManager.ts) | Loads and switches scenes | TypeScript |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/core/IGame.ts](../../../../../../src/core/IGame.ts) | Implements IGame runtime contract | TypeScript interface |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/systems/InventoryManager.ts](../../../../../../src/systems/InventoryManager.ts) | Owns and exposes inventory manager | TypeScript |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/systems/SaveManager.ts](../../../../../../src/systems/SaveManager.ts) | Delegates save and load operations | TypeScript |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/core/Input.ts](../../../../../../src/core/Input.ts) | Reads player input state | TypeScript |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/core/ScriptRegistry.ts](../../../../../../src/core/ScriptRegistry.ts) | Ticks active scripts | Game frame update |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/mechanics/CommandKnowledge.ts](../../../../../../src/mechanics/CommandKnowledge.ts) | Owns command knowledge | Game API |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/mechanics/CommandCompletion.ts](../../../../../../src/mechanics/CommandCompletion.ts) | Builds command suggestions | Completion API |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/mechanics/CommandCompletionSession.ts](../../../../../../src/mechanics/CommandCompletionSession.ts) | Tracks completion sessions | Completion session API |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/mechanics/CommandTitleInsertion.ts](../../../../../../src/mechanics/CommandTitleInsertion.ts) | Inserts disclosed titles | Title insertion helper |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | Picks Ctrl+Click targets | Scene hit testing |
| [src/core/Game.ts](../../../../../../src/core/Game.ts) | [src/scene/SceneTextLayer.ts](../../../../../../src/scene/SceneTextLayer.ts) | Checks disclosed title visibility | Scene text snapshot |
