import { afterEach, describe, expect, it, vi } from 'vitest';
import { TextAssetManager } from '../../src/core/TextAssetManager';
import { SceneManager } from '../../src/scene/SceneManager';
import { SoundManager } from '../../src/systems/SoundManager';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('scene resource preloading', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('accepts only live, cached background portal destinations for texture preparation', () => {
    const { game, scene, addScene } = createSceneFixture('start');
    const destination = addScene('next');
    vi.spyOn(SceneManager.prototype, 'refreshSceneRegistry').mockResolvedValue();
    const manager = new SceneManager(game);
    manager.currentScene = scene;
    manager.scenes.set(destination.id, destination);
    expect(manager.isBackgroundPortalScene(destination)).toBe(false);
    manager['portalSceneIds'].add(destination.id);
    expect(manager.isBackgroundPortalScene(destination)).toBe(true);
    manager.currentScene = destination;
    expect(manager.isBackgroundPortalScene(destination)).toBe(false);
    manager.currentScene = scene;
    manager.scenes.delete(destination.id);
    expect(manager.isBackgroundPortalScene(destination)).toBe(false);
    manager.scenes.set(destination.id, destination);
    manager.dispose();
    expect(manager.isBackgroundPortalScene(destination)).toBe(false);
  });

  it('loads each shared switch sound once across entities and triggers', async () => {
    const fixture = createSceneFixture('drawers');
    const component = { type: 'Switch', sound1: 'open.wav', sound2: 'close.wav' };
    fixture.addEntity('drawer', { components: [component] });
    fixture.addTriggerbox('handle', { components: [{ ...component, sound1: 'close.wav' }] });
    vi.spyOn(SceneManager.prototype, 'refreshSceneRegistry').mockResolvedValue();
    const load = vi.spyOn(SoundManager.getInstance(), 'loadSound').mockResolvedValue();
    const manager = new SceneManager(fixture.game);

    await manager['preloadSwitchSounds'](fixture.scene);

    expect(load.mock.calls).toEqual([
      ['open.wav', '/sounds/open.wav'],
      ['close.wav', '/sounds/close.wav'],
    ]);
  });

  it('reads a shared group once per load and picks up edits on reload in dev', async () => {
    const fixture = createSceneFixture('drawers');
    fixture.addEntity('drawer', { groupID: '#shared' });
    fixture.addTriggerbox('handle', { groupID: '#shared, #extra' });
    const texts = new TextAssetManager();
    const fetchMock = vi.fn(async (_url: string) => Response.json({ title: 'First' }));
    vi.stubGlobal('fetch', fetchMock);
    const groupReads = () =>
      fetchMock.mock.calls.filter(([url]) => url.startsWith('/text/objects/%23shared.json?'));

    await texts.preloadScene(fixture.scene);
    expect(groupReads()).toHaveLength(1);
    expect(texts.getResolvedObjectAssetField('#extra', 'title')).toBe('First');

    fetchMock.mockImplementation(async () => Response.json({ title: 'Edited' }));
    await texts.preloadScene(fixture.scene);
    expect(groupReads()).toHaveLength(2);
    expect(texts.getResolvedObjectAssetField('#shared', 'title')).toBe('Edited');
  });

  it('uses only published object files with their authored spelling on static web', async () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('DEV', false);
    const fixture = createSceneFixture('test_room');
    fixture.addEntity('miles');
    const battery = fixture.addEntity('batteryAAA', { groupID: '#aaa, #missing' });
    const fetchMock = vi.fn(async (url: string) =>
      Response.json({ title: url.includes('%23aaa') ? 'AAA batteries' : 'Miles' })
    );
    vi.stubGlobal('fetch', fetchMock);
    const registry = vi.spyOn(SceneManager.prototype, 'refreshSceneRegistry').mockResolvedValue();
    const manager = new SceneManager(fixture.game);
    const texts = new TextAssetManager();

    await expect(manager.waitForSceneRegistry()).resolves.toBeUndefined();
    await texts.preloadScene(fixture.scene);

    expect(registry).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.map(([url]) => url.split('?')[0]).sort()).toEqual([
      '/text/objects/%23aaa.json',
      '/text/objects/Miles.json',
      '/text/scenes/test_room.json',
    ]);
    expect(texts.getResolvedObjectField(battery, 'title')).toBe('AAA batteries');
  });

  it('does not call the dev file API when a static server returns HTML for a group', async () => {
    vi.stubEnv('DEV', false);
    const fetchMock = vi.fn(
      async () =>
        new Response('<html/>', {
          headers: { 'Content-Type': 'text/html' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    expect(await new TextAssetManager().readObjectAssetById('#missing')).toBeNull();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('indexes scenes and reads unbundled project files in production Tauri', async () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('DEV', false);
    const invoke = vi.fn(async (command: string) =>
      command === 'list_project_files' ? [] : '{"title":"Local"}'
    );
    vi.stubGlobal('window', { __TAURI_INTERNALS__: { invoke } });
    const fixture = createSceneFixture('custom');
    fixture.addEntity('local-only');
    new SceneManager(fixture.game);
    const texts = new TextAssetManager();

    await texts.preloadScene(fixture.scene);

    expect(invoke).toHaveBeenCalledWith('list_project_files', { path: 'public/scenes' });
    expect(invoke).toHaveBeenCalledWith('read_project_file_existing', {
      path: 'public/text/objects/local-only.json',
    });
    expect(texts.getResolvedObjectAssetField('local-only', 'title')).toBe('Local');
  });
});
