---
type: Groma Group
title: Application shell
groma:
  id: scanline-web-app-application-shell
description: Composes the browser user experience and connects React UI to the engine.
---

App mounts the central game surface and conditionally exposes inventory, scene editor, and sprite editor panels. GameCanvas owns initialization of the game instance; overlays and hooks connect runtime state to the UI.

## Members

- [React application shell](../systems/quest/containers/scanline-web-app/components/app.md "app")
- [Browser application entry](../systems/quest/containers/scanline-web-app/components/quest-src-main.md "quest-src-main")
- [GameCanvas](../systems/quest/containers/scanline-web-app/components/gamecanvas.md "gamecanvas")
- [UIOverlay](../systems/quest/containers/scanline-web-app/components/uioverlay.md "uioverlay")
- [Console](../systems/quest/containers/scanline-web-app/components/console.md "console")
- [ConsoleOverlay](../systems/quest/containers/scanline-web-app/components/consoleoverlay.md "consoleoverlay")
- [EditorStore](../systems/quest/containers/scanline-web-app/components/editorstore.md "editorstore")
- [UseGame](../systems/quest/containers/scanline-web-app/components/usegame.md "usegame")
- [UseFileWatcher](../systems/quest/containers/scanline-web-app/components/usefilewatcher.md "usefilewatcher")
- [PlayerInventoryPanel](../systems/quest/containers/scanline-web-app/components/playerinventorypanel.md "playerinventorypanel")
- [InventoryEntityCanvas](../systems/quest/containers/scanline-web-app/components/inventoryentitycanvas.md "inventoryentitycanvas")
