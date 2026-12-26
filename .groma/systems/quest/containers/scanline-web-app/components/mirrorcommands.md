---
type: C4 Component
title: Mirror geometry and draw planning
status: stable
groma:
  id: mirrorcommands
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/graphics/MirrorCommands.ts
    - scanner: typescript
      file: src/graphics/MirrorFrame.ts
    - scanner: typescript
      file: src/graphics/MirrorProjection.ts
    - scanner: typescript
      file: src/graphics/MirrorPlaneSide.ts
    - scanner: typescript
      file: src/utils/MirrorMath.ts
    - scanner: typescript
      file: src/graphics/MirrorCandidates.ts
  technology: TypeScript
description: Builds sorted reflection commands from resolved scene geometry without advancing scene state.
---

Reconstructs points from visual parallax, tests candidates against the viewport and optical plane, and projects reflected geometry into the carrier aperture. Supports plane-normal and authored approach-axis reflection. Actor edge handling keeps the feet anchor and sprite shape valid near the plane.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/graphics/MirrorCommands.ts](../../../../../../src/graphics/MirrorCommands.ts) | [src/graphics/MirrorViewport.ts](../../../../../../src/graphics/MirrorViewport.ts) | Resolves viewport and optical plane | TypeScript |
