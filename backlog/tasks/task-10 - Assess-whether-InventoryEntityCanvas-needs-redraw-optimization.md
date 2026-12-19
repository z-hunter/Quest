---
id: TASK-10
title: Assess whether InventoryEntityCanvas needs redraw optimization
status: To Do
assignee: []
created_date: '2026-12-17T21:59:04Z'
updated_date: '2026-12-18T00:34:08Z'
labels: []
dependencies: []
references:
  - src/components/inventory/InventoryEntityCanvas.tsx
type: spike
ordinal: 9000
priority: low
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Each mounted InventoryEntityCanvas currently schedules requestAnimationFrame and redraws its canvas continuously. This may waste work on static inventory thumbnails, so establish whether it has a meaningful runtime cost before changing behavior.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Measure rendering cost with representative counts of static and animated inventory items at the 60-pixel slot and 320-pixel preview sizes.
- [ ] #2 Record the observed CPU or frame-time impact and the runtime conditions used for the measurement.
- [ ] #3 Recommend keeping the current approach or optimizing it, with evidence and the scenarios where the recommendation applies.
- [ ] #4 Do not change rendering behavior in this investigation; if optimization is warranted, describe a separate implementation follow-up.
<!-- AC:END -->
