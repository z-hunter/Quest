---
type: C4 Component
title: Command completion
status: stable
groma:
  id: commandcompletion
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/CommandCompletion.ts
description: Builds ranked command suggestions from learned forms and currently known titles.
---

Ranks the next word or full object title at the caret using accepted expressions, learned templates and the parser lexicon. It keeps connectors separate from names and completes a partially typed multiword title without repeating earlier words. Scene-specific continuations are filtered by scene ID. Game supplies the currently available disclosed titles. The result contains a replacement range and up to ten candidates.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/CommandCompletion.ts](../../../../../../src/mechanics/CommandCompletion.ts) | [src/mechanics/CommandKnowledge.ts](../../../../../../src/mechanics/CommandKnowledge.ts) | Reads learned command forms | Knowledge state |
