---
type: C4 Component
title: AnthropicProvider
status: stable
groma:
  id: anthropicprovider
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/llm/AnthropicProvider.ts
      symbol: AnthropicProvider
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/llm/AnthropicProvider.ts](../../../../../../src/mechanics/llm/AnthropicProvider.ts) | [src/platform/llmApi.ts](../../../../../../src/platform/llmApi.ts) | Sends Anthropic requests | Platform LLM adapter |
| [src/mechanics/llm/AnthropicProvider.ts](../../../../../../src/mechanics/llm/AnthropicProvider.ts) | [src/mechanics/llm/ILlmProvider.ts](../../../../../../src/mechanics/llm/ILlmProvider.ts) | Implements provider contract | TypeScript interface |
| [src/mechanics/llm/AnthropicProvider.ts](../../../../../../src/mechanics/llm/AnthropicProvider.ts) | [src/mechanics/llm/providerPolicy.ts](../../../../../../src/mechanics/llm/providerPolicy.ts) | Applies retry and timeout policy | TypeScript |
