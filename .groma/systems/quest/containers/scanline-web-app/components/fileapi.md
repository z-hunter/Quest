---
type: C4 Component
title: Platform file adapter
status: stable
groma:
  id: fileapi
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/platform/fileApi.ts
description: Routes project-file operations to Vite development endpoints or Tauri IPC based on runtime.
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/platform/fileApi.ts](../../../../../../src/platform/fileApi.ts) | [src-tauri/src/main.rs](../../../../../../src-tauri/src/main.rs) | Calls native file commands | Tauri IPC |
