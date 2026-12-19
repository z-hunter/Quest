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
  color: violet
description: Stores scene objects and scene-level state used by runtime, rendering, and editing.
---

Represents a single loaded location: owns the object hierarchy (Entity, Actor, QuadObject, Box3DObject, Walkbox, Triggerbox), walkability oracle (isWalkable), camera/viewport math via SceneCamera, subscene lifecycle via SceneSubscene, pointer picking via SceneInteraction, and 3D parallax/projection sync. Delegates drawing of its layers to SceneRenderer.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/systems/ThreeDParallaxSystem.ts](../../../../../../src/systems/ThreeDParallaxSystem.ts) | Synchronizes managed 3D surfaces | Scene update and attachment |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | Renders scene layers | Canvas 2D renderer |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | Handles pointer picking and activation | Scene interaction |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Synchronizes scene projection | Box3D camera transforms |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/utils/Parallax.ts](../../../../../../src/utils/Parallax.ts) | Converts world and visual positions | TypeScript utility |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | Updates and renders actors | TypeScript |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/entities/Walkbox.ts](../../../../../../src/entities/Walkbox.ts) | Checks walkability polygons | TypeScript |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/entities/Triggerbox.ts](../../../../../../src/entities/Triggerbox.ts) | Evaluates trigger zones | TypeScript |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/scene/SceneSubscene.ts](../../../../../../src/scene/SceneSubscene.ts) | Manages subscene open/close lifecycle | TypeScript |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/scene/spatialTypes.ts](../../../../../../src/scene/spatialTypes.ts) | Uses spatial relation types | TypeScript types |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | Owns and updates scene entities | TypeScript |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Owns and updates scene quads | TypeScript |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/scene/SceneLog.ts](../../../../../../src/scene/SceneLog.ts) | Records scene speech and actions | TypeScript |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/utils/Geometry.ts](../../../../../../src/utils/Geometry.ts) | Computes walkability and bounds | TypeScript utility |
| [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | [src/scene/SceneCamera.ts](../../../../../../src/scene/SceneCamera.ts) | Updates camera state | TypeScript |
