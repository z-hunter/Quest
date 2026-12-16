---
type: C4 Component
title: PortalSound
status: stable
groma:
  id: portalsound
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/systems/PortalSound.ts
description: Plays and cleans up sounds for portal transitions.
---

Maps portal entry and exit sound settings to SoundManager playback, tracking handles so sounds can be stopped when their scene is no longer active.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/systems/PortalSound.ts](../../../../../../src/systems/PortalSound.ts) | [src/systems/SoundManager.ts](../../../../../../src/systems/SoundManager.ts) | Plays and stops portal audio | Sound manager |
