---
type: C4 Component
title: ParserLanguage
status: stable
groma:
  id: parserlanguage
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/parserLanguage.ts
  technology: TypeScript parser helpers and asset contracts
description: Defines parser language data contracts and deterministic text normalization rules
---

Defines the parser lexicon and intent-training asset shapes, and applies the lexicon rules used to recognize command aliases and clean player targets. Its helpers also extract spatial relations and item, recipient, or container arguments for LOOK, EXAMINE, TAKE, GIVE, and PUT commands. Parser uses these rules in deterministic Stage 1.1; NlpCascade normalizes the target after intent classification. TextAssetManager loads the authored lexicon and training data that conform to these contracts.
