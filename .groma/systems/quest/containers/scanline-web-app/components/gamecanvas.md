---
type: C4 Component
title: GameCanvas
status: stable
groma:
  id: gamecanvas
  parent: scanline-web-app
  code:
    - scanner: react
      file: src/components/GameCanvas.tsx
    - scanner: typescript
      file: src/components/GameCanvas.tsx
      symbol: GameCanvas
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/GameCanvas.tsx](../../../../../../src/components/GameCanvas.tsx) | [src/hooks/useGame.ts](../../../../../../src/hooks/useGame.ts) | Initializes game instance | React hook |
| [src/components/GameCanvas.tsx](../../../../../../src/components/GameCanvas.tsx) | [src/core/Resolution.ts](../../../../../../src/core/Resolution.ts) | Reads base canvas dimensions | TypeScript module |

## Derived relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/components/GameCanvas.tsx](../../../../../../src/components/GameCanvas.tsx) | [src/App.tsx](../../../../../../src/App.tsx) | Invokes supplied callback: onGameInit | react |
