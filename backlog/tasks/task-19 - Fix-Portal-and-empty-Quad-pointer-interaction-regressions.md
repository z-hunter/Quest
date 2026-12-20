---
id: TASK-19
title: Fix Portal and empty Quad pointer interaction regressions
status: To Do
assignee: []
created_date: '2026-12-19T14:51:41Z'
labels: []
dependencies: []
references:
  - tests/scene/scene-interaction.test.ts
type: bug
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The existing scene-interaction tests fail at baseline commit 81e5bdb as well as in the Mirror worktree. Zero-opacity Portal Quad does not return the expected back hover, and an empty unfilled Quad intercepts pointer input. Reproduced with npx vitest run tests/scene/scene-interaction.test.ts in an isolated clean checkout with shared dependencies.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A zero-opacity Portal Quad receives the expected hover and click input.
- [ ] #2 An empty unfilled Quad allows pointer input to reach an underlying Portal without regressing other Quad interactions.
- [ ] #3 The focused scene-interaction test suite passes.
<!-- AC:END -->
