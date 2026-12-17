---
type: C4 Component
title: EditorSelectionManager
status: stable
groma:
  id: editorselectionmanager
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/tools/editor/EditorSelectionManager.ts
      symbol: EditorSelectionManager
  technology: TypeScript
description: Manages editor selection, copy, paste, and prefab remapping
---

Handles single and multi-object selection, recursive Box3D/face/descendant copy, duplicate, paste, group prefab serialization, and Y-axis parallax rotation in SceneEditor.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/tools/editor/EditorSelectionManager.ts](../../../../../../src/tools/editor/EditorSelectionManager.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Copies and remaps Box3D hierarchies | TypeScript |
| [src/tools/editor/EditorSelectionManager.ts](../../../../../../src/tools/editor/EditorSelectionManager.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Serializes and remaps quad vertices | TypeScript |
| [src/tools/editor/EditorSelectionManager.ts](../../../../../../src/tools/editor/EditorSelectionManager.ts) | [src/utils/Parallax.ts](../../../../../../src/utils/Parallax.ts) | Rotates selection around parallax axis | TypeScript utility |
| [src/tools/editor/EditorSelectionManager.ts](../../../../../../src/tools/editor/EditorSelectionManager.ts) | [src/entities/Folder.ts](../../../../../../src/entities/Folder.ts) | Handles group and compound Box3D state | TypeScript |
