---
type: C4 Component
title: FileBrowser
status: stable
groma:
  id: filebrowser
  parent: scanline-web-app
  code:
    - scanner: react
      file: src/components/FileBrowser.tsx
    - scanner: typescript
      file: src/components/FileBrowser.tsx
      symbol: FileBrowser
description: Provides project-file browsing and selection to UI workflows.
---

## Derived relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/FileBrowser.tsx](../../../../../../src/components/FileBrowser.tsx) | [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | Invokes supplied callbacks: onCancel, onConfirm | react |
| [src/components/FileBrowser.tsx](../../../../../../src/components/FileBrowser.tsx) | [src/vetool.tsx](../../../../../../src/vetool.tsx) | Invokes supplied callbacks: onCancel, onConfirm | react |
