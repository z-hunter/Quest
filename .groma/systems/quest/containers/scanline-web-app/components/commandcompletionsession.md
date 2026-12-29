---
type: C4 Component
title: Command completion session
status: stable
groma:
  id: commandcompletionsession
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/CommandCompletionSession.ts
      symbol: CommandCompletionSession
description: Tracks candidate cycling and restores the original command edit.
---

Freezes the original input, selection range and ranked candidates. Tab inserts the prompt-aligned candidate and rotates the list. Shift+Tab inserts the top candidate and moves it into a temporary row below the prompt. Tab from that state inserts the aligned candidate and restores the normal layout. Escape restores the original edit. Game revalidates object candidates before insertion.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [src/mechanics/CommandCompletionSession.ts](../../../../../../src/mechanics/CommandCompletionSession.ts) | [src/mechanics/CommandCompletion.ts](../../../../../../src/mechanics/CommandCompletion.ts) | Cycles completion candidates | Completion result |
