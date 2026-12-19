---
type: C4 Component
title: QuadTextureCache
description: Per-frame quad texture mesh cache
status: stable
groma:
  id: quadtexturecache
  parent: scanline-web-app
  technology: QuadObject cache
  icon: plugin
---

Caches UV-shifted textures (shiftedTexture) and per-frame projective texture meshes (textureMeshCache keyed by frameId and meshKey) in QuadObject. Exists separately from StaticLayerCache because it optimizes intra-frame rendering: when a Box3D face is split into multiple BSP fragments, all fragments in the same frame reuse one rasterizeQuadTexture result, even when the camera moves or static layer caching is disabled.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [QuadTextureCache](quadtexturecache.md "quadtexturecache") | [src/graphics/QuadTextureRaster.ts](../../../../../../src/graphics/QuadTextureRaster.ts) | Stores rasterized texture meshes | Canvas cache |
