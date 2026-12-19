---
type: C4 Component
title: LLM request adapter
status: stable
groma:
  id: llmapi
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/platform/llmApi.ts
description: Routes model requests through browser HTTP or native Tauri IPC, including cancellation.
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/platform/llmApi.ts](../../../../../../src/platform/llmApi.ts) | [src-tauri/src/main.rs](../../../../../../src-tauri/src/main.rs) | Forwards model requests | Tauri IPC |
| [src/platform/llmApi.ts](../../../../../../src/platform/llmApi.ts) | [Anthropic Messages API](../../../../../externals/anthropic-messages-api.md "anthropic-messages-api") | Sends model requests | HTTPS JSON API |
| [src/platform/llmApi.ts](../../../../../../src/platform/llmApi.ts) | [Ollama-compatible API](../../../../../externals/ollama-compatible-api.md "ollama-compatible-api") | Sends model requests | HTTP JSON API |
