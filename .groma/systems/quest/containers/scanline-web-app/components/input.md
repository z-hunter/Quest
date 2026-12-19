---
type: C4 Component
title: Input
status: stable
groma:
  id: input
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/core/Input.ts
      symbol: Input
  technology: TypeScript
description: Keyboard, mouse, and pointer input abstraction
---

Captures keyboard, mouse, and pointer events on the game Canvas and maps screen coordinates into game design space using Resolution.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/core/Input.ts](../../../../../../src/core/Input.ts) | [src/core/Resolution.ts](../../../../../../src/core/Resolution.ts) | Reads design resolution for input | TypeScript module |
