---
id: TASK-15
title: Assess shared parser phrase utilities
status: Done
assignee: []
created_date: '2026-12-17T23:56:24Z'
updated_date: '2026-12-17T23:58:36Z'
labels: []
dependencies: []
references:
  - src/mechanics/parserCommands.ts
  - src/mechanics/parserLanguage.ts
documentation:
  - src/mechanics/parserCommands.ts
  - src/mechanics/parserLanguage.ts
priority: low
type: spike
ordinal: 14000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
parserCommands and parserLanguage each define the same phrase-length ordering and starts-with-phrase helpers. Their repeated behavior can drift, while a shared utility may add unnecessary structure for two small functions; assess the smallest maintainable option.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The helper implementations and call sites in both parser modules are compared for input normalization and boundary behavior.
- [x] #2 The investigation records whether the functions should be shared or remain local, with the maintenance tradeoff explained.
- [ ] #3 If shared, both modules use the common behavior and focused tests cover phrase ordering, case normalization, and exact phrase boundaries.
- [x] #4 If kept local, runtime code remains unchanged and the reason is recorded.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Compare both helper bodies and all call sites for normalization and phrase boundaries. 2. Check whether a shared parser utility already exists and weigh a new module against two tiny local helpers. 3. If centralization has a clear maintenance benefit, share behavior and add focused tests; otherwise retain local functions and document why.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Compared both functions and all call sites. The bodies are identical. Callers perform lowercase normalization before startsWithPhrase; parserLanguage also trims phrases where its stripping path needs it. sortByLengthDesc only sorts a copied array by length. No third shared parser-phrase utility exists. Because these are two tiny helpers used by two adjacent modules, sharing them would add a module/export/import layer without reducing meaningful complexity; leave them local. No code change or tests were needed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Reviewed duplicate phrase ordering and boundary helpers in parserCommands and parserLanguage. Their current call sites normalize case consistently, and the functions are small and local. Kept both implementations unchanged because a common utility module would add structure without meaningful maintenance benefit. No tests were needed; no runtime code changed.
<!-- SECTION:FINAL_SUMMARY:END -->
