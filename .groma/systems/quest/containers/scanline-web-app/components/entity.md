---
type: C4 Component
title: Entity
status: stable
groma:
  id: entity
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/entities/Entity.ts
  technology: TypeScript
description: Base visual scene entity
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | [src/entities/SceneObject.ts](../../../../../../src/entities/SceneObject.ts) | Extends base scene object | TypeScript class |
| [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | [src/core/Animator.ts](../../../../../../src/core/Animator.ts) | Plays sprite animations | TypeScript |
| [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | [src/utils/Theme.ts](../../../../../../src/utils/Theme.ts) | Reads editor highlight colors | TypeScript |
| [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | [src/scene/spatialTypes.ts](../../../../../../src/scene/spatialTypes.ts) | Uses spatial placement types | TypeScript types |
