---
id: TASK-18.10
title: Keep Mirror reflection scale anchored to Actor and Static feet
status: Done
assignee:
  - '@codex'
created_date: '2027-01-01T19:26:13Z'
updated_date: '2027-01-01T19:37:47Z'
labels: []
dependencies: []
references:
  - src/graphics/MirrorCommands.ts
  - src/graphics/MirrorProjection.ts
  - src/components/editor/properties/SectionComponents.tsx
  - tests/graphics/mirror-commands.test.ts
  - tests/editor/mirror-properties.test.ts
documentation:
  - docs/specifications/Quest_Mirror_TZ_Codex.md
modified_files:
  - src/graphics/MirrorCommands.ts
  - src/systems/ComponentSystem.ts
  - src/components/editor/properties/SectionComponents.tsx
  - docs/specifications/Quest_Mirror_TZ_Codex.md
  - tech-spec.md
  - tests/graphics/mirror-commands.test.ts
  - tests/editor/mirror-properties.test.ts
parent_task_id: TASK-18
priority: high
type: bug
ordinal: 41000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Changing the Mirror reflection scale currently changes reflected world positions as well as sprite size. Actors can appear to slide away from their support or leave the reflected view while moving. The scale should adjust reflected Actor and Static size without amplifying their feet trajectories; reflected Quad geometry must retain its scene projection.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Changing reflectionScale changes reflected Actor and Static billboard size while keeping each sprite's projected feet fixed at the scale-1 position.
- [x] #2 Changing reflectionScale does not scale reflected Quad geometry, clipping geometry, or the Mirror aperture.
- [x] #3 Registration offsets continue to apply consistently and reflectionScale defaults to 1 for existing saved scenes.
- [x] #4 The editor label and help text describe the Actor/Static size behavior, and the mirror specification documents the updated contract.
- [x] #5 Automated tests cover multiple scale values, Actor and Static sources, both sprite-proportion modes, and unchanged Quad geometry.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Preserve the serialized reflectionScale field/default and locate actor/static final screen geometry in MirrorCommands.
2. Apply reflectionScale only to Actor/Static billboard corners around the final projected feet point, after optional sprite-aspect correction; leave Quads, clipping, aperture and support geometry at their unscaled projection. Apply registrationOffset after the size transform.
3. Update the editor label/help and Mirror specification to describe Actor/Static reflected-size scaling.
4. Extend focused command tests for both proportion modes, Actor and Static, multiple scale factors, unchanged feet/Quads/clipping, registration offsets and existing defaults.
5. Run focused mirror/editor tests, typecheck and lint; inspect the diff for interactions with current uncommitted mirror geometry changes.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementation: reflectionScale now transforms only reflected Actor/Static billboard corners around the final projected lower-edge midpoint, after optional sprite aspect correction. This keeps the visible feet screen position and its movement independent of size; registrationOffset is applied afterward. Quad corners, clipping geometry, and aperture are not scale-transformed.

UI and docs: renamed the editor field to Reflected Sprite Scale and updated help text, Mirror specification, and tech-spec. The serialized reflectionScale property/default/range remain unchanged.

Validation: npx vitest run tests/graphics/mirror-commands.test.ts tests/editor/mirror-properties.test.ts — 2 files, 13 tests passed. npm run typecheck passed. npm run lint completed with 0 errors; after applying formatting fixes, scoped ESLint on all changed TS/TSX files passed clean. git diff --check passed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Changed reflectionScale from whole-image optical zoom to Actor/Static billboard size scaling around the visible feet anchor. Their movement no longer gets multiplied by the size factor; Quad, clipping, and aperture geometry stay unchanged, with registration offsets retained. Updated editor help and Mirror docs. Focused tests (13), typecheck, scoped lint, and diff checks pass.
<!-- SECTION:FINAL_SUMMARY:END -->
