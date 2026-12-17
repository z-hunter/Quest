---
type: C4 Component
title: OllamaProvider
status: stable
groma:
  id: ollamaprovider
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/llm/OllamaProvider.ts
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/llm/OllamaProvider.ts](../../../../../../src/mechanics/llm/OllamaProvider.ts) | [src/platform/llmApi.ts](../../../../../../src/platform/llmApi.ts) | Sends Ollama requests | Platform LLM adapter |
| [src/mechanics/llm/OllamaProvider.ts](../../../../../../src/mechanics/llm/OllamaProvider.ts) | [src/mechanics/llm/ILlmProvider.ts](../../../../../../src/mechanics/llm/ILlmProvider.ts) | Implements provider contract | TypeScript interface |
| [src/mechanics/llm/OllamaProvider.ts](../../../../../../src/mechanics/llm/OllamaProvider.ts) | [src/mechanics/llm/providerPolicy.ts](../../../../../../src/mechanics/llm/providerPolicy.ts) | Applies retry and timeout policy | TypeScript |
