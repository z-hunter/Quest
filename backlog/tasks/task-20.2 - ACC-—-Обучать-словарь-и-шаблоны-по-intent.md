---
id: TASK-20.2
title: ACC — Обучать словарь и шаблоны по intent
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:34:56Z'
updated_date: '2026-12-28T00:59:48Z'
labels: []
dependencies:
  - TASK-20.1
references:
  - docs/specifications/ACC.md
  - src/mechanics/Parser.ts
  - src/core/Game.ts
  - src/mechanics/parserLanguage.ts
modified_files:
  - src/mechanics/CommandKnowledge.ts
  - tests/parser/commandKnowledge.test.ts
  - src/mechanics/Parser.ts
  - src/core/Game.ts
  - tests/parser/commandKnowledgeForms.test.ts
parent_task_id: TASK-20
ordinal: 18000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§§5–7. Игровой отказ может следовать за верным распознаванием.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Regex, NLP.js, проверенный LLM и custom регистрируют принятый intent игрока ровно один раз независимо от результата действия. Отклонённые, NPC, история и выбор подсказки исключены.
- [x] #2 Сохраняются использованные формы без автосинонимов. LOOK AROUND учит также LOOK, TURN ON не учит TURN.
- [x] #3 Шаблоны поддерживают несколько позиций объектов без конкретных имён и текста SAY. Для форм и шаблонов учитываются частота и последний порядковый номер.
- [x] #4 Тесты покрывают все ветки и отказ исполнения.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Выделить локальное обучение по принятому плану, зарегистрировать один раз после выбора итогового envelope, проверить формы, шаблоны, ветки и отказ исполнения.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Учитываем итоговый план после coreRetry один раз. Фикстуры проверяют обычное распознавание, отказ исполнения, NLP и LLM через моки, повтор, формы и шаблоны. 40 тестов прошли в четырёх файлах; проверка прямых LLM-действий и typecheck продолжается.

11 тестов ACC и typecheck прошли. Прямой план USE учитывает две позиции. Исключены планы только с сообщением и уточнением.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Добавлен словарь прохождения с частотой, порядком и обобщёнными шаблонами. Обучение идёт после окончательного выбора плана. Проверены 11 тестов и типы.
<!-- SECTION:FINAL_SUMMARY:END -->
