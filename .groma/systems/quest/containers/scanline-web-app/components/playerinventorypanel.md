---
type: C4 Component
title: PlayerInventoryPanel
status: stable
groma:
  id: playerinventorypanel
  parent: scanline-web-app
  code:
    - scanner: react
      file: src/components/inventory/PlayerInventoryPanel.tsx
    - scanner: typescript
      file: src/components/inventory/PlayerInventoryPanel.tsx
      symbol: PlayerInventoryPanel
description: Displays the player inventory and handles item selection.
---

App mounts the panel beside the game viewport. It renders enabled items, records the resolved titles displayed to the player and opens item previews on ordinary clicks. When completion is enabled, Ctrl+Click inserts the item title through Game and skips the preview.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/inventory/PlayerInventoryPanel.tsx](../../../../../../src/components/inventory/PlayerInventoryPanel.tsx) | [src/components/inventory/InventoryEntityCanvas.tsx](../../../../../../src/components/inventory/InventoryEntityCanvas.tsx) | Renders item thumbnails | React and Canvas 2D |
| [src/components/inventory/PlayerInventoryPanel.tsx](../../../../../../src/components/inventory/PlayerInventoryPanel.tsx) | [src/core/Game.ts](../../../../../../src/core/Game.ts) | Inserts inventory titles | Game API |
| [src/components/inventory/PlayerInventoryPanel.tsx](../../../../../../src/components/inventory/PlayerInventoryPanel.tsx) | [src/mechanics/CommandKnowledge.ts](../../../../../../src/mechanics/CommandKnowledge.ts) | Records displayed item titles | Command knowledge API |
