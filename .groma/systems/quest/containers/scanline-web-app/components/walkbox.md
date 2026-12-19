---
type: C4 Component
title: Walkbox
status: stable
groma:
  id: walkbox
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/entities/Walkbox.ts
      symbol: Walkbox
  technology: TypeScript
description: Walkable floor area polygon
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/entities/Walkbox.ts](../../../../../../src/entities/Walkbox.ts) | [src/entities/PolygonObject.ts](../../../../../../src/entities/PolygonObject.ts) | Extends polygon object | TypeScript class |
