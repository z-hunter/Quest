---
type: C4 Component
title: LlmCascade
status: stable
groma:
  id: llmcascade
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/LlmCascade.ts
description: Provides optional Stage 2 player-command interpretation and validates a structured parser envelope.
---

Parser calls this stage for unresolved or retryable commands when LLM parsing is enabled. LlmCascade builds context-aware prompts, sends requests through ILlmProvider, parses JSON, and validates the returned envelope before returning it to Parser. Parser remains responsible for target resolution, action execution, clarification state, and the final response.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/LlmCascade.ts](../../../../../../src/mechanics/LlmCascade.ts) | [src/mechanics/llm/ILlmProvider.ts](../../../../../../src/mechanics/llm/ILlmProvider.ts) | Sends model requests | LLM provider contract |
| [src/mechanics/LlmCascade.ts](../../../../../../src/mechanics/LlmCascade.ts) | [src/mechanics/llm/llmJson.ts](../../../../../../src/mechanics/llm/llmJson.ts) | Parses model JSON | JSON normalization |
| [src/mechanics/LlmCascade.ts](../../../../../../src/mechanics/LlmCascade.ts) | [src/contracts/runtimeSchemas.ts](../../../../../../src/contracts/runtimeSchemas.ts) | Validates parser envelopes | Runtime schemas |
| [src/mechanics/LlmCascade.ts](../../../../../../src/mechanics/LlmCascade.ts) | [src/core/TextAssetManager.ts](../../../../../../src/core/TextAssetManager.ts) | Loads prompt assets | Text assets |
| [src/mechanics/LlmCascade.ts](../../../../../../src/mechanics/LlmCascade.ts) | [src/mechanics/compactRecord.ts](../../../../../../src/mechanics/compactRecord.ts) | Compacts LLM fallback context | TypeScript |
| [src/mechanics/LlmCascade.ts](../../../../../../src/mechanics/LlmCascade.ts) | [src/mechanics/parserTypes.ts](../../../../../../src/mechanics/parserTypes.ts) | Uses parser result types | TypeScript |
