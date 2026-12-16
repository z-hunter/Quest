---
type: C4 Component
title: Vetool sprite authoring utility
status: stable
groma:
  id: vetool
  parent: quest-vetool
  code:
    - scanner: react
      file: src/vetool.tsx
    - scanner: typescript
      file: src/vetool.tsx
      symbol: VetoolApp
  technology: React, TypeScript, Vite, HTML Canvas
description: Lets authors mark animation regions on video and export sprite-sheet data.
---

A second Vite entry point (vetool.html) mounts VetoolApp from src/vetool.tsx. Authors scrub video, define sprite regions and frame timing, then export sprite-sheet data. It shares the main app's file browser and platform file adapter.
