---
type: C4 Component
title: Theme
status: stable
groma:
  id: theme
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/utils/Theme.ts
      symbol: Theme
description: Reads CSS theme variables for Canvas rendering.
---

Reads computed custom properties from the document root and supplies palette colors to Canvas-based editor views. The CSS variables remain the source of truth; Theme does not store or change theme settings.
