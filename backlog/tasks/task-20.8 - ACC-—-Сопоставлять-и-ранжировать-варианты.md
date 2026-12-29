---
id: TASK-20.8
title: ACC — Сопоставлять и ранжировать варианты
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:35:38Z'
updated_date: '2026-12-28T01:34:19Z'
labels: []
dependencies:
  - TASK-20.7
references:
  - docs/specifications/ACC.md
  - src/mechanics/CommandCompletion.ts
  - tests/parser/commandCompletion.test.ts
modified_files:
  - src/mechanics/CommandCompletion.ts
  - tests/parser/commandCompletion.test.ts
parent_task_id: TASK-20
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§§12–13,16. Поддержать опечатки локально.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Тесты покрывают все классы совпадений, примеры §12, короткие фрагменты, артикли, регистр и пробелы. PIK U предлагает UP без исправления PIK.
- [x] #2 Сильные совпадения приоритетны. Частота, давность, контекст и стабильное разрешение равенства дают повторяемый порядок. Игровая применимость исключена.
- [x] #3 Единый лимит 10 вариантов.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Сопоставить фрагмент и предшествующие слова по классам совпадения, ограничить опечатки по длине. Ранжировать по качеству, частоте и давности с устойчивым порядком. Проверить примеры ТЗ и лимит.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Проверены примеры §12 в соответствующих позициях аргументов. Точное совпадение приоритетнее частоты. Лимит 10. Учитывается перестановка символов, короткие фрагменты ограничены.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Добавлено локальное сопоставление и воспроизводимый порядок. 13 тестов прошли.
<!-- SECTION:FINAL_SUMMARY:END -->
