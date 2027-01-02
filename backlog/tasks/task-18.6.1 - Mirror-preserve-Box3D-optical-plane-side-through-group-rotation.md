---
id: TASK-18.6.1
title: 'Mirror: preserve Box3D optical plane side through group rotation'
status: To Do
assignee: []
created_date: '2027-01-01T23:45:05Z'
labels: []
dependencies: []
parent_task_id: TASK-18.6
priority: high
type: bug
ordinal: 43000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The Box3D shared-group-rotation regression test fails after a rotated parent transform because the resolved optical plane places the camera on the negative signed side. The initial fixture state passes; the failure appears during rotation. Resolve the cause and restore stable front-side orientation for Box3D mirrors under group transforms.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The Box3D mirror optical plane remains on the intended front side after each supported shared-group rotation in the existing regression scenario.
- [ ] #2 The shared-group rotation regression test passes without changing the feature contract or hardcoding the test scene.
- [ ] #3 Relevant Box3D Mirror tests and typecheck pass.
<!-- AC:END -->
