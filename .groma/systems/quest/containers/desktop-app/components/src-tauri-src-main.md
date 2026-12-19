---
type: C4 Component
title: Tauri command host
status: stable
groma:
  id: src-tauri-src-main
  parent: desktop-app
  code:
    - scanner: rust
      file: src-tauri/src/main.rs
description: Registers Tauri IPC commands for project files, file events, and model requests.
---

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src-tauri/src/main.rs](../../../../../../src-tauri/src/main.rs) | [Anthropic Messages API](../../../../../externals/anthropic-messages-api.md "anthropic-messages-api") | Forwards model requests | HTTPS JSON API |
| [src-tauri/src/main.rs](../../../../../../src-tauri/src/main.rs) | [Ollama-compatible API](../../../../../externals/ollama-compatible-api.md "ollama-compatible-api") | Forwards model requests | HTTP JSON API |
| [src-tauri/src/main.rs](../../../../../../src-tauri/src/main.rs) | [src/main.tsx](../../../../../../src/main.tsx) | Hosts frontend WebView | Tauri 2 |
