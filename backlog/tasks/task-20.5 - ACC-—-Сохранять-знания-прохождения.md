---
id: TASK-20.5
title: ACC — Сохранять знания прохождения
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:35:23Z'
updated_date: '2026-12-28T01:13:51Z'
labels: []
dependencies:
  - TASK-20.2
  - TASK-20.3
references:
  - docs/specifications/ACC.md
  - src/systems/SaveManager.ts
  - src/systems/saveState.ts
  - src/mechanics/CommandKnowledge.ts
  - tests/systems/save-manager.test.ts
modified_files:
  - src/mechanics/CommandKnowledge.ts
  - src/systems/saveState.ts
  - src/systems/SaveManager.ts
  - tests/systems/save-manager.test.ts
parent_task_id: TASK-20
ordinal: 21000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§§3,5–9. Разные сохранения требуют независимой памяти.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Восстанавливаются формы, шаблоны, статистика, счётчик и раскрытые имена. Новая игра и старые сохранения без ACC начинают с пустых знаний.
- [x] #2 Тесты проверяют смену слотов без утечки знаний и сохранение порядка использования.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Добавить необязательное поле знаний в v1, проверить данные до изменения игры, при загрузке заменить знания целиком. Проверить старый формат, независимость слотов и новый экземпляр игры.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
В v1 добавлено необязательное поле commandKnowledge. Проверка структуры до восстановления. Смена слота заменяет состояние, отсутствие поля очищает словарь. Новый экземпляр Game создаёт пустой словарь.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Проверены независимость снимков, старый формат, продолжение счётчика и отклонение повреждённых данных. 36 тестов в пяти файлах прошли.
<!-- SECTION:FINAL_SUMMARY:END -->
