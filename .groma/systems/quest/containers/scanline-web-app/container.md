---
type: C4 Container
title: Game and editor web application
status: stable
groma:
  id: scanline-web-app
  parent: quest
  technology: React, TypeScript, Vite, HTML Canvas
description: Runs the game, text and NPC interaction, and integrated scene and sprite editors.
---

The primary React application starts in src/main.tsx and mounts App. GameCanvas owns the game runtime; React panels expose the scene and sprite editors. The runtime manages scenes, spatial entities, rendering, movement, inventory, saves, and scripted events. Player text commands pass through deterministic parsing and optional NLP/LLM resolution; NPC plans use the same actor-aware game operations. Platform adapters handle project file access and model requests for browser and Tauri modes. Scene, script, sprite, text, and settings data remain project files.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [Game and editor web application](container.md "scanline-web-app") | [Scanline Virtual Screen](../../../../externals/scanline-virtual-screen.md "scanline-virtual-screen") | Uses virtual display effects | JavaScript package |
