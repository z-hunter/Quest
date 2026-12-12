import type { IGame } from '../core/IGame';
import { ScriptRegistry } from '../core/ScriptRegistry';
import type { Actor } from '../entities/Actor';
import type { Scene } from '../scene/Scene';

export class ScriptEventSystem {
  static dispatchOnSceneEnter(game: IGame, scene: Scene): void {
    for (const entity of scene.entities) {
      if (entity.disabled) continue;

      const dispatched = new Set<string>();
      for (const [event, rawScriptId] of Object.entries(entity.interactions || {})) {
        const scriptId = typeof rawScriptId === 'string' ? rawScriptId.trim() : '';
        if (!scriptId || dispatched.has(scriptId) || !ScriptRegistry.hasSceneEnterHandler(scriptId))
          continue;
        dispatched.add(scriptId);
        ScriptRegistry.executeSceneEnter(scriptId, {
          game,
          entity,
          scene,
          args: { event: 'scene-enter', bindingEvent: event },
          params: ScriptRegistry.parseParams(entity.interactionParams?.[event] || ''),
        });
      }
    }
  }

  static dispatchOnActorMove(
    game: IGame,
    scene: Scene,
    actor: Actor,
    previousPosition: { x: number; y: number },
    position: { x: number; y: number }
  ): void {
    for (const entity of scene.entities) {
      if (entity.disabled || !entity.visible) continue;

      for (const [event, rawScriptId] of Object.entries(entity.interactions || {})) {
        const scriptId = typeof rawScriptId === 'string' ? rawScriptId.trim() : '';
        if (event.trim().toLowerCase() !== 'onactormove' || !scriptId) continue;
        if (!ScriptRegistry.has(scriptId)) {
          console.warn(`[ScriptEventSystem] Script not found for On Actor Move: ${scriptId}`);
          continue;
        }

        ScriptRegistry.execute(scriptId, {
          game,
          entity,
          scene,
          args: { actor, previousPosition, position },
          params: ScriptRegistry.parseParams(entity.interactionParams?.[event] || ''),
        });
      }
    }
  }
}
