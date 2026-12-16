---
type: C4 Component
title: SceneRenderer
status: stable
groma:
  id: scenerenderer
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/graphics/SceneRenderer.ts
description: Draws the active scene and its entities to the game Canvas.
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Builds projected 3D geometry | Box3D render fragments |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Renders scene quads | Canvas 2D renderer |
