import { ScriptRegistry } from '../../core/ScriptRegistry';
import type { ScriptAPI } from '../../core/ScriptAPI';
import { Entity } from '../../entities/Entity';
import { QuadObject } from '../../entities/QuadObject';

const TICK_MS = 16;
const FADE_MS = 400;
const activeObjects = new WeakMap<object, ScriptAPI>();

ScriptRegistry.register('window_near_parallax_fade', ({ api, entity, scene }, threshold) => {
  if (typeof threshold !== 'number') {
    api.log('window_near_parallax_fade: the threshold parameter must be a number.');
    return;
  }
  if (!(entity instanceof QuadObject || entity instanceof Entity)) {
    api.log('window_near_parallax_fade: attach this script to a Quad or Entity.');
    return;
  }
  const activeScene = scene || entity.scene;
  const player = activeScene?.player;
  if (!activeScene || !player) {
    api.log('window_near_parallax_fade: no Player found in the current scene.');
    return;
  }
  const activeApi = activeObjects.get(entity);
  if (activeApi && !activeApi.isDisposed()) return;
  activeObjects.set(entity, api);

  const fullAlpha = entity.opacity > 0 ? entity.opacity : 1;
  let targetAlpha = player.parallax > threshold ? fullAlpha : 0;
  let fromAlpha = entity.runtimeOpacity ?? entity.opacity;
  let elapsed = 0;

  api.setInterval(() => {
    if (!activeScene.entities.includes(entity) || !activeScene.entities.includes(player)) return;

    const nextTarget = player.parallax > threshold ? fullAlpha : 0;
    if (nextTarget !== targetAlpha) {
      targetAlpha = nextTarget;
      fromAlpha = entity.runtimeOpacity ?? entity.opacity;
      elapsed = 0;
    }

    if (elapsed < FADE_MS) {
      elapsed = Math.min(FADE_MS, elapsed + TICK_MS);
      const eased = 0.5 - Math.cos((elapsed / FADE_MS) * Math.PI) / 2;
      entity.runtimeOpacity = fromAlpha + (targetAlpha - fromAlpha) * eased;
    }
  }, TICK_MS);
});

ScriptRegistry.onSceneEnter('window_near_parallax_fade', ({ api, entity, scene }, threshold) => {
  if (typeof threshold !== 'number') {
    api.log('window_near_parallax_fade: the threshold parameter must be a number.');
    return;
  }
  if (!(entity instanceof QuadObject || entity instanceof Entity)) return;
  const player = scene?.player;
  if (!player) return;
  const fullAlpha = entity.opacity > 0 ? entity.opacity : 1;
  entity.runtimeOpacity = player.parallax > threshold ? fullAlpha : 0;
});
