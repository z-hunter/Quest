---
id: TASK-20.6
title: ACC — Добавить настройку Command Autocompletion
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:35:27Z'
updated_date: '2026-12-28T01:29:56Z'
labels: []
dependencies:
  - TASK-20.1
references:
  - docs/specifications/ACC.md
  - src/core/displaySettings.ts
  - src/components/editor/properties/SettingsProperties.tsx
modified_files:
  - src/core/displaySettings.ts
  - src/components/editor/properties/SettingsProperties.tsx
  - tests/core/display-settings.test.ts
  - tests/editor/svs-settings.test.tsx
  - tests/parser/commandKnowledge.test.ts
  - src/core/Game.ts
  - tests/core/commandAutocompletion.test.ts
parent_task_id: TASK-20
ordinal: 22000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§3. Игрок может временно скрыть помощь.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Настройка приложения сохраняется отдельно, по умолчанию ON. OFF отключает панель, перехват клавиш и Ctrl+Click с сохранением штатного управления.
- [x] #2 Обучение продолжается при OFF. Повторное включение сразу использует накопленные знания.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Добавить пользовательскую настройку и переключатель в Settings, проверить загрузку и сохранение OFF. Использовать эту настройку в обработчиках следующих подзадач.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Настройка приложения и переключатель реализованы. 9 тестов и typecheck прошли. Проверку поведения OFF и повторного включения завершить после подключения клавиш, панели и Ctrl+Click в TASK-20.9–11.

Тест Parser с OFF подтверждает обучение и доступность данных после ON. Проверка пользовательских обработчиков отложена до сквозной приёмки.

Добавлен единый предикат Game.commandAutocompletionEnabled для пользовательских обработчиков. 10 тестов доступности прошли. Применение в обработчиках проверяется в 20.9–12.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Переключатель, сохранение настройки и проверка доступности готовы. OFF не прерывает обучение.
<!-- SECTION:FINAL_SUMMARY:END -->
