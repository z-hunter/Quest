---
type: C4 Component
title: Triggerbox
status: stable
groma:
  id: triggerbox
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/entities/Triggerbox.ts
      symbol: Triggerbox
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/entities/Triggerbox.ts](../../../../../../src/entities/Triggerbox.ts) | [src/entities/PolygonObject.ts](../../../../../../src/entities/PolygonObject.ts) | Extends polygon object | TypeScript class |
| [src/entities/Triggerbox.ts](../../../../../../src/entities/Triggerbox.ts) | [src/entities/TriggerComponents.ts](../../../../../../src/entities/TriggerComponents.ts) | Normalizes Triggerbox components | Load and serialization hooks |
