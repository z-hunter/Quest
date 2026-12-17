---
id: TASK-9
title: '[Quest] Remove synchronous CRT luma readback'
status: To Do
assignee: []
created_date: '2026-12-17T00:55:02Z'
updated_date: '2026-12-17T03:43:34Z'
labels: []
dependencies: []
references:
  - >-
    https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices
documentation:
  - src/core/Game.ts
  - src/core/Input.ts
  - tech-spec.md
priority: medium
type: spike
ordinal: 8000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The pinned CRT breathing path performs a synchronous GPU readback that stalls the main thread and measurably lowers frame rate. The root cause is confirmed; implementation is pending. Quest pins `scanline-virtual-screen` 2.1.9 at commit `8f7fc6558389385ba78f866911d4a9d2775f53f9`.

Quest calls `virtualScreen.render(bufferCanvas, ..., [], true)` every game frame (`src/core/Game.ts`). In the pinned SVS `CRTFilter`, each new source frame schedules a 1×1 luma-FBO readback; `updateRasterScale()` consumes it on the next render through synchronous `gl.readPixels()`. That call can wait for prior GPU work and stalls the main thread. The resulting `rasterScale` drives both the CRT shader and pointer mapping (`src/core/Input.ts`).

Measurements and experiments:
- Debug API measurements on `box3d.json` in automated Chromium: breathing off 60 FPS, pinned implementation on about 53.5 FPS. These establish the regression direction; they do not reproduce the user's exact Chrome profile or their reported 35 FPS.
- A 16×16 Canvas 2D estimate using `getImageData()` was also synchronous in this path: approximately 16 ms per call, with 56–57 FPS. That experiment was reverted; Canvas readback is not a suitable per-frame replacement.
- A separate WebGL2 PBO/fence proof of concept completed 240/240 reads with one-frame latency; submission was about 0.3 ms p95 and 3.4 ms max. This tested the API in an isolated context, not an integrated CRT implementation.
- The current pinned CRT requests WebGL1. The source maps measured luma directly to `rasterScale`; no temporal smoothing is applied there. Keep the last completed scale shared by rendering and hit-testing while a readback is pending.

Candidates (rough effort estimates, preliminary ±50%; include implementation and focused validation, not broad device-matrix testing):
- Separate WebGL2 luma context: 1–3 engineer-days. Keeps existing WebGL1 CRT shaders, but uploads the 420×300 RGBA source a second time (about 30 MB/s at 60 FPS) and creates another GPU context. Needs a defined fallback when WebGL2 is unavailable.
- Migrate the full CRTFilter to WebGL2: 4–8 engineer-days. Avoids duplicate upload and keeps luma in the render context, but ports all shader variants and checks FBO precision/half-float behavior. WebGL1-only devices would use the existing Canvas 2D passthrough unless a second shader implementation is maintained.

Next step: prototype the separate luma context and measure integrated FPS in Chrome. Proceed with a full CRTFilter migration only if the duplicate upload/context cost defeats the gain or broader WebGL2 work is independently justified.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Luma readback no longer blocks the render thread while waiting for GPU completion.
- [ ] #2 While a readback is pending, rendering and pointer mapping use the same last completed raster scale.
- [ ] #3 The integrated CRT path is measured in Chrome against the pinned implementation, and results guide whether the separate WebGL2 luma context is sufficient.
- [ ] #4 A fallback preserves CRT and pointer behavior on WebGL1-only or WebGL2-unavailable devices.
- [ ] #5 Focused validation covers asynchronous readback completion, pending-frame scale consistency, and the fallback path.
<!-- AC:END -->
