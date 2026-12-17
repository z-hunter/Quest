---
type: C4 Component
title: InventoryEntityCanvas
status: stable
groma:
  id: inventoryentitycanvas
  parent: scanline-web-app
  code:
    - scanner: react
      file: src/components/inventory/InventoryEntityCanvas.tsx
    - scanner: typescript
      file: src/components/inventory/InventoryEntityCanvas.tsx
      symbol: InventoryEntityCanvas
  technology: React and Canvas 2D
description: Draws animated entity previews for inventory interfaces.
---

Receives an Entity and display size, then repaints a transparent square Canvas 2D at the device pixel ratio. It fits the current animation frame or image into the available area while preserving aspect ratio and applying runtime opacity; if the sprite is not ready, it falls back to the full image or a color block. This is a visual projection only: it reads Entity state and writes canvas pixels without changing the entity or inventory ownership. PlayerInventoryPanel uses it for 60-pixel item slots, and UIOverlay uses it for the 320-pixel selected-item preview.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/inventory/InventoryEntityCanvas.tsx](../../../../../../src/components/inventory/InventoryEntityCanvas.tsx) | [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | Reads entity visual data | Sprite and animator API |
