---
type: C4 Component
title: QuadProperties
status: stable
groma:
  id: quadproperties
  parent: scanline-web-app
  code:
    - scanner: react
      file: src/components/editor/properties/QuadProperties.tsx
    - scanner: typescript
      file: src/components/editor/properties/QuadProperties.tsx
      symbol: QuadProperties
---

## Derived relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/editor/properties/QuadProperties.tsx](../../../../../../src/components/editor/properties/QuadProperties.tsx) | [src/components/editor/properties/PropertiesPanel.tsx](../../../../../../src/components/editor/properties/PropertiesPanel.tsx) | Invokes supplied callbacks: applyPolygonScaleDraft, translateQuadTo | react |

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/editor/properties/QuadProperties.tsx](../../../../../../src/components/editor/properties/QuadProperties.tsx) | [src/entities/QuadObject.ts](../../../../../../src/entities/QuadObject.ts) | Edits quad properties in UI | React |
