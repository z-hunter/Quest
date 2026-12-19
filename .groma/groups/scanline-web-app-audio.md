---
type: Groma Group
title: Audio
description: Provides spatial playback and portal-transition sounds.
groma:
  id: scanline-web-app-audio
---

SoundManager owns the Web Audio playback graph, attached 2.5D positioning, scene acoustics, and script-facing controls. PortalSound adapts portal entry and exit events into managed sounds and stops scene-bound sounds when scenes deactivate.

## Members

- [SoundManager](../systems/quest/containers/scanline-web-app/components/soundmanager.md "soundmanager")
- [PortalSound](../systems/quest/containers/scanline-web-app/components/portalsound.md "portalsound")
