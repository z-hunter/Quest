import { Actor, resolveActorSprite, type ActorDirection } from '../entities/Actor';
import type { AnimationFrame, Animator } from '../core/Animator';
import type { SpriteData } from '../core/AssetLoader';

export interface MirrorActorVisual {
  image: HTMLImageElement;
  frame: AnimationFrame;
  flipX: boolean;
  widthScale: number;
  heightScale: number;
}

/** Samples the source animation clock without advancing it. */
export function mirrorAnimationFrameIndex(animator: Animator | null, frameCount: number): number {
  if (!Number.isInteger(frameCount) || frameCount <= 1 || !animator?.currentAnimation) return 0;
  const animation = animator.animations[animator.currentAnimation];
  const sourceCount = animation?.frames.length ?? 0;
  if (!sourceCount) return 0;
  const index = Math.max(0, Math.min(sourceCount - 1, Math.floor(animator.currentFrame || 0)));
  const duration = animator.frameDuration;
  const fraction =
    Number.isFinite(duration) && duration > 0 && Number.isFinite(animator.frameTimer)
      ? Math.max(0, Math.min(1, animator.frameTimer / duration))
      : 0;
  const phase = (index + fraction) / sourceCount;
  return Math.min(frameCount - 1, Math.floor(phase * frameCount));
}

/** Lazily resolves alternative artwork without changing the Actor or its animator. */
export class MirrorActorVisuals {
  private readonly cache = new WeakMap<Actor, Map<string, SpriteData | null>>();

  resolve(actor: Actor, direction: ActorDirection): MirrorActorVisual | null {
    const setId = actor.overrideAnimSet || actor.state;
    const set = actor.animSets[setId] ?? (setId !== 'idle' ? actor.animSets.idle : undefined);
    if (!set) return null;
    const selected = resolveActorSprite(set, actor.animSets.idle, direction);
    if (!selected.spriteName) return null;
    const normalize = (name: string) => name.toLowerCase().replace(/\.json$/, '');
    const selectedName = normalize(selected.spriteName);
    const currentName = normalize(actor.spriteName ?? '');
    if (
      currentName &&
      (selectedName === currentName ||
        currentName.endsWith('/' + selectedName) ||
        selectedName.endsWith('/' + currentName))
    ) {
      const frame = actor.animator?.getCurrentFrame();
      return actor.image && frame
        ? { image: actor.image, frame, flipX: selected.flipX, widthScale: 1, heightScale: 1 }
        : null;
    }

    let sprites = this.cache.get(actor);
    if (!sprites) this.cache.set(actor, (sprites = new Map()));
    if (!sprites.has(selected.spriteName)) {
      sprites.set(selected.spriteName, null);
      const cache = sprites;
      const name = selected.spriteName;
      void actor.game.assets
        .loadSprite(name)
        .then((data) => cache.set(name, data))
        .catch(() => {});
    }
    const data = sprites.get(selected.spriteName);
    if (!data) return null;
    const { json, image } = data;
    if (!json || !image) return null;
    const width = Number(json.width),
      height = Number(json.height);
    const count = Math.floor(Number(json.frames) || 1);
    const x = Number(json.x),
      y = Number(json.y);
    if (
      ![width, height, count, x, y, actor.baseWidth, actor.baseHeight].every(Number.isFinite) ||
      width <= 0 ||
      height <= 0 ||
      count <= 0 ||
      actor.baseWidth <= 0 ||
      actor.baseHeight <= 0
    )
      return null;
    const index = mirrorAnimationFrameIndex(actor.animator, count);
    return {
      image,
      frame: { x, y: y + index * height, w: width, h: height },
      flipX: selected.flipX,
      widthScale: width / actor.baseWidth,
      heightScale: height / actor.baseHeight,
    };
  }
}
