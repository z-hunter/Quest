---
type: C4 Component
title: ScriptEventSystem
status: stable
groma:
  id: scripteventsystem
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/ScriptEventSystem.ts
      symbol: ScriptEventSystem
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/ScriptEventSystem.ts](../../../../../../src/systems/ScriptEventSystem.ts) | [src/core/ScriptRegistry.ts](../../../../../../src/core/ScriptRegistry.ts) | Dispatches interaction scripts | Script event callbacks |
