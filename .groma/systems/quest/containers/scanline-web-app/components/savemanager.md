---
type: C4 Component
title: SaveManager
status: stable
groma:
  id: savemanager
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/SaveManager.ts
  technology: TypeScript
description: Saves and loads game state snapshots
---

Handles saving and restoring game state snapshots (delta-compressed scene state, inventory, flags) to project storage via fileApi and saveState.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/SaveManager.ts](../../../../../../src/systems/SaveManager.ts) | [src/platform/fileApi.ts](../../../../../../src/platform/fileApi.ts) | Reads and writes save files | Platform I/O |
| [src/systems/SaveManager.ts](../../../../../../src/systems/SaveManager.ts) | [src/systems/saveState.ts](../../../../../../src/systems/saveState.ts) | Serializes and migrates save deltas | TypeScript |
| [src/systems/SaveManager.ts](../../../../../../src/systems/SaveManager.ts) | [src/mechanics/CommandKnowledge.ts](../../../../../../src/mechanics/CommandKnowledge.ts) | Persists command knowledge | SaveState v1 |
