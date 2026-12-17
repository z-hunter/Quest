---
type: C4 Component
title: SceneEditor
status: stable
groma:
  id: sceneeditor
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/tools/SceneEditor.ts
      symbol: SceneEditor
  color: yellow
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/tools/SceneEditor.ts](../../../../../../src/tools/SceneEditor.ts) | [src/utils/Parallax.ts](../../../../../../src/utils/Parallax.ts) | Computes editor parallax intersections | TypeScript utility |
| [src/tools/SceneEditor.ts](../../../../../../src/tools/SceneEditor.ts) | [src/entities/EntityPrefabs.ts](../../../../../../src/entities/EntityPrefabs.ts) | Creates objects from prefabs | TypeScript |
| [src/tools/SceneEditor.ts](../../../../../../src/tools/SceneEditor.ts) | [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | Edits and manipulates entities | TypeScript |
| [src/tools/SceneEditor.ts](../../../../../../src/tools/SceneEditor.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Edits and manipulates quads | TypeScript |
| [src/tools/SceneEditor.ts](../../../../../../src/tools/SceneEditor.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Creates and manipulates 3D boxes | TypeScript |
| [src/tools/SceneEditor.ts](../../../../../../src/tools/SceneEditor.ts) | [src/entities/Triggerbox.ts](../../../../../../src/entities/Triggerbox.ts) | Edits triggerbox polygons | TypeScript |
| [src/tools/SceneEditor.ts](../../../../../../src/tools/SceneEditor.ts) | [src/scene/portalEntrySurface.ts](../../../../../../src/scene/portalEntrySurface.ts) | Edits portal entry surfaces | TypeScript |
| [src/tools/SceneEditor.ts](../../../../../../src/tools/SceneEditor.ts) | [src/tools/editor/EditorTransformManager.ts](../../../../../../src/tools/editor/EditorTransformManager.ts) | Delegates transform and drag operations | TypeScript |
| [src/tools/SceneEditor.ts](../../../../../../src/tools/SceneEditor.ts) | [src/tools/editor/EditorSelectionManager.ts](../../../../../../src/tools/editor/EditorSelectionManager.ts) | Delegates selection and clipboard operations | TypeScript |
