---
type: C4 Component
title: Scene
status: stable
groma:
  id: scene
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/scene/Scene.ts
description: Stores scene objects and scene-level state used by runtime, rendering, and editing.
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/systems/ThreeDParallaxSystem.ts](../../../../../../src/systems/ThreeDParallaxSystem.ts) | Synchronizes managed 3D surfaces | Scene update and attachment |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | Renders scene layers | Canvas 2D renderer |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | Handles pointer picking and activation | Scene interaction |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Synchronizes scene projection | Box3D camera transforms |
