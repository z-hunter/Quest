---
type: C4 Component
title: WorldModelTarget
status: stable
groma:
  id: worldmodeltarget
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/worldModelTarget.ts
      symbol: resolveWorldModelTarget
  technology: TypeScript
description: Resolves targets for NPC and parser world models
---

Shared lookup used by NpcWorldModelBuilder and ParserWorldModelBuilder to resolve an exit or portal target from the loaded scene, falling back to the scene registry's source data. It derives target coordinates from direct x/y values, polygon vertices, or InventoryManager's scene-object reference point. Each builder keeps responsibility for projecting the resolved target into its own NPC or parser context.
