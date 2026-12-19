# Scripting System Guide

The Scanline Engine supports a hot-reloadable scripting system for gameplay logic and debug tools. This guide covers the basics of creating scripts, attaching them to objects, and using the API.

## Chapter 1: How to Create Your First Script

In this tutorial, we will create a simple script that moves an actor when a player steps on a trigger.

### 1.1 Create the Script File

Scripts are written in TypeScript and placed in the `src/scripts/` directory. They are automatically loaded at startup.

Create a new file called `my_first_script.ts` in `src/scripts/`:

```typescript
import { ScriptRegistry } from '../core/ScriptRegistry';

// Register the script with a unique ID ('my_first_script')
ScriptRegistry.register('my_first_script', ({ api }) => {
  api.log('Trigger activated! Moving the hero...');

  // Get the actor named 'hero'
  const hero = api.getActor('hero');
  
  if (hero) {
    // Make the hero walk to a specific coordinate
    hero.walkTo(200, 150);
  } else {
    api.log('Hero not found!');
  }
});
```

### 1.2 Attach the Script in the Editor

Now that the script is registered, you need to attach it to an object in your scene so it can be executed.

1. Open the **Scene Editor** (press `F1` in-game).
2. Create or select a **TriggerBox** object in the Hierarchy Panel.
3. In the Properties Panel for the TriggerBox, find the **script** property.
4. Enter `my_first_script` (the exact ID you used in `ScriptRegistry.register`).
5. Save the scene.

### 1.3 Test the Script

1. Return to the game view.
2. Walk the hero into the TriggerBox.
3. The console will display *"Trigger activated! Moving the hero..."* and the hero will automatically walk to coordinates (200, 150).

> **Tip:** You can also test the script manually without a TriggerBox by opening the in-game console (`~`) and typing: `RUN my_first_script`

---

## Chapter 2: API Reference

The `ScriptContext` provides access to `game`, `entity`, `api`, and `args`.

### Script Context vs. Browser Console

A normal gameplay script should only use what is passed in `ScriptContext` (`game`, `entity`, `api`, `game.sceneManager.currentScene`, `api.getEntity(name)`, `api.getActor(name)`, `api.getQuad(name)`, `scene.findEntity(name)`). Calls like `Hero.walkTo(100, 100)` rely on `window` debug globals for the browser console and should not be used in gameplay scripts.

Scripts attached through **Script Events** can declare positional parameters after the context. Enter comma-separated values in **Params**: numbers such as `0.95`, booleans `true`/`false`, or strings in single or double quotes such as `"window_near"`. For example, `0.95, "window_near", true` calls `register('my_event', (context, threshold, objectId, enabled) => ...)` with a number, string, and boolean. The full list is also available as `context.params`. By default, the number of parameters is limited by the function's declared positional parameters after the context; extra values produce a console warning and the event is skipped. Scripts that accept a rest parameter can opt into an unlimited count with `ScriptRegistry.register('my_event', fn, Infinity)`.

Scripts can subscribe to scene entry with `ScriptRegistry.onSceneEnter('my_script', handler)`. When a scene is entered, the handler runs for each scene object already bound to `my_script` in Script Events. It receives the same `ScriptContext` and Params as that object's binding. This is useful for reconciling derived state after loading or returning to a scene; it does not add another Script Events row or run the normal event handler.

