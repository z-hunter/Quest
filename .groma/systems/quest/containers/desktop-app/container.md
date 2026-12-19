---
type: C4 Container
title: Tauri desktop host
status: stable
groma:
  id: desktop-app
  parent: quest
  technology: Tauri 2, Rust, WebView
description: Hosts the web UI in a native WebView and implements file, watcher, and LLM IPC commands.
---

The optional desktop shell runs the web application in a Tauri WebView. Rust commands validate paths and provide project-file operations, file-change events, and Anthropic/Ollama request forwarding. The frontend calls these commands through Tauri IPC when packaged.
