---
type: C4 Component
title: SceneCamera
status: stable
groma:
  id: scenecamera
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/scene/SceneCamera.ts
description: Updates player-follow camera state
---

Scene.update() calls updateSceneCamera each tick with retained centering directions. The module follows the player within screen-space deadzones, accounting for player parallax, hysteresis, scene camera bounds, and smoothing; it also applies optional auto-zoom and suspends or resumes follow while the editor holds the camera. It updates Scene's visual camera and instantaneous collisionCamera snapshot; getPlayerCameraOffsetY is also used when Scene snaps the camera to the player. SceneRenderer reads Scene camera state for drawing, while Scene uses collisionCamera for navigation and walkability where appropriate.
