---
type: C4 Component
title: StaticLayerCache
description: Retained static bitmap layer cache
status: stable
groma:
  id: staticlayercache
  parent: scanline-web-app
  technology: SceneRenderer cache
  icon: plugin
---

Retained static bitmap layer cache inside SceneRenderer. Caches whole static scene layers (including static Quad/Box3D faces and Entities) across frames, using StaticImageCache tokens to ensure animated images are excluded. Exists separately from QuadTextureCache (which optimizes intra-frame BSP fragment reuse) and Box3DFragmentCache (which caches BSP geometry).

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [StaticLayerCache](staticlayercache.md "staticlayercache") | [src/graphics/staticImageCache.ts](../../../../../../src/graphics/staticImageCache.ts) | Checks static image tokens | Token validation |
