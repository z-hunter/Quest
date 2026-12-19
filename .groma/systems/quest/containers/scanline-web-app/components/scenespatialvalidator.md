---
type: C4 Component
title: SceneSpatialValidator
status: stable
groma:
  id: scenespatialvalidator
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/scene/SceneSpatialValidator.ts
  technology: TypeScript
description: Validates scene spatial topology
---

Validates scene spatial hierarchy, container/surface slots, and item/relation integrity on scene load, editor save/load, and console checks.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/scene/SceneSpatialValidator.ts](../../../../../../src/scene/SceneSpatialValidator.ts) | [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | Inspects Inventory and Surface components | TypeScript |
| [src/scene/SceneSpatialValidator.ts](../../../../../../src/scene/SceneSpatialValidator.ts) | [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | Checks entity spatial hierarchy | TypeScript |
