---
id: TASK-22.1
title: Wet Surface A - Scene contract and defaults
status: Done
assignee:
  - '@codex'
created_date: '2026-12-30T18:17:18Z'
updated_date: '2026-12-30T18:33:15Z'
labels:
  - mirror rendering
dependencies: []
references:
  - src/systems/ComponentSystem.ts
documentation:
  - backlog/docs/doc-1 - Mirror-Wet-Surface.md
modified_files:
  - src/systems/ComponentSystem.ts
  - tests/scene/scene-mirror-serialization.test.ts
  - src/systems/MirrorWetSurface.ts
  - src/entities/SceneObject.ts
parent_task_id: TASK-22
type: task
ordinal: 32000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Старые сцены Mirror должны открываться без миграции. Согласовать формат параметров по разделу 2 doc-1.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Тесты покрывают отсутствие блока, выключение и полный цикл сохранения настроек и ссылок.
- [x] #2 Невалидные значения безопасно ограничены либо отклонены, значения пресета проверены.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Inspect existing Mirror normalization and serialization, add optional wetSurface with bounded defaults, verify round trips.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Optional preset and bounded normalization in SceneObject.load, including legacy, invalid and disabled resource round trips. Scene serialization tests 3/3 passed.
<!-- SECTION:FINAL_SUMMARY:END -->
