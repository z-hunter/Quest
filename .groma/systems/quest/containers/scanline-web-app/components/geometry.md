---
type: C4 Component
title: Geometry
status: stable
groma:
  id: geometry
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/utils/Geometry.ts
      symbol: Geometry
  technology: TypeScript utility
description: 2D geometry, polygon, and hit-testing math
---

Shared 2D geometry helpers (point-in-polygon, segment intersections, bounds, distance) used by Scene, PolygonObject, QuadObject, Box3DObject, Actor, ActorNavigationService, ThreeDParallaxSystem, and EditorTransformManager.
