---
id: TASK-22.4
title: Wet Surface D - Inspector and custom maps
status: Done
assignee:
  - '@codex'
created_date: '2026-12-30T18:17:39Z'
updated_date: '2026-12-30T18:56:35Z'
labels:
  - mirror rendering
dependencies:
  - TASK-22.3
references:
  - src/components/editor/properties/SectionComponents.tsx
documentation:
  - backlog/docs/doc-1 - Mirror-Wet-Surface.md
modified_files:
  - src/components/editor/properties/SectionComponents.tsx
  - tests/editor/mirror-properties.test.ts
parent_task_id: TASK-22
type: task
ordinal: 35000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Художник должен получить пресет одним кликом и иметь возможность нарисовать влажные участки и неровности конкретной улицы. См. раздел 2 doc-1.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Inspector включает пресет, раздельно управляет эффектами и обновляет предпросмотр.
- [x] #2 Каждая карта поддерживает встроенный вариант, None и ресурс проекта с независимым масштабом UV.
- [x] #3 Недоступный ресурс даёт предупреждение и встроенную замену без потери ссылки. Перезагрузка проверена.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use existing Mirror form and resource controls. Verify independent map options, persisted numeric settings and preview warnings.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Opt-in Wet Surface, preset, separate maps and scales, async fallback warnings. Inspector interaction, loader, map failure and persistence tests passed.
<!-- SECTION:FINAL_SUMMARY:END -->
