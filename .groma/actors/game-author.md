---
type: C4 Actor
title: Game Author
status: stable
groma:
  id: game-author
---

Uses the integrated scene and sprite editors, game scripts, and project files to create and maintain a game.

## Relationships

| Source | Target | Description | Technology |
| --- | --- | --- | --- |
| [Game Author](game-author.md "game-author") | [src/App.tsx](../../src/App.tsx) | Authors game content | Scene and sprite editor |
| [Game Author](game-author.md "game-author") | [Vetool sprite authoring utility](../systems/quest/containers/quest-vetool/container.md "quest-vetool") | Prepares sprite sheets | Video sprite tool |
| [Game Author](game-author.md "game-author") | [src/vetool.tsx](../../src/vetool.tsx) | Prepares sprite sheets | Video sprite tool |
