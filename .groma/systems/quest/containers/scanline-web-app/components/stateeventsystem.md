---
type: C4 Component
title: StateEventSystem
status: stable
groma:
  id: stateeventsystem
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/StateEventSystem.ts
description: Validates state changes and dispatches matching authored scripts.
---

Coordinates typed state mutation through ComponentSystem, dispatches matching state events through ScriptRegistry, synchronizes paired portal state, and resolves state-dependent parser-note text from TextAssetManager.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/StateEventSystem.ts](../../../../../../src/systems/StateEventSystem.ts) | [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | Reads and mutates component state | State component API |
| [src/systems/StateEventSystem.ts](../../../../../../src/systems/StateEventSystem.ts) | [src/core/ScriptRegistry.ts](../../../../../../src/core/ScriptRegistry.ts) | Dispatches state event scripts | Script registry |
| [src/systems/StateEventSystem.ts](../../../../../../src/systems/StateEventSystem.ts) | [src/core/TextAssetManager.ts](../../../../../../src/core/TextAssetManager.ts) | Resolves state-dependent parser notes | Text asset fields |
| [src/systems/StateEventSystem.ts](../../../../../../src/systems/StateEventSystem.ts) | [ActorStateComponents](actorstatecomponents.md "actorstatecomponents") | Mutates State component | TypeScript |
