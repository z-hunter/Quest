import { describe, expect, it } from 'vitest';
import { Actor } from '../../src/entities/Actor';
import { ComponentSystem } from '../../src/systems/ComponentSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('ActorCommandExecutor scene context', () => {
  it('runs a command against the actor scene and applies requireState', () => {
    const fixture = createSceneFixture('active');
    const actorScene = fixture.addScene('actor_scene');
    const actor = new Actor(fixture.game, 0, 0, 10, 10, 'RemoteActor');
    actorScene.addEntity(actor);
    const target = new Actor(fixture.game, 0, 0, 10, 10, 'Door');
    target.components = [{ type: 'State', id: 'open', valueType: 'boolean', initialValue: false }];
    actorScene.addEntity(target);

    fixture.textAssets.setParserCommands([
      {
        id: 'open_remote_door',
        phrases: ['open door'],
        arguments: [],
        scenes: ['actor_scene'],
        plan: [
          { type: 'requireState', entityId: 'Door', stateId: 'open', operator: 'eq', value: false },
          { type: 'setEntityState', entityId: 'Door', stateId: 'open', value: true },
        ],
      },
    ]);

    const outcome = fixture.game.actorCommands.executeCommand(actor, 'open_remote_door');

    expect(outcome.status).toBe('ok');
    expect(ComponentSystem.getStateValue(target, 'open')).toBe(true);
    expect(fixture.game.sceneManager.currentScene).toBe(fixture.scene);
  });

  it('requires and changes a state directly on the actor scene', () => {
    const fixture = createSceneFixture('active');
    const actorScene = fixture.addScene('actor_scene');
    actorScene.components = [
      { type: 'State', id: 'Light', valueType: 'boolean', initialValue: false },
    ];
    const actor = new Actor(fixture.game, 0, 0, 10, 10, 'RemoteActor');
    actorScene.addEntity(actor);
    fixture.textAssets.setParserCommands([
      {
        id: 'turn_scene_light_on',
        phrases: ['turn on light'],
        arguments: [],
        scenes: ['actor_scene'],
        plan: [
          {
            type: 'requireSceneState',
            stateId: 'Light',
            operator: 'eq',
            value: false,
            missingMessageId: 'already_on',
          },
          { type: 'setSceneState', stateId: 'Light', value: true },
        ],
        messages: { already_on: 'The light is already on.' },
      },
    ]);

    const result = fixture.game.actorCommands.executeCommand(actor, 'turn_scene_light_on');
    const repeated = fixture.game.actorCommands.executeCommand(actor, 'turn_scene_light_on');

    expect(result.status).toBe('ok');
    expect(result.effects).toContain('scene_state_changed');
    expect(ComponentSystem.getStateValue(actorScene, 'Light')).toBe(true);
    expect(repeated.status).toBe('failed');
    expect(repeated.message).toBe('The light is already on.');
  });

  it('does not run the standard action for a replacement override or by command ID', () => {
    const fixture = createSceneFixture();
    const actor = fixture.addPlayer();
    fixture.textAssets.setParserCommands([
      {
        id: 'custom_look',
        phrases: [],
        arguments: [],
        override: { action: 'look', targetId: 'desk' },
        plan: [{ type: 'showText', text: 'A custom description.' }],
      },
    ]);
    let standardCalls = 0;

    const result = fixture.game.actorCommands.executeOverride(
      actor,
      'look',
      'desk',
      undefined,
      () => {
        standardCalls += 1;
        return { status: 'ok', code: 'looked' };
      }
    );
    const direct = fixture.game.actorCommands.executeCommand(actor, 'custom_look');

    expect(result?.data?.overrideApplied).toBe(true);
    expect(result?.data?.standardActionRan).toBe(false);
    expect(result?.message).toBe('A custom description.');
    expect(result?.effects).toBeUndefined();
    expect(standardCalls).toBe(0);
    expect(direct.status).toBe('failed');
  });

  it('reports requireState in affordances and keeps only real override effects', () => {
    const fixture = createSceneFixture();
    const actor = fixture.addPlayer();
    const door = fixture.addEntity('door', {
      components: [{ type: 'State', id: 'open', valueType: 'boolean', initialValue: true }],
    });
    fixture.textAssets.setParserCommands([
      {
        id: 'open_door',
        phrases: [],
        arguments: [],
        override: { action: 'look', targetId: 'door' },
        plan: [
          { type: 'requireState', entityId: 'door', stateId: 'open', operator: 'eq', value: false },
          { type: 'setEntityState', entityId: 'door', stateId: 'open', value: true },
        ],
      },
    ]);

    const affordance = fixture.game.actorCommands
      .getAffordancesForEntity(door, actor)
      .find((command: any) => command.id === 'open_door');
    expect(affordance).toMatchObject({
      executable: false,
      preconditions: [{ type: 'state', satisfied: false, stateId: 'open', actualValue: true }],
    });

    ComponentSystem.setStateValue(door, 'open', false);
    const result = fixture.game.actorCommands.executeOverride(
      actor,
      'look',
      'door',
      undefined,
      () => ({
        status: 'ok',
        code: 'looked',
      })
    );
    expect(result?.effects).toEqual(['entity_state_changed']);
  });

  it('does not run the standard action when an override precondition refuses it', () => {
    const fixture = createSceneFixture();
    const actor = fixture.addPlayer();
    fixture.textAssets.setParserCommands([
      {
        id: 'locked_look',
        phrases: [],
        arguments: [],
        override: { action: 'look', targetId: 'desk' },
        plan: [
          {
            type: 'requireState',
            entityId: 'desk',
            stateId: 'locked',
            operator: 'eq',
            value: false,
          },
          { type: 'runStandardAction' },
        ],
      },
    ]);
    let standardCalls = 0;

    const result = fixture.game.actorCommands.executeOverride(
      actor,
      'look',
      'desk',
      undefined,
      () => {
        standardCalls += 1;
        return { status: 'ok', code: 'looked' };
      }
    );

    expect(result?.status).toBe('failed');
    expect(result?.data?.overrideApplied).toBe(true);
    expect(result?.data?.standardActionRan).toBe(false);
    expect(standardCalls).toBe(0);
  });

  it('keeps override messages in plan order without duplicating the standard message', () => {
    const fixture = createSceneFixture();
    const actor = fixture.addPlayer();
    fixture.textAssets.setParserCommands([
      {
        id: 'annotated_look',
        phrases: [],
        arguments: [],
        override: { action: 'look', targetId: 'desk' },
        plan: [
          { type: 'showText', text: 'Before.' },
          { type: 'runStandardAction' },
          { type: 'showText', text: 'After.' },
        ],
      },
    ]);

    const result = fixture.game.actorCommands.executeOverride(
      actor,
      'look',
      'desk',
      undefined,
      () => ({
        status: 'ok',
        code: 'looked',
        message: 'Standard.',
      })
    );

    expect(result?.message).toBe('Before.\nStandard.\nAfter.');
    expect(result?.data?.standardActionRan).toBe(true);
  });

  it('retains a standard failure message once and stops later plan messages', () => {
    const fixture = createSceneFixture();
    const actor = fixture.addPlayer();
    fixture.textAssets.setParserCommands([
      {
        id: 'failed_look',
        phrases: [],
        arguments: [],
        override: { action: 'look', targetId: 'desk' },
        plan: [
          { type: 'showText', text: 'Before.' },
          { type: 'runStandardAction' },
          { type: 'showText', text: 'Unreachable.' },
        ],
      },
    ]);

    const result = fixture.game.actorCommands.executeOverride(
      actor,
      'look',
      'desk',
      undefined,
      () => ({
        status: 'failed',
        code: 'look_failed',
        message: 'Standard failure.',
      })
    );

    expect(result?.status).toBe('failed');
    expect(result?.message).toBe('Before.\nStandard failure.');
  });

  it('retains aggregated text and a failed requireState message for replacement overrides', () => {
    const fixture = createSceneFixture();
    const actor = fixture.addPlayer();
    const door = fixture.addEntity('door', {
      components: [{ type: 'State', id: 'open', valueType: 'boolean', initialValue: true }],
    });
    fixture.textAssets.setParserCommands([
      {
        id: 'locked_look',
        phrases: [],
        arguments: [],
        override: { action: 'look', targetId: 'door' },
        plan: [
          { type: 'showText', text: 'Before.' },
          {
            type: 'requireState',
            entityId: door.name,
            stateId: 'open',
            operator: 'eq',
            value: false,
            missingMessage: 'The door is already open.',
          },
        ],
      },
    ]);

    const result = fixture.game.actorCommands.executeOverride(
      actor,
      'look',
      'door',
      undefined,
      () => ({
        status: 'ok',
        code: 'looked',
      })
    );

    expect(result?.status).toBe('failed');
    expect(result?.message).toBe('Before.\nThe door is already open.');
  });
});
