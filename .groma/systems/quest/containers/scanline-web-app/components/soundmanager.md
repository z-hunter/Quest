---
type: C4 Component
title: SoundManager
status: stable
groma:
  id: soundmanager
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/SoundManager.ts
description: Plays spatial and attached audio with scene-level acoustic effects.
---

Owns Web Audio playback, 2.5D listener and source positioning, attached-sound updates, and scene acoustic settings. ScriptAPI exposes playback and effect controls; Game updates attached sounds during runtime.
