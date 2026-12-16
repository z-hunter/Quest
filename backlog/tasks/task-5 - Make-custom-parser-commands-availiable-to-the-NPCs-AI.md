---
id: TASK-5
title: Make custom parser commands availiable to the NPCs AI
status: Done
assignee:
  - Codex
created_date: '2026-12-16T00:38:21Z'
updated_date: '2026-12-16T01:22:43Z'
labels:
  - parser
  - puppets-master
dependencies: []
type: enhancement
ordinal: 5000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Сейчас Puppet Master (PM) похоже не знает о глобальных кастомных командах, доступных для текущей сцены.
Например, в test_room чтобы осматривать предметы нужно включить свет через кастомную команду TURN ON LIGHT (расширение стандартной TURN ON) которая меняет State сцены. NPC пытаются найти спрятанный предмет, получают сообщение о том, что в темноте его не видно, но не могут догадаться как включить в комнате свет. Нужно придумать и обсудить с пользователем архитектурно чистые механики, позволяющие PM знать про кастомные команды доступные в сцене, аналогично тому как они знают про кастомные команды относящиемся к предметам (например, в тестовой сцене NPC понимают как включить телевизор пультом).

---
<!-- SECTION:DESCRIPTION:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Project applicable scene commands into Puppet Master context using existing actor command affordances, including scene state conditions and effects.
2. Accept and execute scene COMMAND steps through the shared actor-aware executor, preserving scope and preconditions.
3. Present successful commands to observers through the existing perception-filtered action log with intelligible text.
4. Add focused regression coverage for scene scope, state, execution and observer visibility; run relevant tests and typecheck, and update gameplay documentation as appropriate.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Agreed: NPCs know scene commands; observed actions are text and limited to actors in perception range. Implemented context projection, plan acceptance and observer text. Typecheck passed; behavioral verification remains outstanding. Review noted hybrid scene/entity commands need careful availability handling.

User-provided live test log: Linda recognized turn_room_light_on after a dark-room EXAMINE failed, executed it successfully, the player saw '[ Linda: turn on light ]', and she continued searching, found the remote, and turned on the TV. Opposite-direction NPC observation and outside-perception cases remain unverified. A separate repeated move/speech and pending objective confirmation loop appeared near the end.

WORLD_CHANGED investigation: default multi-physical-step plans include WORLD_CHANGED; matcher checks only the last outcome's worldChanged flag. Successful COMMAND sets it true regardless of actual effect details. Explicit WORLD_CHANGED currently intentionally interrupts on an own action; preserve this contract. Separating expected own effects from unexpected or external events needs authoritative change information and conservative handling of scripts; no design approved yet.

Focused regression suite: 161/161 pass across actor-command-executor, observed-actor-actions and puppet-master; npm run typecheck passes. Added tests for scene scope, state conditions, execution in an empty scene and player/NPC observation within and outside perception range. Fixed absent entities in compact empty NPC context. One existing passing GIVE test logs an invalid continuation transition diagnostic.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scene-scoped authored commands are available to Puppet Master, executed through the shared actor runtime and reported to observers within perception range. User live test confirmed the light command and subsequent TV search. Focused automated tests (161) and typecheck pass; TASK-6 and TASK-7 track separate follow-ups.
<!-- SECTION:FINAL_SUMMARY:END -->
