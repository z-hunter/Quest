---
type: C4 Component
title: TriggerComponents
status: stable
groma:
  id: triggercomponents
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/entities/TriggerComponents.ts
description: Defines and normalizes Triggerbox component data.
---

Defines the data contracts used for Triggerbox components, including scene transitions and portals, subscenes, subtriggers, switches, blockers, and state. Its normalizers discard entries without a usable object and type, canonicalize recognized fields, delegate State payloads to ComponentSystem, and pass unknown typed payloads through the fallback cast. Triggerbox normalizes components after loading and before JSON serialization. SceneManager reads Entry marker data for placement, and SceneTextLayer interprets Switch and Blocker data in spatial access rules.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/entities/TriggerComponents.ts](../../../../../../src/entities/TriggerComponents.ts) | [src/systems/ComponentSystem.ts](../../../../../../src/systems/ComponentSystem.ts) | Normalizes State payloads | State component API |
