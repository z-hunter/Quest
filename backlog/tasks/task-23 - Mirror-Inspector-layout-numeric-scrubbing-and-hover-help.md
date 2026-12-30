---
id: TASK-23
title: Mirror Inspector layout, numeric scrubbing and hover help
status: Done
assignee:
  - '@codex'
created_date: '2026-12-30T20:11:24Z'
updated_date: '2026-12-30T20:24:41Z'
labels: []
dependencies: []
references:
  - src/components/editor/properties/SectionComponents.tsx
  - tests/editor/mirror-properties.test.ts
  - src/editor.css
modified_files:
  - tests/editor/mirror-properties.test.ts
  - src/components/editor/properties/SectionComponents.tsx
  - src/editor.css
type: enhancement
ordinal: 37000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Keep regular Mirror controls compact and make all numeric values adjustable from their labels. Place optional Wet Surface settings last.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Offset X/Y, Reflection Zoom and Render Scale, and wet axis pairs share rows. Map buttons stay inline.
- [x] #2 Wet Surface is last and Reset is available only when enabled.
- [x] #3 All numeric labels support standard drag modifiers and every Mirror control has contextual hover help.
- [x] #4 Inspector tests and typecheck pass and narrow-panel layout is checked.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Reuse Inspector label dragging and hover help, group Mirror controls in compact rows, update interaction tests and verify narrow panel layout in Chromium.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Mirror now groups paired fields, keeps wet settings last and shows Reset only while enabled. Fixed label hints and native Inspector drag behavior include manual viewport fields. Chromium wtest3 narrow panel inspected, Blur X at 6px moved 0 to 10 with Ctrl then 10 to 10.1 with Shift. Reset verified by DOM regression. Editor suite 85/85 and typecheck passed.
<!-- SECTION:FINAL_SUMMARY:END -->