| Method                 | Description                                             |
| :--------------------- | :------------------------------------------------------ |
| `api.log(message)`     | Prints a message to the in-game console.                |
| `api.text(key, params?)` | Returns a localized/service string from the system TA by key (does not print it). |
| `api.wait(ms)`         | Async helper that resolves after `ms` game-time milliseconds. Automatically pauses if scene is inactive. |
| `api.setTimeout(fn, ms)` / `api.clearTimeout(id)` | Scene-bound timeout timers. |
| `api.setInterval(fn, ms)` / `api.clearInterval(id)` | Scene-bound interval timers. |
| `api.makeGlobal()`     | Declares the script as global, meaning its timers will continue ticking regardless of the active scene. |
| `api.getQuad(name)`    | Returns a `QuadObject` by name, or `null`.              |
| `api.getActor(name)`   | Returns an `Actor` instance by name, or `null`.         |
| `api.getEntity(name)`  | Returns a generic `Entity` instance by name, or `null`. |
| `api.transferActor(actorName, targetSceneId, targetEntryId?)` | Transfers an Actor to another scene via `SceneManager.transferActorToScene`. |
| `api.saveCheckpoint()` | Saves the current scene state to the Undo History.      |
| `api.setWorldChanged(reason?)` | Marks a meaningful world change for NPCs in the scene bound to this script. Pending plans replan after their current action, movement, or wait barrier, regardless of `interruptOn`; it does not immediately cancel movement. Global scripts remain bound to their original scene. The optional `reason` is currently not included in NPC context. |
| `api.setVisual(target, partial)` | Sets base visual properties in engine units; target is an Entity/Actor or Quad. |
| `api.setVisualMod(target, partial)` | Patches `enabled`, `blockExternal`, or `modifiers` on the target's single VisualMod component. |

Visual Mod component modifiers use percentage points for opacity, brightness, saturation, and contrast; blur uses pixels and hue shift uses degrees. For example, `{ brightness: 20, blur: 2 }` adds 20 percentage points of brightness and 2 px of blur to overlapping renderable objects. The source/target geometry, blocker behavior, and overlap rules are documented in [Dynamic Visual Mods](docs/dynamic-visual.md).

Pass the script context’s `scene` to `api.getState`, `api.setState`, or `api.setVisualMod` to work with components on the scene root. A root boolean State handler can call `api.setVisualMod(scene, { enabled: args.value === true })`. The `state:<id>` and `state:<id>=<value>` event keys also apply to root State components.

### 2.0 `game` Runtime API & Current Scene

`game` (`Game.instance`) is the core runtime API used by scripts, the parser, and component systems:

- `game.showMessage(text)` / `game.log(text)`: Prints a message to the in-game console / console buffer.
- `game.text(key, params?)`: Returns a string from the system TA by key.
- `game.playSound(filename)`: Plays a sound from `public/sounds`.
- `game.inventory`: Array of items in the player's inventory.
- `game.sceneManager.currentScene`: Reference to the active scene.
- `game.sceneManager.switchTo(sceneId)` / `game.sceneManager.transferActorToScene(actor, targetSceneId, options?)`: Scene switching and centralized actor transfer (including inventory/spatial-owned descendants).
- `game.look(target?)`, `game.take(target?)`, `game.showInventory()`, `game.goTo(target?)`: Semantic APIs returning a **structured outcome** (`{ status: 'ok' | 'failed' | 'needs_clarification' | 'escalate', code, message, data, effects, recoverable }`).
  - `game.goTo(target?)` resolves loaded scenes (`id`, `name`, TA `title`) via visible `Exit` (or `switchTo` fallback) or navigates the player to a current-scene object via `ActorNavigationService`; it handles local physical navigation, not high-level story conditions.

Useful `scene` (`game.sceneManager.currentScene`) members:

- `scene.findEntity(name)`: Finds an object by `id`, `customName`, or TA `title`.
- `scene.resolveTarget(targetStr)`: Resolves a target by `id`, `#group`, or mixed target list.
- `scene.activeSubscene` / `scene.player`: Active subscene state and player actor reference.
- `scene.setTextRedirect(field, targetField)` / `scene.clearTextRedirect(field)`: Runtime TA field redirection (e.g. redirecting `description` to `description_evening`). Saved with the game state; falls back to the standard field if missing.

### 2.1 QuadObject Methods

| Method                            | Description                                                                                                             |
| :-------------------------------- | :---------------------------------------------------------------------------------------------------------------------- |
| `quad.setVertex(idx, x?, y?, p?)` | Updates vertex properties. Returns `true` if successful, `false` if bound/invalid. Pass `undefined` to skip a property. |

### 2.2 Entity Properties (Common for all objects)

