---
type: Groma Group
title: Engine and gameplay services
groma:
  id: scanline-web-app-engine-and-gameplay-services
description: Owns runtime coordination, navigation, world queries, state, inventory, saves, scripting, and visual effects.
---

Game coordinates runtime services and player input. Navigation combines world queries with path planning, including background worker execution. State events, inventory, save snapshots, scripts, shadows, and visual modifications implement shared gameplay behavior; audio playback and portal sounds are documented as a separate group.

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
- [ShadowSystem](../systems/quest/containers/scanline-web-app/components/shadowsystem.md "shadowsystem")
- [VisualModSystem](../systems/quest/containers/scanline-web-app/components/visualmodsystem.md "visualmodsystem")
- [VisualModTypes](../systems/quest/containers/scanline-web-app/components/visualmodtypes.md "visualmodtypes")
- [Types](../systems/quest/containers/scanline-web-app/components/types.md "types")
