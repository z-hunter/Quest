---
id: TASK-6
title: Investigate repeated NPC actions while confirming an objective
status: To Do
assignee: []
created_date: '2026-12-16T01:06:54Z'
updated_date: '2026-12-18T00:40:02Z'
labels:
  - puppet-master
  - npc
dependencies: []
references:
  - TASK-5
priority: low
type: spike
ordinal: 6000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Во время пользовательского прогона TASK-5 в test_room Линда включила телевизор, взяла пульт и затем несколько раз планировала MOVE_TO Sofa и произносила похожие реплики, пока цель «Watch the TV show (Muppet show)» оставалась PENDING CONFIRMATION. Позже цель получила JUST COMPLETED. Проверить, является ли повтор дефектом или ожидаемым поведением; причина пока неизвестна. Исходный журнал: C:\Users\Professional\.codex\attachments\b1d93989-1116-4ce7-affd-b6cad368a9b5\Pasted text.txt, строки 368–514 (путь может быть недоступен на других машинах).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Проверено и задокументировано, воспроизводятся ли повторные движения и реплики при подтверждении цели NPC.
- [ ] #2 Если проблема подтверждена, определены её причина и ожидаемое поведение; результаты проверки сохранены в задаче.
<!-- AC:END -->
