---
type: C4 Component
title: Console
status: stable
groma:
  id: console
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/core/Console.ts
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/core/Console.ts](../../../../../../src/core/Console.ts) | [src/scene/SceneSpatialValidator.ts](../../../../../../src/scene/SceneSpatialValidator.ts) | Runs manual spatial validation | TypeScript |
| [src/core/Console.ts](../../../../../../src/core/Console.ts) | [src/core/ScriptRegistry.ts](../../../../../../src/core/ScriptRegistry.ts) | Controls script execution | Developer console |
