---
type: C4 Component
title: ParserCommands
status: stable
groma:
  id: parsercommands
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/parserCommands.ts
  technology: TypeScript
description: Matches authored parser commands and resolves scoped overrides
---

Command specs are authored as indexed JSON assets and loaded and normalized by TextAssetManager. During loading, buildParserCommandCatalog filters duplicate IDs, conflicting phrases within overlapping scene scopes, and duplicate override keys. Parser uses matchParserCommandSpec to prefer scene-local commands over global ones, match the longest phrase, and extract argument values for an authored command plan. ActorCommandExecutor uses scene-membership and override lookups when executing actor-authored commands and applying LOOK/EXAMINE overrides. This component handles command matching and catalog rules; asset loading and target resolution remain with their respective callers.
