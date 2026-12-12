import { ScriptRegistry } from '../../core/ScriptRegistry';
import type { ScriptAPI } from '../../core/ScriptAPI';
import { Entity } from '../../entities/Entity';
import { QuadObject } from '../../entities/QuadObject';

const TICK_MS = 16;
const FADE_MS = 400;
const CLEAR_HOLD_MS = 160;
const OCCLUDED_ALPHA = 0;
const activeObjects = new WeakMap<object, ScriptAPI>();

const isOccluded = (entity: Entity | QuadObject, scene: any, player: any): boolean => {
  const objectParallax = entity.parallax ?? 1;
  const playerParallax = player.parallax ?? 1;
  const pointParallax = entity instanceof QuadObject ? objectParallax : 1;
  const point = {
    x: player.x + scene.camera.x * (pointParallax - playerParallax),
    y: player.y + scene.camera.y * (pointParallax - playerParallax),
  };
  const inside =
    entity instanceof QuadObject
      ? entity.hitTest(point.x, point.y)
      : entity.containsPoint(point.x, point.y);
  const depthParallax =
    entity instanceof QuadObject ? entity.getParallaxAt(point.x, point.y, true) : objectParallax;
  return inside && playerParallax < depthParallax;
};

ScriptRegistry.register('quad_occlusion_fade', ({ api, game, entity }) => {
  if (!(entity instanceof QuadObject || entity instanceof Entity)) {
    api.log('quad_occlusion_fade: attach this script to a Quad or Entity.');
    return;
  }
  const scene = entity.scene || game.sceneManager.currentScene;
  const player = scene?.player;
  if (!scene || !player) {
    api.log('quad_occlusion_fade: no Player found in the current scene.');
    return;
  }
  const activeApi = activeObjects.get(entity);
  if (activeApi && !activeApi.isDisposed()) return;
  activeObjects.set(entity, api);

  const fullAlpha = entity.opacity > 0 ? entity.opacity : 1;
  let occluded: boolean | null = null;
  let fromAlpha = entity.runtimeOpacity ?? entity.opacity;
  let elapsed = 0;
  let clearElapsed = 0;

  api.setInterval(() => {
    if (!scene.entities.includes(entity) || !scene.entities.includes(player)) return;

    const detectedOcclusion = isOccluded(entity, scene, player);

    if (occluded === null) {
      occluded = detectedOcclusion;
      fromAlpha = entity.runtimeOpacity ?? entity.opacity;
      elapsed = 0;
    } else if (detectedOcclusion) {
      clearElapsed = 0;
      if (!occluded) {
        occluded = true;
        fromAlpha = entity.runtimeOpacity ?? entity.opacity;
        elapsed = 0;
      }
    } else if (occluded) {
      clearElapsed += TICK_MS;
      if (clearElapsed >= CLEAR_HOLD_MS) {
        occluded = false;
        fromAlpha = entity.runtimeOpacity ?? entity.opacity;
        elapsed = 0;
      }
    }

    if (elapsed < FADE_MS) {
      elapsed = Math.min(FADE_MS, elapsed + TICK_MS);
      const eased = 0.5 - Math.cos((elapsed / FADE_MS) * Math.PI) / 2;
      entity.runtimeOpacity =
        fromAlpha + ((occluded ? fullAlpha * OCCLUDED_ALPHA : fullAlpha) - fromAlpha) * eased;
    }
  }, TICK_MS);
});

ScriptRegistry.onSceneEnter('quad_occlusion_fade', ({ entity, scene }) => {
  if (!(entity instanceof QuadObject || entity instanceof Entity)) return;
  const player = scene?.player;
  if (!scene || !player) return;
  const fullAlpha = entity.opacity > 0 ? entity.opacity : 1;
  entity.runtimeOpacity = isOccluded(entity, scene, player) ? 0 : fullAlpha;
});
