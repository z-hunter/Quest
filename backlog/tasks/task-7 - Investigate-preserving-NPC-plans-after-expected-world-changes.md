---
id: TASK-7
title: Investigate preserving NPC plans after expected world changes
status: Done
assignee:
  - Codex
created_date: '2026-12-16T01:13:34Z'
updated_date: '2026-12-16T02:18:26Z'
labels:
  - puppet-master
  - npc
  - planning
dependencies: []
references:
  - TASK-5
type: spike
ordinal: 1000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
При прогоне TASK-5 Линда запланировала включить свет и осмотреть подушку. Успешное включение света вызвало WORLD_CHANGED по умолчанию, прервало оставшийся план и потребовало повторного обращения к модели, которая восстановила те же шаги. Исследовать, как сохранять план при подтверждённых ожидаемых последствиях собственного действия, сохраняя защиту при неожиданных или внешних изменениях. Явно заданный WORLD_CHANGED сейчас останавливает план и должен сохранить этот контракт. Нынешний результат действия содержит общий флаг worldChanged, поэтому не следует предполагать, что по нему уже можно отличить ожидаемые эффекты, побочные эффекты скриптов и внешние изменения во время ожидания. Решение и границы применения согласовать до реализации.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Описаны проверяемые варианты различения ожидаемых последствий, неизвестных побочных эффектов и внешних изменений, включая ограничения доступных данных.
- [x] #2 Предложено правило продолжения и прерывания плана, сохраняющее существующую семантику явно заданного WORLD_CHANGED и других условий прерывания.
- [x] #3 Для сценария включения света и случаев с неожиданными изменениями определён план проверки и согласовано дальнейшее решение.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Preserve hard action-failure and item-discovery barriers and explicit WORLD_CHANGED semantics.
2. Track expected command effects separately from significant script and external actor changes, exposing a ScriptAPI signal and delivering relevant changes to pending continuations.
3. Cover light, failed command, discovery, explicit interrupt, script signals and competing actors with focused tests.
4. Update ScriptSys.md, NPCSys.md, Parser.md and any affected design documentation; validate and record results.

Prevent repeat ITEM_FOUND and implicit WORLD_CHANGED interrupts when an NPC takes an already observable item; retain interruption for newly discovered items, failed takes, explicit WORLD_CHANGED and external/script signals. Add regression tests and update NPC documentation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Repository review: StateEventSystem reports changed/value/previousValue/dispatchedScripts, but ActorCommandExecutor aggregates effect strings and ActorPlanExecutor sets COMMAND worldChanged from success; no complete effect or external-change provenance at interrupt matching. test_room Light dispatches test_room_light_changed, which calls setVisualMod. A no-script-only policy would not solve the motivating case. Explicit WORLD_CHANGED must preserve current behavior; external changes are not comprehensively tracked by the current outcome flag. Proposed options require user decision; no code changed.

User selected engine-tracked changes and suggested ScriptAPI SetWorldChanged so scripts can explicitly report changes requiring replanning. Preserve interruption on action failure (e.g. TV without remote), ITEM_FOUND for discovered remote, and relevant concurrent actor actions. Existing ITEM_FOUND matcher uses discoveredEntityIds/newly observable items and live log shows ITEM_FOUND after discovery but with zero remaining steps; it does not prove that a later planned search step is skipped. Existing synchronous search test also does not establish that behavior; add focused end-to-end regression. Current explicit interruptOn can omit ACTION_FAILED (MOVE_TO failure is unconditional); discuss enforcing physical-action failure as a hard barrier. SceneLog contains perception-filtered actor events, not complete world changes; external notifications and pending movement cancellation need an explicit design.

Follow-up regression with createGameSemanticFixture confirms ITEM_FOUND: first EXAMINE actually reveals tv_rc, second EXAMINE is not executed, and the next PM request receives plan_interrupted/ITEM_FOUND. Focused test passed. Earlier synchronous test lacked a verified discovery; it does not demonstrate a defect.

Implemented agreed behavior: failure is a hard barrier; ITEM_FOUND wins over concurrent world-change signal; expected scene-state-only COMMAND may continue under implicit WORLD_CHANGED, explicit WORLD_CHANGED preserves previous behavior. ScriptAPI.setWorldChanged and observed external actor actions mark NPCs for replan at the next barrier regardless of interruptOn. Notifications do not cancel an in-progress movement/wait. Script authors must signal significant side effects; global scripts remain bound to their original scene. Updated GDD.md, ScriptSys.md, NPCsys.md and Parser.md. Full suite passed 1127 tests before final focused additions; final focused suite passed 170 tests and typecheck passed.

User live test: light COMMAND -> SAY -> EXAMINE completed without replan, but the model explicitly requested only ACTION_FAILED and ITEM_FOUND, so this run does not exercise implicit WORLD_CHANGED behavior. Discovery of tv_rc triggered ITEM_FOUND with zero remaining steps; subsequent TAKE tv_rc triggered ITEM_FOUND again and interrupted COMMAND turn_tv_on, requiring another model call. TV was eventually turned on.

Follow-up: successful TAKE of an item observable before the step no longer triggers ITEM_FOUND or implicit WORLD_CHANGED; explicit WORLD_CHANGED, failed takes and new discoveries still interrupt. External revisions take precedence over uncorrelated changes in refreshed observable items, while result-confirmed discoveries retain ITEM_FOUND priority. Added integration and regression tests, updated NPCsys.md. Full npm test: 1136 passed; typecheck passed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented plan continuation for expected scene command effects while preserving failure, discovery and explicit WORLD_CHANGED barriers. Added scene-bound script signal and perception-filtered external action notifications. Updated documentation and regression coverage; full suite passed 1127 and final targeted suite passed 170, with typecheck successful. Notifications are processed after the current barrier.

Follow-up eliminates redundant replanning after taking an already observable item while preserving discovery and interruption safeguards. Full suite passed 1136 tests and typecheck passed.
<!-- SECTION:FINAL_SUMMARY:END -->
