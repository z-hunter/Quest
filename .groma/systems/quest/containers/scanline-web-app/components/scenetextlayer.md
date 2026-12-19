---
type: C4 Component
title: SceneTextLayer
status: stable
groma:
  id: scenetextlayer
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/scene/SceneTextLayer.ts
  color: blue
description: Projects scene hierarchy and spatial access into semantic world context.
---

Projects the scene hierarchy, visibility, access, and subscene state into a semantic view shared by player parsing, NPC perception, and actor-aware game actions. It exposes authored spatial relationships to language-facing systems without owning scene geometry or command execution.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/scene/SceneTextLayer.ts](../../../../../../src/scene/SceneTextLayer.ts) | [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | Identifies walkable objects | TypeScript module |
| [src/scene/SceneTextLayer.ts](../../../../../../src/scene/SceneTextLayer.ts) | [src/entities/TriggerComponents.ts](../../../../../../src/entities/TriggerComponents.ts) | Interprets switch blocking | Scene semantics |
