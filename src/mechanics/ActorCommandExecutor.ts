import type { GameActionOutcome } from '../core/GameActionTypes';
import { findCommandOverride, isCommandInScene } from './parserCommands';
import type { SpatialRelationType } from '../scene/spatialTypes';
import type { Scene } from '../scene/Scene';
import type { IGame } from '../core/IGame';
import { ScriptRegistry } from '../core/ScriptRegistry';
import { Actor } from '../entities/Actor';
import { Entity } from '../entities/Entity';
import type { SceneObject } from '../entities/SceneObject';
import { ComponentSystem, type StateValue } from '../systems/ComponentSystem';
import { StateEventSystem } from '../systems/StateEventSystem';
import type {
  ParserCommandActionSpec,
  ParserCommandArgumentValidation,
  ParserCommandSpec,
  ParserScopeSlice,
} from './parserTypes';

type ActorCommandPlanState = Record<string, Entity | string | undefined>;

export type ActorCommandOutcome = GameActionOutcome & {
  displayMessages?: string[];
  expectedWorldChange?: boolean;
};

export type ActorUseOutcome = ActorCommandOutcome;

export type ActorCommandAffordance = {
  id: string;
  label: string;
  available?: boolean;
  executable?: boolean;
  requires?: Array<{
    entityId: string;
    scope: string;
    satisfied?: boolean;
    via?: 'held' | 'reachable' | 'visible' | 'takable';
  }>;
  effects?: Array<{ type: string; stateId?: string; value?: StateValue }>;
  preconditions?: Array<{
    type: 'entity_available' | 'contained_group_entity' | 'numeric_state' | 'state';
    satisfied: boolean;
    entityId?: string;
    containerId?: string;
    sceneId?: string;
    groupId?: string;
    itemId?: string;
    stateId?: string;
    operator?: 'gt' | 'gte' | 'lt' | 'lte' | 'eq';
    expectedValue?: StateValue;
    actualValue?: StateValue;
  }>;
};

export class ActorCommandExecutor {
  private readonly game: IGame;

  constructor(game: IGame) {
    this.game = game;
  }

  executeCommand(
    actor: Actor,
    commandId: string,
    argumentsByName: Record<string, string | null> = {}
  ): ActorCommandOutcome {
    const command = this.game.textAssets
      .getParserCommands()
      .find(
        (candidate) =>
          candidate.id === commandId &&
          isCommandInScene(candidate, this.getActorScene(actor)?.id || '')
      );
    if (!command) {
      return {
        status: 'failed',
        code: 'actor_command_not_found',
        data: { commandId },
        recoverable: true,
      };
    }
    if (command.override) {
      return {
        status: 'failed',
        code: 'actor_command_override_requires_standard_action',
        data: { commandId },
        recoverable: true,
      };
    }
    return this.executeCommandSpec(actor, command, argumentsByName);
  }

  private executeCommandSpec(
    actor: Actor,
    command: ParserCommandSpec,
    argumentsByName: Record<string, string | null>,
    runStandard?: () => GameActionOutcome,
    emitCommandEvent: boolean = true,
    aggregateMessages: boolean = false
  ): ActorCommandOutcome {
    const state: ActorCommandPlanState = {};
    const displayMessages: string[] = [];
    const messages: string[] = [];
    const effects: string[] = [];
    for (const step of command.plan) {
      const outcome = this.executeCommandStep(
        actor,
        command,
        step,
        argumentsByName,
        state,
        runStandard
      );
      if (outcome.displayMessages?.length) {
        displayMessages.push(...outcome.displayMessages);
      }
      if (aggregateMessages) {
        const stepMessages = outcome.displayMessages?.length
          ? outcome.displayMessages
          : outcome.message
            ? [outcome.message]
            : [];
        messages.push(...stepMessages);
      }
      if (step.type !== 'runStandardAction' && outcome.effects?.length) {
        effects.push(...outcome.effects);
      }
      if (outcome.status !== 'ok') {
        return {
          ...outcome,
          ...(effects.length || step.type === 'runStandardAction' ? { effects } : {}),
          ...(aggregateMessages && messages.length ? { message: messages.join('\n') } : {}),
          displayMessages,
        };
      }
    }

    const hasSpecificEmit = command.plan.some((step) => step.type === 'actorUseOn');
    if (!hasSpecificEmit && emitCommandEvent) {
      this.game.emitActorAction?.(actor, 'command', null, { commandId: command.id });
    }
    return {
      status: 'ok',
      code: 'actor_command_executed',
      expectedWorldChange: command.plan.every((step) =>
        ['requireSceneState', 'setSceneState', 'showText'].includes(step.type)
      ),
      data: { commandId: command.id },
      ...(effects.length ? { effects } : {}),
      displayMessages,
      ...(aggregateMessages && messages.length ? { message: messages.join('\n') } : {}),
    };
  }

  hasOverride(
    sceneId: string,
    action: 'look' | 'examine',
    targetId: string,
    relation?: SpatialRelationType
  ): boolean {
    return !!findCommandOverride(
      this.game.textAssets.getParserCommands(),
      sceneId,
      action,
      targetId,
      relation
    );
  }

