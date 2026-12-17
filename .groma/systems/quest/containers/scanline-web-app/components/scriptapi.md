---
type: C4 Component
title: ScriptAPI
status: stable
groma:
  id: scriptapi
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/core/ScriptAPI.ts
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/core/ScriptAPI.ts](../../../../../../src/core/ScriptAPI.ts) | [src/systems/SoundManager.ts](../../../../../../src/systems/SoundManager.ts) | Controls scripted audio | Script audio API |
| [src/core/ScriptAPI.ts](../../../../../../src/core/ScriptAPI.ts) | [src/systems/StateEventSystem.ts](../../../../../../src/systems/StateEventSystem.ts) | Mutates object state from scripts | TypeScript |
