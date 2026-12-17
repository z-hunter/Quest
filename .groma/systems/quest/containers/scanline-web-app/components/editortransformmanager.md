---
type: C4 Component
title: EditorTransformManager
status: stable
groma:
  id: editortransformmanager
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/tools/editor/EditorTransformManager.ts
      symbol: EditorTransformManager
  technology: TypeScript
description: Handles editor object transforms and raycast selection
---

Manages mouse dragging, vertex/handle manipulation, snapping, Box3D face raycasting, and prefab instantiation inside SceneEditor.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/tools/editor/EditorTransformManager.ts](../../../../../../src/tools/editor/EditorTransformManager.ts) | [src/entities/EntityPrefabs.ts](../../../../../../src/entities/EntityPrefabs.ts) | Instantiates entity prefabs | TypeScript |
| [src/tools/editor/EditorTransformManager.ts](../../../../../../src/tools/editor/EditorTransformManager.ts) | [src/tools/editor/EditorSnappingSystem.ts](../../../../../../src/tools/editor/EditorSnappingSystem.ts) | Snaps vertices and handles | TypeScript |
| [src/tools/editor/EditorTransformManager.ts](../../../../../../src/tools/editor/EditorTransformManager.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Raycasts and manipulates Box3D faces | TypeScript |
| [src/tools/editor/EditorTransformManager.ts](../../../../../../src/tools/editor/EditorTransformManager.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Edits quad vertices and bindings | TypeScript |
| [src/tools/editor/EditorTransformManager.ts](../../../../../../src/tools/editor/EditorTransformManager.ts) | [src/utils/Geometry.ts](../../../../../../src/utils/Geometry.ts) | Computes hit-testing and geometry | TypeScript utility |
