---
type: Groma Group
title: Parser and NPC interaction
groma:
  id: scanline-web-app-parser-and-npc-interaction
  color: blue
  icon: team
description: 'Contains two distinct input paths: the player parser cascade and the event-driven NPC Puppet Master planner.'
---

Player commands are resolved sequentially by Parser: deterministic handling, NLP fallback, then optional LLM interpretation. The player command input also offers learned expression and disclosed-title completion; these suggestions do not change parser scope or access. The Puppet Master uses a separate NPC world model and scheduler, with a local SLM fast path for eligible single-NPC calls and the shared LLM provider as fallback. Both paths produce structured actions that deterministic runtime APIs validate and execute. The NPC path does not send its structured plans through the player text parser.

## Members

- [ActorCommandExecutor](../systems/quest/containers/scanline-web-app/components/actorcommandexecutor.md "actorcommandexecutor")
- [ActorPlanExecutor](../systems/quest/containers/scanline-web-app/components/actorplanexecutor.md "actorplanexecutor")
- [CompactRecord](../systems/quest/containers/scanline-web-app/components/compactrecord.md "compactrecord")
- [AnthropicProvider](../systems/quest/containers/scanline-web-app/components/anthropicprovider.md "anthropicprovider")
- [CreateLlmProvider](../systems/quest/containers/scanline-web-app/components/createllmprovider.md "createllmprovider")
- [ILlmProvider](../systems/quest/containers/scanline-web-app/components/illmprovider.md "illmprovider")
- [LLM request adapter](../systems/quest/containers/scanline-web-app/components/llmapi.md "llmapi")
- [LlmCascade](../systems/quest/containers/scanline-web-app/components/llmcascade.md "llmcascade")
- [LlmJson](../systems/quest/containers/scanline-web-app/components/llmjson.md "llmjson")
- [NlpCascade](../systems/quest/containers/scanline-web-app/components/nlpcascade.md "nlpcascade")
- [NPC Puppet Master](../systems/quest/containers/scanline-web-app/components/npcpuppetmaster.md "npcpuppetmaster")
- [NpcState](../systems/quest/containers/scanline-web-app/components/npcstate.md "npcstate")
- [NpcTypes](../systems/quest/containers/scanline-web-app/components/npctypes.md "npctypes")
- [NpcWorldModelBuilder](../systems/quest/containers/scanline-web-app/components/npcworldmodelbuilder.md "npcworldmodelbuilder")
- [OllamaProvider](../systems/quest/containers/scanline-web-app/components/ollamaprovider.md "ollamaprovider")
- [Parser](../systems/quest/containers/scanline-web-app/components/parser.md "parser")
- [ParserCommands](../systems/quest/containers/scanline-web-app/components/parsercommands.md "parsercommands")
- [ParserLanguage](../systems/quest/containers/scanline-web-app/components/parserlanguage.md "parserlanguage")
- [ParserTypes](../systems/quest/containers/scanline-web-app/components/parsertypes.md "parsertypes")
- [ParserWorldModelBuilder](../systems/quest/containers/scanline-web-app/components/parserworldmodelbuilder.md "parserworldmodelbuilder")
- [ProviderPolicy](../systems/quest/containers/scanline-web-app/components/providerpolicy.md "providerpolicy")
- [ShadowLogger](../systems/quest/containers/scanline-web-app/components/shadowlogger.md "shadowlogger")
- [SlmInferenceEngine](../systems/quest/containers/scanline-web-app/components/slminferenceengine.md "slminferenceengine")
- [SlmInputAdapter](../systems/quest/containers/scanline-web-app/components/slminputadapter.md "slminputadapter")
- [SlmOutputAdapter](../systems/quest/containers/scanline-web-app/components/slmoutputadapter.md "slmoutputadapter")
- [SlmVocabulary](../systems/quest/containers/scanline-web-app/components/slmvocabulary.md "slmvocabulary")
- [WorldModelTarget](../systems/quest/containers/scanline-web-app/components/worldmodeltarget.md "worldmodeltarget")
- [Command knowledge](../systems/quest/containers/scanline-web-app/components/commandknowledge.md "commandknowledge")
- [Command completion](../systems/quest/containers/scanline-web-app/components/commandcompletion.md "commandcompletion")
- [Command completion session](../systems/quest/containers/scanline-web-app/components/commandcompletionsession.md "commandcompletionsession")
- [Command title insertion](../systems/quest/containers/scanline-web-app/components/commandtitleinsertion.md "commandtitleinsertion")