  executeOverride(
    actor: Actor,
    action: 'look' | 'examine',
    targetId: string,
    relation: SpatialRelationType | undefined,
    runStandard: () => GameActionOutcome
  ): GameActionOutcome | null {
    const scene = this.getActorScene(actor);
    const command =
      scene &&
      findCommandOverride(
        this.game.textAssets.getParserCommands(),
        scene.id,
        action,
        targetId,
        relation,
        true
      );
    if (!command) return null;

    let original: GameActionOutcome | null = null;
    const custom = this.executeCommandSpec(
      actor,
      command,
      {},
      () => {
        original ??= runStandard();
        return original;
      },
      false,
      true
    );
    const standardOutcome = original as GameActionOutcome | null;
    if (!standardOutcome) {
      return {
        ...custom,
        ...(!custom.message && custom.displayMessages?.length
          ? { message: custom.displayMessages.join('\n') }
          : {}),
        data: { ...custom.data, overrideApplied: true, standardActionRan: false },
      };
    }
    const displayMessages = custom.displayMessages || [];
    return {
      ...standardOutcome,
      ...(custom.status === 'failed' ? { status: 'failed' as const, code: custom.code } : {}),
      ...(custom.message ? { message: custom.message } : {}),
      ...(displayMessages.length ? { displayMessages } : {}),
      ...(custom.effects?.length
        ? { effects: [...(standardOutcome.effects || []), ...custom.effects] }
        : {}),
      data: {
        ...standardOutcome.data,
        ...custom.data,
        originalOutcome: standardOutcome,
        overrideApplied: true,
        standardActionRan: true,
      },
    };
  }

  useItemOn(actor: Actor, itemId: string, targetId: string): ActorUseOutcome {
    const scene = this.getActorScene(actor);
    const item = scene?.getObjectByName(itemId);
    const target = scene?.getObjectByName(targetId);
    if (!(item instanceof Entity)) {
      return {
        status: 'failed',
        code: 'use_item_not_found',
        data: { itemId, targetId },
        recoverable: true,
      };
    }
    if (!target) {
      return {
        status: 'failed',
        code: 'use_target_not_found',
        data: { itemId, targetId },
        recoverable: true,
      };
    }
    if (!this.isEntityInActorInventory(actor, item) && !this.isReachable(actor, item)) {
      return {
        status: 'failed',
        code: 'use_item_unavailable',
        message: this.game.text('parser.command_no_effect'),
        data: { itemId, targetId },
        recoverable: true,
      };
    }
    if (
      !(target instanceof Entity && this.isEntityInActorInventory(actor, target)) &&
      !this.isReachable(actor, target)
    ) {
      return {
        status: 'failed',
        code: 'use_target_unreachable',
        message: ComponentSystem.getInteractionDistanceError(target, actor) || undefined,
        data: { itemId, targetId },
        recoverable: true,
      };
    }

    const interactionId =
      target.interactions?.USE ||
      target.interactions?.use ||
      target.interactions?.[`USE:${item.name}`] ||
      target.interactions?.[`use:${item.name}`];
    if (interactionId) {
      if (!ScriptRegistry.has(interactionId)) {
        return {
          status: 'failed',
          code: 'use_script_not_found',
          data: { itemId, targetId, scriptId: interactionId },
          recoverable: true,
        };
      }
      ScriptRegistry.execute(interactionId, {
        game: this.game,
        entity: target,
        args: { actorId: actor.name, itemId: item.name, targetId: target.name },
        scene,
      });
      this.game.emitActorAction?.(actor, 'use', target, {
        itemId: item.name,
        targetId: target.name,
      });
      return {
        status: 'ok',
        code: 'use_script_executed',
        data: { itemId, targetId, scriptId: interactionId },
        effects: ['script_started'],
      };
    }

    return {
      status: 'failed',
      code: 'use_no_effect',
      message: this.game.text('parser.command_no_effect'),
      data: { itemId, targetId },
      recoverable: true,
    };
  }

  getAffordancesForEntity(entity: SceneObject, actor?: Actor | null): ActorCommandAffordance[] {
    const commands = this.game.textAssets.getParserCommands();
    return commands
      .filter((command) => command.id !== 'use_on' && this.commandTargetsEntity(command, entity))
      .map((command) => this.buildAffordance(command, entity, actor || null));
  }

  getAffordancesForScene(scene: Scene, actor?: Actor | null): ActorCommandAffordance[] {
    return this.game.textAssets
      .getParserCommands()
      .filter(
        (command) =>
          command.id !== 'use_on' &&
          !command.override &&
          isCommandInScene(command, scene.id) &&
          (command.plan.some((step) => step.type === 'setSceneState') ||
            !command.plan.some(
              (step) =>
                step.type === 'setEntityState' ||
                step.type === 'requireEntityAvailable' ||
                step.type === 'requireAnyEntityAvailable'
            ))
      )
      .map((command) => this.buildAffordance(command, null, actor || null));
  }

