---
type: C4 Component
title: Command title insertion
status: stable
groma:
  id: commandtitleinsertion
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/CommandTitleInsertion.ts
      symbol: insertCommandTitle
description: Inserts the title of a clicked object into the command line.
---

Replaces the current argument or selection, preserving surrounding text. It uses parser language rules to avoid duplicated articles and adds AT after a bare LOOK. Game resolves the scene or inventory target, inserts its title and records the disclosure. This path can introduce a previously unknown title.
