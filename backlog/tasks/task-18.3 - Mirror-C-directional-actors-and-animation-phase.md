---
id: TASK-18.3
title: 'Mirror C: directional actors and animation phase'
status: In Progress
assignee:
  - '@codex'
created_date: '2026-12-19T02:13:32Z'
updated_date: '2026-12-20T18:51:30Z'
labels: []
dependencies:
  - TASK-18.2
references:
  - docs/specifications/Quest_Mirror_TZ_Codex.md
modified_files:
  - src/graphics/MirrorActorDirection.ts
  - src/systems/ComponentSystem.ts
  - src/graphics/MirrorCommands.ts
  - src/graphics/MirrorRenderer.ts
  - tests/graphics/mirror-actor-direction.test.ts
  - src/entities/Actor.ts
  - src/graphics/MirrorActorVisuals.ts
  - src/graphics/MirrorProjection.ts
  - src/graphics/MirrorSourceRenderer.ts
  - tests/graphics/mirror-actor-visuals.test.ts
  - tests/graphics/mirror-commands-extra.test.ts
  - tests/browser/mirror-probe.ts
  - tests/browser/mirror-actor-pixel.html
  - tests/browser/mirror-actor-pixel.ts
  - tests/graphics/mirror-projection.test.ts
parent_task_id: TASK-18
ordinal: 13000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Stage C: make each mirror show the Actor artwork corresponding to its reflected observer while preserving the original Actor, sprite and animation state.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 All four semantic headings and the side-to-back fixture select deterministic directions based on the reflected observer; mirror geometry and asset fallback do not double-flip asymmetric artwork.
- [ ] #2 Walking, custom, paused and finished animations preserve source phase, including different frame counts, missing assets and different native sprite sizes; multiple mirrors may show different views simultaneously.
- [ ] #3 Tests cover thresholds, fallback, phase and source-state immutability, and main-pass Actor behavior remains unchanged.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Preserve the current reflected-observer direction mapping as the default. 2. Add an opt-in Mirror actorSideMode='mirroredScreen' that swaps only side artwork selection while preserving UP/DOWN. 3. Cover default and opt-in mapping in focused direction and command tests, then run the requested validation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Added pure reflected-view direction math including side-to-back fixture; extracted Actor directional/idle fallback without changing main behavior. Directional asset loading, frame phase and reflected billboard integration are not yet implemented.

Integrated virtual-observer Actor direction into command generation and source rendering. Alternate assets load lazily from the existing AssetLoader; source animation phase determines alternate frame and native size scales billboard about the feet. Focused tests cover direction fallback, unequal frame counts, paused/finished phase, lazy loading, size and source state; real browser asymmetric-marker, failures and multiple-mirror cases still require verification.

Added optional Mirror actorSideMode ('observer' default, 'mirroredScreen' swaps left/right artwork selection only). Focused direction and command tests pass (10 tests).
<!-- SECTION:NOTES:END -->
