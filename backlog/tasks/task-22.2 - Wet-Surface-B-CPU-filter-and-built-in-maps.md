---
id: TASK-22.2
title: Wet Surface B - CPU filter and built-in maps
status: Done
assignee:
  - '@codex'
created_date: '2026-12-30T18:17:21Z'
updated_date: '2026-12-30T18:38:22Z'
labels:
  - mirror rendering
dependencies:
  - TASK-22.1
references:
  - src/systems/ComponentSystem.ts
documentation:
  - backlog/docs/doc-1 - Mirror-Wet-Surface.md
modified_files:
  - src/graphics/WetSurfaceFilter.ts
  - tests/graphics/wet-surface-filter.test.ts
parent_task_id: TASK-22
type: task
ordinal: 33000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Раздел 4 doc-1. Сохранить прерывистые цветные штрихи даже на прозрачном фоне.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Размытие проверено против эталона на прозрачных границах и нулевых радиусах.
- [x] #2 Карты повторяемы и бесшовны, независимое отключение стадий и маски 0 и 1 проверены.
- [x] #3 Нет циклического переноса отражения или выделений памяти на пиксель.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Build reusable premultiplied separable blur and UV displacement/mask CPU operation, compare to reference pixels.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
CPU separable premultiplied blur, UV displacement and independent periodic masks. Five focused tests including transparent edges, no wrap and seams passed.
<!-- SECTION:FINAL_SUMMARY:END -->
