---
type: C4 Component
title: Resolution
status: stable
groma:
  id: resolution
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/core/Resolution.ts
  technology: TypeScript
description: Manages game design resolution
---

Stores and updates the active game design resolution (default 420x300) used by Game, Input, GameCanvas, SceneInteraction, Box3DObject, and Parallax.
