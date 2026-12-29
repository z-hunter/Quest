---
id: TASK-20.7
title: ACC — Определять контекст и диапазон замены
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:35:32Z'
updated_date: '2026-12-28T01:25:29Z'
labels: []
dependencies:
  - TASK-20.2
  - TASK-20.4
references:
  - docs/specifications/ACC.md
  - src/mechanics/CommandKnowledge.ts
  - src/mechanics/parserLanguage.ts
  - src/core/Game.ts
  - src/mechanics/CommandCompletion.ts
modified_files:
  - tests/parser/commandCompletion.test.ts
  - src/mechanics/CommandCompletion.ts
parent_task_id: TASK-20
ordinal: 23000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§§10–11. Пробел меняет позицию аргумента.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Пустая строка даёт только изученные действия. LOOK и LOOK с пробелом различают полные выражения и продолжения. AROUND требует изучения.
- [x] #2 Грамматика Parser даёт контекстные отношения и связки. Неизвестный глагол допускает известные объекты.
- [x] #3 Тесты покрывают несколько аргументов, артикли, середину слова, сохранение суффикса, поддерживаемое выделение и отсутствие добавочного пробела.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Выделить локальное определение диапазона и продолжений по изученным шаблонам, грамматике и раскрытым названиям. Проверить пробелы, курсор, выделение и многословные аргументы.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Чистая функция getCommandCompletions. На пустой строке только изученные выражения, после LOOK грамматика из Parser. Тесты подтверждают замену диапазона, артикль, несколько аргументов и сохранение суффикса.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Добавлен контекстный подбор и диапазон замены. 8 тестов и typecheck прошли.
<!-- SECTION:FINAL_SUMMARY:END -->
