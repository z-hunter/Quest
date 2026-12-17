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
| [src/systems/ThreeDParallaxSystem.ts](../../../../../../src/systems/ThreeDParallaxSystem.ts) | [src/utils/Parallax.ts](../../../../../../src/utils/Parallax.ts) | Maps 3D surface parallax positions | TypeScript utility |
| [src/systems/ThreeDParallaxSystem.ts](../../../../../../src/systems/ThreeDParallaxSystem.ts) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Updates 3D parallax on quads | TypeScript |
| [src/systems/ThreeDParallaxSystem.ts](../../../../../../src/systems/ThreeDParallaxSystem.ts) | [Visual3DComponents](visual3dcomponents.md "visual3dcomponents") | Updates ThreeDParallax component | TypeScript |
| [src/systems/ThreeDParallaxSystem.ts](../../../../../../src/systems/ThreeDParallaxSystem.ts) | [src/utils/Geometry.ts](../../../../../../src/utils/Geometry.ts) | Computes surface geometry | TypeScript utility |
