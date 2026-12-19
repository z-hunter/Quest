---
type: C4 Component
title: ParserWorldModelBuilder
status: stable
groma:
  id: parserworldmodelbuilder
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/ParserWorldModelBuilder.ts
      symbol: ParserWorldModelBuilder
  color: blue
description: Projects scene and actor-scoped runtime facts into parser context and target scope.
---

Builds the player-facing semantic context consumed by the parser cascades. It uses the scene text projection and actor world queries to apply visibility and interaction scope; it does not own the spatial hierarchy.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/ParserWorldModelBuilder.ts](../../../../../../src/mechanics/ParserWorldModelBuilder.ts) | [src/scene/SceneTextLayer.ts](../../../../../../src/scene/SceneTextLayer.ts) | Builds semantic scene context | Scene text projection |
| [src/mechanics/ParserWorldModelBuilder.ts](../../../../../../src/mechanics/ParserWorldModelBuilder.ts) | [src/systems/ActorWorldQuery.ts](../../../../../../src/systems/ActorWorldQuery.ts) | Applies player visibility scope | World query API |
| [src/mechanics/ParserWorldModelBuilder.ts](../../../../../../src/mechanics/ParserWorldModelBuilder.ts) | [src/core/TextAssetManager.ts](../../../../../../src/core/TextAssetManager.ts) | Resolves authored parser context | Text asset fields |
| [src/mechanics/ParserWorldModelBuilder.ts](../../../../../../src/mechanics/ParserWorldModelBuilder.ts) | [src/mechanics/compactRecord.ts](../../../../../../src/mechanics/compactRecord.ts) | Compacts parser world snapshot | TypeScript |
| [src/mechanics/ParserWorldModelBuilder.ts](../../../../../../src/mechanics/ParserWorldModelBuilder.ts) | [src/mechanics/worldModelTarget.ts](../../../../../../src/mechanics/worldModelTarget.ts) | Resolves exit targets | TypeScript |
