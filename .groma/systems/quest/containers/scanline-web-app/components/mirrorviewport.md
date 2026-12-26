---
type: C4 Component
title: Mirror viewport and optical plane
status: stable
groma:
  id: mirrorviewport
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/graphics/MirrorViewport.ts
      symbol: resolveMirrorViewport
    - scanner: typescript
      file: src/graphics/MirrorViewportGeometry.ts
  technology: TypeScript
description: Resolves the source region and optical plane for an authored mirror.
---

Resolves linked Quads or static entities and manual corners with vertex or grid bindings. The viewport restricts candidate selection. The optical plane comes from the carrier, a viewport edge or a linked Quad. The carrier supplies the visible aperture independently.
