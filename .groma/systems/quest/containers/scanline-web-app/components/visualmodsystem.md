---
type: C4 Component
title: VisualModSystem
status: stable
groma:
  id: visualmodsystem
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/VisualModSystem.ts
      symbol: resolveVisualMods
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/VisualModSystem.ts](../../../../../../src/systems/VisualModSystem.ts) | [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | Applies visual modifiers | TypeScript |
| [src/systems/VisualModSystem.ts](../../../../../../src/systems/VisualModSystem.ts) | [Visual3DComponents](visual3dcomponents.md "visual3dcomponents") | Evaluates VisualMod component | TypeScript |
