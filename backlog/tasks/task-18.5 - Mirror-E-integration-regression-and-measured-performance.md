---
id: TASK-18.5
title: 'Mirror E: integration, regression and measured performance'
status: To Do
assignee: []
created_date: '2026-12-19T02:13:50Z'
updated_date: '2026-12-20T12:02:37Z'
labels: []
dependencies:
  - TASK-18.3
  - TASK-18.4
references:
  - docs/specifications/Quest_Mirror_TZ_Codex.md
modified_files:
  - tests/browser/mirror-perf-probe.html
  - tests/browser/mirror-perf-probe.ts
  - docs/performance/baseline.md
  - docs/performance/review-plan.md
  - docs/performance/refactoring-report.md
  - src/graphics/MirrorSourceRenderer.ts
  - tests/graphics/mirror-source-renderer.test.ts
parent_task_id: TASK-18
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Stage E validates the complete feature against section 6 of the specification and optimizes only observed bottlenecks. Include the authored wall and floor fixture and document the actual coordinates and approximation limits.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Automated and interactive tests cover source and carrier visual effects, clipping, sorting, subscenes, main-pass occlusion, CRT, off-screen sources, moving camera, mirror orientations, invalid inputs and lack of runtime side effects.
- [ ] #2 Update modes, invalidation, pixel budgets, buffer reuse and cleanup are verified, including transform changes, asset completion and regression tests against frozen dynamic textures.
- [ ] #3 Performance observations compare mirrors off and on for stationary and moving camera, animated actors, multiple mirrors and scale/update modes; report conditions, CPU timings and allocations without unsupported FPS claims.
- [ ] #4 Run applicable focused, adjacent and integration tests plus typecheck and appropriate broader checks; report pre-existing failures, unsupported paths and documentation updates.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Added a separate Chromium microbenchmark for 1/4 mirrors, enabled/disabled, stationary/moving camera, and four update modes. First pass revealed fps30/fps15 render on every draw because MirrorRenderer's `geometryChanged` stays true while `state.signature` is empty; requested a runtime fix and will remeasure after it lands. Baseline records before-fix values and limitation.

Re-ran the same Chromium probe after the fps-throttle fix: stationary 1-host fps30/fps15 updated 2/1 times per 480 draw calls; four-host modes updated 4/2 times per host. Moving camera caused all 480 updates. Saved before/after CPU windows in baseline.md and updated the Russian report and review checklist. Prettier and git diff --check pass. This remains a limited synthetic browser measurement; the authored fixture, actor/multi-scale/allocation scenarios are still open.

Authored cor3 Chromium frame pacing: at saved pose mirrored Miles raised median rAF interval to 133.4 ms (p95 150–166.6) versus 33.3/33.6 with Actor reflection off. Isolated to textured Actor draw; a bounded cached sprite-frame crop before unchanged mesh removed the cliff. Repeated after fix with all modes p50 16.7 / p95 33.4ms; 12 focused tests and typecheck pass. Pixel comparison 68 changed, two above 12/channel, out of 1432 nontransparent mirror pixels.
<!-- SECTION:NOTES:END -->
