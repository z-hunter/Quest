---
id: TASK-14
title: Assess shared SAY input handling
status: Done
assignee: []
created_date: '2026-12-17T23:56:19Z'
updated_date: '2026-12-17T23:58:54Z'
labels: []
dependencies: []
references:
  - src/core/Game.ts
  - src/mechanics/Parser.ts
documentation:
  - src/core/Game.ts
  - src/mechanics/Parser.ts
priority: low
type: spike
ordinal: 13000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Game and Parser both recognize SAY-style player input and extract its text, but they sit at different entry boundaries: Game routes console submissions before parsing, while Parser supports direct parse calls. Centralizing the helpers could reduce drift, but removing either route could change direct-call behavior.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The SAY detection and extraction implementations and all their callers are inventoried, including input preprocessing at each entry point.
- [x] #2 The investigation records whether the shared helper contract preserves both console routing and direct Parser calls, or why the implementations should remain separate.
- [ ] #3 If centralization is justified, the duplicate logic is consolidated without changing input behavior and focused tests cover both entry paths.
- [x] #4 If centralization is not justified, runtime code remains unchanged and the behavioral distinction is recorded.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Compare both SAY helpers and all entry-point callers. 2. Verify console preprocessing/history behavior versus direct Parser.parse behavior. 3. Because the duplicate bodies are tiny and each guards a distinct public entry path, retain both routes unless a safe shared helper adds no unnecessary abstraction; document the decision and focused test evidence.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Review finding: Game.submitGameplayInput preprocesses input and handles SAY before calling Parser; Parser.parseExclusive retains SAY handling for direct Parser.parse callers. Detection and extraction bodies are tiny and duplicate, but the gates protect distinct entry paths. Recommendation: keep both local; no code or test changes.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Compared SAY recognition/extraction and callers. Game preprocesses and routes console speech before Parser, while Parser.parseExclusive preserves the direct Parser.parse path. The duplicate helpers are tiny, and each guards a distinct entry path, so they remain local. No runtime code or tests changed; the conditional criterion for implementing a shared helper was not applicable.
<!-- SECTION:FINAL_SUMMARY:END -->