| Property          | Type      | Description                                                       |
| :---------------- | :-------- | :---------------------------------------------------------------- |
| `x`, `y`          | `number`  | World coordinates. Setters automatically update the Scene Editor. |
| `scale`           | `number`  | Object scale factor.                                              |
| `parallax`        | `number`  | Depth plane factor (1.0 = Default, <1.0 = Far, >1.0 = Near).      |
| `width`, `height` | `number`  | Visual dimensions (scaled by model scale and depth).              |
| `visible`         | `boolean` | Toggles rendering.                                                |
| `disabled`        | `boolean` | Disables interaction/updates.                                     |
| `locked`          | `boolean` | Locks the object in the editor.                                   |
| `layer`           | `number`  | Render/hierarchy layer.                                           |
| `groupID`         | `string`  | Group tag (e.g. `'#tag'`).                                        |
| `customName`      | `string`  | Custom display/lookup name.                                       |
| `description`     | `string`  | Runtime description text.                                         |
| `opacity`         | `number`  | Alpha value (0.0 to 1.0).                                         |
| `blur`            | `number`  | Blur filter in pixels.                                            |
| `blendMode`       | `string`  | Canvas `globalCompositeOperation` (e.g., 'screen', 'multiply').   |
| `color`           | `string`  | Fill color (used if sprite is missing).                           |

**Methods:**

- `setSprite(filename, keepSize?)`: Changes the object's visual sprite.
- `setTextRedirect(field, targetField)` / `clearTextRedirect(field)`: Runtime TA field redirection on the object.

### 2.3 Actor Methods (Player & NPC)

| Method              | Description                                                  |
| :------------------ | :----------------------------------------------------------- |
| `walkTo(x, y)`      | Moves the actor to target coordinates, respecting walkboxes. |
| `moveTo(x, y)`      | Teleports or moves the actor linearly (ignores walkboxes).   |
| `getMoveResult()`   | Returns movement status (`started`, `arrived`, `blocked`, `unreachable`). |
| `stop()`            | Stops current movement and sets state to 'idle'.             |
| `playAnimSet(id)`   | Changes the animation set (e.g., 'dance', 'run').            |
| `resetAnimSet()`    | Resets the animation set to default.                         |
| `setDirection(dir)` | Sets facing direction: 'up', 'down', 'left', 'right'.        |
| `setState(state)`   | Sets actor state (e.g., 'idle', 'walk').                     |

---

---

## Chapter 3: Lifecycles, Scopes, and Async Timing

Scanline Engine handles scripts securely, binding them to the lifecycle of the active scene.

### 3.1 Pausing and Resuming
By default, scripts are **Scene-Bound**. When a script calls `api.setInterval`, `api.setTimeout`, or `await api.wait(1000)`, those timers are ticked by the engine's `update(deltaTime)` loop.
If the player transitions to a different scene, the engine **pauses** the timers for the inactive scene. When the player returns, the timers **resume** perfectly from where they left off.

> **Editor Note:** If you manually reload a scene in the Scene Editor, all scripts bound to that scene are permanently stopped to prevent duplication.

### 3.2 Global Scripts
If you want a script to continue running in the background across all scenes (e.g., a global clock, or ambient system), declare it as global at the start of your script:

```typescript
ScriptRegistry.register('my_global_clock', ({ api }) => {
  api.makeGlobal(); // Now this script ticks regardless of the active scene

  api.setInterval(() => {
    // This runs every 1000ms, everywhere
  }, 1000);
});
```

### 3.3 Async/Await and Native Promises
You can use `async/await` in your scripts in combination with `api.wait()`.

```typescript
ScriptRegistry.register('cutscene', async ({ api }) => {
  const hero = api.getActor('hero');
  hero.walkTo(100, 100);
  await api.wait(2000); // Wait 2 seconds (in game time)
  hero.playAnimSet('dance');
});
```

> [!WARNING]
> **Native Promise Limitations**
> The engine can only pause its own timers (`api.wait`, `api.setInterval`). If you use native browser mechanisms like `fetch()` or `Promise.all()` over external events, those operations will continue running in the background even if the scene is inactive. Always try to build logic using the `api` methods to guarantee proper pause/resume behavior.

---

### 3.4 One-shot scene scripts

Register lifecycle scripts under unique IDs as usual. Add those IDs to the optional `scripts` object at the top level of the scene JSON:

```json
{
  "scripts": {
    "gameStart": "initialize_new_game",
    "firstEnter": "room_a_first_visit"
  }
}
```

