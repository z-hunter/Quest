---
type: C4 Component
title: SlmInferenceEngine
status: stable
groma:
  id: slminferenceengine
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/slm/SlmInferenceEngine.ts
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/slm/SlmInferenceEngine.ts](../../../../../../src/mechanics/slm/SlmInferenceEngine.ts) | [src/mechanics/slm/SlmInputAdapter.ts](../../../../../../src/mechanics/slm/SlmInputAdapter.ts) | Encodes NPC context | SLM input adapter |
| [src/mechanics/slm/SlmInferenceEngine.ts](../../../../../../src/mechanics/slm/SlmInferenceEngine.ts) | [src/mechanics/slm/SlmOutputAdapter.ts](../../../../../../src/mechanics/slm/SlmOutputAdapter.ts) | Decodes model output | SLM output adapter |
| [src/mechanics/slm/SlmInferenceEngine.ts](../../../../../../src/mechanics/slm/SlmInferenceEngine.ts) | [src/mechanics/slm/SlmVocabulary.ts](../../../../../../src/mechanics/slm/SlmVocabulary.ts) | Checks token vocabulary | SLM vocabulary |
| [src/mechanics/slm/SlmInferenceEngine.ts](../../../../../../src/mechanics/slm/SlmInferenceEngine.ts) | [src/mechanics/npcTypes.ts](../../../../../../src/mechanics/npcTypes.ts) | Uses NPC plan types | TypeScript |
