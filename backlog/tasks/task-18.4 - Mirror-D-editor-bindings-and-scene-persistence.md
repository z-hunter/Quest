---
id: TASK-18.4
title: 'Mirror D: editor, bindings and scene persistence'
status: In Progress
assignee:
  - '@codex'
created_date: '2026-12-19T02:13:41Z'
updated_date: '2026-12-30T01:44:37Z'
labels: []
dependencies:
  - TASK-18.2
references:
  - docs/specifications/Quest_Mirror_TZ_Codex.md
  - src/components/editor/properties/SectionComponents.tsx
modified_files:
  - src/components/editor/properties/SectionComponents.tsx
  - src/scene/Scene.ts
  - tests/scene/scene-rename.test.ts
  - tests/editor/mirror-properties.test.ts
  - GDD.md
  - tests/editor/editor-selection-hierarchy.test.ts
  - src/graphics/SceneRenderer.ts
  - src/tools/editor/EditorTransformManager.ts
  - tech-spec.md
  - tests/editor/editor-snapping-system.test.ts
  - tests/scene/scene-mirror-serialization.test.ts
parent_task_id: TASK-18
ordinal: 14000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Stage D: expose the Mirror component to scene authors and preserve references and settings through the existing scene lifecycle. See the specification for the complete controls and binding semantics.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Only Quad and Static accept one Mirror component; editor exposes manual or linked viewport, vertex mapping, applicable height offset, type filters, scale, update mode, diagnostics and editable overlays.
- [ ] #2 Vertex and grid bindings resolve safely, follow changes and apply offsets once; invalid, cyclic or deleted references warn and fall back without exceptions.
- [ ] #3 Save and reload, rename, delete, duplication, prefab and copy-paste use established reference conventions; existing scenes and Portal behavior remain unchanged.
- [ ] #4 Editor and serialization tests cover the controls and lifecycle; GDD and tech-spec describe actual behavior, defaults, authoring examples and limitations.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Expose one Mirror on supported hosts with manual and linked viewport controls and validated mapping. 2. Integrate reference lifecycle and editor diagnostics with existing patterns. 3. Verify editing, serialization and runtime behavior; document supported limitations.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Added basic component controls and rename propagation for linked and bound viewport references; scene rename tests pass. Manual binding UI, overlays, diagnostics, update modes, duplication/prefab handling and full persistence validation remain outstanding.

Updated tech-spec.md with current Mirror host, viewport/binding, editor, update/cache, rendering-order, fallback and serialization contracts; verified against MirrorRenderer, MirrorViewport, ComponentSystem and editor controls. `git diff --check -- tech-spec.md` passes.

Verified editor target selection, manual vertex binding, handle dragging, linked/manual save and reload, rename and selection duplication in the focused suite. Vertex mapping remains serialized but its editor control was removed after testing because it did not rotate reflection. Remaining: reconcile the editor contract, test warning behavior for cyclic/deleted references, prefab and clipboard paths, and Portal regression.
<!-- SECTION:NOTES:END -->
