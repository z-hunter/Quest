import { describe, expect, it, vi } from 'vitest';
import { Game } from '../../src/core/Game';
import { Actor } from '../../src/entities/Actor';
import { NpcWorldModelBuilder } from '../../src/mechanics/NpcWorldModelBuilder';
import { createGameSemanticFixture } from '../fixtures/gameSemanticFactory';

function addActor(
  fixture: ReturnType<typeof createGameSemanticFixture>,
  name: string,
  x: number,
  npc = false,
  scene = fixture.scene
): Actor {
  const actor = new Actor(fixture.game, x, 0, 10, 10, name);
  actor.components = npc ? [{ type: 'NPC', enabled: true }] : [{ type: 'Actor' }];
  scene.addEntity(actor);
  fixture.textAssets.setObject(name, { title: name, description: `${name} actor` });
  return actor;
}

describe('observed Actor actions', () => {
  it('routes offscreen NPC speech to listeners in the speaker scene', async () => {
    const fixture = createGameSemanticFixture('player_scene');
    fixture.addPlayer('Hero', 0, 0);
    const playerSceneNpc = addActor(fixture, 'PlayerSceneNpc', 20, true);
    const corridor = fixture.addScene('corridor', 'Corridor');
    const linda = addActor(fixture, 'Linda', 0, true, corridor);
    const rick = addActor(fixture, 'Rick', 20, true, corridor);
    const scheduleScene = vi.fn().mockResolvedValue(undefined);
    (fixture.game as any).npcWorldModelBuilder = new NpcWorldModelBuilder(fixture.game);
    (fixture.game as any).npcPuppetMaster = { scheduleScene };
    const log = vi.fn();
    (fixture.game as any).console = { log };

    await Game.prototype.sayAsActor.call(fixture.game, linda, 'Rick, can you help me?', {
      triggerPuppetMaster: true,
    });

    expect(fixture.scene.sceneLog.entries).toEqual([]);
    expect(corridor.sceneLog.entries).toEqual([
      expect.objectContaining({
        actorId: linda.name,
        text: 'Rick, can you help me?',
        knownByActorIds: [rick.name],
      }),
    ]);
    expect(corridor.sceneLog.entries[0].knownByActorIds).not.toContain(playerSceneNpc.name);
    expect(scheduleScene).toHaveBeenCalledTimes(1);
    expect(scheduleScene).toHaveBeenCalledWith(corridor, { resetRateBudget: false });
    expect(log).not.toHaveBeenCalled();
  });

  it('records an action for every nearby Actor without waking Puppet Master', () => {
    const fixture = createGameSemanticFixture();
    const player = fixture.addPlayer('Hero', 0, 0);
    const npc = addActor(fixture, 'Linda', 40, true);
    const ambientActor = addActor(fixture, 'Kermit', 50);
    const farActor = addActor(fixture, 'Miles', 500);
    npc.perceptionRadius = 100;
    ambientActor.perceptionRadius = 100;
    farActor.perceptionRadius = 100;
    const boombox = fixture.addEntity('boombox', { title: 'Boombox' });
    const scheduleNpc = vi.fn();
    (fixture.game as any).npcPuppetMaster = { scheduleNpc };
    (fixture.game as any).console = { log: vi.fn() };

    Game.prototype.emitActorAction.call(fixture.game, player, 'examine', boombox, {
      targetId: boombox.name,
    });

    expect(fixture.scene.sceneLog.entries).toHaveLength(1);
    expect(fixture.scene.sceneLog.entries[0].knownByActorIds).toEqual(['Linda', 'Kermit']);
    expect(scheduleNpc).not.toHaveBeenCalled();
  });

  it('shows a nearby foreign action to the player but never echoes the player own action', () => {
    const fixture = createGameSemanticFixture();
    const player = fixture.addPlayer('Hero', 0, 0);
    const npc = addActor(fixture, 'Linda', 30, true);
    player.perceptionRadius = 100;
    npc.perceptionRadius = 100;
    const sofa = fixture.addEntity('sofa', { title: 'Sofa' });
    const log = vi.fn();
    (fixture.game as any).console = { log };

    Game.prototype.emitActorAction.call(fixture.game, npc, 'look', sofa, {
      targetId: sofa.name,
      relation: 'under',
    });
    expect(log).toHaveBeenCalledWith('[ Linda is looking under Sofa ]', 'info', {
      showInClosed: true,
    });

    log.mockClear();
    Game.prototype.emitActorAction.call(fixture.game, player, 'look', sofa, {
      targetId: sofa.name,
    });
    expect(log).not.toHaveBeenCalled();

    npc.x = 500;
    sofa.x = 500;
    log.mockClear();
    Game.prototype.emitActorAction.call(fixture.game, npc, 'look', sofa, {
      targetId: sofa.name,
    });
    expect(log).not.toHaveBeenCalled();
  });

  it('records an NPC action for both the player and nearby NPC observers', () => {
    const fixture = createGameSemanticFixture();
    const player = fixture.addPlayer('Hero', 0, 0);
    const actor = addActor(fixture, 'Linda', 20, true);
    const observer = addActor(fixture, 'Kermit', 40, true);
    player.perceptionRadius = 100;
    observer.perceptionRadius = 100;
    const sofa = fixture.addEntity('sofa', { title: 'Sofa' });
    (fixture.game as any).console = { log: vi.fn() };

    Game.prototype.emitActorAction.call(fixture.game, actor, 'look', sofa, {
      targetId: sofa.name,
    });

    expect(fixture.scene.sceneLog.entries[0].knownByActorIds).toEqual(['Hero', 'Kermit']);
  });

  it('limits player command observations to NPCs in perception range', () => {
    const fixture = createGameSemanticFixture();
    const player = fixture.addPlayer('Hero', 0, 0);
    const nearObserver = addActor(fixture, 'Linda', 20, true);
    const farObserver = addActor(fixture, 'Kermit', 500, true);
    nearObserver.perceptionRadius = 100;
    farObserver.perceptionRadius = 100;
    fixture.textAssets.setParserCommands([
      {
        id: 'turn_scene_light_on',
        phrases: ['turn on light'],
        arguments: [],
        scenes: [fixture.scene.id],
        plan: [{ type: 'showText', text: 'The light turns on.' }],
      },
    ]);

    const result = fixture.game.actorCommands.executeCommand(player, 'turn_scene_light_on');

    expect(result.status).toBe('ok');
    expect(fixture.scene.sceneLog.entries).toHaveLength(1);
    expect(fixture.scene.sceneLog.entries[0].knownByActorIds).toEqual([nearObserver.name]);
  });

  it('shows an NPC command to the player and nearby NPCs only', () => {
    const fixture = createGameSemanticFixture();
    const player = fixture.addPlayer('Hero', 0, 0);
    const actor = addActor(fixture, 'Linda', 20, true);
    const nearObserver = addActor(fixture, 'Kermit', 40, true);
    const farObserver = addActor(fixture, 'Miles', 500, true);
    player.perceptionRadius = 100;
    nearObserver.perceptionRadius = 100;
    farObserver.perceptionRadius = 100;
    const log = vi.fn();
    (fixture.game as any).console = { log };
    fixture.textAssets.setParserCommands([
      {
        id: 'turn_scene_light_on',
        phrases: ['turn on light'],
        arguments: [],
        scenes: [fixture.scene.id],
        plan: [{ type: 'showText', text: 'The light turns on.' }],
      },
    ]);

    const result = fixture.game.actorCommands.executeCommand(actor, 'turn_scene_light_on');

    expect(result.status).toBe('ok');
    expect(fixture.scene.sceneLog.entries[0].knownByActorIds).toEqual([
      player.name,
      nearObserver.name,
    ]);
    expect(log).toHaveBeenCalledWith('[ Linda: turn on light ]', 'info', { showInClosed: true });
  });

  it('formats item, relation, use and Exit observations from structured payloads', () => {
    const fixture = createGameSemanticFixture();
    const player = fixture.addPlayer('Hero', 0, 0);
    const npc = addActor(fixture, 'Linda', 20, true);
    player.perceptionRadius = 100;
    const cassette = fixture.addEntity('cassette', { title: 'Cassette' });
    const recorder = fixture.addEntity('recorder', { title: 'Recorder' });
    const door = fixture.addEntity('door', { title: 'Door' });
    const log = vi.fn();
    (fixture.game as any).console = { log };

    Game.prototype.emitActorAction.call(fixture.game, npc, 'take', null, {
      itemId: cassette.name,
    });
    Game.prototype.emitActorAction.call(fixture.game, npc, 'put', null, {
      itemId: cassette.name,
      targetId: null,
      relation: 'on',
    });
    Game.prototype.emitActorAction.call(fixture.game, npc, 'put', recorder, {
      itemId: cassette.name,
      targetId: recorder.name,
      relation: 'in',
    });
    Game.prototype.emitActorAction.call(fixture.game, npc, 'use', recorder, {
      itemId: cassette.name,
      targetId: recorder.name,
    });
    Game.prototype.emitActorAction.call(fixture.game, npc, 'traverse_exit', door, {
      targetId: door.name,
    });
    Game.prototype.emitActorAction.call(fixture.game, npc, 'left_immediate_area');

    expect(log.mock.calls.map(([text]) => text)).toEqual([
      '[ Linda takes Cassette ]',
      '[ Linda puts down Cassette ]',
      '[ Linda puts Cassette in Recorder ]',
      '[ Linda uses Cassette on Recorder ]',
      '[ Linda goes through Door ]',
      '[ Linda left the immediate area ]',
    ]);
    expect(fixture.scene.sceneLog.entries.at(-1)?.payload).toEqual({
      action: 'left_immediate_area',
    });
  });

  it('keeps an observed action unread until the NPC next processes its scene log', () => {
    const fixture = createGameSemanticFixture();
    const player = fixture.addPlayer('Hero', 0, 0);
    const npc = addActor(fixture, 'Linda', 30, true);
    npc.perceptionRadius = 100;
    const boombox = fixture.addEntity('boombox', { title: 'Boombox' });
    (fixture.game as any).console = { log: vi.fn() };

    Game.prototype.emitActorAction.call(fixture.game, player, 'examine', boombox, {
      targetId: boombox.name,
    });
    const firstContext = new NpcWorldModelBuilder(fixture.game).build(fixture.scene).npcs[0];
    expect(firstContext.newEvents.map((entry) => entry.text)).toEqual([
      '[ Hero is examining Boombox ]',
    ]);

    fixture.scene.sceneLog.markProcessed(undefined, npc.name);
    const nextContext = new NpcWorldModelBuilder(fixture.game).build(fixture.scene).npcs[0];
    expect(nextContext.newEvents || []).toEqual([]);
    expect(nextContext.recentEvents.map((entry) => entry.text)).toContain(
      '[ Hero is examining Boombox ]'
    );
  });

  it('migrates the legacy NPC perception radius into the Actor property', () => {
    const fixture = createGameSemanticFixture();
    const source = addActor(fixture, 'Legacy', 0, true);
    const data = source.toJSON() as any;
    delete data.perceptionRadius;
    data.components = [{ type: 'NPC', enabled: true, perceptionRadius: 175 }];

    const loaded = Actor.fromJSON(fixture.game, data);

    expect(loaded.perceptionRadius).toBe(175);
    expect((loaded.toJSON() as any).perceptionRadius).toBe(175);
  });
});
