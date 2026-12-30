---
id: TASK-22.3
title: Wet Surface C - Mirror composition and surface UV
status: Done
assignee:
  - '@codex'
created_date: '2026-12-30T18:17:26Z'
updated_date: '2026-12-30T18:56:35Z'
labels:
  - mirror rendering
dependencies:
  - TASK-22.2
references:
  - src/graphics/MirrorRenderer.ts
documentation:
  - backlog/docs/doc-1 - Mirror-Wet-Surface.md
modified_files:
  - src/graphics/MirrorRenderer.ts
  - src/graphics/SceneRenderer.ts
  - src/graphics/QuadTextureRaster.ts
  - tests/graphics/mirror-renderer.test.ts
parent_task_id: TASK-22
type: task
ordinal: 34000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Сейчас Mirror собирает поверхность и отражение вместе. Фактура пола должна оставаться резкой и неподвижной. См. разделы 3–4 doc-1.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 При движении камеры и обрезке Quad карты привязаны к материалу, base и overlay не искажены.
- [x] #2 Кеш и фрагменты не повторяют фильтрацию, выключение исключает расходы фильтра.
- [x] #3 Проверены режимы смешивания, fallback и применимость общего пути к Static и Box3D.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Isolate reflection, map material UV, reuse processed target on cache hits, verify compositing and error paths.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Isolated clipped reflection capture with material UV, viewport guard, async map diagnostics and cache invalidation. 17 renderer tests and split Box3D fragment regression pass. Source blend modes operate within the isolated layer, host blend is preserved.
<!-- SECTION:FINAL_SUMMARY:END -->
