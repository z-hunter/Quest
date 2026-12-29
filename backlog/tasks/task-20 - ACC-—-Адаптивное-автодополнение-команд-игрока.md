---
id: TASK-20
title: ACC — Адаптивное автодополнение команд игрока
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:34:32Z'
updated_date: '2026-12-28T14:58:44Z'
labels: []
dependencies: []
references:
  - docs/specifications/ACC.md
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Игроку нужно быстрее вводить команды клавиатурой и мышью, сохраняя самостоятельный поиск решений. Спецификация v1.0, §§1–16.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Подсказки работают локально без LLM и сети, учитывают только опыт текущего прохождения и грамматику.
- [x] #2 Ввод и выбор подсказок сохраняют штатное исполнение команд через Parser. Скрытые сведения и решения загадок не влияют на выдачу.
- [x] #3 Проверены все сценарии ТЗ, совместимость сохранений и отключение функции.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Выполнить подзадачи по зависимостям с проверкой каждой и сквозной приёмкой.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Все 12 подзадач выполнены. Подтверждена работа без сети, скрытие только панели при узком окне и сохранение игрового опыта. Проверки через Debug API и Vitest.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Реализована ACC для игрового ввода, сессии, панели, сцены и инвентаря. Сохранения v1 совместимы. 1404 теста в 144 файлах и typecheck прошли.
<!-- SECTION:FINAL_SUMMARY:END -->