  private executeCommandStep(
    actor: Actor,
    command: ParserCommandSpec,
    step: ParserCommandActionSpec,
    argumentsByName: Record<string, string | null>,
    state: ActorCommandPlanState,
    runStandard?: () => GameActionOutcome
  ): ActorCommandOutcome {
    switch (step.type) {
      case 'resolveArgumentEntity':
        return this.resolveArgumentEntity(actor, command, step, argumentsByName, state);
      case 'ensureHeldEntity':
        return this.ensureHeldEntity(actor, command, step, state);
      case 'actorUseOn':
        return this.actorUseOn(actor, command, step, state);
      case 'removeInventoryEntity':
        return this.removeInventoryEntity(actor, step, state);
      case 'showText':
        return this.captureShowText(command, step, state);
      case 'runStandardAction':
        return runStandard
          ? runStandard()
          : {
              status: 'failed',
              code: 'standard_action_unavailable',
              recoverable: false,
            };
      case 'requireEntityAvailable':
        return this.requireEntityAvailable(actor, command, step, state);
      case 'requireAnyEntityAvailable':
        return this.requireAnyEntityAvailable(actor, command, step, state);
      case 'requireContainedGroupEntity':
        return this.requireContainedGroupEntity(command, step, state);
      case 'requireNumericState':
        return this.requireNumericState(command, step, state);
      case 'requireState':
        return this.requireState(actor, command, step, state);
      case 'requireSceneState':
        return this.requireSceneState(actor, command, step);
      case 'setEntityState':
        return this.setEntityState(actor, command, step);
      case 'setSceneState':
        return this.setSceneState(actor, command, step);
      case 'setGroupDisabled':
        return this.setGroupDisabled(actor, step);
      case 'runScript':
        return this.runScript(actor, step);
      case 'stopScript':
        return this.stopScript(actor, step);
      case 'goToSceneById':
        return this.goToScene(actor, step.sceneId);
      default:
        return {
          status: 'failed',
          code: 'actor_command_step_unsupported',
          data: { commandId: command.id },
          recoverable: true,
        };
    }
  }

