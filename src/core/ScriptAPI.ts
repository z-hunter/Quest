import type { IGame } from './IGame';
import { QuadObject } from '../entities/QuadObject';
import { Entity } from '../entities/Entity';
import { Actor } from '../entities/Actor';
import { SoundManager, type SoundOptions } from '../systems/SoundManager';
import { ComponentSystem, type StateValue } from '../systems/ComponentSystem';
import { StateEventSystem } from '../systems/StateEventSystem';
import type { SceneObject } from '../entities/SceneObject';
import type { Scene } from '../scene/Scene';
import {
  VISUAL_VALUE_KEYS,
  type VisualModComponent,
  type VisualValues,
} from '../systems/VisualModTypes';

export interface CustomTimer {
  id: number;
  handler: (...args: any[]) => void;
  timeout: number;
  elapsed: number;
  isInterval: boolean;
  args: any[];
}

export class ScriptAPI {
  private static currentExecution: {
    api: ScriptAPI;
    token: number;
    expiresInMs: number;
    trackWrites: boolean;
  } | null = null;
  private static executionToken = 0;
  private static watchedObjects = new WeakSet<object>();
  private static watchedScenes = new WeakSet<Scene>();
  private static activeInstances = new Map<string, number>();
  private static propertyWrites = new WeakMap<
    object,
    Map<string, Map<string, { count: number; token: number; expiresAt: number }>>
  >();
  private static runtimeOpacityOwners = new WeakMap<object, string>();

  public scope: 'scene' | 'global' = 'scene';
  public boundSceneId: string | null = null;
  public readonly ownerEntity: SceneObject | null;
  public readonly scene: Scene | null;
  private disposed = false;
  private readonly scriptId: string;

  private timers: Map<number, CustomTimer> = new Map();
  private nextTimerId: number = 1;
  private game: IGame;

  constructor(
    game: IGame,
    scene: Scene | null = game.sceneManager.currentScene,
    ownerEntity: SceneObject | null = null,
    scriptId = ''
  ) {
    this.game = game;
    this.scene = scene;
    this.ownerEntity = ownerEntity;
    this.scriptId = scriptId;
    this.boundSceneId = scene?.id || null;
    if (scriptId)
      ScriptAPI.activeInstances.set(scriptId, (ScriptAPI.activeInstances.get(scriptId) || 0) + 1);
    if (scene && !ScriptAPI.watchedScenes.has(scene)) {
      ScriptAPI.watchedScenes.add(scene);
      for (const object of scene.getAllSceneObjects()) ScriptAPI.watchObject(object);
      for (const method of ['addEntity', 'addTriggerbox', 'addWalkbox'] as const) {
        const add = scene[method].bind(scene);
        (scene as any)[method] = (object: object) => {
          const result = add(object as never);
          ScriptAPI.watchObject(object);
          return result;
        };
      }
    }
    if (ownerEntity) ScriptAPI.watchObject(ownerEntity);
  }

  static runWithContext<T>(
    api: ScriptAPI,
    callback: () => T,
    expiresInMs = 1000,
    trackWrites = true
  ): T {
    const previous = this.currentExecution;
    this.currentExecution = { api, token: ++this.executionToken, expiresInMs, trackWrites };
    try {
      return callback();
    } finally {
      this.currentExecution = previous;
    }
  }

  static getPropertyLocks(entity: object): Map<string, string[]> {
    const locks = new Map<string, string[]>();
    for (const [property, writers] of this.propertyWrites.get(entity) || []) {
      const active = [...writers.keys()].filter(
        (id) =>
          (this.activeInstances.get(id) || 0) > 0 &&
          writers.get(id)!.count > 1 &&
          writers.get(id)!.expiresAt > Date.now()
      );
      if (active.length) locks.set(property, active);
    }
    const overrideOwner = this.runtimeOpacityOwners.get(entity);
    if (overrideOwner && (entity as SceneObject).runtimeOpacity !== null) {
      locks.set('opacity', [...new Set([...(locks.get('opacity') || []), overrideOwner])]);
    }
    return locks;
  }

