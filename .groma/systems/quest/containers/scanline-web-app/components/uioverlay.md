---
type: C4 Component
title: UIOverlay
status: stable
groma:
  id: uioverlay
  parent: scanline-web-app
  code:
    - scanner: react
      file: src/components/UIOverlay.tsx
    - scanner: typescript
      file: src/components/UIOverlay.tsx
      symbol: UIOverlay
description: Bridges Game input and state to React overlays.
---

App mounts UIOverlay over GameCanvas. It connects the hidden parser input to Game and manages focus across gameplay, console, editor and dialogs. Game draws the prompt and cursor. UIOverlay handles Tab, Shift+Tab, Escape and mouse selection, animates the ordered suggestions and aligns the active row with the CRT-adjusted prompt. It hides the panel when the left margin is too narrow. It also hosts ConsoleOverlay, FileBrowser, choice dialogs, notifications and the inventory preview. App mounts PlayerInventoryPanel separately.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/core/Game.ts](../../../../../../src/core/Game.ts) | Bridges callbacks and input | Game API |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/components/FileBrowser.tsx](../../../../../../src/components/FileBrowser.tsx) | Hosts file selection | React |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/components/ConsoleOverlay.tsx](../../../../../../src/components/ConsoleOverlay.tsx) | Mounts console interface | React |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/components/inventory/InventoryEntityCanvas.tsx](../../../../../../src/components/inventory/InventoryEntityCanvas.tsx) | Renders inventory preview | React canvas |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/store/editorStore.ts](../../../../../../src/store/editorStore.ts) | Reads editor mode | React state store |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/core/Input.ts](../../../../../../src/core/Input.ts) | Aligns suggestions with prompt | CRT projection |
