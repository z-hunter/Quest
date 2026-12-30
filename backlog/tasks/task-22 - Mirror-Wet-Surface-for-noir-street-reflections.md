---
id: TASK-22
title: Mirror Wet Surface for noir street reflections
status: Done
assignee:
  - '@codex'
created_date: '2026-12-30T19:17:14Z'
updated_date: '2026-12-30T19:17:59Z'
labels:
  - mirror
  - rendering
dependencies: []
references:
  - src/graphics/MirrorRenderer.ts
documentation:
  - backlog/docs/doc-1 - Mirror-Wet-Surface.md
type: feature
ordinal: 31000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Продолжение TASK-18. Художнику нужен мокрый асфальт с разорванными дорожками неона и видимой разметкой. Первая версия использует CPU.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Wet Surface даёт готовый эффект на Quad пола одним переключателем без внешних ресурсов.
- [x] #2 Обе карты можно заменить независимо, параметры сохраняются в сцене.
- [x] #3 Старые сцены и выключенный эффект сохраняют обычный Mirror.
- [x] #4 Визуальные сравнения и замеры подтверждают результат или документируют ограничения.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Execute DOC-1 in dependency order, review contracts, verify CPU rendering and measure visual results.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Opt-in CPU Wet Surface delivered with maps, Inspector, serialization, cache and visual probe. Documented cost and limitations in docs/performance/baseline.md. All 1467 tests and typecheck passed.
<!-- SECTION:FINAL_SUMMARY:END -->
