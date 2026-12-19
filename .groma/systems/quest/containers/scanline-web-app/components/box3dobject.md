---
type: C4 Component
title: Box3DObject
status: stable
groma:
  id: box3dobject
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/entities/Box3DObject.ts
  technology: TypeScript
description: 3D frustum container managing Quad faces
---

Eight-vertex 3D frustum container (Z-Y-X transform) that projects onto the shared Scene camera, synchronizes six managed QuadObject faces, computes BSP render fragments (via Box3DFragmentCache), and provides 3D raycast picking and surface anchors.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | [src/core/Resolution.ts](../../../../../../src/core/Resolution.ts) | Reads design width for projection | TypeScript module |
| [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | [Box3DFragmentCache](box3dfragmentcache.md "box3dfragmentcache") | Caches BSP render fragments | WeakMap cache |
| [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Manages 3D box face quads | TypeScript |
| [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | [src/entities/SceneObject.ts](../../../../../../src/entities/SceneObject.ts) | Extends base scene object | TypeScript class |
| [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | [src/utils/Geometry.ts](../../../../../../src/utils/Geometry.ts) | Computes 2D projection bounds | TypeScript utility |
