---
id: TASK-17
title: Add Entity fill toggle and unify pointer hit behavior
status: Done
assignee:
  - Codex
created_date: '2026-12-18T03:02:45Z'
updated_date: '2026-12-18T03:39:46Z'
labels: []
dependencies: []
references:
  - src/entities/Entity.ts
  - src/entities/EntityPrefabs.ts
  - src/entities/QuadObject.ts
  - src/graphics/SceneRenderer.ts
  - src/components/editor/properties/EntityProperties.tsx
  - src/components/editor/properties/QuadProperties.tsx
  - src/components/editor/properties/propertiesConstants.ts
  - src/components/inventory/InventoryEntityCanvas.tsx
  - src/scene/SceneInteraction.ts
  - GDD.md
documentation:
  - tech-spec.md
  - GDD.md
modified_files:
  - src/entities/Entity.ts
  - src/entities/EntityPrefabs.ts
  - src/entities/QuadObject.ts
  - src/components/editor/properties/EntityProperties.tsx
  - tech-spec.md
  - GDD.md
  - src/components/inventory/InventoryEntityCanvas.tsx
  - src/components/editor/properties/propertiesConstants.ts
priority: medium
type: enhancement
ordinal: 500
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Entity objects currently have no independent way to disable their fallback color fill, and click handling treats empty and fully transparent objects differently across Entity and Quad. This makes invisible objects harder to author consistently and obscures the intended pointer behavior.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Entity properties include a Fill Color toggle, enabled by default for new and existing scene data; disabling it hides the fallback color fill when no sprite is assigned.
- [x] #2 Entity and Quad objects with no fill, texture, or grid remain valid mouse hit targets in the editor and game when their effective opacity is above zero.
- [x] #3 Entity and Quad objects with effective opacity zero do not receive pointer hits, including while runtime opacity overrides authored opacity.
- [x] #4 Textured Entity and Quad hit tests continue to pass through texture pixels whose alpha is below the existing threshold.
- [x] #5 The Opacity hover help states that 0 disables rendering and mouse handling in the editor and game, while 1 is fully opaque.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add `filled` (default true) to the Entity model, data contract, serialization, and default prefab; gate Entity's fallback color rendering in both the scene renderer and inventory canvas so sprites still render normally.
2. Add the Entity Fill Color checkbox and show the color picker only when enabled; retain legacy scene behavior when `filled` is absent.
3. Unify `Entity.hitTest` and `QuadObject.hitTest`: reject effective opacity <= 0 before geometry/texture checks; otherwise allow empty geometry to hit, while preserving texture alpha sampling and leaving `containsPoint` geometry semantics unchanged.
4. Correct the system Opacity hover help: 0 disables rendering and mouse handling; 1 is fully opaque.
5. Update tech-spec/GDD visual-property documentation, then review the diff and run whitespace validation. Do not edit scene fixtures or user scene data.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementation applied to Entity fill serialization/rendering, editor controls, inventory fallback rendering, and Entity/Quad pointer hit-tests; GDD.md and tech-spec.md updated. `git diff --check` passed.

No behavior tests or post-edit typecheck were run in this turn. The startup codex-doctor run before implementation reported typecheck passed and 2 test failures out of 1,158; failing test names were not retained in the returned summary. Acceptance criteria remain unchecked pending behavior-level verification.

Corrected the VISUAL → Opacity hover help to define 0 as invisible and ignored by mouse handlers in editor/game, and 1 as fully opaque. `git diff --check` passed after this text update.

User confirmed the implemented behavior works and declared TASK-17 successfully closed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added Entity Fill Color control with legacy scenes defaulting to enabled; aligned Entity and Quad hit-testing so effective opacity 0 always disables mouse hits while positive-opacity empty objects remain hittable; preserved texture-alpha pass-through; corrected the Opacity hover help. Updated GDD.md and tech-spec.md. User confirmed the behavior works.
<!-- SECTION:FINAL_SUMMARY:END -->
