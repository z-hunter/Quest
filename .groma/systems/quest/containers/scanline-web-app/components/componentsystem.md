---
type: C4 Component
title: ComponentSystem
status: stable
groma:
  id: componentsystem
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/ComponentSystem.ts
description: Owns typed scene component behavior and shared component operations.
---

Provides runtime operations for entity components such as state, switches, subscenes, inventory containers, NPC data, and exits. StateEventSystem uses its state accessors to validate and apply typed state changes.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | [src/systems/PortalSound.ts](../../../../../../src/systems/PortalSound.ts) | Plays portal transition sounds | Portal sound helper |
| [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | Attaches and updates components | TypeScript |
| [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | [src/entities/Triggerbox.ts](../../../../../../src/entities/Triggerbox.ts) | Evaluates trigger components | TypeScript |
| [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | [TransitionTriggerComponents](transitiontriggercomponents.md "transitiontriggercomponents") | Manages transition/trigger components | TypeScript |
| [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | [SpatialContainerComponents](spatialcontainercomponents.md "spatialcontainercomponents") | Manages spatial/container components | TypeScript |
| [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | [Visual3DComponents](visual3dcomponents.md "visual3dcomponents") | Manages depth scaling component | TypeScript |
| [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | [ActorStateComponents](actorstatecomponents.md "actorstatecomponents") | Manages Npc and State components | TypeScript |
| [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | [src/mechanics/npcState.ts](../../../../../../src/mechanics/npcState.ts) | Initializes NPC state | TypeScript |
