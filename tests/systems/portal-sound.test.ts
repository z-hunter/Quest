import { describe, expect, it, vi } from 'vitest';
import { SoundManager } from '../../src/systems/SoundManager';
import { playPortalSound } from '../../src/systems/PortalSound';

describe('Portal sound', () => {
  it('only plays in the scene that is still active after the sound loads', async () => {
    let finish!: () => void;
    const manager = {
      loadSound: vi.fn(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          })
      ),
      play: vi.fn(() => 3),
      attachSound: vi.fn(),
      isPlaying: vi.fn(() => true),
    };
    const getInstance = vi.spyOn(SoundManager, 'getInstance').mockReturnValue(manager as any);
    const scene: any = { game: { sceneManager: { currentScene: null } } };
    const object: any = { name: 'door' };
    scene.game.sceneManager.currentScene = scene;
    playPortalSound(scene, object, 'door.ogg');
    scene.game.sceneManager.currentScene = {};
    finish();
    await Promise.resolve();
    expect(manager.play).not.toHaveBeenCalled();
    scene.game.sceneManager.currentScene = scene;
    playPortalSound(scene, object, 'door.ogg');
    finish();
    await Promise.resolve();
    expect(manager.play).toHaveBeenCalledWith('door.ogg');
    expect(manager.attachSound).toHaveBeenCalledWith(3, 'door');
    getInstance.mockRestore();
  });
});
