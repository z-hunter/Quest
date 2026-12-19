---
type: C4 Component
title: NlpCascade
status: stable
groma:
  id: nlpcascade
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/NlpCascade.ts
description: Provides the NLP.js fallback stage for player input and returns a parser envelope or handoff.
---

Parser invokes this stage after deterministic command matching does not resolve an input. NlpCascade classifies supported intents and normalizes targets using parser language rules; its result returns to Parser for target resolution and execution.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/NlpCascade.ts](../../../../../../src/mechanics/NlpCascade.ts) | [src/mechanics/parserLanguage.ts](../../../../../../src/mechanics/parserLanguage.ts) | Normalizes parser targets | Parser language rules |
| [src/mechanics/NlpCascade.ts](../../../../../../src/mechanics/NlpCascade.ts) | [src/core/TextAssetManager.ts](../../../../../../src/core/TextAssetManager.ts) | Loads NLP training data | Text assets |
| [src/mechanics/NlpCascade.ts](../../../../../../src/mechanics/NlpCascade.ts) | [src/mechanics/parserTypes.ts](../../../../../../src/mechanics/parserTypes.ts) | Uses NLP parse types | TypeScript |
