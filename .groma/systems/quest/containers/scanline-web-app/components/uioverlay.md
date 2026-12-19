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

App mounts UIOverlay over GameCanvas. It binds Game callbacks for notifications, file browsing, and choice dialogs; connects the hidden parser input and manages focus across gameplay, console, editor, and modal states. Game.renderUI paints the visible low-resolution prompt and cursor; UIOverlay provides the DOM input and caret state. It mounts ConsoleOverlay, FileBrowser, choice and toast UI, and the inventory-item preview; InventoryEntityCanvas renders the preview image. UIOverlay subscribes to console and inventory UI changes. PlayerInventoryPanel is mounted separately by App.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/core/Game.ts](../../../../../../src/core/Game.ts) | Bridges callbacks and input | Game API |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/components/FileBrowser.tsx](../../../../../../src/components/FileBrowser.tsx) | Hosts file selection | React |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/components/ConsoleOverlay.tsx](../../../../../../src/components/ConsoleOverlay.tsx) | Mounts console interface | React |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/components/inventory/InventoryEntityCanvas.tsx](../../../../../../src/components/inventory/InventoryEntityCanvas.tsx) | Renders inventory preview | React canvas |
| [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | [src/store/editorStore.ts](../../../../../../src/store/editorStore.ts) | Reads editor mode | React state store |
