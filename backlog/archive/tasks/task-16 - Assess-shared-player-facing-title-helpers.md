---
id: TASK-16
title: Assess shared player-facing title helpers
status: Done
assignee: []
created_date: '2026-12-17T23:56:25Z'
updated_date: '2026-12-17T23:59:11Z'
labels: []
dependencies: []
references:
  - src/mechanics/Parser.ts
  - src/systems/GameSemanticAPI.ts
  - src/mechanics/ParserWorldModelBuilder.ts
documentation:
  - src/mechanics/Parser.ts
  - src/systems/GameSemanticAPI.ts
  - src/mechanics/ParserWorldModelBuilder.ts
priority: low
type: spike
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Parser and GameSemanticAPI repeat player-facing title lookup and list formatting. The lookup depends on authored text resolution, while nearby world-model code adds special portal and exit rules, so any shared contract must stay narrow and preserve those distinctions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The repeated title lookup and title-list formatting implementations and their callers are inventoried across Parser and GameSemanticAPI.
- [x] #2 The investigation compares title fallback and list-formatting behavior and identifies any existing shared layer suitable for these responsibilities.
- [x] #3 The investigation records whether either or both helpers should be centralized, keeping special portal and exit presentation behavior separate.
- [x] #4 If centralization is justified, affected callers use it and focused tests preserve existing output; otherwise runtime code remains unchanged and the rationale is recorded.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Inventory callers of the duplicated title lookup and list formatting helpers in Parser and GameSemanticAPI. 2. Compare their fallback behavior and check existing TextAssetManager APIs for a suitable shared contract. 3. Preserve ParserWorldModelBuilder's separate portal/exit title rules. 4. Centralize only if a shared helper reduces duplicated responsibility without adding a needless abstraction; otherwise record the reason and leave runtime code unchanged.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
TASK-16 assessment: Parser and GameSemanticAPI have identical `getPlayerFacingObjectTitle` wrappers around TextAssetManager.getResolvedObjectField(..., 'title') plus trim/empty-to-null normalization. Existing TextAssetManager already owns authored title resolution, so moving this two-line semantic wrapper to a new shared module would add a dependency/abstraction without simplifying the many local callers. Both classes use title results in different context-specific fallback paths. `formatTitleList` bodies are identical but only format 1/2/many values and have one call in each class; extracting this three-line English joiner would also add a module for negligible maintenance benefit. ParserWorldModelBuilder has distinct behavior: navigation-only exits are excluded and untitled Exit/Portal objects fall back to their IDs, so it must remain separate. Recommendation: keep runtime code unchanged; reconsider only if a broader shared player-facing text API is established. No files changed and no tests run.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Compared all repeated title helper bodies, callers, and fallback rules in Parser and GameSemanticAPI. Their title lookup wrappers are identical but already delegate authored-value resolution to TextAssetManager; another shared wrapper would add an abstraction without reducing context-specific callers. The identical short list formatter has only one use per class. ParserWorldModelBuilder's separate navigation-only and untitled exit/portal rules remain distinct. No code or tests changed; centralization was not justified.
<!-- SECTION:FINAL_SUMMARY:END -->
