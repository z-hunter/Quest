---
id: TASK-18
title: 'Mirror component: live 2.5D scene reflections'
status: In Progress
assignee:
  - '@codex'
created_date: '2026-12-19T02:13:07Z'
updated_date: '2026-12-19T02:30:37Z'
labels: []
dependencies: []
references:
  - docs/specifications/Quest_Mirror_TZ_Codex.md
type: feature
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scene authors need configurable live reflections on Quad and Static surfaces. The attached specification is preserved in the repository and is the detailed contract, including geometry, visuals, exclusions, stages and tests. Its baseline is 56626281520aa465d25685ec74f9c15429f1bbf9; current development has moved on, so verify all assumptions against the checkout before implementation. This task tracks the complete feature, not just a rendering prototype.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Quad and Static hosts show live same-scene reflections with authored manual or linked viewport, vertex correspondence, height registration and editor controls as specified.
- [ ] #2 Actor direction and animation phase, Static and ordinary Quad visuals, source filtering, visibility, clipping, sorting and carrier effects satisfy the specification without mutating simulation state.
- [ ] #3 Invalid geometry and references fall back safely; caching, culling, update modes, diagnostics and resource lifecycle meet the specification, with no recursion or Box3D support.
- [ ] #4 The specified fixture, automated and regression tests pass or pre-existing failures are identified; documentation and measured performance report describe real limitations.
<!-- AC:END -->