  private static watchObject(target: object): void {
    if (ScriptAPI.watchedObjects.has(target)) return;
    ScriptAPI.watchedObjects.add(target);
    const properties = (target.constructor as typeof SceneObject).SERIALIZABLE_PROPS || [];
    for (const property of [...properties, 'runtimeOpacity']) {
      let owner: object | null = target;
      let descriptor: PropertyDescriptor | undefined;
      while (owner && !descriptor) {
        descriptor = Object.getOwnPropertyDescriptor(owner, property);
        owner = Object.getPrototypeOf(owner);
      }
      if (!descriptor || descriptor.configurable === false) continue;
      if ('value' in descriptor && descriptor.writable === false) continue;
      let value = descriptor.value;
      Object.defineProperty(target, property, {
        configurable: true,
        enumerable: descriptor.enumerable ?? true,
        get: descriptor.get ? () => descriptor!.get!.call(target) : () => value,
        set: (next: unknown) => {
          if (descriptor!.set) descriptor!.set.call(target, next);
          else value = next;
          const execution = ScriptAPI.currentExecution;
          if (property === 'runtimeOpacity') {
            if (next === null || !execution) ScriptAPI.runtimeOpacityOwners.delete(target);
            else ScriptAPI.runtimeOpacityOwners.set(target, execution.api.scriptId);
          }
          if (!execution?.trackWrites) return;
          const key = property === 'runtimeOpacity' ? 'opacity' : property.replace(/^_/, '');
          let byProperty = ScriptAPI.propertyWrites.get(target);
          if (!byProperty) ScriptAPI.propertyWrites.set(target, (byProperty = new Map()));
          let writers = byProperty.get(key);
          if (!writers) byProperty.set(key, (writers = new Map()));
          const previous = writers.get(execution.api.scriptId);
          const now = Date.now();
          writers.set(execution.api.scriptId, {
            count:
              previous?.token === execution.token
                ? previous.count
                : previous && previous.expiresAt > now
                  ? previous.count + 1
                  : 1,
            token: execution.token,
            expiresAt: now + execution.expiresInMs,
          });
        },
      });
    }
  }

  /**
   * Declares this script as a global script, which will keep running and ticking
   * even if the scene it was launched from is unloaded or switched.
   */
  makeGlobal() {
    this.scope = 'global';
  }

  log(message: string) {
    this.game.log(message);
  }

  setWorldChanged(reason?: string): void {
    if (this.scene) this.game.notifyWorldChanged?.(this.scene, reason);
  }

  text(key: string, params?: Record<string, string | number>): string {
    return this.game.text(key, params);
  }

  setInterval(handler: (...args: any[]) => void, timeout: number = 0, ...args: any[]): number {
    const id = this.nextTimerId++;
    this.timers.set(id, { id, handler, timeout, elapsed: 0, isInterval: true, args });
    return id;
  }

  clearInterval(id: number | undefined): void {
    if (id !== undefined) {
      this.timers.delete(id);
    }
  }

  setTimeout(handler: (...args: any[]) => void, timeout: number = 0, ...args: any[]): number {
    const id = this.nextTimerId++;
    this.timers.set(id, { id, handler, timeout, elapsed: 0, isInterval: false, args });
    return id;
  }

  clearTimeout(id: number | undefined): void {
    if (id !== undefined) {
      this.timers.delete(id);
    }
  }

