---
id: TASK-20.1
title: ACC — Проверить точки интеграции
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:34:52Z'
updated_date: '2026-12-28T00:46:08Z'
labels: []
dependencies: []
references:
  - docs/specifications/ACC.md
  - src/mechanics/Parser.ts
  - src/components/ConsoleOverlay.tsx
  - src/core/Game.ts
parent_task_id: TASK-20
ordinal: 17000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§2. Актуальные пути могут отличаться от ТЗ.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Изучены все перечисленные ресурсы и найдены девять точек интеграции. Зафиксированы пути валидации, выдачи сообщений, разрешения Title и видимости.
- [x] #2 Проверены возможности редактора строки, выделения, фокуса и геометрия боковых полей.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Сверить §2 с исходниками, проверить редактор и геометрию, зафиксировать точки подключения.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Parser.parseExclusive 115–280 выбирает envelope и допускает coreRetry. makeCoreDecision расширяет custom, executeCoreDecision исключает handoff и пустые планы. Уточнения и SAY требуют отдельной обработки. Game.logResponse 673 отделён от диагностики. SceneInteraction.handleSceneClick 571, SceneTextLayer.getAccessState 608, GameSemanticAPI.getPlayerFacingObjectTitle 51, SaveManager.createSaveState 66 и restore 147. ConsoleOverlay 188 читает selectionStart и фокус, PlayerInventoryPanel 128 обрабатывает клик. GameCanvas 65–94 центрирует viewport по fit и zoom. Проверить реальные размеры и выделение.

Vite Playwright: 1920×1080 поля по 204px, 900×700 поля 0px. INPUT остаётся в фокусе, LOOK AT DOOR сохраняет выделение [5,7] после input. Проверено через DOM.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Проверены точки интеграции и браузерный ввод. При узком окне панель потребуется скрывать.
<!-- SECTION:FINAL_SUMMARY:END -->
