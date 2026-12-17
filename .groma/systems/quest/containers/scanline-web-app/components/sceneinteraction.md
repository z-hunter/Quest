---
type: C4 Component
title: SceneInteraction
status: stable
groma:
  id: sceneinteraction
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/scene/SceneInteraction.ts
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Picks projected 3D surfaces | Box3D raycast |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/core/Resolution.ts](../../../../../../src/core/Resolution.ts) | Reads design resolution for picking | TypeScript module |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/entities/Triggerbox.ts](../../../../../../src/entities/Triggerbox.ts) | Checks trigger overlap zones | TypeScript |
