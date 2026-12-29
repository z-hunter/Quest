---
id: TASK-20.12
title: ACC — Проверить интеграцию и безопасность подсказок
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:36:11Z'
updated_date: '2026-12-28T14:58:30Z'
labels: []
dependencies:
  - TASK-20.5
  - TASK-20.10
  - TASK-20.11
references:
  - docs/specifications/ACC.md
  - GDD.md
  - tech-spec.md
  - Parser.md
modified_files:
  - GDD.md
  - Parser.md
  - tech-spec.md
  - tests/fixtures/gameSemanticFactory.ts
  - tests/scene/commandCompletionPrivacy.test.ts
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/commandcompletion.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/commandcompletionsession.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/commandknowledge.md
  - >-
    .groma/systems/quest/containers/scanline-web-app/components/commandtitleinsertion.md
  - .groma/groups/scanline-web-app-parser-and-npc-interaction.md
  - .groma/systems/quest/containers/scanline-web-app/components/parser.md
  - .groma/systems/quest/containers/scanline-web-app/components/game.md
  - .groma/systems/quest/containers/scanline-web-app/components/savemanager.md
  - src/mechanics/CommandKnowledge.ts
  - tests/parser/commandKnowledgeForms.test.ts
  - tests/components/ui-overlay.test.ts
  - src/mechanics/CommandCompletion.ts
  - tests/parser/commandCompletion.test.ts
parent_task_id: TASK-20
ordinal: 28000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§§1–16. Сквозная приёмка по спецификации.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Пройдены сценарии ТЗ в игровом режиме, включая отключение, загрузку, смену сцены и работу без сети. Сравнение одинакового опыта при разных скрытых состояниях даёт одинаковые списки и порядок.
- [x] #2 Проверены регрессии Parser, управления и сохранений. Обновлены GDD, tech-spec и связанные документы. Зафиксированы результаты тестов и typecheck.
- [x] #3 Через Debug API проверить работу ACC при отсутствии места для панели и при смене видеорежима.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Сверить ТЗ с кодом и игровой проверкой через Debug API, выполнить окончательные регрессионные тесты и typecheck, обновить документацию.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Debug API: смена виртуального режима 1024×768 → 420×300, при 900×700 панель отсутствует, Tab работает, OFF сохраняет штатное поведение. При 1920×1080 проверены положение панели и клик. Полный прогон 144 файла, 1403 теста, typecheck прошёл. Подтверждена независимость выдачи от скрытых состояний и секретных команд.

При 900×700 и режиме 1024×768 через Debug API и Playwright проверен Ctrl+Click по TV: вставка LOOK AT TV без действий и вывода, панель скрыта. В offline после загрузки сцены LO → LOOK по Tab без сетевых запросов.

Chrome Debug API: test_room → cor3 сохраняет исходные знания. После повторного LOOK счётчик вырос с 1 до 2. Восстановление JSON-снимка SaveManager без дисковой записи вернуло test_room, счётчик 1 и раскрытый TV.

В финальном прогоне после исправления границ аргументов и словаря прошли 144 файла, 1404 теста, typecheck и git diff --check. Документация и карта Groma обновлены.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Проверены игровые сценарии через Debug API, автономное дополнение, сохранения и отсутствие утечек в подсказках. 1404 теста прошли.
<!-- SECTION:FINAL_SUMMARY:END -->
