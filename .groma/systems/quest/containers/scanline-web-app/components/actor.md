---
type: C4 Component
title: Actor
status: stable
groma:
  id: actor
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/entities/Actor.ts
  technology: TypeScript
description: Animated character and NPC entity
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | Extends base entity | TypeScript class |
| [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | [src/core/Animator.ts](../../../../../../src/core/Animator.ts) | Drives directional sprite animations | TypeScript |
| [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | [src/utils/Parallax.ts](../../../../../../src/utils/Parallax.ts) | Converts world and visual coordinates | TypeScript utility |
| [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | [src/utils/Geometry.ts](../../../../../../src/utils/Geometry.ts) | Computes movement and bounds geometry | TypeScript utility |
