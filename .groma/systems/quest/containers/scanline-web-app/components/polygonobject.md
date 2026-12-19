---
type: C4 Component
title: PolygonObject
status: stable
groma:
  id: polygonobject
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/entities/PolygonObject.ts
      symbol: PolygonObject
  technology: TypeScript
description: Base polygonal scene region
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/entities/PolygonObject.ts](../../../../../../src/entities/PolygonObject.ts) | [src/entities/SceneObject.ts](../../../../../../src/entities/SceneObject.ts) | Extends base scene object | TypeScript class |
| [src/entities/PolygonObject.ts](../../../../../../src/entities/PolygonObject.ts) | [src/utils/Geometry.ts](../../../../../../src/utils/Geometry.ts) | Tests point-in-polygon containment | TypeScript utility |
