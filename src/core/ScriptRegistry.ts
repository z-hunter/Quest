import { ScriptAPI } from './ScriptAPI';
import type { Scene } from '../scene/Scene';

export type ScriptContext = {
  game: any;
  api: ScriptAPI;
  entity: any;
  scene?: Scene | null;
  args?: any;
};

export type ScriptFunction = (context: ScriptContext) => unknown;

export class ScriptRegistry {
  private static scripts: Map<string, ScriptFunction> = new Map();
  private static activeScripts: Map<string, ScriptAPI[]> = new Map();

  static register(id: string, fn: ScriptFunction): void {
    if (this.scripts.has(id)) {
      console.warn(`[ScriptRegistry] Overwriting script: ${id}`);
    }
    this.scripts.set(id, fn);
  }

  static execute(
    id: string,
    context: Partial<ScriptContext> & { game: any; scene?: Scene | null }
  ): void {
    this.run(id, context);
  }

  static executeSync(
    id: string,
    context: Partial<ScriptContext> & { game: any; scene?: Scene | null }
  ): boolean | 'async' {
    return this.run(id, context, true);
  }

  private static run(
    id: string,
    context: Partial<ScriptContext> & { game: any; scene?: Scene | null },
    syncOnly = false
  ): boolean | 'async' {
    const script = this.scripts.get(id);
    if (script) {
      if (syncOnly && script.constructor.name === 'AsyncFunction') {
        console.error(`[ScriptRegistry] Scene lifecycle script '${id}' must be synchronous.`);
        return false;
      }
      // console.log(`[ScriptRegistry] Executing: ${id}`);
      let api: ScriptAPI | undefined;
      try {
        api = new ScriptAPI(context.game, context.scene);

        // Track active script instance
        if (!this.activeScripts.has(id)) {
          this.activeScripts.set(id, []);
        }
        this.activeScripts.get(id)?.push(api);

        // Construct full context
        const fullContext: ScriptContext = {
          game: context.game,
          entity: context.entity,
          scene: context.scene,
          args: context.args,
          api: api,
        };
        const result = script(fullContext);
        if (syncOnly && result && typeof (result as PromiseLike<unknown>).then === 'function') {
          console.error(`[ScriptRegistry] Scene lifecycle script '${id}' returned a promise.`);
          void Promise.resolve(result).catch((e) =>
            console.error(`[ScriptRegistry] Error in script '${id}':`, e)
          );
          api.dispose();
          this.removeActiveInstance(id, api);
          return 'async';
        }
        return true;
      } catch (e) {
        console.error(`[ScriptRegistry] Error in script '${id}':`, e);
        if (syncOnly && api) {
          api.dispose();
          this.removeActiveInstance(id, api);
        }
        return false;
      }
    } else {
      console.warn(`[ScriptRegistry] Script not found: ${id}`);
    }
    return false;
  }

  private static removeActiveInstance(id: string, api: ScriptAPI): void {
    const remaining = (this.activeScripts.get(id) || []).filter((instance) => instance !== api);
    if (remaining.length) this.activeScripts.set(id, remaining);
    else this.activeScripts.delete(id);
  }

  static stop(id: string, sceneId?: string): void {
    const instances = this.activeScripts.get(id);
    if (instances) {
      const remaining = instances.filter((api) => {
        const matches =
          sceneId === undefined || (api.scope === 'scene' && api.boundSceneId === sceneId);
        if (matches) api.dispose();
        return !matches;
      });
      if (remaining.length) this.activeScripts.set(id, remaining);
      else this.activeScripts.delete(id);
    }
  }

  static stopAll(): void {
    for (const id of this.activeScripts.keys()) {
      this.stop(id);
    }
  }

  static stopSceneScripts(sceneId: string): void {
    for (const [id, instances] of this.activeScripts.entries()) {
      const remainingInstances = instances.filter((api) => {
        if (api.scope === 'scene' && api.boundSceneId === sceneId) {
          api.dispose();
          return false;
        }
        return true;
      });
      if (remainingInstances.length === 0) {
        this.activeScripts.delete(id);
      } else {
        this.activeScripts.set(id, remainingInstances);
      }
    }
  }

  static update(deltaTime: number, currentSceneId: string | undefined): void {
    for (const instances of this.activeScripts.values()) {
      for (const api of instances) {
        if (api.scope === 'global' || api.boundSceneId === currentSceneId) {
          api.update(deltaTime);
        }
      }
    }
  }

  static getRuntimeState(): Record<string, any[]> {
    const state: Record<string, any[]> = {};
    for (const [id, instances] of this.activeScripts.entries()) {
      state[id] = instances.map((api) => api.getRuntimeState());
    }
    return state;
  }

  static isRunning(id: string, sceneId?: string): boolean {
    const instances = this.activeScripts.get(id) || [];
    return sceneId === undefined
      ? instances.length > 0
      : instances.some((api) => api.scope === 'scene' && api.boundSceneId === sceneId);
  }

  static has(id: string): boolean {
    return this.scripts.has(id);
  }
}