  /**
   * Async helper that resolves after a specified number of milliseconds.
   * Relies on the engine's tick mechanism, so it naturally pauses when the scene is inactive.
   * @param ms Milliseconds to wait
   */
  wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.setTimeout(() => resolve(), ms);
    });
  }

  /**
   * Updates all active timers. Called by ScriptRegistry on active scripts.
   * @param deltaTime Elapsed time in ms since the last frame
   */
  update(deltaTime: number) {
    for (const timer of this.timers.values()) {
      timer.elapsed += deltaTime;
      if (timer.elapsed >= timer.timeout) {
        ScriptAPI.runWithContext(
          this,
          () => timer.handler(...timer.args),
          Math.max(1000, timer.timeout * 2),
          timer.isInterval
        );
        if (timer.isInterval) {
          timer.elapsed = 0; // Reset for next interval
        } else {
          this.timers.delete(timer.id);
        }
      }
    }
  }

  /**
   * Cleans up all active timers created by this script instance.
   */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.timers.clear();
    if (this.scriptId) {
      const instances = (ScriptAPI.activeInstances.get(this.scriptId) || 1) - 1;
      if (instances > 0) ScriptAPI.activeInstances.set(this.scriptId, instances);
      else ScriptAPI.activeInstances.delete(this.scriptId);
    }
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  /**
   * Returns runtime state metadata for this script instance.
   */
  getRuntimeState() {
    return {
      scope: this.scope,
      boundSceneId: this.boundSceneId,
      activeTimers: this.timers.size,
    };
  }

  /**
   * Retrieves a QuadObject by name.
   * @param name Name of the QuadObject
   * @returns The QuadObject or null if not found
   */
  getQuad(name: string): QuadObject | null {
    const scene = this.scene;
    if (!scene) return null;

    const entity = scene.findEntity(name);
    if (entity && entity.type === 'Quad') {
      ScriptAPI.watchObject(entity);
      return entity as QuadObject;
    }

    console.warn(`[ScriptAPI] Quad '${name}' not found.`);
    return null;
  }

  /**
   * Retrieves an Actor by name.
   * @param name Name of the Actor
   * @returns The Actor instance or null if not found
   */
  getActor(name: string) {
    const scene = this.scene;
    if (!scene) return null;

    const entity = scene.findEntity(name);
    if (entity && entity.type === 'Actor') {
      ScriptAPI.watchObject(entity);
      return entity as any; // Cast as any to avoid circular imports / strict typing issues in scripts for now
    }
    return null;
  }

  /**
   * Retrieves a generic Entity by name.
   * @param name Name of the Entity
   * @returns The Entity instance or null if not found
   */
  getEntity(name: string) {
    const scene = this.scene;
    if (!scene) return null;
    const entity = scene.findEntity(name);
    if (entity) ScriptAPI.watchObject(entity);
    return entity as any;
  }

  private resolveStateObject(
    objectIdOrObject: string | SceneObject | Scene
  ): SceneObject | Scene | null {
    if (typeof objectIdOrObject !== 'string') {
      return objectIdOrObject || null;
    }

    const scene = this.scene;
    if (!scene) return null;
    const target = objectIdOrObject.trim();
    const object = scene
      .getAllSceneObjects()
      .find((candidate: any) => candidate.name === target || candidate.id === target);
    if (object) return object;
    return target === 'scene' || target === scene.id || target === scene.name ? scene : null;
  }

  getState(
    objectIdOrObject: string | SceneObject | Scene,
    stateId: string
  ): StateValue | undefined {
    return ComponentSystem.getStateValue(
      this.resolveStateObject(objectIdOrObject) as SceneObject,
      stateId
    );
  }

  setState(
    objectIdOrObject: string | SceneObject | Scene,
    stateId: string,
    value: StateValue
  ): boolean {
    const target = this.resolveStateObject(objectIdOrObject);
    const component = ComponentSystem.getStateComponent(target as SceneObject, stateId);
    if (!component) {
      console.warn(`[ScriptAPI] State '${stateId}' not found.`);
      return false;
    }

    const result = StateEventSystem.setState(this.game, target, stateId, value, 'script-api');
    if (!result.ok) {
      console.warn(
        `[ScriptAPI] State '${stateId}' expects ${component.valueType}, got ${typeof value}.`
      );
    }
    return result.ok;
  }

  setVisual(target: string | SceneObject, values: Partial<VisualValues>): boolean {
    const object = this.resolveStateObject(target);
    if (!object || (!(object instanceof Entity) && !(object instanceof QuadObject))) return false;
    if (
      !values ||
      typeof values !== 'object' ||
      Array.isArray(values) ||
      Object.keys(values).some(
        (key) => !VISUAL_VALUE_KEYS.includes(key as (typeof VISUAL_VALUE_KEYS)[number])
      ) ||
      Object.values(values).some((value) => typeof value !== 'number' || !Number.isFinite(value))
    )
      return false;
    for (const key of Object.keys(values) as (keyof VisualValues)[]) object[key] = values[key]!;
    return true;
  }

  setVisualMod(
    target: string | SceneObject | Scene,
    patch: Partial<Omit<VisualModComponent, 'type'>>
  ): boolean {
    const object = this.resolveStateObject(target);
    if (
      !object ||
      !Array.isArray(object.components) ||
      !patch ||
      typeof patch !== 'object' ||
      Array.isArray(patch)
    )
      return false;
    const allowed = ['enabled', 'blockExternal', 'modifiers'];
    if (
      Object.keys(patch).some((key) => !allowed.includes(key)) ||
      (patch.enabled !== undefined && typeof patch.enabled !== 'boolean') ||
      (patch.blockExternal !== undefined && typeof patch.blockExternal !== 'boolean')
    )
      return false;
    if (
      patch.modifiers !== undefined &&
      (!patch.modifiers ||
        typeof patch.modifiers !== 'object' ||
        Array.isArray(patch.modifiers) ||
        Object.keys(patch.modifiers).some(
          (key) => !VISUAL_VALUE_KEYS.includes(key as (typeof VISUAL_VALUE_KEYS)[number])
        ) ||
        Object.values(patch.modifiers).some(
          (value) => typeof value !== 'number' || !Number.isFinite(value)
        ))
    )
      return false;
    const visualMods = object.components?.filter((item) => item.type === 'VisualMod') as
      | VisualModComponent[]
      | undefined;
    if (visualMods?.length !== 1) return false;
    const component = visualMods[0];
    if (patch.modifiers) component.modifiers = { ...component.modifiers, ...patch.modifiers };
    if (patch.enabled !== undefined) component.enabled = patch.enabled;
    if (patch.blockExternal !== undefined) component.blockExternal = patch.blockExternal;
    return true;
  }

  transferActor(actorName: string, targetSceneId: string, targetEntryId?: string | null): boolean {
    const scene = this.scene;
    if (!scene) return false;
    const actor = scene.findEntity(actorName);
    if (!(actor instanceof Actor)) return false;
    return !!this.game.sceneManager.transferActorToScene(actor, targetSceneId, { targetEntryId });
  }

  /**
   * Saves the current scene state to the Undo History.
   * Useful for creating granular undo points within a script.
   */
  saveCheckpoint() {
    this.game.saveEditorCheckpoint();
  }

  // --- Audio API ---

  /**
   * Loads an audio file into the SoundManager cache.
   * @param id The ID to assign to the sound.
   * @param url The URL path of the sound (e.g. '/sounds/file.mp3').
   */
  async loadSound(id: string, url: string): Promise<void> {
    await SoundManager.getInstance().loadSound(id, url);
  }

  /**
   * Loads an impulse response file for Convolution Reverb.
   * @param url The URL path of the IR sound file.
   */
  async loadReverbIR(url: string): Promise<void> {
    await SoundManager.getInstance().loadReverbIR(url);
  }

  /**
   * Plays a sound without 3D panning.
   * @param id The ID of the loaded sound.
   * @param options Sound options including volume, loop, startTime, offset.
   * @returns Playback handle ID.
   */
  playSound(id: string, options?: SoundOptions): number {
    return SoundManager.getInstance().play(id, options);
  }

  /**
   * Plays a sound attached to a 3D scene entity, automatically tracking its position.
   * @param id The ID of the loaded sound.
   * @param entityName The name of the entity to attach the sound to.
   * @param options Sound options. Includes useProximityEQ and noReverb.
   * @returns Playback handle ID.
   */
  playSoundAttached(
    id: string,
    entityName: string,
    options?: SoundOptions & { useProximityEQ?: boolean; noReverb?: boolean }
  ): number {
    const handle = SoundManager.getInstance().play(id, options);
    if (handle !== -1) {
      SoundManager.getInstance().attachSound(handle, entityName, {
        useProximityEQ: !!options?.useProximityEQ,
        bypassSceneReverb: !!options?.noReverb,
      });
    }
    return handle;
  }

  /**
   * Dynamically sets effects on an actively playing sound.
   * @param handle Playback handle ID.
   * @param effects Effects to apply (reverbAmount, delayAmount, etc).
   */
  setSoundEffects(
    handle: number,
    effects: {
      reverbAmount?: number;
      delayAmount?: number;
      delayTime?: number;
      delayFeedback?: number;
    }
  ) {
    SoundManager.getInstance().setEffects(handle, effects);
  }

  /**
   * Stops an actively playing sound.
   * @param handle Playback handle ID.
   */
  stopSound(handle: number) {
    SoundManager.getInstance().stop(handle);
  }
}
