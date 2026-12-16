---
type: C4 Component
title: ThreeDParallaxSystem
status: stable
groma:
  id: threedparallaxsystem
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/ThreeDParallaxSystem.ts
description: Maps managed scene surfaces into 3D parallax behavior.
---

Updates Quad entities attached to Box3D surfaces, keeping their position and parallax synchronized with the shared scene camera.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/ThreeDParallaxSystem.ts](../../../../../../src/systems/ThreeDParallaxSystem.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Anchors entities to 3D surfaces | Box3D surface anchors |
