---
type: Groma Group
title: Assets and project integration
groma:
  id: scanline-web-app-assets-and-project-integration
description: Loads typed runtime data and bridges game code to project files and display settings.
---

TextAssetManager loads file-backed authored content separately from scene and prefab structures, resolving object and group fields used by runtime, parser, and NPC context. The platform file adapter uses Vite development endpoints in browser mode and Tauri commands in the desktop shell; runtime schemas validate data at key boundaries.

## Members

- [AssetLoader](../systems/quest/containers/scanline-web-app/components/assetloader.md "assetloader")
- [Platform file adapter](../systems/quest/containers/scanline-web-app/components/fileapi.md "fileapi")
- [RuntimeSchemas](../systems/quest/containers/scanline-web-app/components/runtimeschemas.md "runtimeschemas")
- [TextAssetManager](../systems/quest/containers/scanline-web-app/components/textassetmanager.md "textassetmanager")
- [DisplaySettings](../systems/quest/containers/scanline-web-app/components/displaysettings.md "displaysettings")
- [Geometry](../systems/quest/containers/scanline-web-app/components/geometry.md "geometry")
- [GroupIds](../systems/quest/containers/scanline-web-app/components/groupids.md "groupids")
- [Parallax](../systems/quest/containers/scanline-web-app/components/parallax.md "parallax")
- [Theme](../systems/quest/containers/scanline-web-app/components/theme.md "theme")
