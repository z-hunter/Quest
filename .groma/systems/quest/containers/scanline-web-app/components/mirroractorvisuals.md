---
type: C4 Component
title: Mirror actor artwork
status: stable
groma:
  id: mirroractorvisuals
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/graphics/MirrorActorVisuals.ts
    - scanner: typescript
      file: src/graphics/MirrorActorDirection.ts
  technology: TypeScript
description: Selects and samples directional Actor artwork for reflection.
---

Chooses front, profile or back from the configured observer and Actor heading, applies the profile angle and side policy, and maps the current animation phase to the selected asset. The live Actor direction and animator are read only.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/graphics/MirrorActorVisuals.ts](../../../../../../src/graphics/MirrorActorVisuals.ts) | [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | Reads heading and animation phase | TypeScript |
