---
type: C4 Component
title: ShadowSystem
status: stable
groma:
  id: shadowsystem
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/ShadowSystem.ts
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/ShadowSystem.ts](../../../../../../src/systems/ShadowSystem.ts) | [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | Updates actor shadows | TypeScript |
| [src/systems/ShadowSystem.ts](../../../../../../src/systems/ShadowSystem.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Positions shadow quads | TypeScript |
| [src/systems/ShadowSystem.ts](../../../../../../src/systems/ShadowSystem.ts) | [Visual3DComponents](visual3dcomponents.md "visual3dcomponents") | Updates Shadow component | TypeScript |