  private resolveArgumentEntity(
    actor: Actor,
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'resolveArgumentEntity' }>,
    argumentsByName: Record<string, string | null>,
    state: ActorCommandPlanState
  ): ActorCommandOutcome {
    const argSpec = command.arguments.find((arg) => arg.name === step.arg);
    const query = argumentsByName[step.arg];
    if (!argSpec || !query) {
      return {
        status: 'failed',
        code: 'actor_command_missing_argument',
        data: { commandId: command.id, arg: step.arg },
        recoverable: true,
      };
    }
    const entity = this.getScopeCandidates(actor, argSpec.scopes).find(
      (candidate) => candidate.name === query
    );
    if (!(entity instanceof Entity)) {
      return {
        status: 'failed',
        code: 'actor_command_target_not_found',
        data: { commandId: command.id, arg: step.arg, query },
        recoverable: true,
      };
    }
    if (!this.isEntityValidForCommandArgument(entity, argSpec.validation)) {
      return {
        status: 'failed',
        code: 'actor_command_invalid_argument',
        data: { commandId: command.id, arg: step.arg, entityId: entity.name },
        recoverable: true,
      };
    }
    state[step.saveAs] = entity;
    return {
      status: 'ok',
      code: 'argument_resolved',
      data: { commandId: command.id, arg: step.arg, entityId: entity.name },
    };
  }

  private ensureHeldEntity(
    actor: Actor,
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'ensureHeldEntity' }>,
    state: ActorCommandPlanState
  ): ActorCommandOutcome {
    const entity = state[step.ref];
    if (!(entity instanceof Entity)) {
      return {
        status: 'failed',
        code: 'missing_plan_entity_ref',
        data: { commandId: command.id, ref: step.ref },
        recoverable: true,
      };
    }
    if (this.isEntityInActorInventory(actor, entity)) {
      return {
        status: 'ok',
        code: 'entity_already_held',
        data: { commandId: command.id, entityId: entity.name },
      };
    }
    const outcome = this.game.takeEntityForActor(actor, entity);
    if (outcome.status === 'failed' && step.noEffectMessageId) {
      return {
        ...outcome,
        message:
          command.messages?.[step.noEffectMessageId] ||
          command.arguments[0]?.messages?.noEffect ||
          outcome.message,
      };
    }
    return outcome;
  }

  private actorUseOn(
    actor: Actor,
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'actorUseOn' }>,
    state: ActorCommandPlanState
  ): ActorCommandOutcome {
    const item = state[step.itemRef];
    const target = state[step.targetRef];
    if (!(item instanceof Entity) || !(target instanceof Entity)) {
      return {
        status: 'failed',
        code: 'missing_plan_entity_ref',
        data: { commandId: command.id },
        recoverable: true,
      };
    }

    const outcome = this.useItemOn(actor, item.name, target.name);
    if (outcome.status === 'ok') return outcome;

    const template =
      (step.noEffectMessageId && command.messages?.[step.noEffectMessageId]) ||
      step.noEffectMessage;
    if (!template) return outcome;
    const message = template
      .replace(/\{item\}/g, this.getTitle(item))
      .replace(/\{target\}/g, this.getTitle(target));
    return {
      status: 'ok',
      code: 'custom_message',
      message,
      displayMessages: [message],
    };
  }

  private removeInventoryEntity(
    actor: Actor,
    step: Extract<ParserCommandActionSpec, { type: 'removeInventoryEntity' }>,
    state: ActorCommandPlanState
  ): ActorCommandOutcome {
    const entity = state[step.ref];
    if (!(entity instanceof Entity)) {
      return { status: 'failed', code: 'missing_plan_entity_ref', recoverable: true };
    }
    return this.game.inventoryManager.removeEntityFromInventory(actor, entity, 'in');
  }

  private requireEntityAvailable(
    actor: Actor,
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'requireEntityAvailable' }>,
    state: ActorCommandPlanState
  ): ActorCommandOutcome {
    const entity = this.getAvailableEntityById(actor, step.entityId, step.scopes);
    if (!entity) {
      return {
        status: 'failed',
        code: 'custom_command_required_entity_missing',
        message:
          (step.missingMessageId && command.messages?.[step.missingMessageId]) ||
          step.missingMessage ||
          this.game.text('parser.look_not_found', { target: step.entityId }),
        data: { commandId: command.id, entityId: step.entityId, scopes: step.scopes },
        recoverable: true,
      };
    }
    if (step.saveAs) state[step.saveAs] = entity instanceof Entity ? entity : entity.name;
    return {
      status: 'ok',
      code: 'required_entity_available',
      data: { commandId: command.id, entityId: entity.name, scopes: step.scopes },
    };
  }

  private requireAnyEntityAvailable(
    actor: Actor,
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'requireAnyEntityAvailable' }>,
    state: ActorCommandPlanState
  ): ActorCommandOutcome {
    for (const option of step.options) {
      const entity = this.getAvailableEntityById(actor, option.entityId, option.scopes);
      if (!entity) continue;
      if (step.saveAs) state[step.saveAs] = option.saveAsValue || entity.name;
      return {
        status: 'ok',
        code: 'required_entity_available',
        data: {
          commandId: command.id,
          entityId: entity.name,
          scopes: option.scopes,
          matchedValue: option.saveAsValue,
        },
      };
    }
    return {
      status: 'failed',
      code: 'custom_command_required_entity_missing',
      message:
        (step.missingMessageId && command.messages?.[step.missingMessageId]) ||
        step.missingMessage ||
        this.game.text('parser.command_no_effect'),
      data: {
        commandId: command.id,
        options: step.options.map((option) => ({
          entityId: option.entityId,
          scopes: option.scopes,
        })),
      },
      recoverable: true,
    };
  }

  private requireContainedGroupEntity(
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'requireContainedGroupEntity' }>,
    state: ActorCommandPlanState
  ): ActorCommandOutcome {
    const container = state[step.containerRef];
    const normalizedGroupId = step.groupId.trim().startsWith('#')
      ? step.groupId.trim()
      : `#${step.groupId.trim()}`;
    const entity =
      container instanceof Entity
        ? (container.scene || this.game.sceneManager.currentScene)?.entities.find(
            (candidate: Entity) =>
              candidate.spatial?.parentNodeId === container.name &&
              candidate.spatial?.relation === 'in' &&
              String(candidate.groupID || '')
                .split(',')
                .map((groupId) => groupId.trim().toLowerCase())
                .includes(normalizedGroupId.toLowerCase())
          )
        : undefined;
    if (!entity) {
      return {
        status: 'failed',
        code: 'custom_command_required_contained_entity_missing',
        message:
          (step.missingMessageId && command.messages?.[step.missingMessageId]) ||
          step.missingMessage ||
          this.game.text('parser.command_no_effect'),
        recoverable: true,
      };
    }
    state[step.saveAs] = entity;
    return { status: 'ok', code: 'required_contained_entity_available' };
  }

  private requireNumericState(
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'requireNumericState' }>,
    state: ActorCommandPlanState
  ): ActorCommandOutcome {
    const entity = state[step.entityRef];
    const current =
      entity instanceof Entity ? ComponentSystem.getStateValue(entity, step.stateId) : null;
    const matches =
      typeof current === 'number' &&
      (
        {
          gt: current > step.value,
          gte: current >= step.value,
          lt: current < step.value,
          lte: current <= step.value,
          eq: current === step.value,
        } as const
      )[step.operator];
    if (!matches) {
      return {
        status: 'failed',
        code: 'custom_command_numeric_state_requirement_failed',
        message:
          (step.missingMessageId && command.messages?.[step.missingMessageId]) ||
          step.missingMessage ||
          this.game.text('parser.command_no_effect'),
        recoverable: true,
      };
    }
    return { status: 'ok', code: 'required_numeric_state_matches' };
  }

  private requireState(
    actor: Actor,
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'requireState' }>,
    state: ActorCommandPlanState
  ): ActorCommandOutcome {
    const ref = step.entityRef ? state[step.entityRef] : undefined;
    const entity = step.entityId
      ? this.getActorScene(actor)?.getObjectByName(step.entityId)
      : ref instanceof Entity
        ? ref
        : null;
    const current = entity ? ComponentSystem.getStateValue(entity, step.stateId) : undefined;
    const matches =
      current !== undefined &&
      typeof current === typeof step.value &&
      (step.operator === 'eq'
        ? current === step.value
        : typeof current === 'number' &&
          typeof step.value === 'number' &&
          {
            gt: current > step.value,
            gte: current >= step.value,
            lt: current < step.value,
            lte: current <= step.value,
          }[step.operator]);
    if (!matches) {
      return {
        status: 'failed',
        code: 'custom_command_state_requirement_failed',
        message:
          (step.missingMessageId && command.messages?.[step.missingMessageId]) ||
          step.missingMessage ||
          this.game.text('parser.command_no_effect'),
        recoverable: true,
      };
    }
    return { status: 'ok', code: 'required_state_matches' };
  }

  private requireSceneState(
    actor: Actor,
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'requireSceneState' }>
  ): ActorCommandOutcome {
    const scene = this.getActorScene(actor);
    const current = scene ? ComponentSystem.getStateValue(scene, step.stateId) : undefined;
    const matches =
      current !== undefined &&
      typeof current === typeof step.value &&
      (step.operator === 'eq'
        ? current === step.value
        : typeof current === 'number' &&
          typeof step.value === 'number' &&
          {
            gt: current > step.value,
            gte: current >= step.value,
            lt: current < step.value,
            lte: current <= step.value,
          }[step.operator]);
    if (!matches) {
      return {
        status: 'failed',
        code: 'custom_command_scene_state_requirement_failed',
        message:
          (step.missingMessageId && command.messages?.[step.missingMessageId]) ||
          step.missingMessage ||
          this.game.text('parser.command_no_effect'),
        recoverable: true,
      };
    }
    return { status: 'ok', code: 'required_scene_state_matches' };
  }

  private getAvailableEntityById(
    actor: Actor,
    entityId: string,
    scopes: ParserScopeSlice[]
  ): SceneObject | null {
    const scene = this.getActorScene(actor);
    const entity = scene?.getObjectByName(entityId) || null;
    if (!entity) return null;
    return this.getRequirementStatus(actor, entityId, scopes, true).satisfied ? entity : null;
  }

  private setEntityState(
    actor: Actor,
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'setEntityState' }>
  ): ActorCommandOutcome {
    const scene = this.getActorScene(actor);
    const entity = scene?.getObjectByName(step.entityId);
    if (!entity) {
      return {
        status: 'failed',
        code: 'state_target_not_found',
        message:
          (step.missingMessageId && command.messages?.[step.missingMessageId]) ||
          step.missingMessage ||
          this.game.text('parser.look_not_found', { target: step.entityId }),
        data: { commandId: command.id, entityId: step.entityId, stateId: step.stateId },
        recoverable: true,
      };
    }
    const component = ComponentSystem.getStateComponent(entity, step.stateId);
    if (!component || !ComponentSystem.isStateValueOfType(step.value, component.valueType)) {
      return {
        status: 'failed',
        code: 'state_not_set',
        message:
          (step.missingMessageId && command.messages?.[step.missingMessageId]) ||
          step.missingMessage ||
          this.game.text('parser.command_no_effect'),
        data: {
          commandId: command.id,
          entityId: step.entityId,
          stateId: step.stateId,
          expectedType: component?.valueType,
        },
        recoverable: true,
      };
    }
    const result = StateEventSystem.setState(
      this.game,
      entity,
      step.stateId,
      step.value,
      'actor-command'
    );
    if (!result.ok) {
      return {
        status: 'failed',
        code: 'state_not_set',
        data: { commandId: command.id, entityId: step.entityId, stateId: step.stateId },
        recoverable: true,
      };
    }
    return {
      status: 'ok',
      code: 'entity_state_set',
      data: {
        commandId: command.id,
        entityId: step.entityId,
        stateId: step.stateId,
        value: step.value,
        changed: result.changed,
        dispatchedScripts: result.dispatchedScripts,
      },
      effects: ['entity_state_changed'],
    };
  }

  private setSceneState(
    actor: Actor,
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'setSceneState' }>
  ): ActorCommandOutcome {
    const scene = this.getActorScene(actor);
    if (!scene) {
      return { status: 'failed', code: 'no_current_scene', recoverable: false };
    }
    const component = ComponentSystem.getStateComponent(scene, step.stateId);
    if (!component || !ComponentSystem.isStateValueOfType(step.value, component.valueType)) {
      return {
        status: 'failed',
        code: 'scene_state_not_set',
        message:
          (step.missingMessageId && command.messages?.[step.missingMessageId]) ||
          step.missingMessage ||
          this.game.text('parser.command_no_effect'),
        data: { commandId: command.id, sceneId: scene.id, stateId: step.stateId },
        recoverable: true,
      };
    }
    const result = StateEventSystem.setState(
      this.game,
      scene,
      step.stateId,
      step.value,
      'actor-command'
    );
    if (!result.ok) {
      return {
        status: 'failed',
        code: 'scene_state_not_set',
        data: { commandId: command.id, sceneId: scene.id, stateId: step.stateId },
        recoverable: true,
      };
    }
    return {
      status: 'ok',
      code: 'scene_state_set',
      data: {
        commandId: command.id,
        sceneId: scene.id,
        stateId: step.stateId,
        value: step.value,
        changed: result.changed,
        dispatchedScripts: result.dispatchedScripts,
      },
      effects: ['scene_state_changed'],
    };
  }

  private setGroupDisabled(
    actor: Actor,
    step: Extract<ParserCommandActionSpec, { type: 'setGroupDisabled' }>
  ): ActorCommandOutcome {
    const scene = this.getActorScene(actor);
    if (!scene) return { status: 'failed', code: 'no_current_scene', recoverable: false };
    const normalizedGroupId = String(step.groupId || '')
      .trim()
      .toLowerCase();
    const targets = scene
      .getAllSceneObjects()
      .filter((candidate: SceneObject) => this.objectHasGroupId(candidate, normalizedGroupId));
    targets.forEach((target: SceneObject) => {
      target.disabled = step.disabled;
    });
    return {
      status: 'ok',
      code: step.disabled ? 'group_disabled' : 'group_enabled',
      data: { groupId: normalizedGroupId, disabled: step.disabled, count: targets.length },
      effects: ['group_disabled_changed'],
    };
  }

  private runScript(
    actor: Actor,
    step: Extract<ParserCommandActionSpec, { type: 'runScript' }>
  ): ActorCommandOutcome {
    const scene = this.getActorScene(actor);
    if (!scene) return { status: 'failed', code: 'no_current_scene', recoverable: false };
    const sceneId = scene.id;
    if (!ScriptRegistry.has(step.scriptId)) {
      return {
        status: 'failed',
        code: 'script_not_found',
        data: { scriptId: step.scriptId },
        recoverable: true,
      };
    }
    if (step.restart && ScriptRegistry.isRunning(step.scriptId, sceneId)) {
      ScriptRegistry.stop(step.scriptId, sceneId);
    }
    if (!ScriptRegistry.isRunning(step.scriptId, sceneId)) {
      ScriptRegistry.execute(step.scriptId, {
        game: this.game,
        entity: actor,
        args: { actorId: actor.name },
        scene,
      });
    }
    return {
      status: 'ok',
      code: 'script_started',
      data: { scriptId: step.scriptId, restart: !!step.restart },
      effects: ['script_started'],
    };
  }

  private goToScene(actor: Actor, sceneId: string): ActorCommandOutcome {
    const sceneManager = this.game.sceneManager;
    const destination = sceneManager.scenes.get(sceneId) || sceneManager.sceneRegistry.get(sceneId);
    if (!destination) {
      return {
        status: 'failed',
        code: 'scene_not_found',
        data: { actorId: actor.name, sceneId },
        recoverable: true,
      };
    }
    sceneManager.transferActorToScene(actor, sceneId, {
      activateScene: actor === sceneManager.currentScene?.player,
    });
    return {
      status: 'ok',
      code: 'scene_changed',
      data: { actorId: actor.name, sceneId },
      effects: ['scene_changed'],
    };
  }

  private stopScript(
    actor: Actor,
    step: Extract<ParserCommandActionSpec, { type: 'stopScript' }>
  ): ActorCommandOutcome {
    const scene = this.getActorScene(actor);
    if (!scene) return { status: 'failed', code: 'no_current_scene', recoverable: false };
    const sceneId = scene.id;
    const wasRunning = ScriptRegistry.isRunning(step.scriptId, sceneId);
    ScriptRegistry.stop(step.scriptId, sceneId);
    return {
      status: 'ok',
      code: 'script_stopped',
      data: { scriptId: step.scriptId, wasRunning },
      effects: ['script_stopped'],
    };
  }

  private captureShowText(
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'showText' }>,
    state: ActorCommandPlanState
  ): ActorCommandOutcome {
    const message = this.resolveShowText(command, step, state);
    return {
      status: 'ok',
      code: 'custom_message',
      message,
      displayMessages: message ? [message] : [],
    };
  }

  private resolveShowText(
    command: ParserCommandSpec,
    step: Extract<ParserCommandActionSpec, { type: 'showText' }>,
    state: ActorCommandPlanState
  ): string | undefined {
    let message = step.messageId ? command.messages?.[step.messageId] : step.text;
    if (step.messageIdByRef) {
      const refValue = state[step.messageIdByRef.ref];
      const key = typeof refValue === 'string' ? refValue : undefined;
      const mappedId = key ? step.messageIdByRef.values[key] : undefined;
      message =
        (mappedId ? command.messages?.[mappedId] || mappedId : undefined) ||
        (step.messageIdByRef.fallbackMessageId
          ? command.messages?.[step.messageIdByRef.fallbackMessageId]
          : undefined) ||
        message;
    }
    if (!message) return undefined;
    return message.replace(/\{([^}]+)\}/g, (_match, key) => {
      const param = step.params?.[key] || step.paramsFromRefs?.[key];
      if (!param) return `{${key}}`;
      const value = state[param];
      return value instanceof Entity ? this.getTitle(value) : String(value || `{${key}}`);
    });
  }

  private getScopeCandidates(actor: Actor, scopes: ParserScopeSlice[]): SceneObject[] {
    const scene = this.getActorScene(actor);
    if (!scene) return [];
    const candidates = new Map<string, SceneObject>();
    const add = (object: SceneObject | null | undefined) => {
      if (object) candidates.set(object.name, object);
    };
    for (const scope of scopes) {
      if (scope === 'held') {
        for (const item of this.game.inventoryManager.getInventoryEntities(actor, 'in')) add(item);
      } else if (scope === 'visible' || scope === 'reachable' || scope === 'takable') {
        for (const object of scene.getAllSceneObjects()) {
          if (object === actor) continue;
          const perception = this.game.actorWorld.getObjectPerception(actor, object);
          if (scope === 'visible' && perception.visibility !== 'visible') continue;
          if (scope === 'reachable' && perception.interaction !== 'reachable') continue;
          if (
            scope === 'takable' &&
            (!(object instanceof Entity) ||
              !object.components?.some((c: any) => c.type === 'Item') ||
              perception.interaction !== 'reachable')
          ) {
            continue;
          }
          add(object);
        }
      }
    }
    return [...candidates.values()];
  }

  private isReachable(actor: Actor, object: SceneObject): boolean {
    if (object instanceof Entity && this.isEntityInActorInventory(actor, object)) return true;
    return !ComponentSystem.getInteractionDistanceError(object, actor);
  }

  private isEntityInActorInventory(actor: Actor, entity: Entity): boolean {
    return this.game.inventoryManager.hasInventoryEntity(actor, entity, 'in');
  }

  private isEntityValidForCommandArgument(
    entity: Entity,
    validation?: ParserCommandArgumentValidation
  ): boolean {
    if (!validation) return true;
    if (validation.allowedEntityIds?.length && !validation.allowedEntityIds.includes(entity.name)) {
      return false;
    }
    const title = this.getTitle(entity).toLowerCase();
    if (
      validation.allowedTitles?.length &&
      !validation.allowedTitles.some((candidate) => candidate.toLowerCase() === title)
    ) {
      return false;
    }
    return true;
  }

  private commandTargetsEntity(command: ParserCommandSpec, entity: SceneObject): boolean {
    const stateTargets = command.plan
      .filter(
        (step): step is Extract<ParserCommandActionSpec, { type: 'setEntityState' }> =>
          step.type === 'setEntityState'
      )
      .map((step) => step.entityId);
    if (stateTargets.length) return stateTargets.includes(entity.name);

    for (const step of command.plan) {
      if (step.type === 'requireEntityAvailable' && step.entityId === entity.name) return true;
      if (
        step.type === 'requireAnyEntityAvailable' &&
        step.options.some((option) => option.entityId === entity.name)
      ) {
        return true;
      }
    }
    return false;
  }

  private buildAffordance(
    command: ParserCommandSpec,
    entity: SceneObject | null,
    actor: Actor | null
  ): ActorCommandAffordance {
    const requirementStatusCache = new Map<
      string,
      { satisfied: boolean; via?: 'held' | 'reachable' | 'visible' | 'takable' }
    >();
    const getCachedRequirementStatus = (entityId: string, scopes: ParserScopeSlice[]) => {
      const key = `${entityId}:${scopes.join('|')}`;
      let status = requirementStatusCache.get(key);
      if (!status) {
        status = actor
          ? this.getRequirementStatus(actor, entityId, scopes, true)
          : { satisfied: false };
        requirementStatusCache.set(key, status);
      }
      return status;
    };
    const requires = new Map<
      string,
      {
        entityId: string;
        scope: string;
        satisfied?: boolean;
        via?: 'held' | 'reachable' | 'visible' | 'takable';
      }
    >();
    const effects: ActorCommandAffordance['effects'] = [];
    const preconditions = actor ? this.evaluatePreconditions(actor, command) : [];
    for (const step of command.plan) {
      if (step.type === 'requireEntityAvailable' && step.entityId !== entity?.name) {
        requires.set(step.entityId, {
          entityId: step.entityId,
          scope: this.compactScope(step.scopes),
          ...(actor ? getCachedRequirementStatus(step.entityId, step.scopes) : {}),
        });
      }
      if (step.type === 'requireAnyEntityAvailable') {
        for (const option of step.options) {
          if (option.entityId === entity?.name) continue;
          requires.set(option.entityId, {
            entityId: option.entityId,
            scope: this.compactScope(option.scopes),
            ...(actor ? getCachedRequirementStatus(option.entityId, option.scopes) : {}),
          });
        }
      }
      if (step.type === 'setEntityState' && step.entityId === entity?.name) {
        effects.push({ type: 'setEntityState', stateId: step.stateId, value: step.value });
      }
      if (!entity && step.type === 'setSceneState') {
        effects.push({ type: 'setSceneState', stateId: step.stateId, value: step.value });
      }
    }
    const requirementList = [...requires.values()];
    return {
      id: command.id,
      label: command.phrases[0] || command.id,
      ...(actor
        ? {
            available: this.isCommandAvailable(actor, command, getCachedRequirementStatus),
            executable: preconditions.every((condition) => condition.satisfied),
          }
        : {}),
      ...(requirementList.length ? { requires: requirementList } : {}),
      ...(effects.length ? { effects } : {}),
      ...(preconditions.length ? { preconditions } : {}),
    };
  }

  private evaluatePreconditions(
    actor: Actor,
    command: ParserCommandSpec
  ): NonNullable<ActorCommandAffordance['preconditions']> {
    const state: ActorCommandPlanState = {};
    const preconditions: NonNullable<ActorCommandAffordance['preconditions']> = [];
    const scene = this.getActorScene(actor);

    for (const step of command.plan) {
      if (step.type === 'requireEntityAvailable') {
        const status = this.getRequirementStatus(actor, step.entityId, step.scopes, true);
        const entity = scene?.getObjectByName(step.entityId);
        if (step.saveAs && entity instanceof Entity) state[step.saveAs] = entity;
        preconditions.push({
          type: 'entity_available',
          entityId: step.entityId,
          satisfied: status.satisfied,
        });
        continue;
      }

      if (step.type === 'requireAnyEntityAvailable') {
        const matched = step.options.find(
          (option) =>
            this.getRequirementStatus(actor, option.entityId, option.scopes, true).satisfied
        );
        const entity = matched ? scene?.getObjectByName(matched.entityId) : null;
        if (step.saveAs && entity instanceof Entity) state[step.saveAs] = entity;
        for (const option of step.options) {
          preconditions.push({
            type: 'entity_available',
            entityId: option.entityId,
            satisfied: option === matched,
          });
        }
        continue;
      }

      if (step.type === 'requireContainedGroupEntity') {
        const container = state[step.containerRef];
        const normalizedGroupId = this.normalizeGroupId(step.groupId);
        const item =
          container instanceof Entity
            ? scene?.entities.find(
                (candidate: Entity) =>
                  candidate.spatial?.parentNodeId === container.name &&
                  candidate.spatial?.relation === 'in' &&
                  this.objectHasGroupId(candidate, normalizedGroupId)
              )
            : undefined;
        if (item) state[step.saveAs] = item;
        preconditions.push({
          type: 'contained_group_entity',
          satisfied: !!item,
          ...(container instanceof Entity ? { containerId: container.name } : {}),
          groupId: normalizedGroupId,
          ...(item ? { itemId: item.name } : {}),
        });
        continue;
      }

      if (step.type === 'requireNumericState') {
        const entity = state[step.entityRef];
        const actualValue =
          entity instanceof Entity
            ? ComponentSystem.getStateValue(entity, step.stateId)
            : undefined;
        const satisfied =
          typeof actualValue === 'number' &&
          (
            {
              gt: actualValue > step.value,
              gte: actualValue >= step.value,
              lt: actualValue < step.value,
              lte: actualValue <= step.value,
              eq: actualValue === step.value,
            } as const
          )[step.operator];
        preconditions.push({
          type: 'numeric_state',
          satisfied,
          ...(entity instanceof Entity ? { entityId: entity.name } : {}),
          stateId: step.stateId,
          operator: step.operator,
          expectedValue: step.value,
          ...(typeof actualValue === 'number' ? { actualValue } : {}),
        });
        continue;
      }

      if (step.type === 'requireState') {
        const entity = step.entityId
          ? scene?.getObjectByName(step.entityId)
          : step.entityRef
            ? state[step.entityRef]
            : undefined;
        const actualValue =
          entity && typeof entity === 'object'
            ? ComponentSystem.getStateValue(entity as SceneObject, step.stateId)
            : undefined;
        const satisfied =
          actualValue !== undefined &&
          typeof actualValue === typeof step.value &&
          (step.operator === 'eq'
            ? actualValue === step.value
            : typeof actualValue === 'number' &&
              typeof step.value === 'number' &&
              {
                gt: actualValue > step.value,
                gte: actualValue >= step.value,
                lt: actualValue < step.value,
                lte: actualValue <= step.value,
              }[step.operator]);
        preconditions.push({
          type: 'state',
          satisfied,
          ...(entity && typeof entity === 'object'
            ? { entityId: (entity as SceneObject).name }
            : {}),
          stateId: step.stateId,
          operator: step.operator,
          expectedValue: step.value,
          ...(actualValue !== undefined ? { actualValue } : {}),
        });
        continue;
      }

      if (step.type === 'requireSceneState') {
        const actualValue = scene ? ComponentSystem.getStateValue(scene, step.stateId) : undefined;
        const satisfied =
          actualValue !== undefined &&
          typeof actualValue === typeof step.value &&
          (step.operator === 'eq'
            ? actualValue === step.value
            : typeof actualValue === 'number' &&
              typeof step.value === 'number' &&
              {
                gt: actualValue > step.value,
                gte: actualValue >= step.value,
                lt: actualValue < step.value,
                lte: actualValue <= step.value,
              }[step.operator]);
        preconditions.push({
          type: 'state',
          satisfied,
          ...(scene ? { sceneId: scene.id } : {}),
          stateId: step.stateId,
          operator: step.operator,
          expectedValue: step.value,
          ...(actualValue !== undefined ? { actualValue } : {}),
        });
      }
    }

    return preconditions;
  }

  private isCommandAvailable(
    actor: Actor,
    command: ParserCommandSpec,
    getStatus: (
      entityId: string,
      scopes: ParserScopeSlice[]
    ) => { satisfied: boolean; via?: 'held' | 'reachable' | 'visible' | 'takable' } = (
      entityId,
      scopes
    ) => this.getRequirementStatus(actor, entityId, scopes)
  ): boolean {
    for (const step of command.plan) {
      if (
        step.type === 'requireEntityAvailable' &&
        !getStatus(step.entityId, step.scopes).satisfied
      ) {
        return false;
      }
      if (
        step.type === 'requireAnyEntityAvailable' &&
        !step.options.some((option) => getStatus(option.entityId, option.scopes).satisfied)
      ) {
        return false;
      }
    }
    return true;
  }

  private getRequirementStatus(
    actor: Actor,
    entityId: string,
    scopes: ParserScopeSlice[],
    fast: boolean = false
  ): { satisfied: boolean; via?: 'held' | 'reachable' | 'visible' | 'takable' } {
    const scene = this.getActorScene(actor);
    const target = scene?.getObjectByName(entityId);
    if (!target) return { satisfied: false };
    for (const scope of scopes) {
      if (
        scope === 'held' &&
        target instanceof Entity &&
        this.isEntityInActorInventory(actor, target)
      ) {
        return { satisfied: true, via: 'held' };
      }
      if (
        scope === 'reachable' &&
        this.game.actorWorld.getObjectPerception(actor, target, fast).interaction === 'reachable'
      ) {
        return { satisfied: true, via: 'reachable' };
      }
      if (
        scope === 'visible' &&
        this.game.actorWorld.getObjectPerception(actor, target, fast).visibility === 'visible'
      ) {
        return { satisfied: true, via: 'visible' };
      }
      if (
        scope === 'takable' &&
        target instanceof Entity &&
        target.components?.some((c: any) => c.type === 'Item') &&
        this.game.actorWorld.getObjectPerception(actor, target, fast).interaction === 'reachable'
      ) {
        return { satisfied: true, via: 'takable' };
      }
    }
    return { satisfied: false };
  }

  private compactScope(scopes: ParserScopeSlice[]): string {
    if (scopes.includes('held') && scopes.includes('reachable')) return 'held_or_reachable';
    return scopes.join('_or_');
  }

  private objectHasGroupId(object: SceneObject, normalizedGroupId: string): boolean {
    const groupIds = Array.isArray((object as any).groupIds) ? (object as any).groupIds : [];
    const legacyGroupId = (object as any).groupID;
    return [...groupIds, legacyGroupId].some(
      (groupId) =>
        String(groupId || '')
          .trim()
          .toLowerCase() === normalizedGroupId
    );
  }

  private normalizeGroupId(groupId: string): string {
    const normalized = String(groupId || '').trim();
    return normalized.startsWith('#') ? normalized : `#${normalized}`;
  }

  private getTitle(entity: SceneObject): string {
    return this.game.textAssets.getResolvedObjectField(entity, 'title') || entity.name;
  }

  private getActorScene(actor: Actor): Scene | null {
    return actor.scene || this.game.sceneManager.currentScene;
  }
}
