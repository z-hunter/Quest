---
type: Groma Group
title: Engine and gameplay services
groma:
  id: scanline-web-app-engine-and-gameplay-services
description: Owns the game loop, actor movement, world queries, state, inventory, saves, and audio/visual systems.
---

Game coordinates runtime services and player input. Navigation combines world queries with path planning, including a worker path for background route work. State events, inventory, save snapshots, scripts, sound, shadows, and visual modifications implement shared gameplay behavior.

## Members

- [Game](../systems/quest/containers/scanline-web-app/components/game.md "game")
- [IGame](../systems/quest/containers/scanline-web-app/components/igame.md "igame")
- [GameActionTypes](../systems/quest/containers/scanline-web-app/components/gameactiontypes.md "gameactiontypes")
- [Animator](../systems/quest/containers/scanline-web-app/components/animator.md "animator")
- [Input](../systems/quest/containers/scanline-web-app/components/input.md "input")
- [Resolution](../systems/quest/containers/scanline-web-app/components/resolution.md "resolution")
- [ActorWorldQuery](../systems/quest/containers/scanline-web-app/components/actorworldquery.md "actorworldquery")
- [ActorNavigationService](../systems/quest/containers/scanline-web-app/components/actornavigationservice.md "actornavigationservice")
- [NavigationDebug](../systems/quest/containers/scanline-web-app/components/navigationdebug.md "navigationdebug")
- [NavigationPlanner](../systems/quest/containers/scanline-web-app/components/navigationplanner.md "navigationplanner")
- [Navigation worker](../systems/quest/containers/scanline-web-app/components/navigation-worker.md "navigation-worker")
- [Actor-aware game semantics](../systems/quest/containers/scanline-web-app/components/gamesemanticapi.md "gamesemanticapi")
- [InventoryManager](../systems/quest/containers/scanline-web-app/components/inventorymanager.md "inventorymanager")
- [SaveManager](../systems/quest/containers/scanline-web-app/components/savemanager.md "savemanager")
- [SaveState](../systems/quest/containers/scanline-web-app/components/savestate.md "savestate")
- [StateEventSystem](../systems/quest/containers/scanline-web-app/components/stateeventsystem.md "stateeventsystem")
- [ScriptEventSystem](../systems/quest/containers/scanline-web-app/components/scripteventsystem.md "scripteventsystem")
- [ScriptRegistry](../systems/quest/containers/scanline-web-app/components/scriptregistry.md "scriptregistry")
- [ScriptAPI](../systems/quest/containers/scanline-web-app/components/scriptapi.md "scriptapi")
- [ComponentSystem](../systems/quest/containers/scanline-web-app/components/componentsystem.md "componentsystem")
- [BackfaceSystem](../systems/quest/containers/scanline-web-app/components/backfacesystem.md "backfacesystem")
- [PortalSound](../systems/quest/containers/scanline-web-app/components/portalsound.md "portalsound")
- [ShadowSystem](../systems/quest/containers/scanline-web-app/components/shadowsystem.md "shadowsystem")
- [SoundManager](../systems/quest/containers/scanline-web-app/components/soundmanager.md "soundmanager")
- [ThreeDParallaxSystem](../systems/quest/containers/scanline-web-app/components/threedparallaxsystem.md "threedparallaxsystem")
- [VisualModSystem](../systems/quest/containers/scanline-web-app/components/visualmodsystem.md "visualmodsystem")
- [VisualModTypes](../systems/quest/containers/scanline-web-app/components/visualmodtypes.md "visualmodtypes")
- [Types](../systems/quest/containers/scanline-web-app/components/types.md "types")