- `gameStart` is attempted once, in the starting scene of a new game. If both hooks are configured there, it runs before `firstEnter`. A failure is logged and is not retried.
- `firstEnter` runs on the player's first gameplay activation of that scene. A failure is logged and can be retried on a later gameplay activation.

Both hooks must finish synchronously. The script context includes `scene`, the scene being activated. Validate any required objects before changing them, since an exception does not roll back changes already made.

Preloading, opening a scene in the editor, NPC visits, and save restoration do not run these hooks. Resuming play from the editor can trigger the normal gameplay activation rules. Progress survives scene cache eviction and is restored from saves. For older saves without hook progress, the game is treated as started and the restored current scene as already visited.

Use `firstEnter` for one-time setup such as choosing a random hiding place. Use the existing State `scene-load` events for effects that must be synchronized on every activation.

### 3.5 On Actor Move object event

Add **On Actor Move** in an object's **Script Events** section and enter a registered script ID. The event fires for each visible object with that binding when any Actor in the active scene begins moving. It fires once per continuous movement, not once per frame. The script context's `entity` is the object holding the event; `args.actor`, `args.previousPosition`, and `args.position` identify the moving Actor and its first moved position. Hidden, disabled, or fully transparent objects do not receive the event.

## Chapter 4: Debugging & Undo

- **Hot Reload**: Edits to scripts in `src/scripts/` are applied immediately without reloading the page.
- **Granular Undo**: Use `api.saveCheckpoint()` before making changes to allow users to `Undo` script actions step-by-step in the Editor.

## Chapter 5: Terrain Rendering Demo

The procedural terrain demo lives in `src/scripts/demos/terrain_demo.ts`. It creates a heightmap, projects it into 2D, and draws each terrain cell as a filled `QuadObject` with an outlined edge. The scripts register separately, but share the heightmap and terrain settings in module memory.

Run these commands in the in-game developer console:

| Command | Behavior |
| :-- | :-- |
| `#RUN terrain_demo` | Generate a random terrain with the default resolution of 24 vertices per side. |
| `#RUN terrain_demo 32` | Generate terrain with the requested number of vertices per side. The current range is 4–64. |
| `#RUN terrain_rotate 15` | Rotate the existing terrain by 15 degrees around its vertical axis. The angle is optional and defaults to 15 degrees. |
| `#RUN terrain_light` | Choose a random light position above the terrain and shade each Quad according to its surface normal. |
| `#RUN terrain_breathe` | Start a background animation that expands and contracts the existing heightmap. |
| `#HALT terrain_breathe` | Stop the background animation. |
| `#RUN terrain_clear` | Remove the generated Quads, stop the breathing animation, and discard the in-memory terrain state. |

Resolution is measured in **vertices**, not cells: `N` vertices per side create `(N - 1)²` Quads. For example, the default 24 × 24 heightmap produces 529 Quads; the current maximum of 64 × 64 produces 3,969. A request above 64 is clamped to 64. The state is runtime-only: it is lost on page reload, and rotation, lighting, or breathing require terrain generated in the same scene.

The breathing script scales the saved heightmap by ±30% over an eight-second cycle and redraws about eight times per second. It uses the engine's scene-bound timer, so it pauses with an inactive scene; `#HALT terrain_breathe` clears its timer. Applying a random light stores the light position in the same terrain state, so later rotations and breathing redraws keep the lighting.

### Rendering performance notes

This example deliberately creates one scene object per terrain cell. The renderer sorts and visits each Quad, and Canvas2D performs its fill and outline as separate per-object drawing work. Cost therefore grows with the number of cells; a 100 × 100 grid of cells means 10,000 Quads and can reduce the frame rate sharply. In one local browser profile, 529 demo Quads took about 124 ms per render; browser, machine, and scene content affect the measurement.

For performance experiments, compare the default terrain with larger vertex counts and watch render time separately from update time. The zero-internal-grid path skips projective homography and clipping work, but still draws each Quad's outer contour. This optimization reduces per-Quad setup; it does not batch the fills or strokes. Large terrains are best rendered as a batched mesh or a single raster surface rather than thousands of independent Quads.
