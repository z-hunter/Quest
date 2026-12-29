import { describe, expect, it, vi } from 'vitest';
import { Console } from '../../src/core/Console';
import { Game } from '../../src/core/Game';
import { createDefaultQuestSettings } from '../../src/core/displaySettings';
import { ScriptRegistry } from '../../src/core/ScriptRegistry';
import { Entity } from '../../src/entities/Entity';
import { Actor } from '../../src/entities/Actor';
import { Scene } from '../../src/scene/Scene';
import { SceneManager } from '../../src/scene/SceneManager';
import { SaveManager } from '../../src/systems/SaveManager';
import { StateEventSystem } from '../../src/systems/StateEventSystem';
import { ComponentSystem } from '../../src/systems/ComponentSystem';
import { NpcWorldModelBuilder } from '../../src/mechanics/NpcWorldModelBuilder';
import { CommandKnowledge } from '../../src/mechanics/CommandKnowledge';
import { createTestGame } from '../fixtures/gameFactory';

function createHarness() {
  const harness = createTestGame();
  const game = harness.game as any;
  const manager = Object.create(SceneManager.prototype) as SceneManager;
  Object.assign(manager as any, {
    game,
    currentScene: null,
    scenes: new Map(),
    sceneRegistry: new Map(),
    authoredSceneData: new Map(),
    sceneRuntimeSnapshots: new Map(),
    sceneCacheMeta: new Map(),
    sceneCacheBudget: 100000,
    portalSceneIds: new Set(),
    registryReady: Promise.resolve(),
    gameStarted: false,
    firstEnteredSceneIds: new Set(),
    activatingFirstEnterSceneIds: new Set(),
    quarantinedFirstEnterSceneIds: new Set(),
    completedGameStartSceneIds: new Set(),
    restoringSavedScenes: false,
    pendingEntryId: null,
  });
  game.sceneManager = manager;
  (game.inventoryManager as any).sceneManager = manager;

  const room = new Scene(game, 'room', 'Room');
  const hall = new Scene(game, 'hall', 'Hall');
  const player = new Actor(game, 5, 6, 10, 10, 'hero');
  player.isPlayer = true;
  player.components = [{ type: 'Inventory', relation: 'in', items: [], capacity: 99, groups: [] }];
  room.addEntity(player);
  const npc = new Actor(game, 20, 30, 10, 10, 'guard');
  npc.components = [
    { type: 'Actor' },
    { type: 'NPC', memory: '', objectives: ['Patrol'], knownEntities: {} },
    { type: 'Inventory', relation: 'in', items: [], capacity: 4, groups: [] },
  ];
  room.addEntity(npc);
  const key = new Entity(game, 1, 1, 4, 4, 'key');
  key.components = [{ type: 'Item' }];
  room.addEntity(key);

  for (const scene of [room, hall]) {
    const data = scene.toJSON();
    (manager as any).authoredSceneData.set(scene.id, structuredClone(data));
    manager.sceneRegistry.set(scene.id, {
      id: scene.id,
      path: `${scene.id}.json`,
      name: scene.name,
      title: scene.name,
      sourceData: structuredClone(data),
      lastIndexed: Date.now(),
    });
    manager.scenes.set(scene.id, scene);
  }
  manager.currentScene = room;

  game.console = new Console(game);
  game.score = 0;
  game.parser = { pendingState: null };
  game.npcPuppetMaster = {
    haltAllNpcs: vi.fn(),
    exportSaveState: () => ({ actionHistories: {}, continuations: [] }),
    importSaveState: vi.fn(),
  };
  game.saveManager = new SaveManager(game);
  game.commandKnowledge = new CommandKnowledge();
  return { game, manager, room, hall, player, npc, key };
}

