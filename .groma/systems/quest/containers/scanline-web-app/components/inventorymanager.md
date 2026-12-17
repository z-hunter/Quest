---
type: C4 Component
title: InventoryManager
status: stable
groma:
  id: inventorymanager
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/InventoryManager.ts
  technology: TypeScript
description: Manages player/NPC inventories and containers
---

Manages player and NPC inventories, container/surface item placement, spatial rules, and cross-scene item transfers via SceneManager.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/InventoryManager.ts](../../../../../../src/systems/InventoryManager.ts) | [src/scene/SceneManager.ts](../../../../../../src/scene/SceneManager.ts) | Queries scenes for item transfers | TypeScript |
| [src/systems/InventoryManager.ts](../../../../../../src/systems/InventoryManager.ts) | [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | Manages inventory item entities | TypeScript |
| [src/systems/InventoryManager.ts](../../../../../../src/systems/InventoryManager.ts) | [src/scene/spatialTypes.ts](../../../../../../src/scene/spatialTypes.ts) | Uses spatial placement types | TypeScript types |
| [src/systems/InventoryManager.ts](../../../../../../src/systems/InventoryManager.ts) | [SpatialContainerComponents](spatialcontainercomponents.md "spatialcontainercomponents") | Manages Inventory, Surface, and Item | TypeScript |
