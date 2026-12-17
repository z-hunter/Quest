---
id: TASK-11
title: Share polygon geometry calculations across systems
status: To Do
assignee: []
created_date: '2026-12-17T22:33:07Z'
labels: []
dependencies: []
references:
  - src/utils/Geometry.ts
  - src/systems/ComponentSystem.ts
  - src/systems/ActorNavigationService.ts
documentation:
  - src/utils/Geometry.ts
  - src/systems/ComponentSystem.ts
  - src/systems/ActorNavigationService.ts
priority: medium
type: enhancement
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
ComponentSystem and ActorNavigationService contain repeated polygon distance and nearest-point calculations, while Geometry already provides related shared primitives. Keeping multiple copies risks their edge-case behavior diverging in interaction-distance and navigation checks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 ComponentSystem and ActorNavigationService use one shared implementation for overlapping point-to-segment distance, point-to-polygon distance, and nearest-point-on-polygon calculations.
- [ ] #2 Focused tests cover ordinary polygons, empty polygons, and degenerate edges without changing existing gameplay behavior.
- [ ] #3 Relevant geometry, interaction, and navigation tests pass.
<!-- AC:END -->
