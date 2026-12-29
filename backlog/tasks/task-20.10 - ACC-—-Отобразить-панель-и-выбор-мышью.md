---
id: TASK-20.10
title: ACC — Отобразить панель и выбор мышью
status: Done
assignee:
  - '@codex'
created_date: '2026-12-28T00:35:59Z'
updated_date: '2026-12-28T14:20:15Z'
labels: []
dependencies:
  - TASK-20.9
references:
  - docs/specifications/ACC.md
  - src/components/UIOverlay.tsx
  - src/components/ConsoleOverlay.tsx
  - src/components/GameCanvas.tsx
  - src/index.css
  - tests/components/ui-overlay.test.ts
modified_files:
  - src/components/UIOverlay.tsx
  - tests/components/ui-overlay.test.ts
parent_task_id: TASK-20
ordinal: 26000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
§§4,15.1. Сохранить геометрию игры.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Нативный список без CRT растёт вверх слева от Canvas у строки. Шрифт строки около 85%, выделен следующий вариант. Клик вставляет без действия в сцене.
- [x] #2 Пустой список скрыт. Проверены широкое и узкое окна, отсутствие перекрытия, прокрутки и смещения hit testing. При нехватке места скрывается только панель, Tab, Shift+Tab и Ctrl+Click работают.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Отобразить список в свободном левом поле по переменным viewport. Обновлять при изменении строки и состояния игры, не менять координаты Canvas. Проверить клик и размеры в браузере через Debug API.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Debug API, Chrome, test_room.json. 1920×1080 кнопка LOOK: панель x=106.6–196, Canvas x=204, нижняя граница y=1080. Клик вернул фокус. При 900×700 панель скрыта, при OFF Tab не перехвачен.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Панель подключена к игровому вводу. 17 компонентных тестов и проверка двух размеров в браузере прошли.
<!-- SECTION:FINAL_SUMMARY:END -->
