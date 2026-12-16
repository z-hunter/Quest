---
type: C4 Component
title: Actor-aware game semantics
status: stable
groma:
  id: gamesemanticapi
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/GameSemanticAPI.ts
description: Implements actor-aware semantic game operations used by player commands and NPC actions.
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/GameSemanticAPI.ts](../../../../../../src/systems/GameSemanticAPI.ts) | [src/scene/SceneTextLayer.ts](../../../../../../src/scene/SceneTextLayer.ts) | Resolves actor-aware spatial actions | Scene text projection |
