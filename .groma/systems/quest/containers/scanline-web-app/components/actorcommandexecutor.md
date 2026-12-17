---
type: C4 Component
title: ActorCommandExecutor
status: stable
groma:
  id: actorcommandexecutor
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/ActorCommandExecutor.ts
  color: pink
description: Checks and executes actor-scoped authored commands and state, component, or script actions.
---

Used by player parsing and NPC planning/execution to inspect authored command affordances and run eligible commands. It checks actor access with ActorWorldQuery, applies component rules through ComponentSystem, emits state changes through StateEventSystem, and can invoke registered scripts.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/ActorCommandExecutor.ts](../../../../../../src/mechanics/ActorCommandExecutor.ts) | [src/systems/ActorWorldQuery.ts](../../../../../../src/systems/ActorWorldQuery.ts) | Checks command access | World query API |
| [src/mechanics/ActorCommandExecutor.ts](../../../../../../src/mechanics/ActorCommandExecutor.ts) | [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | Runs component behavior | Component system |
| [src/mechanics/ActorCommandExecutor.ts](../../../../../../src/mechanics/ActorCommandExecutor.ts) | [src/systems/StateEventSystem.ts](../../../../../../src/systems/StateEventSystem.ts) | Dispatches state changes | State events |
| [src/mechanics/ActorCommandExecutor.ts](../../../../../../src/mechanics/ActorCommandExecutor.ts) | [src/core/ScriptRegistry.ts](../../../../../../src/core/ScriptRegistry.ts) | Runs authored scripts | Script registry |
| [src/mechanics/ActorCommandExecutor.ts](../../../../../../src/mechanics/ActorCommandExecutor.ts) | [src/mechanics/parserCommands.ts](../../../../../../src/mechanics/parserCommands.ts) | Executes authored commands | TypeScript |
