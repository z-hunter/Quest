---
type: C4 Component
title: React application shell
status: stable
groma:
  id: app
  parent: scanline-web-app
  code:
    - scanner: react
      file: src/App.tsx
    - scanner: typescript
      file: src/App.tsx
      symbol: App
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/App.tsx](../../../../../../src/App.tsx) | [src/components/GameCanvas.tsx](../../../../../../src/components/GameCanvas.tsx) | Displays game surface | React |
| [src/App.tsx](../../../../../../src/App.tsx) | [src/components/UIOverlay.tsx](../../../../../../src/components/UIOverlay.tsx) | Mounts gameplay overlay | React |
| [src/App.tsx](../../../../../../src/App.tsx) | [src/components/inventory/PlayerInventoryPanel.tsx](../../../../../../src/components/inventory/PlayerInventoryPanel.tsx) | Mounts player inventory | React |
