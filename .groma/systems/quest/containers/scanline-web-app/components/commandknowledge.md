---
type: C4 Component
title: Command knowledge
status: stable
groma:
  id: commandknowledge
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/CommandKnowledge.ts
description: Learns accepted command forms and player-disclosed object titles.
---

Learns expressions and object-slot templates from the final accepted player plan. Counts and last-use positions survive save and restore. For fixed scene-state commands, it records the accepted wording and supported word order for that scene. Player messages and explicit title insertion disclose scene objects by scene and object identity. Inventory disclosures use a separate scope. Game checks current visibility and titles before offering names.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/CommandKnowledge.ts](../../../../../../src/mechanics/CommandKnowledge.ts) | [src/mechanics/parserLanguage.ts](../../../../../../src/mechanics/parserLanguage.ts) | Matches player verb forms | Parser lexicon |
