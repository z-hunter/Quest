---
type: C4 Component
title: CreateLlmProvider
status: stable
groma:
  id: createllmprovider
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/llm/createLlmProvider.ts
      symbol: createLlmProvider
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/llm/createLlmProvider.ts](../../../../../../src/mechanics/llm/createLlmProvider.ts) | [src/mechanics/llm/AnthropicProvider.ts](../../../../../../src/mechanics/llm/AnthropicProvider.ts) | Creates Anthropic provider | Provider factory |
| [src/mechanics/llm/createLlmProvider.ts](../../../../../../src/mechanics/llm/createLlmProvider.ts) | [src/mechanics/llm/OllamaProvider.ts](../../../../../../src/mechanics/llm/OllamaProvider.ts) | Creates Ollama provider | Provider factory |
