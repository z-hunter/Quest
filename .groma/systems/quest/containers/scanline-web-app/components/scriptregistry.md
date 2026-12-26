---
type: C4 Component
title: ScriptRegistry
status: stable
groma:
  id: scriptregistry
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/core/ScriptRegistry.ts
description: Registers game scripts and manages their active instances and lifecycle
---

Script modules register functions by ID, and gameplay systems invoke them with game, scene, entity, and event context. ScriptRegistry creates a ScriptAPI for each invocation, tracks active instances and their scene or global scope, enforces parameter limits, and supports synchronous scene-entry handlers. Game ticks active instances; callers can stop them individually, by scene, or all at once, with ScriptAPI resources disposed as instances stop or become inactive.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/core/ScriptRegistry.ts](../../../../../../src/core/ScriptRegistry.ts) | [src/core/ScriptAPI.ts](../../../../../../src/core/ScriptAPI.ts) | Creates and ticks script APIs | Script context and lifecycle |
