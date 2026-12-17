---
type: C4 Component
title: VisualModSystem
status: stable
groma:
  id: visualmodsystem
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/VisualModSystem.ts
      symbol: resolveVisualMods
  technology: TypeScript
description: Resolves dynamic visual modifiers for entities
---

Evaluates VisualMod components on scene root, Entities, Quads, Triggerboxes, and WalkBoxes, and resolves per-entity visual modifiers for SceneRenderer.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/VisualModSystem.ts](../../../../../../src/systems/VisualModSystem.ts) | [src/entities/Entity.ts](../../../../../../src/entities/Entity.ts) | Applies visual modifiers | TypeScript |
| [src/systems/VisualModSystem.ts](../../../../../../src/systems/VisualModSystem.ts) | [Visual3DComponents](visual3dcomponents.md "visual3dcomponents") | Evaluates VisualMod component | TypeScript |
