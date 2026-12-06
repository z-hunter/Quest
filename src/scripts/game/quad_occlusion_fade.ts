import { ScriptRegistry } from '../../core/ScriptRegistry';
import { Entity } from '../../entities/Entity';
import { QuadObject } from '../../entities/QuadObject';

const TICK_MS = 16;
const FADE_MS = 400;
const CLEAR_HOLD_MS = 160;
const OCCLUDED_ALPHA = 0;
const activeObjects = new WeakSet<object>();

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
  if (activeObjects.has(entity)) return;
  activeObjects.add(entity);

  const fullAlpha = entity.opacity ?? 1;
  let occluded = false;
  let fromAlpha = fullAlpha;
  let elapsed = FADE_MS;
  let clearElapsed = 0;

  api.setInterval(() => {
    if (!scene.entities.includes(entity) || !scene.entities.includes(player)) return;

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
    const detectedOcclusion = inside && playerParallax < depthParallax;

    if (detectedOcclusion) {
      clearElapsed = 0;
      if (!occluded) {
        occluded = true;
        fromAlpha = entity.opacity ?? fullAlpha;
        elapsed = 0;
      }
    } else if (occluded) {
      clearElapsed += TICK_MS;
      if (clearElapsed >= CLEAR_HOLD_MS) {
        occluded = false;
        fromAlpha = entity.opacity ?? fullAlpha;
        elapsed = 0;
      }
    }

    if (elapsed < FADE_MS) {
      elapsed = Math.min(FADE_MS, elapsed + TICK_MS);
      const eased = 0.5 - Math.cos((elapsed / FADE_MS) * Math.PI) / 2;
      entity.opacity =
        fromAlpha + ((occluded ? fullAlpha * OCCLUDED_ALPHA : fullAlpha) - fromAlpha) * eased;
    }
  }, TICK_MS);
});
