---
type: C4 Component
title: TextAssetManager
status: stable
groma:
  id: textassetmanager
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/core/TextAssetManager.ts
description: Loads and resolves authored scene, object, NPC, parser, and system text data.
---

Reads file-backed text assets and resolves individual and group values for runtime use. Parser cascades use prompt and language assets; player and NPC world-model builders use authored names, descriptions, semantic tags, lore, memories, and objectives as context.
