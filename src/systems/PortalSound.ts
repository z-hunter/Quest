import type { Scene } from '../scene/Scene';
import type { SceneObject } from '../entities/SceneObject';
import { SoundManager } from './SoundManager';

const activePortalSounds = new Map<Scene, Set<number>>();

export function stopPortalSoundsOutside(scene: Scene): void {
  for (const [source, handles] of activePortalSounds) {
    if (source === scene) continue;
    for (const handle of handles) SoundManager.getInstance().stop(handle);
    activePortalSounds.delete(source);
  }
}

export function playPortalSound(scene: Scene, object: SceneObject, filename?: string): void {
  if (!filename || scene.game.sceneManager.currentScene !== scene) return;
  const sound = SoundManager.getInstance();
  void sound.loadSound(filename, `/sounds/${filename}`).then(() => {
    if (scene.game.sceneManager.currentScene !== scene) return;
    const handle = sound.play(filename);
    if (handle !== -1) {
      sound.attachSound(handle, object.name);
      const handles = activePortalSounds.get(scene) || new Set<number>();
      for (const previous of handles) if (!sound.isPlaying(previous)) handles.delete(previous);
      handles.add(handle);
      activePortalSounds.set(scene, handles);
    }
  });
}
