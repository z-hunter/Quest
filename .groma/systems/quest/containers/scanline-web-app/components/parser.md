---
type: C4 Component
title: Parser
status: stable
groma:
  id: parser
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/Parser.ts
      symbol: Parser
  color: blue
description: Resolves player text into structured actions through deterministic, NLP, and optional LLM stages.
---

Parser orchestrates the player command path in src/mechanics/Parser.ts. It builds actor-scoped context with ParserWorldModelBuilder, tries deterministic matching first, then hands unresolved input to NlpCascade and optionally LlmCascade in sequence. It validates and resolves returned envelopes, clarifications, authored commands, and target access before invoking runtime operations through Game, ActorCommandExecutor, ActorWorldQuery, and ActorNavigationService. Parser Core, pending clarification state, and response validation are internal to this component rather than separate modules.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/mechanics/NlpCascade.ts](../../../../../../src/mechanics/NlpCascade.ts) | Runs NLP after regex handoff | NLP.js |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/mechanics/LlmCascade.ts](../../../../../../src/mechanics/LlmCascade.ts) | Escalates unresolved commands | LLM provider |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/mechanics/ParserWorldModelBuilder.ts](../../../../../../src/mechanics/ParserWorldModelBuilder.ts) | Builds parser context | World model adapter |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/mechanics/ActorCommandExecutor.ts](../../../../../../src/mechanics/ActorCommandExecutor.ts) | Executes authored commands | Actor command API |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/systems/ActorWorldQuery.ts](../../../../../../src/systems/ActorWorldQuery.ts) | Checks actor-scoped visibility | World query API |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/systems/ActorNavigationService.ts](../../../../../../src/systems/ActorNavigationService.ts) | Plans target approaches | Navigation API |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/core/Game.ts](../../../../../../src/core/Game.ts) | Uses runtime operations | Game API |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | Applies component actions | Component system |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/systems/StateEventSystem.ts](../../../../../../src/systems/StateEventSystem.ts) | Dispatches parser state changes | State events |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/core/ScriptRegistry.ts](../../../../../../src/core/ScriptRegistry.ts) | Runs registered scripts | Script registry |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/scene/SceneTextLayer.ts](../../../../../../src/scene/SceneTextLayer.ts) | Reads semantic spatial context | Scene text projection |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/mechanics/parserCommands.ts](../../../../../../src/mechanics/parserCommands.ts) | Matches authored commands | TypeScript |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/mechanics/parserTypes.ts](../../../../../../src/mechanics/parserTypes.ts) | Uses parser DSL types | TypeScript |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/systems/GameSemanticAPI.ts](../../../../../../src/systems/GameSemanticAPI.ts) | Dispatches player semantic verbs | TypeScript |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/mechanics/parserLanguage.ts](../../../../../../src/mechanics/parserLanguage.ts) | Matches deterministic commands | Parser lexicon rules |
| [src/mechanics/Parser.ts](../../../../../../src/mechanics/Parser.ts) | [src/mechanics/CommandKnowledge.ts](../../../../../../src/mechanics/CommandKnowledge.ts) | Records accepted command forms | Parser knowledge API |
