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
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/inventory/PlayerInventoryPanel.tsx](../../../../../../src/components/inventory/PlayerInventoryPanel.tsx) | [src/components/inventory/InventoryEntityCanvas.tsx](../../../../../../src/components/inventory/InventoryEntityCanvas.tsx) | Renders item thumbnails | React and Canvas 2D |
