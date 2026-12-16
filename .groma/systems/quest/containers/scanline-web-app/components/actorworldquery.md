---
type: C4 Component
title: ActorWorldQuery
status: stable
groma:
  id: actorworldquery
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/ActorWorldQuery.ts
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/ActorWorldQuery.ts](../../../../../../src/systems/ActorWorldQuery.ts) | [src/scene/SceneTextLayer.ts](../../../../../../src/scene/SceneTextLayer.ts) | Checks spatial visibility and access | Scene text projection |
