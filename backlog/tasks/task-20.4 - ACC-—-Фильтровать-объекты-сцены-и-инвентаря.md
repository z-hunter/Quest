---
id: TASK-20.4
title: ACC — Фильтровать объекты сцены и инвентаря
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:35:06Z'
updated_date: '2026-12-28T01:10:54Z'
labels: []
dependencies:
  - TASK-20.3
references:
  - docs/specifications/ACC.md
  - src/core/Game.ts
  - src/components/inventory/PlayerInventoryPanel.tsx
  - src/mechanics/CommandKnowledge.ts
modified_files:
  - src/mechanics/CommandKnowledge.ts
  - tests/scene/knownCommandTitles.test.ts
  - src/core/Game.ts
  - src/components/inventory/PlayerInventoryPanel.tsx
parent_task_id: TASK-20
ordinal: 20000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§§8–9. Доступность меняется в процессе игры.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 При возврате и повторном появлении доступны ранее раскрытые имена актуальных объектов. Эффективно скрытые, удалённые, чужие и пустые исключены. Новое имя требует раскрытия.
- [x] #2 Текущий инвентарь даёт только показанные или раскрытые названия. После удаления действуют правила сцены.
- [x] #3 Тесты подтверждают объединение одинаковых Title без ID и выбора объекта.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Сверять раскрытые имена с доступными объектами текущей сцены и показанными предметами инвентаря. Проверить смену видимости, названия, состава и дедупликацию.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Проверены смена сцены, возврат, изменение видимости и Title, удаление и повтор названия в инвентаре. Инвентарь использует отдельную область, имя не раскрывает одноимённый предмет в другой сцене.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Добавлен Game.getKnownCommandTitles и регистрация Title после отображения слота. 4 теста и typecheck прошли.
<!-- SECTION:FINAL_SUMMARY:END -->
