---
type: C4 Component
title: Browser application entry
status: stable
groma:
  id: quest-src-main
  parent: scanline-web-app
  code:
    - scanner: react
      file: src/main.tsx
    - scanner: typescript
      file: src/main.tsx
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/main.tsx](../../../../../../src/main.tsx) | [src/App.tsx](../../../../../../src/App.tsx) | Mounts application UI | React DOM |
