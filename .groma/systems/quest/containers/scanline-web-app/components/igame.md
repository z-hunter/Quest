---
type: C4 Component
title: IGame
status: stable
groma:
  id: igame
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/core/IGame.ts
description: Defines the runtime contract used by engine services and authored scripts.
---

Exposes the game operations and services that runtime systems need without coupling each consumer to the concrete Game implementation. Treat it as a shared compile-time contract rather than a separate runtime service.
