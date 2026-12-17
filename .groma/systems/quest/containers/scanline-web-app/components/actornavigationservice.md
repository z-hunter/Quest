---
type: C4 Component
title: ActorNavigationService
status: stable
groma:
  id: actornavigationservice
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/ActorNavigationService.ts
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/ActorNavigationService.ts](../../../../../../src/systems/ActorNavigationService.ts) | [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | Plans A* paths for actors | TypeScript |
| [src/systems/ActorNavigationService.ts](../../../../../../src/systems/ActorNavigationService.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Computes surface waypoints on quads | TypeScript |
| [src/systems/ActorNavigationService.ts](../../../../../../src/systems/ActorNavigationService.ts) | [src/scene/SceneTextLayer.ts](../../../../../../src/scene/SceneTextLayer.ts) | Resolves navigation targets | TypeScript |
| [src/systems/ActorNavigationService.ts](../../../../../../src/systems/ActorNavigationService.ts) | [src/utils/Geometry.ts](../../../../../../src/utils/Geometry.ts) | Computes pathfinding geometry | TypeScript utility |
