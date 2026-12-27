import { ScriptAPI } from './ScriptAPI';
import type { Scene } from '../scene/Scene';

export type ScriptContext = {
  game: any;
  api: ScriptAPI;
  entity: any;
  scene?: Scene | null;
  args?: any;
  params?: ScriptParam[];
};

export type ScriptParam = string | number | boolean;
export type ScriptFunction = (context: ScriptContext, ...params: any[]) => unknown;
export type ScriptSceneEnterHandler = (context: ScriptContext, ...params: any[]) => void;

export class ScriptRegistry {
  private static scripts: Map<string, ScriptFunction> = new Map();
  private static maxParams: Map<string, number> = new Map();
  private static sceneEnterHandlers: Map<string, ScriptSceneEnterHandler> = new Map();
  private static activeScripts: Map<string, ScriptAPI[]> = new Map();

  static register(id: string, fn: ScriptFunction, maxParams = Math.max(0, fn.length - 1)): void {
    if (this.scripts.has(id)) {
      console.warn(`[ScriptRegistry] Overwriting script: ${id}`);
    }
    this.scripts.set(id, fn);
    this.maxParams.set(id, maxParams);
  }

  static onSceneEnter(id: string, handler: ScriptSceneEnterHandler): void {
    this.sceneEnterHandlers.set(id, handler);
  }

  static hasSceneEnterHandler(id: string): boolean {
    return this.sceneEnterHandlers.has(id);
  }

  static executeSceneEnter(
    id: string,
    context: Partial<ScriptContext> & { game: any; scene?: Scene | null; params?: ScriptParam[] }
  ): void {
    const handler = this.sceneEnterHandlers.get(id);
    if (handler) this.run(id, context, false, handler);
  }

  static parseParams(input: string): ScriptParam[] {
    const values: ScriptParam[] = [];
    let token = '';
    let quote: string | null = null;
    let escaped = false;
    const push = () => {
      const value = token.trim();
      if (!value) return;
      if (value.startsWith('"') || value.startsWith("'")) {
        values.push(value.slice(1, -1).replace(/\\([\\"'])/g, '$1'));
      } else if (value === 'true' || value === 'false') {
        values.push(value === 'true');
      } else if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) {
        values.push(Number(value));
      } else {
        values.push(value);
      }
      token = '';
    };
    for (const char of input) {
      if (escaped) {
        token += char;
        escaped = false;
      } else if (char === '\\' && quote) {
        token += char;
        escaped = true;
      } else if (quote) {
        token += char;
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'") {
        token += char;
        quote = char;
      } else if (char === ',') {
        push();
      } else {
        token += char;
      }
    }
    push();
    return values;
  }

  static execute(
    id: string,
    context: Partial<ScriptContext> & { game: any; scene?: Scene | null; params?: ScriptParam[] }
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
    context: Partial<ScriptContext> & { game: any; scene?: Scene | null; params?: ScriptParam[] },
    syncOnly = false,
    scriptOverride?: ScriptFunction
  ): boolean | 'async' {
    const script = scriptOverride || this.scripts.get(id);
    if (script) {
      if (syncOnly && script.constructor.name === 'AsyncFunction') {
        console.error(`[ScriptRegistry] Scene lifecycle script '${id}' must be synchronous.`);
        return false;
      }
      const params = context.params || [];
      const maxParams = scriptOverride
        ? Math.max(0, script.length - 1)
        : (this.maxParams.get(id) ?? Math.max(0, script.length - 1));
      if (params.length > maxParams) {
        console.warn(
          `[ScriptRegistry] Script '${id}' accepts at most ${maxParams} event parameter(s), but received ${params.length}.`
        );
        return false;
      }
      // console.log(`[ScriptRegistry] Executing: ${id}`);
      let api: ScriptAPI | undefined;
      try {
        api = new ScriptAPI(context.game, context.scene, context.entity || null, id);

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
          params,
          api: api,
        };
        const result = ScriptAPI.runWithContext(
          api,
          () => script(fullContext, ...params),
          1000,
          false
        );
        if (scriptOverride) {
          if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
            console.error(
              `[ScriptRegistry] On Scene Enter handler for '${id}' must be synchronous.`
            );
            void Promise.resolve(result).catch((e) =>
              console.error(`[ScriptRegistry] Error in On Scene Enter handler for '${id}':`, e)
            );
          }
          api.dispose();
          this.removeActiveInstance(id, api);
        }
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
        if ((syncOnly || scriptOverride) && api) {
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
    for (const [id, instances] of this.activeScripts) {
      for (let i = instances.length - 1; i >= 0; i--) {
        const api = instances[i];
        if (api.ownerEntity?.disabled) {
          api.dispose();
          instances.splice(i, 1);
          continue;
        }
        if (api.scope === 'global' || api.boundSceneId === currentSceneId) {
          api.update(deltaTime);
          if (api.ownerEntity?.disabled) {
            api.dispose();
            instances.splice(i, 1);
          }
        }
      }
      if (instances.length === 0) this.activeScripts.delete(id);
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

  static getPropertyLocks(entity: object): Map<string, string[]> {
    return ScriptAPI.getPropertyLocks(entity);
  }

  static has(id: string): boolean {
    return this.scripts.has(id);
  }
}
