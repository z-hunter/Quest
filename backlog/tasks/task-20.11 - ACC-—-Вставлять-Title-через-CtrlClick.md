---
id: TASK-20.11
title: ACC — Вставлять Title через Ctrl+Click
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:36:07Z'
updated_date: '2026-12-28T14:48:29Z'
labels: []
dependencies:
  - TASK-20.6
  - TASK-20.7
references:
  - docs/specifications/ACC.md
  - src/mechanics/CommandTitleInsertion.ts
  - src/scene/SceneInteraction.ts
  - src/core/Input.ts
  - src/core/Game.ts
  - src/components/inventory/PlayerInventoryPanel.tsx
modified_files:
  - src/mechanics/CommandTitleInsertion.ts
  - tests/parser/commandTitleInsertion.test.ts
  - src/scene/SceneInteraction.ts
  - src/core/Game.ts
  - src/core/Input.ts
  - src/components/inventory/PlayerInventoryPanel.tsx
  - tests/scene/commandCtrlClick.test.ts
  - tests/components/ui-overlay.test.ts
parent_task_id: TASK-20
ordinal: 27000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§§15.2–15.6. Игрок комбинирует сцену и инвентарь.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Штатный hit testing доступного объекта по Ctrl+ЛКМ вставляет и раскрывает Title, возвращает фокус, завершает перебор. Нет движения, действий или запуска Parser. Пустое место и недоступный Title подавляют действие без изменения строки.
- [x] #2 Проверены все примеры §15.4, замена ссылки под курсором, LOOK AT только без модификатора и USE ключ ON дверь с последующим Enter.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Подготовить чистую вставку названия с учётом позиции и грамматики. Подключить модификатор к штатному hit testing сцены и слоту инвентаря. Проверить подавление игровых действий и поведение OFF.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Debug API и Playwright, test_room, 1024×768. Ctrl+ЛКМ по TV при отключённом CRT вставляет LOOK AT TV, оставляет фокус, регистрирует объект, не меняет состояние off и не выводит сообщений. Покрыты все примеры §15.4, инвентарь, сцена, OFF, пустая область и скрытые объекты. Enter отправляет текущую строку.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Реализована контекстная вставка через Ctrl+Click. Проверены 19 тестов вставки, 7 тестов сцены и 19 тестов UIOverlay.
<!-- SECTION:FINAL_SUMMARY:END -->
