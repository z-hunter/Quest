---
type: C4 Component
title: SceneInteraction
status: stable
groma:
  id: sceneinteraction
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/scene/SceneInteraction.ts
description: Routes scene picking, hover feedback, and click actions.
---

Scene supplies hover and click events to this runtime interaction layer. It maps pointer coordinates through design resolution, camera zoom and pan, and parallax, then ranks visible entities, triggerboxes, walkboxes, and Box3D faces by interaction layer and depth; managed Box3D faces use the shared raycast. Active subscenes limit the hit candidates, ignore technical Surface-only storage objects, and close when a click falls outside; hover returns eye, hand, or back affordances. Clicks resolve Subtrigger targets and apply SceneTextLayer inspection and hidden-state rules before showing authored look text or titles. For look overrides, SceneInteraction checks authored commands through ActorCommandExecutor and delegates actor-aware inspection to GameSemanticAPI; component activation goes through ComponentSystem. Subscene, portal, and exit clicks can request an approach from ActorNavigationService, while clicks on walkable ground or empty space move the player to the clicked visual point.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/entities/Box3DObject.ts](../../../../../../src/entities/Box3DObject.ts) | Picks projected 3D surfaces | Box3D raycast |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/core/Resolution.ts](../../../../../../src/core/Resolution.ts) | Reads design resolution for picking | TypeScript module |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | Dispatches object activation | TypeScript module |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/systems/ActorNavigationService.ts](../../../../../../src/systems/ActorNavigationService.ts) | Plans click approaches | TypeScript module |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/entities/Triggerbox.ts](../../../../../../src/entities/Triggerbox.ts) | Hit-tests triggerboxes | TypeScript module |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/scene/SceneTextLayer.ts](../../../../../../src/scene/SceneTextLayer.ts) | Checks inspection access | Scene access helpers |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/systems/GameSemanticAPI.ts](../../../../../../src/systems/GameSemanticAPI.ts) | Performs actor-aware look | Game facade |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/mechanics/ActorCommandExecutor.ts](../../../../../../src/mechanics/ActorCommandExecutor.ts) | Checks authored look overrides | Command API |
| [src/scene/SceneInteraction.ts](../../../../../../src/scene/SceneInteraction.ts) | [src/entities/Actor.ts](../../../../../../src/entities/Actor.ts) | Moves player to click points | Actor movement API |
