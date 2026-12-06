import type { IGame } from '../core/IGame';
import { ScriptRegistry } from '../core/ScriptRegistry';
import type { Actor } from '../entities/Actor';
import type { Scene } from '../scene/Scene';

export class ScriptEventSystem {
  static dispatchOnActorMove(
    game: IGame,
    scene: Scene,
    actor: Actor,
    previousPosition: { x: number; y: number },
    position: { x: number; y: number }
  ): void {
    for (const entity of scene.entities) {
      if (entity.disabled || !entity.visible || (entity.opacity ?? 1) <= 0) continue;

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
        });
      }
    }
  }
}
