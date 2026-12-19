---
type: C4 Component
title: NpcState
status: stable
groma:
  id: npcstate
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/npcState.ts
  technology: TypeScript
description: Normalizes NPC memory and objective state for runtime and editor use
---

Defines the NPC objective and objective-draft shapes, normalizes persisted or authored values, and provides helpers to materialize, find, remove, and edit objective trees. TextAssetManager converts authored objective drafts into runtime objectives; ComponentSystem normalizes NPC component data, while NpcWorldModelBuilder, ActorPlanExecutor, and NPC Puppet Master use the shared state during context building and plan execution. The editor parses and formats objective trees as indented text. Memory normalization is also provided here for NPC context-building workflows.
