---
type: C4 Component
title: SceneManager
status: stable
groma:
  id: scenemanager
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/scene/SceneManager.ts
  color: pink
description: Loads scenes and coordinates active-scene changes and cross-scene transfers.
---

Manages scene lifecycle above individual Scene instances: loads and caches scene JSONs, validates topology via SceneSpatialValidator, resolves portal entry surfaces, and coordinates active-scene transitions and cross-scene actor/item transfers. While Scene represents a single location and its objects, SceneManager orchestrates switching between them.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/scene/SceneManager.ts](../../../../../../src/scene/SceneManager.ts) | [src/scene/SceneSpatialValidator.ts](../../../../../../src/scene/SceneSpatialValidator.ts) | Validates loaded scene topology | TypeScript |
| [src/scene/SceneManager.ts](../../../../../../src/scene/SceneManager.ts) | [src/scene/portalEntrySurface.ts](../../../../../../src/scene/portalEntrySurface.ts) | Resolves portal entry surfaces | TypeScript |
| [src/scene/SceneManager.ts](../../../../../../src/scene/SceneManager.ts) | [src/scene/Scene.ts](../../../../../../src/scene/Scene.ts) | Instantiates and manages scenes | TypeScript |
| [src/scene/SceneManager.ts](../../../../../../src/scene/SceneManager.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Restores Box3D faces on load | TypeScript |
| [src/scene/SceneManager.ts](../../../../../../src/scene/SceneManager.ts) | [TransitionTriggerComponents](transitiontriggercomponents.md "transitiontriggercomponents") | Executes Exit/Entry/Portal transitions | TypeScript |
| [src/scene/SceneManager.ts](../../../../../../src/scene/SceneManager.ts) | [src/systems/StateEventSystem.ts](../../../../../../src/systems/StateEventSystem.ts) | Evaluates state events on scene load | TypeScript |
| [src/scene/SceneManager.ts](../../../../../../src/scene/SceneManager.ts) | [src/entities/TriggerComponents.ts](../../../../../../src/entities/TriggerComponents.ts) | Reads entry marker data | TypeScript type |
| [src/scene/SceneManager.ts](../../../../../../src/scene/SceneManager.ts) | [src/core/ScriptRegistry.ts](../../../../../../src/core/ScriptRegistry.ts) | Manages scene script lifecycle | Scene activation and disposal |
