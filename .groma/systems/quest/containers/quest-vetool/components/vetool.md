---
type: C4 Component
title: Vetool UI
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

Vetool is built as a separate HTML entry in the Vite project. It lets authors inspect video frame-by-frame, define and adjust regions for animation frames, and save/export sprite-sheet data through the shared project-file interface.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/vetool.tsx](../../../../../../src/vetool.tsx) | [src/components/FileBrowser.tsx](../../../../../../src/components/FileBrowser.tsx) | Browses project files | React |
| [src/vetool.tsx](../../../../../../src/vetool.tsx) | [src/platform/fileApi.ts](../../../../../../src/platform/fileApi.ts) | Reads and writes project data | Platform adapter |
