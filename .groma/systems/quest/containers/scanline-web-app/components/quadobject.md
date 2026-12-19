---
type: C4 Component
title: QuadObject
status: stable
groma:
  id: quadobject
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/entities/QuadObject.ts
  technology: TypeScript
description: Perspective quad with per-vertex parallax
---

Four-vertex perspective polygon (walls, floors, shadows, decals) with per-vertex parallax. Supports projective texture rasterization via QuadTextureRaster/QuadTextureCache and can be managed as a Box3DObject face or driven by ThreeDParallaxSystem.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | [src/graphics/QuadTextureRaster.ts](../../../../../../src/graphics/QuadTextureRaster.ts) | Rasterizes projective quad textures | TypeScript |
| [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | [QuadTextureCache](quadtexturecache.md "quadtexturecache") | Caches shifted and per-frame meshes | In-memory cache |
| [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | [src/entities/SceneObject.ts](../../../../../../src/entities/SceneObject.ts) | Extends base scene object | TypeScript class |
| [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | [src/utils/Geometry.ts](../../../../../../src/utils/Geometry.ts) | Computes quad geometry and bounds | TypeScript utility |
