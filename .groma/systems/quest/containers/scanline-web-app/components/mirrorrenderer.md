---
type: C4 Component
title: Mirror compositing
status: stable
groma:
  id: mirrorrenderer
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/graphics/MirrorRenderer.ts
    - scanner: typescript
      file: src/graphics/MirrorSourceRenderer.ts
      symbol: MirrorSourceRenderer
    - scanner: typescript
      file: src/graphics/MirrorCrop.ts
    - scanner: typescript
      file: src/graphics/ProjectedSprite.ts
  technology: TypeScript, Canvas 2D
description: Draws live mirror reflections at the carrier position in the scene painter order.
---

Reuses bounded aperture canvases, schedules updates and composites the base, reflected sources and overlay with Canvas 2D effects. Reflected sprite frames are cropped and cached to avoid repeated clipped atlas draws. Dynamic Canvas sources continue to refresh.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/graphics/MirrorRenderer.ts](../../../../../../src/graphics/MirrorRenderer.ts) | [src/graphics/MirrorCommands.ts](../../../../../../src/graphics/MirrorCommands.ts) | Builds reflected draw commands | TypeScript |
| [src/graphics/MirrorRenderer.ts](../../../../../../src/graphics/MirrorRenderer.ts) | [src/graphics/MirrorActorVisuals.ts](../../../../../../src/graphics/MirrorActorVisuals.ts) | Samples reflected actor artwork | TypeScript |
| [src/graphics/MirrorSourceRenderer.ts](../../../../../../src/graphics/MirrorSourceRenderer.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Draws projected Quad sources | Canvas 2D |
| [src/graphics/MirrorRenderer.ts](../../../../../../src/graphics/MirrorRenderer.ts) | [src/graphics/CanvasVisuals.ts](../../../../../../src/graphics/CanvasVisuals.ts) | Builds mirror composite filters | Canvas 2D |
