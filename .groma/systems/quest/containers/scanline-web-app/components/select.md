---
type: C4 Component
title: Select
status: stable
groma:
  id: select
  parent: scanline-web-app
  code:
    - scanner: react
      file: src/components/common/Select.tsx
    - scanner: typescript
      file: src/components/common/Select.tsx
      symbol: Select
  technology: React
description: Reusable dropdown UI control
---

Shared dropdown select component used across editor property panels and hierarchy UI. Supports optional inline filtering, keyboard navigation, and automatic top/bottom placement.

## Derived relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/HierarchyPanel.tsx](../../../../../../src/components/editor/HierarchyPanel.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/ActorProperties.tsx](../../../../../../src/components/editor/properties/ActorProperties.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/Box3DProperties.tsx](../../../../../../src/components/editor/properties/Box3DProperties.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/EntityProperties.tsx](../../../../../../src/components/editor/properties/EntityProperties.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/FolderProperties.tsx](../../../../../../src/components/editor/properties/FolderProperties.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/MultiSelectionProperties.tsx](../../../../../../src/components/editor/properties/MultiSelectionProperties.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/QuadProperties.tsx](../../../../../../src/components/editor/properties/QuadProperties.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/SceneProperties.tsx](../../../../../../src/components/editor/properties/SceneProperties.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/SectionComponents.tsx](../../../../../../src/components/editor/properties/SectionComponents.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/SectionIdentity.tsx](../../../../../../src/components/editor/properties/SectionIdentity.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/SectionMisc.tsx](../../../../../../src/components/editor/properties/SectionMisc.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/SectionScriptEvents.tsx](../../../../../../src/components/editor/properties/SectionScriptEvents.tsx) | Invokes supplied callback: onChange | react |
| [src/components/common/Select.tsx](../../../../../../src/components/common/Select.tsx) | [src/components/editor/properties/WalkboxProperties.tsx](../../../../../../src/components/editor/properties/WalkboxProperties.tsx) | Invokes supplied callback: onChange | react |
