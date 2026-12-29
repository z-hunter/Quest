---
id: TASK-20.3
title: ACC — Регистрировать раскрытые названия
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:35:00Z'
updated_date: '2026-12-28T01:06:49Z'
labels: []
dependencies:
  - TASK-20.1
references:
  - docs/specifications/ACC.md
  - src/core/Game.ts
  - src/scene/SceneInteraction.ts
  - src/scene/SceneTextLayer.ts
  - src/mechanics/CommandKnowledge.ts
modified_files:
  - src/mechanics/CommandKnowledge.ts
  - tests/scene/commandDisclosure.test.ts
  - tests/parser/commandKnowledge.test.ts
  - src/core/Game.ts
  - src/scene/SceneInteraction.ts
  - src/core/IGame.ts
parent_task_id: TASK-20
ordinal: 19000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§§8–9. Отрисовка сама по себе не раскрывает имя.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Клик, LOOK, EXAMINE, authored, LLM и прочие реальные сообщения игроку учитывают раскрытый Title по Scene ID и Object ID. Доступна регистрация явной вставки.
- [x] #2 При отсутствии семантической ссылки учитываются только однозначные совпадения Title по границам слов среди видимых объектов текущей сцены.
- [x] #3 Тесты исключают ввод имени, диагностику, приватные данные NPC, контекст модели и неоднозначный текст.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Регистрировать раскрытые названия по стабильному ID в Game.logResponse и при клике. Использовать текущую проекцию видимости, точные границы слов и исключение неоднозначности. Проверить сцены и сообщения.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Клик сохраняет Game.log, регистрация отдельная. Game.logResponse использует один снимок SceneTextLayer. Проверены реальные клик и LOOK, границы слов, диагностика, скрытые и одинаковые названия.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Добавлена регистрация по сцене, объекту и раскрытому Title. 8 тестов раскрытия и 21 тест сцены прошли, typecheck прошёл.
<!-- SECTION:FINAL_SUMMARY:END -->
