---
type: Groma Flow
title: NPC reaction execution
groma:
  id: npc-reaction-execution
---

Game schedules the event-driven Puppet Master; it submits a normalized structured plan to the shared executor, which runs each eligible authored command and reports outcomes for continuation or replanning. The plan source may be the local SLM or a configured LLM provider.

## Steps

| From | To | Action |
| --- | --- | --- |
| [Game](../systems/quest/containers/scanline-web-app/components/game.md "game") | [NPC Puppet Master](../systems/quest/containers/scanline-web-app/components/npcpuppetmaster.md "npcpuppetmaster") | Schedule NPC reaction |
| [NPC Puppet Master](../systems/quest/containers/scanline-web-app/components/npcpuppetmaster.md "npcpuppetmaster") | [ActorPlanExecutor](../systems/quest/containers/scanline-web-app/components/actorplanexecutor.md "actorplanexecutor") | Submit validated plan |
| [ActorPlanExecutor](../systems/quest/containers/scanline-web-app/components/actorplanexecutor.md "actorplanexecutor") | [ActorCommandExecutor](../systems/quest/containers/scanline-web-app/components/actorcommandexecutor.md "actorcommandexecutor") | Run planned commands |
| [ActorPlanExecutor](../systems/quest/containers/scanline-web-app/components/actorplanexecutor.md "actorplanexecutor") | [Game](../systems/quest/containers/scanline-web-app/components/game.md "game") | Apply deterministic world actions |
| [ActorPlanExecutor](../systems/quest/containers/scanline-web-app/components/actorplanexecutor.md "actorplanexecutor") | [NPC Puppet Master](../systems/quest/containers/scanline-web-app/components/npcpuppetmaster.md "npcpuppetmaster") | Report outcomes for continuation |
