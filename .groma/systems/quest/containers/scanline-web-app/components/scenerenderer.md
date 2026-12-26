---
type: C4 Component
title: SceneRenderer
status: stable
groma:
  id: scenerenderer
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/graphics/SceneRenderer.ts
  color: violet
description: Draws the active scene and its entities to the game Canvas.
---

Canvas 2D renderer for the active Scene. Draws layers, Entities, Actors, Quads, and Box3D BSP fragments with occlusion and depth sorting. Maintains StaticLayerCache (backed by StaticImageCache tokens) for static bitmap layers while relying on QuadTextureCache and Box3DFragmentCache for projective textures and 3D geometry.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Builds projected 3D geometry | Box3D render fragments |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Renders scene quads | Canvas 2D renderer |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [src/utils/Parallax.ts](../../../../../../src/utils/Parallax.ts) | Projects visual parallax coordinates | TypeScript utility |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [src/graphics/staticImageCache.ts](../../../../../../src/graphics/staticImageCache.ts) | Caches static bitmap layers | TypeScript |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [StaticLayerCache](staticlayercache.md "staticlayercache") | Caches static bitmap layers | In-memory cache |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | Renders scene entities | Canvas 2D renderer |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [src/systems/VisualModSystem.ts](../../../../../../src/systems/VisualModSystem.ts) | Resolves per-entity visual modifiers | TypeScript |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [src/graphics/MirrorRenderer.ts](../../../../../../src/graphics/MirrorRenderer.ts) | Draws mirrors in scene order | Canvas 2D |
| [src/graphics/SceneRenderer.ts](../../../../../../src/graphics/SceneRenderer.ts) | [src/graphics/MirrorViewport.ts](../../../../../../src/graphics/MirrorViewport.ts) | Draws editor viewport guides | Canvas 2D |
