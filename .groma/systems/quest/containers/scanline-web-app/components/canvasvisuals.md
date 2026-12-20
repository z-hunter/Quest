---
type: C4 Component
title: Canvas visual filters
status: stable
groma:
  id: canvasvisuals
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/graphics/CanvasVisuals.ts
      symbol: createCanvasFilter
  technology: TypeScript, Canvas 2D
description: Builds Canvas 2D filter expressions from scene visual values.
---

Uses the same filter order for Entity, Quad and mirror drawing. The caller supplies effect values and the applicable pixel scale.
