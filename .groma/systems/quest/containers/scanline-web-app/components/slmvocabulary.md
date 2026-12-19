---
type: C4 Component
title: SlmVocabulary
status: stable
groma:
  id: slmvocabulary
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/slm/SlmVocabulary.ts
  technology: TypeScript token schema
description: Defines stable token IDs shared by the local NPC model pipeline
---

Defines the numeric IDs for sequence markers, NPC actions, spatial relations, state flags, and the base range for dynamic entity references. SlmInputAdapter uses the IDs to encode NPC context and build the entity mapping; SlmOutputAdapter interprets model output against that mapping. SlmInferenceEngine checks the vocabulary version and SHA-256 against the model manifest, while tests ensure the training pipeline uses the same token table and hash.
