---
id: TASK-22.5
title: Wet Surface E - Art review and performance measurements
status: Done
assignee:
  - '@codex'
created_date: '2026-12-30T19:17:32Z'
updated_date: '2026-12-30T19:17:57Z'
labels:
  - mirror
  - rendering
dependencies:
  - TASK-22.4
references:
  - tests/browser/mirror-perf-probe.ts
documentation:
  - backlog/docs/doc-1 - Mirror-Wet-Surface.md
modified_files:
  - GDD.md
  - tech-spec.md
  - tests/browser/mirror-perf-probe.ts
  - tests/browser/mirror-perf-probe.html
  - docs/performance/mirror-wet-surface-off.png
  - docs/performance/mirror-wet-surface-on.png
  - docs/performance/mirror-wet-surface-camera-moved.png
  - docs/performance/baseline.md
parent_task_id: TASK-22
type: task
ordinal: 36000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Подтвердить нуарный вид и оценить полную стоимость CPU до решения о GPU. Матрица проверок в разделе 5 doc-1.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Сохранены сопоставимые кадры с неоном и разметкой, проверена стабильность при движении.
- [x] #2 Зафиксированы медиана и p95, стоимость обмена пикселями, условия и ограничения замеров, вывод о GPU.
- [x] #3 Пройдены регрессии Mirror и typecheck, актуализированы GDD.md и tech-spec.md.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Exercise real Mirror in Vite with a controlled street-light fixture, compare images and frame distributions, update documentation and run regression tests.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
48 Chromium cases and three images in docs/performance. Scale 1 stationary floor median 3.8 to 15.4 ms. Budget exceeded, compare GPU next. No Tauri measurements. 1467 tests and typecheck pass.
<!-- SECTION:FINAL_SUMMARY:END -->
