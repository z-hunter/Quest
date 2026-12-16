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
