---
type: Groma Flow
title: Player command execution
groma:
  id: player-command-execution
---

A player enters text in the game UI; the game runtime passes it to the parser for resolution.

## Steps

| From | To | Action |
| --- | --- | --- |
| [Player](../actors/player.md "player") | [React application shell](../systems/quest/containers/scanline-web-app/components/app.md "app") | Enter a command |
| [React application shell](../systems/quest/containers/scanline-web-app/components/app.md "app") | [GameCanvas](../systems/quest/containers/scanline-web-app/components/gamecanvas.md "gamecanvas") | Show the game surface |
| [GameCanvas](../systems/quest/containers/scanline-web-app/components/gamecanvas.md "gamecanvas") | [UseGame](../systems/quest/containers/scanline-web-app/components/usegame.md "usegame") | Initialize runtime |
| [UseGame](../systems/quest/containers/scanline-web-app/components/usegame.md "usegame") | [Game](../systems/quest/containers/scanline-web-app/components/game.md "game") | Create game instance |
| [Game](../systems/quest/containers/scanline-web-app/components/game.md "game") | [Parser](../systems/quest/containers/scanline-web-app/components/parser.md "parser") | Resolve command |
