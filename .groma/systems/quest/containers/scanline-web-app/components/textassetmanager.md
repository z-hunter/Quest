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

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/core/TextAssetManager.ts](../../../../../../src/core/TextAssetManager.ts) | [src/mechanics/parserCommands.ts](../../../../../../src/mechanics/parserCommands.ts) | Builds command catalog | TypeScript |
| [src/core/TextAssetManager.ts](../../../../../../src/core/TextAssetManager.ts) | [src/mechanics/npcState.ts](../../../../../../src/mechanics/npcState.ts) | Materializes authored objectives | TypeScript |
| [src/core/TextAssetManager.ts](../../../../../../src/core/TextAssetManager.ts) | [src/mechanics/parserLanguage.ts](../../../../../../src/mechanics/parserLanguage.ts) | Uses parser asset contracts | Parser lexicon and training schemas |