describe('SaveManager', () => {
  it('round-trips command knowledge into a fresh Game harness', () => {
    const source = createHarness();
    source.game.commandKnowledge.registerDisclosedObject('room', 'key', 'Brass key');
    source.game.commandKnowledge.registerAcceptedIntent(
      'look key',
      {
        stage: 'regex-v1',
        output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'key' }] },
        debug: {
          rawInput: 'look key',
          normalizedInput: 'LOOK KEY',
          verb: 'LOOK',
          noun: 'KEY',
          intent: 'look',
        },
      } as any,
      source.game.textAssets.getParserLexicon(),
      source.game.textAssets.getParserCommands()
    );
    const state = JSON.parse(JSON.stringify(source.game.saveManager.createState('knowledge')));
    expect(state.commandKnowledge).toEqual(source.game.commandKnowledge.toJSON());
    expect(state.commandKnowledge.expressions.look).toMatchObject({
      count: 1,
      lastUsed: 1,
      original: 'look',
    });
    expect(state.commandKnowledge.patterns['look <object>']).toMatchObject({
      count: 1,
      lastUsed: 1,
    });
    const savedSnapshot = JSON.stringify(state.commandKnowledge);

    const target = createHarness();
    target.game.commandKnowledge.fromJSON({
      expressions: {},
      patterns: {},
      sequence: 0,
      disclosedObjects: {},
    });
    target.game.saveManager.restoreState(state, true);

    expect(target.game.commandKnowledge.toJSON()).toEqual(source.game.commandKnowledge.toJSON());
    target.game.commandKnowledge.registerAcceptedIntent(
      'look key',
      {
        stage: 'regex-v1',
        output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'key' }] },
        debug: {
          rawInput: 'look key',
          normalizedInput: 'LOOK KEY',
          verb: 'LOOK',
          noun: 'KEY',
          intent: 'look',
        },
      } as any,
      target.game.textAssets.getParserLexicon(),
      target.game.textAssets.getParserCommands()
    );
    expect(target.game.commandKnowledge.toJSON().expressions.look).toMatchObject({
      count: 2,
      lastUsed: 2,
    });
    expect(target.game.commandKnowledge.toJSON().patterns['look <object>']).toMatchObject({
      count: 2,
      lastUsed: 2,
    });
    expect(target.game.commandKnowledge.toJSON().sequence).toBe(2);
    expect(JSON.stringify(state.commandKnowledge)).toBe(savedSnapshot);
  });

  it('isolates command knowledge between switched save slots', () => {
    const { game } = createHarness();
    game.commandKnowledge.registerDisclosedObject('room', 'key', 'Key A');
    const slotA = game.saveManager.createState('slot-a');
    game.commandKnowledge.reset();
    game.commandKnowledge.registerDisclosedObject('room', 'key', 'Key B');
    const slotB = game.saveManager.createState('slot-b');

    game.saveManager.restoreState(slotA, true);
    expect(game.commandKnowledge.getDisclosedObjects()).toContainEqual({
      sceneId: 'room',
      objectId: 'key',
      title: 'Key A',
    });
    game.saveManager.restoreState(slotB, true);
    expect(game.commandKnowledge.getDisclosedObjects()).toContainEqual({
      sceneId: 'room',
      objectId: 'key',
      title: 'Key B',
    });
    expect(game.commandKnowledge.getDisclosedObjects()).toHaveLength(1);
  });

  it('clears command knowledge when restoring a save without the optional field', () => {
    const { game } = createHarness();
    const legacy = game.saveManager.createState('legacy') as any;
    delete legacy.commandKnowledge;
    game.commandKnowledge.registerDisclosedObject('room', 'key', 'Current key');

    game.saveManager.restoreState(legacy, true);

    expect(game.commandKnowledge.toJSON()).toEqual({
      expressions: {},
      patterns: {},
      sequence: 0,
      disclosedObjects: {},
    });
  });

  it('rejects invalid command knowledge before mutating live knowledge or scenes', () => {
    const { game, manager } = createHarness();
    const state = game.saveManager.createState('invalid') as any;
    state.commandKnowledge = {
      expressions: { look: { count: -1, lastUsed: 0, original: 'look' } },
      patterns: {},
      sequence: 0,
      disclosedObjects: {},
    };
    game.commandKnowledge.registerDisclosedObject('room', 'key', 'Current key');
    const restoreScenes = vi.spyOn(manager, 'restoreSavedScenes');

    expect(() => game.saveManager.restoreState(state)).toThrow(/commandKnowledge/i);
    expect(game.commandKnowledge.getDisclosedObjects()).toEqual([
      { sceneId: 'room', objectId: 'key', title: 'Current key' },
    ]);
    expect(restoreScenes).not.toHaveBeenCalled();
  });

  it('rejects whitespace and mismatched normalized command knowledge keys', () => {
    const { game } = createHarness();
    const base = game.saveManager.createState('bad-knowledge-key') as any;
    const whitespaceKey = structuredClone(base);
    whitespaceKey.commandKnowledge.expressions[' '] = { count: 1, lastUsed: 1, original: 'look' };
    whitespaceKey.commandKnowledge.sequence = 1;
    expect(() => game.saveManager.restoreState(whitespaceKey, true)).toThrow(/normalized key/i);

    const mismatchedKey = structuredClone(base);
    mismatchedKey.commandKnowledge.expressions.look = { count: 1, lastUsed: 1, original: 'take' };
    mismatchedKey.commandKnowledge.sequence = 1;
    expect(() => game.saveManager.restoreState(mismatchedKey, true)).toThrow(/does not match/i);

    const invalidScenes = structuredClone(base);
    invalidScenes.commandKnowledge.sequence = 1;
    invalidScenes.commandKnowledge.patterns['turn light on'] = {
      count: 1,
      lastUsed: 1,
      scenes: [''],
    };
    expect(() => game.saveManager.restoreState(invalidScenes, true)).toThrow(/scene IDs/i);
  });

  it('invalidates an active completion session when restoring a save in the same scene', () => {
    const { game: rawGame, manager } = createHarness();
    const game = Object.setPrototypeOf(rawGame, Game.prototype) as any;
    game.settings = createDefaultQuestSettings();
    game.requestedEditorMode = 'game';
    game.editor = null;
    game.spriteEditor = null;
    let start = 2;
    let end = 2;
    game.consoleInput = {
      value: 'LO',
      disabled: false,
      get selectionStart() {
        return start;
      },
      get selectionEnd() {
        return end;
      },
      setSelectionRange(nextStart: number, nextEnd: number) {
        start = nextStart;
        end = nextEnd;
      },
    };
    game.commandKnowledge.registerAcceptedIntent(
      'LOOK',
      {
        stage: 'regex-v1',
        output: { kind: 'plan', actions: [{ type: 'lookScene' }] },
        debug: {
          rawInput: 'LOOK',
          normalizedInput: 'LOOK',
          verb: 'LOOK',
          noun: '',
          intent: 'look',
        },
      },
      game.textAssets.getParserLexicon()
    );
    const scene = manager.currentScene;
    expect(Game.prototype.cycleCommandCompletion.call(game)).toBe(true);
    expect(game.restoreCommandCompletionSession()).toBe(true);

    const state = game.saveManager.createState('session-reset');
    vi.spyOn(manager, 'restoreSavedScenes').mockImplementation(() => {});
    expect(Game.prototype.cycleCommandCompletion.call(game)).toBe(true);

    game.saveManager.restoreState(state, true);

    expect(manager.currentScene).toBe(scene);
    expect(game.restoreCommandCompletionSession()).toBe(false);
  });

  it('blocks saving during deferred scene startup and lets an initialized scene be saved', async () => {
    const { game, manager } = createHarness();
    game.isEditorModeRequested = true;

    await expect(game.saveManager.save('pending')).rejects.toThrow(
      'Cannot save before scene startup.'
    );

    game.isEditorModeRequested = false;
    manager.activateCurrentSceneScripts();
    game.isEditorModeRequested = true;

    expect(game.saveManager.createState('ready').sceneProgress).toMatchObject({
      gameStarted: true,
      firstEnteredSceneIds: ['room'],
    });
  });

  it('runs startup scripts after restoring a save made before scene startup', () => {
    const { game, manager, room } = createHarness();
    const scriptId = 'lifecycle.restore-before-startup';
    const firstEnter = vi.fn();
    ScriptRegistry.register(scriptId, firstEnter);
    room.scripts = { firstEnter: scriptId };
    const state = game.saveManager.createState('before-startup');

    try {
      game.saveManager.restoreState(state);

      expect(firstEnter).toHaveBeenCalledOnce();
      expect(manager.getSceneScriptProgress()).toMatchObject({
        gameStarted: true,
        firstEnteredSceneIds: ['room'],
      });
    } finally {
      ScriptRegistry.stop(scriptId);
    }
  });

  it('restores synchronized Portal states from a saved game', () => {
    const { game, manager, room, hall } = createHarness();
    const a = new Entity(game, 0, 0, 10, 10, 'door-a');
    const b = new Entity(game, 0, 0, 10, 10, 'door-b');
    a.components = [
      { type: 'Portal', targetSceneId: 'hall', targetPortalId: 'door-b' },
      { type: 'State', id: 'open', valueType: 'boolean', initialValue: false },
    ];
    b.components = [
      { type: 'Portal', targetSceneId: 'room', targetPortalId: 'door-a' },
      { type: 'State', id: 'open', valueType: 'boolean', initialValue: false },
    ];
    room.addEntity(a);
    hall.addEntity(b);
    for (const scene of [room, hall])
      manager.syncSceneRegistration(scene, undefined, scene.toJSON());
    StateEventSystem.setState(game, a, 'open', true);
    const saved = game.saveManager.createState('portal');
    StateEventSystem.setState(game, a, 'open', false);
    game.saveManager.restoreState(saved);
    expect(
      ComponentSystem.getStateValue(manager.scenes.get('room')!.getObjectByName('door-a'), 'open')
    ).toBe(true);
    expect(
      ComponentSystem.getStateValue(manager.scenes.get('hall')!.getObjectByName('door-b'), 'open')
    ).toBe(true);
  });

  it('round-trips optional scene script progress and restores legacy saves without it', () => {
    const { game, manager } = createHarness();
    const progress = {
      gameStarted: true,
      firstEnteredSceneIds: ['room', 'hall'],
      completedGameStartSceneIds: ['room'],
    };
    vi.spyOn(manager, 'getSceneScriptProgress').mockReturnValue(progress);
    const state = game.saveManager.createState('progress');
    expect(state.sceneProgress).toEqual(progress);

    const restoreScenes = vi.spyOn(manager, 'restoreSavedScenes').mockImplementation(() => {});
    game.saveManager.restoreState(state);
    expect(restoreScenes.mock.lastCall?.[1]).toBe('room');
    expect(restoreScenes.mock.lastCall?.[2]).toEqual(progress);

    const legacy = { ...state };
    delete (legacy as any).sceneProgress;
    game.saveManager.restoreState(legacy);
    expect(restoreScenes.mock.lastCall?.[1]).toBe('room');
    expect(restoreScenes.mock.lastCall?.[2]).toBeUndefined();
  });

  it('restores a pre-rename player save with a nonempty inventory by player identity', () => {
    const { game, manager, player, key } = createHarness();
    const playerInventory = player.components.find(
      (component: any) => component.type === 'Inventory'
    ) as any;
    player.name = 'Miles';
    playerInventory.items = ['key'];
    key.spatial = { parentNodeId: 'Miles', relation: 'in' };
    const preRenameState = game.saveManager.createState('pre-rename');

    const renamedAuthored = structuredClone(manager.authoredSceneData.get('room'));
    const authoredPlayer = renamedAuthored.entities.find((entity: any) => entity.isPlayer);
    authoredPlayer.name = 'miles';
    manager.authoredSceneData.set('room', renamedAuthored);
    manager.sceneRegistry.get('room').sourceData = renamedAuthored;

    game.saveManager.restoreState(preRenameState, true);

    expect(manager.currentScene?.player?.name).toBe('Miles');
    expect(
      (
        manager.currentScene?.player?.components.find(
          (component: any) => component.type === 'Inventory'
        ) as any
      ).items
    ).toContain('key');
    expect(manager.currentScene?.findEntity('key')?.spatial).toEqual({
      parentNodeId: 'Miles',
      relation: 'in',
    });
  });

  it('restores scene/NPC/item deltas, discoveries, parser and console runtime state', () => {
    const { game, manager, room, hall, player, npc, key } = createHarness();
    room.entities = room.entities.filter((entity) => entity !== npc && entity !== key);
    hall.addEntity(npc);
    hall.addEntity(key);
    npc.x = 77;
    const npcComponent = npc.components.find((component: any) => component.type === 'NPC') as any;
    npcComponent.memory = 'The key was found.';
    npcComponent.transientMemory = ['Arrived in Hall.'];
    npcComponent.objectives = ['Deliver the key to the archive'];
    npcComponent.knownEntities = {
      key: {
        id: 'key',
        title: 'Brass key',
        kind: 'item',
        lastSeenSceneId: 'hall',
        lastSeenAt: 1234,
        lastSeenLocation: {
          sceneId: 'hall',
          relation: 'in',
          targetId: 'guard',
          targetTitle: 'Guard',
        },
      },
    };
    const inventory = npc.components.find(
      (component: any) => component.type === 'Inventory'
    ) as any;
    inventory.items = ['key'];
    key.spatial = { parentNodeId: 'guard', relation: 'in' };
    key.visible = false;
    room.revealedHiddenEntities.add('secret');
    room.getRevealedHiddenEntities(player).add('secret');
    room.setParserNote('Door checked');
    room.markParserNoteNeedsCheck();
    room.setEntityParserNote('secret', 'The hidden panel is unlocked.');
    room.markEntityParserNoteNeedsCheck('secret');
    room.addParserRecentTurn('look at wall', 'A hidden panel is visible.');
    room.sceneLog.appendAction({
      actorId: 'hero',
      displayName: 'Hero',
      text: '[ Hero takes Key ]',
      knownByActorIds: ['guard'],
      timestamp: 1234,
      payload: { action: 'take', itemId: 'key' },
    });
    hall.setEntityParserNote('guard', 'The guard intends to deliver the key.');
    hall.markEntityParserNoteNeedsCheck('guard');
    game.parser.pendingState = {
      intent: 'take',
      question: 'Which key?',
      originalInput: 'take key',
    };
    game.console.addHistory('TAKE KEY');
    game.console.parserLlmEnabled = true;
    game.score = 42;
    manager.currentScene = hall;
    (manager as any).evictScene('room');

    // Exercise the file boundary as well as the in-memory restore path.
    const state = JSON.parse(JSON.stringify(game.saveManager.createState('slot one')));
    expect(
      state.scenes.find((scene: any) => scene.id === 'room')?.runtime?.sceneLog?.entries
    ).toEqual([expect.objectContaining({ text: '[ Hero takes Key ]' })]);
    expect(JSON.stringify(state)).toContain('"transientMemory":["Arrived in Hall."]');

    npcComponent.memory = 'corrupted';
    game.console.history = [];
    game.console.parserLlmEnabled = false;
    game.parser.pendingState = null;
    game.score = 0;
    game.saveManager.restoreState(state);

    const restoredRoom = manager.scenes.get('room')!;
    const restoredHall = manager.scenes.get('hall')!;
    const restoredNpc = restoredHall.getObjectByName('guard') as Actor;
    const restoredKey = restoredHall.getObjectByName('key') as Entity;
    expect(restoredRoom.getObjectByName('guard')).toBeNull();
    expect(restoredNpc.x).toBe(77);
    expect(
      (restoredNpc.components.find((component: any) => component.type === 'NPC') as any).memory
    ).toBe('The key was found.');
    const restoredNpcComponent = restoredNpc.components.find(
      (component: any) => component.type === 'NPC'
    ) as any;
    expect(restoredNpcComponent.objectives).toEqual(['Deliver the key to the archive']);
    expect(restoredNpcComponent.transientMemory).toEqual(['Arrived in Hall.']);
    expect(restoredNpcComponent.knownEntities).toEqual({
      key: {
        id: 'key',
        title: 'Brass key',
        kind: 'item',
        lastSeenSceneId: 'hall',
        lastSeenAt: 1234,
        lastSeenLocation: {
          sceneId: 'hall',
          relation: 'in',
          targetId: 'guard',
          targetTitle: 'Guard',
        },
      },
    });
    expect(
      new NpcWorldModelBuilder(game).build(restoredHall, { npcIds: ['guard'] }).npcs[0]
    ).toEqual(expect.objectContaining({ transientMemory: ['Arrived in Hall.'] }));
    expect(restoredKey.spatial).toEqual({ parentNodeId: 'guard', relation: 'in' });
    expect(restoredRoom.revealedHiddenEntities.has('secret')).toBe(true);
    expect(restoredRoom.getRevealedHiddenEntities(restoredRoom.player).has('secret')).toBe(true);
    expect(restoredRoom.getParserNote()).toBe('Door checked');
    expect(restoredRoom.getParserNoteNeedsCheck()).toBe(true);
    expect(restoredRoom.getEntityParserNote('secret')).toBe('The hidden panel is unlocked.');
    expect(restoredRoom.getEntityParserNoteNeedsCheck('secret')).toBe(true);
    expect(restoredRoom.getParserRecentTurns()).toEqual([
      { command: 'look at wall', response: 'A hidden panel is visible.' },
    ]);
    expect(restoredRoom.sceneLog.entries).toEqual([
      expect.objectContaining({
        text: '[ Hero takes Key ]',
        payload: { action: 'take', itemId: 'key' },
      }),
    ]);
    expect(restoredHall.getEntityParserNote('guard')).toBe('The guard intends to deliver the key.');
    expect(restoredHall.getEntityParserNoteNeedsCheck('guard')).toBe(true);
    expect(game.parser.pendingState?.question).toBe('Which key?');
    expect(game.console.history).toEqual(['TAKE KEY']);
    expect(game.console.parserLlmEnabled).toBe(true);
    expect(game.score).toBe(42);
  });

  it('normalizes safe save filenames and rejects traversal-like names', () => {
    expect(SaveManager.pathFor('slot one')).toBe('saves/slot_one.json');
    expect(() => SaveManager.pathFor('../slot')).toThrow('Save name');
  });

  it('rejects a save when its authored scene compatibility manifest no longer matches', () => {
    const { game } = createHarness();
    const state = game.saveManager.createState('slot');
    state.compatibility.authoredSceneHashes.room = 'fnv1a32:00000000';

    expect(() => game.saveManager.restoreState(state)).toThrow(
      "Save is incompatible with authored scene 'room'"
    );
  });

  it('updates authoredSceneData when syncSceneRegistration is called with updateAuthored=true, but not when false', () => {
    const { manager, room } = createHarness();

    // 1. Initially authoredSceneData has the original room data.
    const originalName = (manager as any).authoredSceneData.get('room').name;
    expect(originalName).toBe('Room');

    // 2. Modify room name in a new data structure and sync registration with updateAuthored = true
    const updatedData = room.toJSON();
    updatedData.name = 'Updated Room Name';

    manager.syncSceneRegistration(room, undefined, updatedData, true);
    expect((manager as any).authoredSceneData.get('room').name).toBe('Updated Room Name');

    // 3. Sync registration with updateAuthored = false (e.g. during restoreSavedScenes)
    // It should NOT overwrite the authoredSceneData because updateAuthored is false.
    const restoredData = room.toJSON();
    restoredData.name = 'Restored Saved State';

    manager.syncSceneRegistration(room, undefined, restoredData, false);
    // Since updateAuthored is false, and 'room' already exists in authoredSceneData, it should keep the old one ('Updated Room Name')
    expect((manager as any).authoredSceneData.get('room').name).toBe('Updated Room Name');
  });
});
