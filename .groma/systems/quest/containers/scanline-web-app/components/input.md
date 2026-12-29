---
type: C4 Component
title: Input
status: stable
groma:
  id: input
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/core/Input.ts
      symbol: Input
  technology: TypeScript
description: Keyboard, mouse, and pointer input abstraction
---

Captures keyboard and mouse events on the game canvas and maps pointer positions to design coordinates using Resolution. It forwards Ctrl+left-click to Game. Its inverse CRT mapping gives UIOverlay the screen position of the prompt after curvature, bezel and raster scaling.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/core/Input.ts](../../../../../../src/core/Input.ts) | [src/core/Resolution.ts](../../../../../../src/core/Resolution.ts) | Reads design resolution for input | TypeScript module |
