---
id: TASK-20.9
title: ACC — Управлять сессией выбора
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:35:55Z'
updated_date: '2026-12-28T01:44:48Z'
labels: []
dependencies:
  - TASK-20.6
  - TASK-20.8
references:
  - docs/specifications/ACC.md
  - src/components/UIOverlay.tsx
  - src/core/Game.ts
  - src/systems/SaveManager.ts
  - src/mechanics/CommandCompletion.ts
  - tests/components/ui-overlay.test.ts
modified_files:
  - tests/components/ui-overlay.test.ts
  - src/components/UIOverlay.tsx
  - src/mechanics/CommandCompletionSession.ts
  - src/core/Game.ts
  - src/mechanics/CommandCompletion.ts
  - src/systems/SaveManager.ts
  - tests/systems/save-manager.test.ts
parent_task_id: TASK-20
ordinal: 25000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§14. Перебор должен сохранять исходный набор.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Tab и Shift+Tab циклично заменяют исходный диапазон, обратный старт выбирает последний. Подсветка всегда показывает следующий обычный Tab. Клик по варианту возвращает фокус без исполнения.
- [x] #2 Escape восстанавливает текст и курсор. Все события §14.5 завершают сессию. Недоступные объекты исключаются даже при переборе.
- [x] #3 Тесты проверяют LO, Enter без автопринятия и перехват только при фокусе игровой строки с доступными вариантами.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Подключить сессию к игровому input. Сохранять исходную строку, диапазон и варианты, корректно выбирать в обе стороны. Сбрасывать при редактировании, истории, отправке, смене сцены, загрузке и OFF. Проверить UI и устаревшие варианты.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Проверены прямой и обратный циклы, откат, исходный Enter, редактирование, уход фокуса, OFF, скрытие названия, смена сцены и загрузка в той же сцене. Выбор мышью подключается к API сессии в 20.10.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Добавлена сессия перебора с проверкой актуальности. 15 тестов UIOverlay, 15 тестов сохранения и typecheck прошли.
<!-- SECTION:FINAL_SUMMARY:END -->
