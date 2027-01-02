import React from 'react';
import { usePropertiesContext } from './PropertiesContext';
import { Select } from '../../common/Select';

import { SceneObject } from '../../../entities/SceneObject';
import { Actor } from '../../../entities/Actor';
import { Entity, isStaticEntityType } from '../../../entities/Entity';
import { captureMirrorFrameCorners } from '../../../graphics/MirrorFrame';
import { getMirrorViewportReferenceWarning } from '../../../graphics/MirrorViewport';
import { VISUAL_VALUE_KEYS } from '../../../systems/VisualModTypes';
import {
  DEFAULT_MIRROR_WET_SURFACE,
  normalizeMirrorWetSurface,
} from '../../../systems/MirrorWetSurface';
import { StateEventSystem } from '../../../systems/StateEventSystem';
import {
  materializeNpcObjectives,
  formatNpcObjectivesForEditor,
  normalizeNpcMemory,
  normalizeNpcObjectives,
  parseNpcObjectivesFromEditor,
} from '../../../mechanics/npcState';

const VisualModNumberInput: React.FC<{
  value: number;
  className: string;
  onBegin: () => void;
  onCommit: (value: number) => void;
}> = ({ value, className, onBegin, onCommit }) => {
  const [draft, setDraft] = React.useState(String(value));
  const [focused, setFocused] = React.useState(false);
  const committedRef = React.useRef(false);
  React.useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [focused, value]);

  return (
    <input
      type="number"
      inputMode="decimal"
      step="0.01"
      className={className}
      value={focused ? draft : String(value)}
      onFocus={() => {
        committedRef.current = false;
        setFocused(true);
        setDraft(String(value));
      }}
      onChange={(event) => {
        const raw = event.target.value;
        setDraft(raw);
        if (raw === '') return;
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          if (!committedRef.current && parsed !== value) {
            onBegin();
            committedRef.current = true;
          }
          onCommit(parsed);
        }
      }}
      onBlur={() => {
        setFocused(false);
        setDraft(String(value));
      }}
    />
  );
};

const iconModules = import.meta.glob('../../../assets/components-icon/*.svg', { eager: true });
function getIconUrl(type: string): string | undefined {
  const mod = (iconModules as Record<string, any>)[
    `../../../assets/components-icon/${type.toLowerCase()}.svg`
  ];
  return mod?.default;
}

type ContainerRelation = 'in' | 'on' | 'under' | 'behind';

const CONTAINER_RELATION_OPTIONS = [
  { value: 'in', label: 'IN' },
  { value: 'on', label: 'ON' },
  { value: 'under', label: 'UNDER' },
  { value: 'behind', label: 'BEHIND' },
];

const normalizeContainerRelation = (comp: any): ContainerRelation => {
  if (comp?.type === 'Inventory') {
    return comp?.relation === 'on' ||
      comp?.relation === 'under' ||
      comp?.relation === 'behind' ||
      comp?.relation === 'in'
      ? comp.relation
      : 'in';
  }
  return comp?.relation === 'in' ||
    comp?.relation === 'on' ||
    comp?.relation === 'under' ||
    comp?.relation === 'behind'
    ? comp.relation
    : 'on';
};

const SpatialRelationSelect: React.FC<{
  comp: any;
  idx: number;
  onRelationChange: (comp: any, idx: number, relation: ContainerRelation) => void;
}> = ({ comp, idx, onRelationChange }) => (
  <div className="e-row">
    <label className="e-label" style={{ fontSize: '10px' }}>
      Spatial Relation
    </label>
    <Select
      value={normalizeContainerRelation(comp)}
      onChange={(value) => onRelationChange(comp, idx, value as ContainerRelation)}
      options={CONTAINER_RELATION_OPTIONS}
      style={{ width: '100%' }}
    />
  </div>
);

// Kept local to the editor file; exported only so its link rules can be tested.
// eslint-disable-next-line react-refresh/only-export-components
export function setPortalPair(
  sourceSceneId: string,
  sourcePortalId: string,
  sourceObject: any,
  source: any,
  targetSceneId: string,
  targetPortalId: string,
  targetObject: any,
  target: any
): { error?: string; warnings: string[]; copiedStates: number; alreadyPaired?: boolean } {
  const normalizeSceneId = (value: string) =>
    value
      .trim()
      .replace(/\.json$/i, '')
      .replace(/\//g, '\\');
  const conflictsWith = (portal: any, sceneId: string, portalId: string, ownSceneId: string) => {
    const linkedSceneId = portal.targetSceneId?.trim();
    const linkedPortalId = portal.targetPortalId?.trim();
    if (!linkedSceneId && !linkedPortalId) return false;
    if (linkedSceneId && normalizeSceneId(linkedSceneId) !== sceneId) return true;
    if (linkedPortalId && linkedPortalId !== portalId) return true;
    return !linkedSceneId && normalizeSceneId(ownSceneId) !== sceneId;
  };
  const pointsTo = (portal: any, sceneId: string, portalId: string, ownSceneId: string) =>
    normalizeSceneId(portal.targetSceneId?.trim() || ownSceneId) === sceneId &&
    portal.targetPortalId?.trim() === portalId;

  if (sourceSceneId === targetSceneId && sourcePortalId === targetPortalId) {
    return { error: 'A Portal cannot target itself.', warnings: [], copiedStates: 0 };
  }
  if (conflictsWith(source, targetSceneId, targetPortalId, sourceSceneId)) {
    return {
      error: 'This Portal is already linked to another Portal.',
      warnings: [],
      copiedStates: 0,
    };
  }
  if (conflictsWith(target, sourceSceneId, sourcePortalId, targetSceneId)) {
    return {
      error: 'The target Portal is already linked to another Portal.',
      warnings: [],
      copiedStates: 0,
    };
  }
  const alreadyPaired =
    pointsTo(source, targetSceneId, targetPortalId, sourceSceneId) &&
    pointsTo(target, sourceSceneId, sourcePortalId, targetSceneId);

  const sourceStates = (sourceObject.components || []).filter(
    (item: any) => item?.type === 'State'
  );
  const targetStates = (targetObject.components || []).filter(
    (item: any) => item?.type === 'State'
  );
  const warnings: string[] = [];
  let copiedStates = 0;
  for (const state of sourceStates) {
    const counterparts = targetStates.filter((item: any) => item.id === state.id);
    const counterpart = counterparts.find((item: any) => item.valueType === state.valueType);
    if (!counterpart) {
      warnings.push(
        counterparts.length
          ? `State "${state.id}" has a different type on the target Portal.`
          : `Target Portal has no State "${state.id}".`
      );
    } else {
      if (!alreadyPaired) {
        counterpart.initialValue = state.initialValue;
        counterpart.value = state.value === undefined ? state.initialValue : state.value;
        copiedStates++;
      }
    }
  }
  for (const state of targetStates) {
    if (!sourceStates.some((item: any) => item.id === state.id)) {
      warnings.push(`Source Portal has no State "${state.id}".`);
    }
  }

  source.targetSceneId = targetSceneId;
  source.targetPortalId = targetPortalId;
  target.targetSceneId = sourceSceneId;
  target.targetPortalId = sourcePortalId;
  return { warnings, copiedStates, alreadyPaired };
}

export const SectionComponents: React.FC = () => {
  const { game, obj, selectedObjectType, setSectionRef, incrementObjectVersion } =
    usePropertiesContext<SceneObject>();
  const o = obj;
  const isSceneRoot = selectedObjectType === 'SCENE';
  const setCurrentState = (component: any, value: any) => {
    const target = isSceneRoot ? game.sceneManager.currentScene : o;
    const result = target
      ? StateEventSystem.setState(game, target, component.id, value, 'editor')
      : null;
    if (!result?.ok) component.value = value;
    incrementObjectVersion();
  };
  const [stateParserNoteRows, setStateParserNoteRows] = React.useState<
    Record<string, Array<{ id: string; value: string; field: string }>>
  >({});
  const [npcDrafts, setNpcDrafts] = React.useState<
    Record<string, { memory?: string; objectives?: string; objectiveError?: string }>
  >({});
  const sceneMirrorMapStatus =
    o instanceof Entity ? (o.scene as any)?.renderer?.getMirrorMapStatus?.(o) : null;
  const waitingForCustomMirrorMap = o.components.some((component: any) => {
    const wet = component?.type === 'Mirror' ? component.wetSurface : null;
    if (!wet?.enabled) return false;
    return (
      (wet.distortionMap !== 'builtin' &&
        wet.distortionMap !== 'none' &&
        sceneMirrorMapStatus?.distortion === 'loading') ||
      (wet.wetnessMap !== 'builtin' &&
        wet.wetnessMap !== 'none' &&
        sceneMirrorMapStatus?.wetness === 'loading')
    );
  });
  const [, refreshMapStatus] = React.useState(0);
  React.useEffect(() => {
    if (!waitingForCustomMirrorMap) return;
    const timer = window.setInterval(() => refreshMapStatus((tick) => tick + 1), 500);
    return () => window.clearInterval(timer);
  }, [waitingForCustomMirrorMap]);
  const title = game.textAssets.getResolvedObjectField(o, 'title');
  const hasTitle = !!title?.trim();
  const hasActorComponent = (o.components || []).some((comp: any) => comp?.type === 'Actor');
  const renderedComponents =
    selectedObjectType === 'Actor' && !hasActorComponent
      ? [{ type: 'Actor', __virtualActorComponent: true }, ...(o.components || [])]
      : o.components || [];
  const hasRenderedComponents = renderedComponents.length > 0;
  const sectionRef = React.useRef<HTMLDivElement | null>(null);
  const blockedRelationOptions = [
    { value: 'in', label: 'IN' },
    { value: 'on', label: 'ON' },
    { value: 'under', label: 'UNDER' },
    { value: 'behind', label: 'BEHIND' },
    { value: 'none', label: 'NONE' },
  ];
  const directionOptions = [
    { value: 'up', label: 'UP' },
    { value: 'down', label: 'DOWN' },
    { value: 'left', label: 'LEFT' },
    { value: 'right', label: 'RIGHT' },
  ];
  const stateValueTypeOptions = [
    { value: 'boolean', label: 'Boolean' },
    { value: 'number', label: 'Number' },
    { value: 'string', label: 'String' },
  ];
  const getDefaultStateValue = (valueType: string): string | number | boolean => {
    if (valueType === 'string') return '';
    if (valueType === 'number') return 0;
    return false;
  };
  const portalField = (
    comp: any,
    key: string,
    label: string,
    value: string | number,
    type: 'text' | 'number' = 'text',
    step?: string
  ) => (
    <div className="e-row" key={key}>
      <label className="e-label" style={{ fontSize: '10px' }}>
        {label}
      </label>
      <input
        type={type}
        step={step}
        className="e-input"
        value={value}
        onChange={(event) => {
          if (type === 'number') {
            const parsed = Number(event.target.value);
            if (Number.isFinite(parsed)) comp[key] = parsed;
          } else {
            comp[key] = event.target.value;
          }
          incrementObjectVersion();
        }}
      />
    </div>
  );
  const checkSetPortal = (comp: any) => {
    const manager = game.sceneManager;
    const sourceScene = manager.currentScene;
    const sourcePortalId = String(o.name || '').trim();
    const targetPortalId = String(comp.targetPortalId || '').trim();
    const normalizeSceneId = (value: string) =>
      value
        .trim()
        .replace(/\.json$/i, '')
        .replace(/\//g, '\\');
    const targetSceneId = normalizeSceneId(comp.targetSceneId || sourceScene?.id || '');
    if (!sourceScene || !sourcePortalId || !targetPortalId || !targetSceneId) {
      game.onMessage?.(
        'Portal CHECK/SET failed: current scene and target scene/Portal are required.'
      );
      return;
    }

    const sourceSceneId = normalizeSceneId(sourceScene.id);
    const targetScene =
      manager.scenes.get(targetSceneId) || (sourceSceneId === targetSceneId ? sourceScene : null);
    const descriptor = manager.sceneRegistry.get(targetSceneId);
    if (!targetScene && !descriptor) {
      game.onMessage?.(`Portal CHECK/SET failed: scene "${targetSceneId}" was not found.`);
      return;
    }
    const sourceData = descriptor?.sourceData;
    const targetObject =
      targetScene?.getObjectByName(targetPortalId) ||
      (sourceData &&
        [
          ...(sourceData.entities || []),
          ...(sourceData.triggerboxes || []),
          ...(sourceData.walkbox || []),
        ].find((item: any) => String(item.name || '').trim() === targetPortalId));
    if (!targetObject) {
      game.onMessage?.(
        `Portal CHECK/SET failed: Portal "${targetPortalId}" was not found in "${targetSceneId}".`
      );
      return;
    }
    const target = targetObject.components?.find((item: any) => item?.type === 'Portal');
    if (!target) {
      game.onMessage?.(`Portal CHECK/SET failed: "${targetPortalId}" is not a Portal.`);
      return;
    }

    game.editor?.saveUndoState();
    const result = setPortalPair(
      sourceSceneId,
      sourcePortalId,
      o,
      comp,
      targetSceneId,
      targetPortalId,
      targetObject,
      target
    );
    if (result.error) {
      game.onMessage?.(`Portal CHECK/SET failed: ${result.error}`);
      return;
    }
    if (targetScene && descriptor) descriptor.sourceData = targetScene.toJSON();
    comp.targetSceneId = targetSceneId;
    game.editor?.persistenceManager.stagePortalLink(
      sourceSceneId,
      sourcePortalId,
      targetSceneId,
      targetPortalId
    );
    incrementObjectVersion();
    const warnings = result.warnings.length ? ` Warnings: ${result.warnings.join(' ')}` : '';
    game.onMessage?.(
      `Portal link set: ${sourceSceneId}/${sourcePortalId} ↔ ${targetSceneId}/${targetPortalId}. ` +
        (result.alreadyPaired
          ? 'Existing pair checked; State values were not copied. '
          : `Seeded ${result.copiedStates} matching State component(s). `) +
        `Save this scene to persist both sides of the link.${warnings}`
    );
  };
  const normalizeStateValue = (value: unknown, valueType: string): string | number | boolean => {
    if (valueType === 'string') return typeof value === 'string' ? value : String(value ?? '');
    if (valueType === 'number') {
      const parsed = typeof value === 'number' ? value : Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return typeof value === 'boolean' ? value : value === 'true';
  };
  const getStateParserNoteRowsKey = (idx: number): string => `${o.name || 'object'}:${idx}`;
  const getNpcDraftKey = (idx: number): string => `${o.name || 'object'}:npc:${idx}`;
  const getStateParserNoteRows = (comp: any, idx: number) => {
    const key = getStateParserNoteRowsKey(idx);
    const draft = stateParserNoteRows[key];
    if (draft) return draft;
    return Object.entries(comp.parserNoteTextAssets || {}).map(([value, field]) => ({
      id: `saved:${value}`,
      value,
      field: typeof field === 'string' ? field : String(field ?? ''),
    }));
  };
  const commitStateParserNoteRows = (
    comp: any,
    idx: number,
    rows: Array<{ id: string; value: string; field: string }>
  ) => {
    const key = getStateParserNoteRowsKey(idx);
    setStateParserNoteRows((current) => ({ ...current, [key]: rows }));

    const next = rows.reduce<Record<string, string>>((acc, row) => {
      const value = row.value.trim();
      const field = row.field.trim();
      if (value && field) acc[value] = field;
      return acc;
    }, {});

    if (Object.keys(next).length > 0) {
      comp.parserNoteTextAssets = next;
    } else {
      delete comp.parserNoteTextAssets;
    }

    incrementObjectVersion();
  };
  const updateStateParserNoteRow = (
    comp: any,
    idx: number,
    rowId: string,
    patch: Partial<{ value: string; field: string }>
  ) => {
    const rows = getStateParserNoteRows(comp, idx).map((row) =>
      row.id === rowId ? { ...row, ...patch } : row
    );
    commitStateParserNoteRows(comp, idx, rows);
  };
  const addStateParserNoteRow = (comp: any, idx: number) => {
    const rows = [
      ...getStateParserNoteRows(comp, idx),
      { id: `new:${Date.now()}:${Math.random()}`, value: '', field: '' },
    ];
    setStateParserNoteRows((current) => ({
      ...current,
      [getStateParserNoteRowsKey(idx)]: rows,
    }));
  };
  const removeStateParserNoteRow = (comp: any, idx: number, rowId: string) => {
    const rows = getStateParserNoteRows(comp, idx).filter((row) => row.id !== rowId);
    commitStateParserNoteRows(comp, idx, rows);
  };
  const getUsedContainerRelations = (
    ignoreIndex?: number
  ): Array<'in' | 'on' | 'under' | 'behind'> =>
    (o.components || [])
      .map((comp: any, idx: number) =>
        idx !== ignoreIndex && (comp?.type === 'Inventory' || comp?.type === 'Surface')
          ? normalizeContainerRelation(comp)
          : null
      )
      .filter((value: any): value is 'in' | 'on' | 'under' | 'behind' => !!value);
  const getNextAvailableContainerRelation = (): 'in' | 'on' | 'under' | 'behind' | null => {
    const used = new Set(getUsedContainerRelations());
    return (
      (['in', 'on', 'under', 'behind'] as const).find((relation) => !used.has(relation)) || null
    );
  };
  const normalizeSoundPath = (file: string): string => {
    let val = file;
    if (val.startsWith('public/sounds/')) val = val.replace('public/sounds/', '');
    if (val.startsWith('/sounds/')) val = val.replace('/sounds/', '');
    return val;
  };

  const handleSpatialRelationChange = (comp: any, idx: number, nextRelation: ContainerRelation) => {
    if (getUsedContainerRelations(idx).includes(nextRelation)) {
      game.showNotification?.(
        `Another container already uses relation ${nextRelation.toUpperCase()}.`
      );
      return;
    }
    if (game.editor) game.editor.saveUndoState();
    comp.relation = nextRelation;
    incrementObjectVersion();
  };

  React.useEffect(() => {
    if (hasRenderedComponents) {
      sectionRef.current?.classList.remove('collapsed');
    }
  }, [hasRenderedComponents]);

  React.useEffect(() => {
    if (!o.components) return;
    const npcComp = o.components.find((c: any) => c.type === 'NPC') as any;
    if (!npcComp) return;

    let lastMemory = npcComp.memory;
    let lastObjectives = JSON.stringify(npcComp.objectives);

    const interval = setInterval(() => {
      let changed = false;
      if (npcComp.memory !== lastMemory) {
        lastMemory = npcComp.memory;
        changed = true;
      }
      const currentObj = JSON.stringify(npcComp.objectives);
      if (currentObj !== lastObjectives) {
        lastObjectives = currentObj;
        changed = true;
      }
      if (changed) {
        incrementObjectVersion();
      }
    }, 500);

    return () => clearInterval(interval);
  }, [o, incrementObjectVersion]);

  return (
    <div
      ref={(node) => {
        sectionRef.current = node;
        setSectionRef(3)(node);
      }}
      className={`properties-section-block ${hasRenderedComponents ? '' : 'properties-section-empty'}`}
      data-section={3}
    >
      <div className="properties-section-header properties-section-red">
        <div className="properties-section-title">
          <span className="properties-section-number properties-section-red">3</span>
          <span className="properties-section-label">COMPONENTS</span>
        </div>
        <div className="properties-section-actions">
          <Select
            className="compact-action-select header-dropdown"
            filterable
            dropdownMaxHeight="340px"
            options={[
              ...(isSceneRoot
                ? [
                    { value: 'State', label: 'State' },
                    ...(!(o.components || []).some((c: any) => c?.type === 'VisualMod')
                      ? [{ value: 'VisualMod', label: 'Visual Mod' }]
                      : []),
                  ]
                : []),
              ...(!isSceneRoot
                ? [
                    { value: 'Item', label: 'Item (Pickup)' },
                    { value: 'State', label: 'State' },
                    { value: 'Inventory', label: 'Inventory' },
                    { value: 'Surface', label: 'Surface' },
                    { value: 'Subscene', label: 'Subscene' },
                    { value: 'Subtrigger', label: 'Subtrigger' },
                    { value: 'Switch', label: 'Switch' },
                    { value: 'Blocker', label: 'Blocker' },
                    { value: 'Exit', label: 'Exit (Transition)' },
                    { value: 'Portal', label: 'Portal (Linked Transition)' },
                    { value: 'Entry', label: 'Entry (Spawn Point)' },
                    ...((isStaticEntityType(selectedObjectType) || selectedObjectType === 'Quad') &&
                    !(o.components || []).some((component: any) => component?.type === 'Mirror')
                      ? [{ value: 'Mirror', label: 'Mirror' }]
                      : []),
                    ...(isStaticEntityType(selectedObjectType)
                      ? [{ value: 'Actor', label: 'Actor' }]
                      : []),
                    ...(selectedObjectType === 'Quad'
                      ? [
                          { value: 'Backface', label: 'Backface' },
                          { value: '3d-parallax', label: '3d-parallax' },
                          { value: 'Depth scaling controller', label: 'Depth scaling controller' },
                          { value: 'WalkBox', label: 'WalkBox (Collider)' },
                        ]
                      : []),
                    ...(selectedObjectType === 'Actor'
                      ? [
                          { value: 'NPC', label: 'NPC' },
                          { value: 'Shadow', label: 'Shadow' },
                        ]
                      : []),
                    ...(['Actor', 'Entity', 'Static', 'Quad', 'Triggerbox', 'Walkbox'].includes(
                      selectedObjectType
                    ) &&
                    !(o.components || []).some((component: any) => component?.type === 'VisualMod')
                      ? [{ value: 'VisualMod', label: 'Visual Mod' }]
                      : []),
                  ]
                : []),
            ].map((opt) => ({ ...opt, icon: getIconUrl(opt.value) }))}
            placeholder="+ ADD"
            onChange={(value) => {
              const type = value;
              if (!type) return;
              if (type === 'Actor') {
                if (game.editor.selectedObject instanceof Entity) {
                  game.editor.convertEntityToActor(game.editor.selectedObject);
                }
                return;
              }
              if (game.editor) game.editor.saveUndoState();
              if (!o.components) o.components = [];
              const relation = hasTitle ? getNextAvailableContainerRelation() : null;

              sectionRef.current?.classList.remove('collapsed');

              if (type === 'Subscene') {
                o.components.unshift({
                  type: 'Subscene',
                  targetGroupId: '',
                  itemScale: 1,
                  title: '',
                  description: '',
                });
              } else if (type === 'Subtrigger') {
                o.components.unshift({ type: 'Subtrigger', target: '' });
              } else if (type === 'Exit') {
                o.components.unshift({ type: 'Exit', targetSceneId: '', targetEntryId: '' });
              } else if (type === 'Portal') {
                o.components.unshift({
                  type: 'Portal',
                  targetSceneId: '',
                  targetPortalId: '',
                  collider: true,
                  portal: true,
                  depthTolerance: 0.15,
                  entryOffsetX: 0,
                  entryOffsetY: 0,
                  entryParallax: 1,
                  entryLayer: o.layer ?? 0,
                  entryDirection: 'down',
                  exitSound: '',
                  entrySound: '',
                });
              } else if (type === 'Mirror') {
                o.components.unshift({
                  type: 'Mirror',
                  enabled: true,
                  viewport: { kind: 'linked', targetName: o.name },
                  vertexMap: [0, 1, 2, 3],
                  heightOffset: 0,
                  reflectActors: true,
                  reflectStatics: true,
                  reflectQuads: true,
                  renderScale: 1,
                  reflectionScale: 1,
                  invertDepthScaling: false,
                  distanceFadeEnabled: false,
                  maxDistancePx: 300,
                  updateMode: 'everyFrame',
                });
              } else if (type === 'Entry') {
                o.components.unshift({ type: 'Entry', direction: 'down' });
              } else if (type === 'Item') {
                o.components.unshift({ type: 'Item' });
              } else if (type === 'State') {
                o.components.unshift({
                  type: 'State',
                  id: 'state',
                  valueType: 'boolean',
                  initialValue: false,
                  value: false,
                });
              } else if (type === 'Inventory') {
                if (hasTitle && !relation) {
                  game.showNotification?.('This object already has containers for all relations.');
                  return;
                }
                o.components.unshift({
                  type: 'Inventory',
                  relation: relation || 'in',
                  capacity: 8,
                  groups: [],
                  protected: false,
                  items: [],
                });
              } else if (type === 'Surface') {
                if (hasTitle && !relation) {
                  game.showNotification?.('This object already has containers for all relations.');
                  return;
                }
                o.components.unshift({
                  type: 'Surface',
                  relation: relation || 'on',
                  capacity: 8,
                  groups: [],
                  items: [],
                });
              } else if (type === 'Switch') {
                o.components.unshift({
                  type: 'Switch',
                  groupId1: '',
                  groupId2: '',
                  state: 1,
                  keyId: '',
                  sound1: '',
                  sound2: '',
                  transparent: false,
                  clearlyOpenable: false,
                  blockedRelation: 'in',
                });
              } else if (type === 'Blocker') {
                o.components.unshift({
                  type: 'Blocker',
                  transparent: false,
                  blockedRelation: 'in',
                });
              } else if (type === 'Backface') {
                o.components.unshift({
                  type: 'Backface',
                  vertexA: 0,
                  vertexB: 1,
                  axis: 'x',
                  op: '>',
                  targetId: o.name,
                  cullingType: 'layer',
                });
              } else if (type === 'Shadow') {
                o.components.unshift({
                  type: 'Shadow',
                  shadowQuadId: '',
                  offsetX: 0,
                  offsetY: 0,
                  triggerId: '',
                });
              } else if (type === 'NPC') {
                o.components.unshift({
                  type: 'NPC',
                  enabled: true,
                  memory: [],
                  objectives: [],
                });
              } else if (type === '3d-parallax') {
                o.components.unshift({ type: '3d-parallax' });
              } else if (type === 'Depth scaling controller') {
                o.components.unshift({ type: 'Depth scaling controller', min: 0.5, max: 1 });
              } else if (type === 'WalkBox') {
                o.components.unshift({ type: 'WalkBox', mode: 'Invert' });
              } else if (type === 'VisualMod') {
                o.components.unshift({
                  type: 'VisualMod',
                  enabled: true,
                  blockExternal: false,
                  modifiers: {
                    opacity: 0,
                    blur: 0,
                    brightness: 0,
                    saturation: 0,
                    contrast: 0,
                    hueShift: 0,
                  },
                });
              }

              if (!isSceneRoot && game.editor.selectedObject) {
                (game.editor.selectedObject as any).components = o.components;
              }
              incrementObjectVersion();
            }}
            style={{ width: '8em' }}
            value=""
          />
        </div>
      </div>

      {renderedComponents.map((comp: any, displayIdx: number) => {
        const idx =
          selectedObjectType === 'Actor' && !hasActorComponent ? displayIdx - 1 : displayIdx;
        const isVirtualActorComponent = !!comp.__virtualActorComponent;
        const mirrorTargets =
          comp.type === 'Mirror' && o instanceof Entity
            ? (o.scene?.entities ?? [])
                .filter(
                  (entity: Entity) => isStaticEntityType(entity.type) || entity.type === 'Quad'
                )
                .map((entity: Entity) => ({ value: entity.name, label: entity.name }))
            : [];
        const mirrorReferenceWarning =
          comp.type === 'Mirror' && o instanceof Entity && o.scene
            ? getMirrorViewportReferenceWarning(comp, o.scene)
            : null;
        const mirrorHelp = (title: string) => ({ title, 'data-tooltip-fixed': 'true' as const });
        const mirrorTargetPicker = (target: { targetName: string }) => (
          <div
            title="Choose the scene object whose geometry or viewport this Mirror references."
            data-tooltip-fixed="true"
            style={{ width: '100%' }}
          >
            <Select
              aria-label="Mirror target object"
              filterable
              options={mirrorTargets}
              value={target.targetName}
              placeholder={target.targetName || 'Select target'}
              style={{ width: '100%' }}
              onChange={(value) => {
                if (value === target.targetName) return;
                game.editor?.saveUndoState();
                target.targetName = value;
                incrementObjectVersion();
              }}
            />
          </div>
        );

        return (
          <div
            key={isVirtualActorComponent ? 'actor-component' : idx}
            className="component-block"
            style={{
              marginBottom: '5px',
            }}
          >
            <div
              className="component-header"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: '5px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', color: 'var(--ui-main-color)' }}>
                {getIconUrl(comp.type) && (
                  <div
                    style={{
                      width: '1em',
                      height: '1em',
                      marginRight: '6px',
                      backgroundColor: 'currentColor',
                      maskImage: `url("${getIconUrl(comp.type)}")`,
                      WebkitMaskImage: `url("${getIconUrl(comp.type)}")`,
                      maskSize: 'contain',
                      maskRepeat: 'no-repeat',
                      maskPosition: 'center',
                    }}
                  />
                )}
                <span className="ui-font-bold">{comp.type}</span>
              </div>
              <button
                className="e-btn e-btn-red e-action-delete-btn"
                onClick={async () => {
                  if (comp.type === 'Actor') {
                    if (game.editor.selectedObject instanceof Actor) {
                      const choice = await game.requestChoiceDialog(
                        'Remove Actor Component',
                        'This object will become Static and permanently lose all Actor settings, including direction, player mode, move speed, visual states, animation sets, and Actor-only components.',
                        [
                          { id: 'cancel', label: 'Cancel', variant: 'neutral' },
                          { id: 'proceed', label: 'Proceed', variant: 'danger' },
                        ]
                      );
                      if (choice === 'proceed') {
                        game.editor.convertActorToEntity(game.editor.selectedObject);
                      }
                    }
                    return;
                  }
                  if (idx < 0) return;
                  if (game.editor) game.editor.saveUndoState();
                  o.components.splice(idx, 1);
                  if (game.editor.selectedObject) {
                    (game.editor.selectedObject as any).components = o.components;
                  }
                  incrementObjectVersion();
                }}
              >
                x
              </button>
            </div>

            {comp.type === 'Mirror' && (
              <>
                <label
                  className="e-label"
                  {...mirrorHelp('Enable or disable this Mirror component.')}
                >
                  <input
                    type="checkbox"
                    checked={comp.enabled !== false}
                    onChange={(e) => {
                      comp.enabled = e.target.checked;
                      incrementObjectVersion();
                    }}
                  />{' '}
                  Enabled
                </label>

                <div className="e-row">
                  <label
                    className="e-label"
                    {...mirrorHelp(
                      'Choose the carrier plane, a viewport edge, or a linked Quad that defines the reflection plane.'
                    )}
                  >
                    Optical Plane
                  </label>
                  <select
                    className="e-input"
                    aria-label="Mirror optical plane"
                    value={
                      comp.opticalPlane?.kind === 'viewportEdge'
                        ? `edge:${comp.opticalPlane.edge}`
                        : comp.opticalPlane?.kind === 'linkedQuad'
                          ? `quad:${comp.opticalPlane.targetName}`
                          : 'carrier'
                    }
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === 'carrier') delete comp.opticalPlane;
                      else if (value.startsWith('edge:')) {
                        comp.opticalPlane = {
                          kind: 'viewportEdge',
                          edge: Number(value.slice(5)),
                        };
                      } else {
                        comp.opticalPlane = { kind: 'linkedQuad', targetName: value.slice(5) };
                      }
                      incrementObjectVersion();
                    }}
                  >
                    <option value="carrier">Carrier</option>
                    <option value="edge:0">Viewport edge V0–V1</option>
                    <option value="edge:1">Viewport edge V1–V2</option>
                    <option value="edge:2">Viewport edge V2–V3</option>
                    <option value="edge:3">Viewport edge V3–V0</option>
                    {(o instanceof Entity ? (o.scene?.entities ?? []) : [])
                      .filter((entity: Entity) => entity.type === 'Quad')
                      .map((entity: Entity) => (
                        <option key={entity.name} value={`quad:${entity.name}`}>
                          Linked Quad: {entity.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="e-row">
                  <label
                    className="e-label"
                    {...mirrorHelp(
                      'Choose how the reflection responds to the observer approach direction.'
                    )}
                  >
                    Approach Axis
                  </label>
                  <select
                    className="e-input"
                    aria-label="Mirror approach axis"
                    value={comp.approachAxis ?? 'normal'}
                    onChange={(e) => {
                      if (e.target.value === 'normal') delete comp.approachAxis;
                      else comp.approachAxis = e.target.value as typeof comp.approachAxis;
                      incrementObjectVersion();
                    }}
                  >
                    <option value="normal">Normal reflection</option>
                    <option value="edgeConvergence">Continue viewport edges</option>
                    <option value="viewportU">Viewport U (V0–V1)</option>
                    <option value="viewportV">Viewport V (V0–V3)</option>
                  </select>
                </div>
                <div className="e-row">
                  <label
                    className="e-label"
                    {...mirrorHelp('Choose the observer used to select reflected Actor artwork.')}
                  >
                    Actor View
                  </label>
                  <select
                    className="e-input"
                    aria-label="Mirror actor view"
                    value={comp.actorView ?? 'reflectedObserver'}
                    onChange={(e) => {
                      game.editor?.saveUndoState();
                      if (e.target.value === 'reflectedObserver') delete comp.actorView;
                      else comp.actorView = e.target.value as 'cameraObserver';
                      incrementObjectVersion();
                    }}
                  >
                    <option value="reflectedObserver">Reflected observer</option>
                    <option value="cameraObserver">Camera observer</option>
                    <option value="apertureObserver">Aperture observer</option>
                  </select>
                </div>
                <div className="e-row">
                  <label
                    className="e-label"
                    {...mirrorHelp('Choose which side of an Actor sprite faces the observer.')}
                  >
                    Actor side
                  </label>
                  <select
                    className="e-input"
                    aria-label="Mirror actor side mode"
                    disabled={comp.actorView === 'cameraObserver'}
                    value={comp.actorSideMode ?? 'observer'}
                    onChange={(e) => {
                      game.editor?.saveUndoState();
                      if (e.target.value === 'observer') delete comp.actorSideMode;
                      else comp.actorSideMode = e.target.value as 'mirroredScreen';
                      incrementObjectVersion();
                    }}
                  >
                    <option value="observer">Observer-facing artwork</option>
                    <option value="mirroredScreen">Mirrored screen side</option>
                  </select>
                </div>
                <div className="e-row">
                  <label
                    className="e-label"
                    {...mirrorHelp('Set the profile viewing angle in degrees.')}
                  >
                    Profile angle (degrees)
                  </label>
                  <input
                    className="e-input"
                    type="number"
                    min={1}
                    max={89}
                    step={1}
                    aria-label="Mirror actor profile angle"
                    disabled={comp.actorView === 'cameraObserver'}
                    value={comp.actorProfileAngle ?? 45}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      if (Number.isFinite(value) && value >= 1 && value <= 89) {
                        game.editor?.saveUndoState();
                        comp.actorProfileAngle = value;
                        incrementObjectVersion();
                      }
                    }}
                  />
                </div>

                <div className="e-row" style={{ display: 'flex', gap: 6 }}>
                  {(['x', 'y'] as const).map((axis) => (
                    <label
                      className="e-label"
                      key={axis}
                      style={{ flex: 1 }}
                      {...mirrorHelp(
                        `Mirror registration offset on the ${axis.toUpperCase()} axis, in canvas pixels.`
                      )}
                    >
                      Offset {axis.toUpperCase()}
                      <input
                        key={axis}
                        className="e-input"
                        type="number"
                        step="any"
                        aria-label={`Mirror registration offset ${axis.toUpperCase()}`}
                        value={comp.registrationOffset?.[axis] ?? 0}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          if (Number.isFinite(value)) {
                            comp.registrationOffset = {
                              ...comp.registrationOffset,
                              [axis]: value,
                            };
                            incrementObjectVersion();
                          }
                        }}
                      />
                    </label>
                  ))}
                </div>
                <div className="e-row">
                  <label
                    className="e-label"
                    {...mirrorHelp(
                      'Choose a linked carrier viewport or edit a manual four-corner viewport.'
                    )}
                  >
                    Viewport
                  </label>
                  <select
                    className="e-input"
                    value={comp.viewport?.kind ?? 'linked'}
                    onChange={(e) => {
                      game.editor?.saveUndoState();
                      if (e.target.value === 'linked') {
                        comp.viewport = { kind: 'linked', targetName: o.name };
                      } else if (o instanceof Entity && o.scene?.camera) {
                        const camera = o.scene.camera;
                        const corners = captureMirrorFrameCorners(o, {
                          center: { x: 0, y: 0 },
                          camera,
                          zoom: camera.zoom,
                        });
                        if (!corners) return;
                        comp.viewport = {
                          kind: 'manual',
                          vertices: corners.map(({ screen, p }) => ({
                            x: screen.x / camera.zoom + camera.x * p,
                            y: screen.y / camera.zoom + camera.y * p,
                            p,
                          })),
                        };
                      }
                      incrementObjectVersion();
                    }}
                  >
                    <option value="linked">Linked</option>
                    <option value="manual">Manual</option>
                  </select>
                </div>
                {comp.viewport?.kind === 'linked' ? (
                  <div className="e-row">
                    <label
                      className="e-label"
                      {...mirrorHelp('Choose the object whose viewport is linked to this Mirror.')}
                    >
                      Target
                    </label>
                    {mirrorTargetPicker(comp.viewport)}
                  </div>
                ) : (
                  comp.viewport?.vertices?.map((vertex: any, index: number) => (
                    <React.Fragment key={index}>
                      <div
                        className="e-row"
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                          gap: 6,
                        }}
                      >
                        {(['x', 'y', 'p'] as const).map((axis) => (
                          <label
                            key={axis}
                            className="e-label"
                            {...mirrorHelp(
                              `Manual viewport vertex V${index} ${axis.toUpperCase()} coordinate${axis === 'p' ? ' (perspective depth)' : ' in canvas pixels'}.`
                            )}
                          >
                            V{index} {axis.toUpperCase()}
                            <input
                              aria-label={`V${index} ${axis}`}
                              className="e-input"
                              type="number"
                              step="any"
                              disabled={!!vertex.binding}
                              value={vertex[axis]}
                              onChange={(e) => {
                                const value = Number(e.target.value);
                                if (Number.isFinite(value)) {
                                  vertex[axis] = value;
                                  incrementObjectVersion();
                                }
                              }}
                            />
                          </label>
                        ))}
                      </div>
                      <div className="e-row">
                        <label
                          className="e-label"
                          {...mirrorHelp(
                            `Bind viewport vertex V${index} to a carrier corner or grid point.`
                          )}
                        >
                          V{index} binding
                        </label>
                        <select
                          className="e-input"
                          {...mirrorHelp(
                            `Choose whether viewport vertex V${index} follows a carrier corner or grid point.`
                          )}
                          value={vertex.binding?.type ?? ''}
                          onChange={(e) => {
                            vertex.binding = e.target.value
                              ? {
                                  type: e.target.value,
                                  targetName: o.name,
                                  index: 0,
                                  gridU: 0,
                                  gridV: 0,
                                }
                              : undefined;
                            incrementObjectVersion();
                          }}
                        >
                          <option value="">None</option>
                          <option value="vertex">Vertex</option>
                          <option value="grid">Grid</option>
                        </select>
                        {vertex.binding && mirrorTargetPicker(vertex.binding)}
                      </div>
                      {vertex.binding && (
                        <div
                          className="e-row"
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                            gap: 6,
                          }}
                        >
                          {(vertex.binding.type === 'vertex' ? ['index'] : ['gridU', 'gridV']).map(
                            (field) => (
                              <label
                                key={field}
                                className="e-label"
                                {...mirrorHelp(
                                  `V${index} ${field === 'index' ? 'carrier corner index' : `carrier grid ${field.endsWith('U') ? 'U' : 'V'} coordinate`}.`
                                )}
                              >
                                V{index}{' '}
                                {field === 'index'
                                  ? 'Corner'
                                  : `Grid ${field.endsWith('U') ? 'U' : 'V'}`}
                                <input
                                  aria-label={`V${index} ${field}`}
                                  type="number"
                                  className="e-input"
                                  step={field === 'index' ? 1 : 0.01}
                                  min={0}
                                  max={field === 'index' ? 3 : 1}
                                  value={vertex.binding[field] ?? 0}
                                  onChange={(e) => {
                                    const n = Number(e.target.value);
                                    if (Number.isFinite(n)) {
                                      vertex.binding[field] =
                                        field === 'index'
                                          ? Math.min(3, Math.max(0, Math.round(n)))
                                          : n;
                                      incrementObjectVersion();
                                    }
                                  }}
                                />
                              </label>
                            )
                          )}
                        </div>
                      )}
                      {vertex.binding && (
                        <div
                          className="e-row"
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                            gap: 6,
                          }}
                        >
                          {(['x', 'y', 'z'] as const).map((axis) => (
                            <label
                              key={axis}
                              className="e-label"
                              {...mirrorHelp(
                                `V${index} binding offset ${axis.toUpperCase()} coordinate.`
                              )}
                            >
                              Offset {axis.toUpperCase()}
                              <input
                                aria-label={`V${index} offset ${axis}`}
                                className="e-input"
                                type="number"
                                step="any"
                                value={vertex.offset?.[axis] ?? 0}
                                onChange={(e) => {
                                  const n = Number(e.target.value);
                                  if (Number.isFinite(n)) {
                                    vertex.offset = { ...vertex.offset, [axis]: n };
                                    incrementObjectVersion();
                                  }
                                }}
                              />
                            </label>
                          ))}
                        </div>
                      )}
                    </React.Fragment>
                  ))
                )}
                {mirrorReferenceWarning && <div className="e-label">{mirrorReferenceWarning}</div>}
                {comp.viewport?.kind === 'manual' &&
                  comp.viewport.vertices?.some((v: any) => v.binding) && (
                    <div className="e-row">
                      <label
                        className="e-label"
                        {...mirrorHelp('Adjust the height of bound manual viewport vertices.')}
                      >
                        Bound height offset
                      </label>
                      <input
                        className="e-input"
                        type="number"
                        step="any"
                        value={comp.heightOffset ?? 0}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (Number.isFinite(n)) {
                            comp.heightOffset = n;
                            incrementObjectVersion();
                          }
                        }}
                      />
                    </div>
                  )}
                {(['reflectActors', 'reflectStatics', 'reflectQuads'] as const).map((field) => (
                  <label
                    key={field}
                    className="e-label"
                    {...mirrorHelp(
                      `Include ${field.replace('reflect', '').toLowerCase()} in the reflection.`
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={comp[field] !== false}
                      onChange={(e) => {
                        comp[field] = e.target.checked;
                        incrementObjectVersion();
                      }}
                    />{' '}
                    {field}
                  </label>
                ))}
                <label
                  className="e-label"
                  {...mirrorHelp('Keep reflected sprite proportions consistent with the source.')}
                >
                  <input
                    type="checkbox"
                    aria-label="Preserve sprite proportions"
                    checked={comp.preserveSpriteAspect === true}
                    onChange={(e) => {
                      comp.preserveSpriteAspect = e.target.checked;
                      incrementObjectVersion();
                    }}
                  />{' '}
                  Preserve sprite proportions
                </label>
                <div className="e-row" style={{ display: 'flex', gap: 6 }}>
                  <label
                    className="e-label"
                    style={{ flex: 1 }}
                    {...mirrorHelp(
                      'Set reflected Actor and Static size from 0.01× to 2×, anchored at their feet. Quad geometry is unchanged.'
                    )}
                  >
                    Reflected Sprite Scale
                    <input
                      className="e-input"
                      type="number"
                      min={0.01}
                      max={2}
                      step={0.01}
                      aria-label="Mirror reflected sprite scale"
                      value={comp.reflectionScale ?? 1}
                      onChange={(e) => {
                        const value = e.target.valueAsNumber;
                        if (!Number.isFinite(value)) return;
                        comp.reflectionScale = Math.min(2, Math.max(0.01, value));
                        incrementObjectVersion();
                      }}
                    />
                  </label>
                  <label
                    className="e-label"
                    style={{ flex: 1 }}
                    {...mirrorHelp('Choose the offscreen render resolution scale.')}
                  >
                    Render Scale
                    <select
                      className="e-input"
                      value={comp.renderScale ?? 1}
                      onChange={(e) => {
                        comp.renderScale = Number(e.target.value);
                        incrementObjectVersion();
                      }}
                    >
                      {[0.25, 0.5, 1, 2].map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label
                  className="e-label"
                  {...mirrorHelp(
                    'Reverse how source Depth scaling changes reflected sprite size. Mirror orientation correction and perspective remain active.'
                  )}
                >
                  <input
                    type="checkbox"
                    aria-label="Invert depth scaling"
                    checked={comp.invertDepthScaling === true}
                    onChange={(e) => {
                      comp.invertDepthScaling = e.target.checked;
                      incrementObjectVersion();
                    }}
                  />{' '}
                  Invert Depth scaling
                </label>
                <label
                  className="e-label"
                  {...mirrorHelp(
                    'Fade reflected sources by max(abs(source X − Mirror center X), abs(source Y − Mirror center Y)) in engine pixels. Fading starts at 80% of the maximum distance.'
                  )}
                >
                  <input
                    type="checkbox"
                    aria-label="Fade distant reflections"
                    checked={comp.distanceFadeEnabled === true}
                    onChange={(e) => {
                      comp.distanceFadeEnabled = e.target.checked;
                      incrementObjectVersion();
                    }}
                  />{' '}
                  Fade distant reflections
                </label>
                {comp.distanceFadeEnabled === true && (
                  <label
                    className="e-label"
                    {...mirrorHelp(
                      'Maximum distance in engine pixels. Sources are fully visible through 80% of this distance and disappear at the limit.'
                    )}
                  >
                    Maximum source distance (pixels)
                    <input
                      className="e-input"
                      type="number"
                      min={1}
                      step={1}
                      aria-label="Mirror maximum source distance"
                      value={comp.maxDistancePx ?? 300}
                      onChange={(e) => {
                        const value = e.target.valueAsNumber;
                        if (!Number.isFinite(value) || value <= 0) return;
                        comp.maxDistancePx = value;
                        incrementObjectVersion();
                      }}
                    />
                  </label>
                )}
                <div className="e-row">
                  <label
                    className="e-label"
                    {...mirrorHelp('Choose when the Mirror render is refreshed.')}
                  >
                    Update mode
                  </label>
                  <select
                    className="e-input"
                    value={comp.updateMode ?? 'everyFrame'}
                    onChange={(e) => {
                      comp.updateMode = e.target.value;
                      incrementObjectVersion();
                    }}
                  >
                    <option value="everyFrame">Every frame</option>
                    <option value="onChange">On change</option>
                    <option value="fps30">30 FPS</option>
                    <option value="fps15">15 FPS</option>
                  </select>
                </div>
                <div className="e-row" style={{ display: 'flex', gap: 6 }}>
                  <label
                    className="e-label"
                    title="Enable or disable the wet surface reflection treatment."
                    data-tooltip-fixed="true"
                  >
                    <input
                      type="checkbox"
                      aria-label="Wet Surface"
                      checked={!!comp.wetSurface?.enabled}
                      onChange={(e) => {
                        game.editor?.saveUndoState?.();
                        comp.wetSurface = {
                          ...normalizeMirrorWetSurface(comp.wetSurface),
                          enabled: e.target.checked,
                        };
                        incrementObjectVersion();
                      }}
                    />{' '}
                    Wet Surface
                  </label>
                  {comp.wetSurface?.enabled && (
                    <button
                      className="e-btn"
                      title="Reset wet surface settings to the Wet Asphalt preset."
                      data-tooltip-fixed="true"
                      onClick={() => {
                        game.editor?.saveUndoState?.();
                        comp.wetSurface = { ...DEFAULT_MIRROR_WET_SURFACE, enabled: true };
                        incrementObjectVersion();
                      }}
                    >
                      Reset
                    </button>
                  )}
                </div>
                {comp.wetSurface?.enabled &&
                  (() => {
                    const wet = normalizeMirrorWetSurface(comp.wetSurface);
                    const setWet = (key: string, value: unknown) => {
                      game.editor?.saveUndoState?.();
                      comp.wetSurface = normalizeMirrorWetSurface({ ...wet, [key]: value });
                      incrementObjectVersion();
                    };
                    const numericRows = [
                      [
                        [
                          'reflectionOpacity',
                          'Reflection opacity',
                          'Opacity multiplier from 0 to 1.',
                        ],
                      ],
                      [
                        ['blurX', 'Blur X', 'Horizontal blur radius in logical canvas pixels.'],
                        ['blurY', 'Blur Y', 'Vertical blur radius in logical canvas pixels.'],
                      ],
                      [
                        [
                          'distortionX',
                          'Distortion X',
                          'Horizontal distortion strength in logical canvas pixels.',
                        ],
                        [
                          'distortionY',
                          'Distortion Y',
                          'Vertical distortion strength in logical canvas pixels.',
                        ],
                      ],
                      [
                        [
                          'distortionScaleU',
                          'Distortion scale U',
                          'Multiplier for the distortion map U texture coordinate; larger values repeat the map more often horizontally.',
                        ],
                        [
                          'distortionScaleV',
                          'Distortion scale V',
                          'Multiplier for the distortion map V texture coordinate; larger values repeat the map more often vertically.',
                        ],
                      ],
                      [
                        [
                          'wetnessScaleU',
                          'Wetness scale U',
                          'Multiplier for the wetness map U texture coordinate; larger values repeat the map more often horizontally.',
                        ],
                        [
                          'wetnessScaleV',
                          'Wetness scale V',
                          'Multiplier for the wetness map V texture coordinate; larger values repeat the map more often vertically.',
                        ],
                      ],
                    ] as const;
                    return (
                      <>
                        {numericRows.map((row) => (
                          <div
                            className="e-row"
                            key={row[0][0]}
                            style={{ display: 'flex', gap: 6, alignItems: 'stretch' }}
                          >
                            {row.map(([key, label, help]) => (
                              <label
                                className="e-label"
                                key={key}
                                style={{
                                  flex: 1,
                                  minWidth: 0,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  justifyContent: 'space-between',
                                }}
                                {...mirrorHelp(help)}
                              >
                                {label}
                                <input
                                  className="e-input"
                                  aria-label={label}
                                  type="number"
                                  min={
                                    key === 'reflectionOpacity'
                                      ? 0
                                      : key.toLowerCase().includes('scale')
                                        ? 0.01
                                        : 0
                                  }
                                  max={key === 'reflectionOpacity' ? 1 : 64}
                                  step={
                                    key === 'reflectionOpacity' ||
                                    key.toLowerCase().includes('scale')
                                      ? 0.01
                                      : 1
                                  }
                                  value={wet[key]}
                                  onChange={(e) => setWet(key, Number(e.target.value))}
                                />
                              </label>
                            ))}
                          </div>
                        ))}
                        {(['distortionMap', 'wetnessMap'] as const).map((key) => {
                          const rotation =
                            key === 'distortionMap' ? 'distortionRotation' : 'wetnessRotation';
                          const status =
                            sceneMirrorMapStatus?.[
                              key === 'distortionMap' ? 'distortion' : 'wetness'
                            ];
                          return (
                            <div className="e-row" key={key}>
                              <label
                                className="e-label"
                                htmlFor={`mirror-${key}`}
                                {...mirrorHelp(
                                  `${key === 'distortionMap' ? 'Distortion' : 'Wetness'} map used by the wet surface effect.`
                                )}
                              >
                                {key === 'distortionMap' ? 'Distortion map' : 'Wetness map'}
                              </label>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <select
                                  id={`mirror-${key}`}
                                  className="e-input"
                                  style={{ flex: '1 1 0', minWidth: 0 }}
                                  aria-label={key}
                                  value={
                                    wet[key] === 'builtin' || wet[key] === 'none'
                                      ? wet[key]
                                      : 'custom'
                                  }
                                  onChange={(e) => {
                                    if (e.target.value === 'builtin' || e.target.value === 'none')
                                      setWet(key, e.target.value);
                                    else
                                      game.openFileBrowser(
                                        'load',
                                        'public',
                                        (file) => setWet(key, file),
                                        '.png,.jpg,.jpeg'
                                      );
                                  }}
                                >
                                  <option value="builtin">Built-in</option>
                                  <option value="none">None</option>
                                  <option value="custom">
                                    {wet[key] === 'builtin' || wet[key] === 'none'
                                      ? 'Project map'
                                      : wet[key]}
                                  </option>
                                </select>
                                <button
                                  type="button"
                                  className="e-btn"
                                  aria-label={`Rotate ${key} 90°`}
                                  title="Rotate this map 90° clockwise. Click again to restore 0°."
                                  aria-pressed={wet[rotation] === 90}
                                  onClick={() => setWet(rotation, wet[rotation] === 90 ? 0 : 90)}
                                >
                                  {wet[rotation]}°
                                </button>
                                <button
                                  className="e-btn"
                                  aria-label={`Browse ${key}`}
                                  title={`Browse for a ${key === 'distortionMap' ? 'distortion' : 'wetness'} image.`}
                                  data-tooltip-fixed="true"
                                  onClick={() =>
                                    game.openFileBrowser(
                                      'load',
                                      'public',
                                      (file) => setWet(key, file),
                                      '.png,.jpg,.jpeg'
                                    )
                                  }
                                >
                                  …
                                </button>
                              </div>
                              {status === 'fallback' && (
                                <span className="e-warning" role="status">
                                  Unavailable; using built-in map. Saved path: {wet[key]}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </>
                    );
                  })()}
              </>
            )}

            {comp.type === 'Actor' && (
              <div
                style={{
                  fontSize: '10px',
                  color: 'var(--ui-label-color)',
                  fontStyle: 'italic',
                  marginBottom: '4px',
                }}
              >
                Enables Actor movement, direction, player mode, and animation sets.
              </div>
            )}

            {comp.type === 'NPC' && (
              <>
                <div
                  style={{
                    fontSize: '10px',
                    color: 'var(--ui-label-color)',
                    fontStyle: 'italic',
                    marginBottom: '4px',
                  }}
                >
                  Enables Puppet Master dialogue, NPC memory, and runtime objectives.
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    <input
                      type="checkbox"
                      checked={comp.enabled !== false}
                      onChange={(e) => {
                        comp.enabled = e.target.checked;
                        incrementObjectVersion();
                      }}
                    />{' '}
                    Enabled
                  </label>
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Memory (one fact per line)
                  </label>
                  <textarea
                    className="e-input"
                    rows={3}
                    value={(() => {
                      const key = getNpcDraftKey(idx);
                      if (npcDrafts[key]?.memory !== undefined) return npcDrafts[key].memory;
                      const current = normalizeNpcMemory(comp.memory);
                      const revision = game.textAssets.getResolvedNpcMemoryRevision(o);
                      const memory =
                        current.length || comp.memoryTARevision === revision
                          ? current
                          : game.textAssets.getResolvedNpcMemory(o);
                      return memory.join('\n');
                    })()}
                    onChange={(e) => {
                      const key = getNpcDraftKey(idx);
                      setNpcDrafts((current) => ({
                        ...current,
                        [key]: { ...current[key], memory: e.target.value },
                      }));
                    }}
                    onBlur={(e) => {
                      const key = getNpcDraftKey(idx);
                      comp.memory = normalizeNpcMemory(e.target.value.split(/\r?\n/));
                      comp.memoryInitializedFromTA = true;
                      comp.memoryTARevision = game.textAssets.getResolvedNpcMemoryRevision(o);
                      setNpcDrafts((current) => ({
                        ...current,
                        [key]: { ...current[key], memory: undefined },
                      }));
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Current Objectives
                  </label>
                  <textarea
                    className="e-input"
                    rows={5}
                    value={(() => {
                      const key = getNpcDraftKey(idx);
                      if (npcDrafts[key]?.objectives !== undefined)
                        return npcDrafts[key].objectives;
                      const current = normalizeNpcObjectives(comp.objectives);
                      const revision = game.textAssets.getResolvedNpcObjectivesRevision(o);
                      const objectives =
                        current.length || comp.objectivesTARevision === revision
                          ? current
                          : game.textAssets.getResolvedNpcObjectives(o);
                      return formatNpcObjectivesForEditor(objectives);
                    })()}
                    onChange={(e) => {
                      const key = getNpcDraftKey(idx);
                      const parsed = parseNpcObjectivesFromEditor(e.target.value);
                      setNpcDrafts((current) => ({
                        ...current,
                        [key]: {
                          ...current[key],
                          objectives: e.target.value,
                          objectiveError: 'error' in parsed ? parsed.error : undefined,
                        },
                      }));
                    }}
                    onBlur={(e) => {
                      const key = getNpcDraftKey(idx);
                      const parsed = parseNpcObjectivesFromEditor(e.target.value);
                      if ('error' in parsed) {
                        setNpcDrafts((current) => ({
                          ...current,
                          [key]: { ...current[key], objectiveError: parsed.error },
                        }));
                        return;
                      }
                      comp.objectives = materializeNpcObjectives(parsed.objectives);
                      comp.objectivesInitializedFromTA = true;
                      comp.objectivesTARevision =
                        game.textAssets.getResolvedNpcObjectivesRevision(o);
                      setNpcDrafts((current) => ({
                        ...current,
                        [key]: {
                          ...current[key],
                          objectives: undefined,
                          objectiveError: undefined,
                        },
                      }));
                      incrementObjectVersion();
                    }}
                  />
                  {npcDrafts[getNpcDraftKey(idx)]?.objectiveError && (
                    <div
                      style={{
                        color: 'var(--ui-danger-color)',
                        fontSize: '10px',
                        marginTop: '3px',
                      }}
                    >
                      {npcDrafts[getNpcDraftKey(idx)]?.objectiveError}
                    </div>
                  )}
                </div>
              </>
            )}

            {comp.type === 'Backface' && (
              <>
                <div
                  style={{
                    fontSize: '0.8em',
                    color: 'var(--ui-label-color)',
                    fontStyle: 'italic',
                    marginBottom: '4px',
                  }}
                >
                  Lowers Layer if A [op] B (e.g. A.x &gt; B.x).
                </div>
                <div className="e-row" style={{ display: 'flex', gap: '5px' }}>
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '0.75em' }}>
                      Vert A (0-3)
                    </label>
                    <input
                      type="number"
                      className="e-input"
                      min="0"
                      max="3"
                      value={comp.vertexA}
                      onChange={(e) => {
                        comp.vertexA = parseInt(e.target.value);
                        incrementObjectVersion();
                      }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '0.75em' }}>
                      Vert B (0-3)
                    </label>
                    <input
                      type="number"
                      className="e-input"
                      min="0"
                      max="3"
                      value={comp.vertexB}
                      onChange={(e) => {
                        comp.vertexB = parseInt(e.target.value);
                        incrementObjectVersion();
                      }}
                    />
                  </div>
                </div>
                <div className="e-row" style={{ display: 'flex', gap: '5px' }}>
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '0.75em' }}>
                      Axis
                    </label>
                    <Select
                      value={comp.axis}
                      onChange={(value) => {
                        comp.axis = value;
                        incrementObjectVersion();
                      }}
                      options={[
                        { value: 'x', label: 'X' },
                        { value: 'y', label: 'Y' },
                      ]}
                      style={{ width: '40px' }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '0.75em' }}>
                      Op
                    </label>
                    <Select
                      value={comp.op}
                      onChange={(value) => {
                        comp.op = value;
                        incrementObjectVersion();
                      }}
                      options={[
                        { value: '>', label: '>' },
                        { value: '<', label: '<' },
                      ]}
                      style={{ width: '40px' }}
                    />
                  </div>
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '9px' }}>
                    Culling Type
                  </label>
                  <Select
                    value={comp.cullingType || 'layer'}
                    onChange={(value) => {
                      comp.cullingType = value;
                      incrementObjectVersion();
                    }}
                    options={[
                      { value: 'layer', label: 'Change Layer' },
                      { value: 'render', label: 'Disable Render' },
                    ]}
                    style={{ width: '100%' }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Target ID(s) (Optional)
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={comp.targetId || ''}
                    onChange={(e) => {
                      comp.targetId = e.target.value;
                      incrementObjectVersion();
                    }}
                  />
                </div>
              </>
            )}

            {comp.type === 'Item' && (
              <>
                <div
                  style={{
                    fontSize: '10px',
                    color: 'var(--ui-label-color)',
                    fontStyle: 'italic',
                    marginBottom: '4px',
                  }}
                >
                  Can be picked up by player.
                </div>
                <div className="e-row">
                  <label className="e-label ui-inline-flex-center" style={{ fontSize: '10px' }}>
                    <input
                      type="checkbox"
                      style={{ marginRight: '5px' }}
                      checked={!!comp.ignoreDistance}
                      onChange={(e) => {
                        comp.ignoreDistance = e.target.checked;
                        incrementObjectVersion();
                      }}
                    />
                    Ignore Distance (Always Pickup)
                  </label>
                </div>
              </>
            )}

            {comp.type === 'State' && (
              <>
                <div
                  style={{
                    fontSize: '10px',
                    color: 'var(--ui-label-color)',
                    fontStyle: 'italic',
                    marginBottom: '4px',
                  }}
                >
                  Script-readable object state.
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    ID / Type
                  </label>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) 104px',
                      gap: '6px',
                    }}
                  >
                    <input
                      type="text"
                      className="e-input"
                      value={comp.id || ''}
                      onChange={(e) => {
                        comp.id = e.target.value.trim();
                        incrementObjectVersion();
                      }}
                    />
                    <Select
                      value={comp.valueType || 'boolean'}
                      onChange={(value) => {
                        comp.valueType = value;
                        comp.initialValue = getDefaultStateValue(value);
                        setCurrentState(comp, comp.initialValue);
                      }}
                      options={stateValueTypeOptions}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Values
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <div>
                      <label className="e-label" style={{ fontSize: '9px' }}>
                        Initial
                      </label>
                      {comp.valueType === 'boolean' ? (
                        <Select
                          value={String(normalizeStateValue(comp.initialValue, 'boolean'))}
                          onChange={(value) => {
                            comp.initialValue = value === 'true';
                            setCurrentState(comp, comp.initialValue);
                          }}
                          options={[
                            { value: 'false', label: 'False' },
                            { value: 'true', label: 'True' },
                          ]}
                          style={{ width: '100%' }}
                        />
                      ) : (
                        <input
                          type={comp.valueType === 'number' ? 'number' : 'text'}
                          className="e-input"
                          value={String(
                            normalizeStateValue(comp.initialValue, comp.valueType || 'boolean')
                          )}
                          onChange={(e) => {
                            comp.initialValue = normalizeStateValue(
                              e.target.value,
                              comp.valueType || 'boolean'
                            );
                            setCurrentState(comp, comp.initialValue);
                          }}
                        />
                      )}
                    </div>
                    <div>
                      <label className="e-label" style={{ fontSize: '9px' }}>
                        Current
                      </label>
                      {comp.valueType === 'boolean' ? (
                        <Select
                          value={String(
                            normalizeStateValue(
                              comp.value === undefined ? comp.initialValue : comp.value,
                              'boolean'
                            )
                          )}
                          onChange={(value) => {
                            setCurrentState(comp, value === 'true');
                          }}
                          options={[
                            { value: 'false', label: 'False' },
                            { value: 'true', label: 'True' },
                          ]}
                          style={{ width: '100%' }}
                        />
                      ) : (
                        <input
                          type={comp.valueType === 'number' ? 'number' : 'text'}
                          className="e-input"
                          value={String(
                            normalizeStateValue(
                              comp.value === undefined ? comp.initialValue : comp.value,
                              comp.valueType || 'boolean'
                            )
                          )}
                          onChange={(e) => {
                            setCurrentState(
                              comp,
                              normalizeStateValue(e.target.value, comp.valueType || 'boolean')
                            );
                          }}
                        />
                      )}
                    </div>
                  </div>
                </div>
                {!isSceneRoot && (
                  <div className="e-row">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'minmax(0, 0.7fr) minmax(0, 1fr) 28px',
                          gap: '6px',
                        }}
                      >
                        <label className="e-label" style={{ fontSize: '9px' }}>
                          State Value
                        </label>
                        <label className="e-label" style={{ fontSize: '9px' }}>
                          TA Field
                        </label>
                      </div>
                      {getStateParserNoteRows(comp, idx).map((row) => (
                        <div
                          key={row.id}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'minmax(0, 0.7fr) minmax(0, 1fr) 28px',
                            gap: '6px',
                          }}
                        >
                          <input
                            className="e-input"
                            placeholder="state value"
                            value={row.value}
                            onChange={(e) =>
                              updateStateParserNoteRow(comp, idx, row.id, { value: e.target.value })
                            }
                          />
                          <input
                            type="text"
                            className="e-input"
                            placeholder="object TA field"
                            value={row.field}
                            onChange={(e) =>
                              updateStateParserNoteRow(comp, idx, row.id, { field: e.target.value })
                            }
                          />
                          <button
                            type="button"
                            className="e-button"
                            title="Remove"
                            onClick={() => removeStateParserNoteRow(comp, idx, row.id)}
                            style={{
                              alignSelf: 'center',
                              width: '20px',
                              height: '20px',
                              minWidth: 0,
                              padding: 0,
                              lineHeight: '18px',
                              fontSize: '10px',
                            }}
                          >
                            X
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="e-button"
                        onClick={() => addStateParserNoteRow(comp, idx)}
                      >
                        Add State Value
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {comp.type === 'Inventory' && (
              <>
                <div
                  style={{
                    fontSize: '10px',
                    color: 'var(--ui-label-color)',
                    fontStyle: 'italic',
                    marginBottom: '4px',
                  }}
                >
                  Stores picked-up items by id.
                </div>
                {hasTitle && (
                  <SpatialRelationSelect
                    comp={comp}
                    idx={idx}
                    onRelationChange={handleSpatialRelationChange}
                  />
                )}
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Capacity
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="e-input"
                    value={comp.capacity ?? 0}
                    onChange={(e) => {
                      comp.capacity = Math.max(0, parseInt(e.target.value || '0', 10) || 0);
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Allowed Groups
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={Array.isArray(comp.groups) ? comp.groups.join(', ') : ''}
                    onChange={(e) => {
                      comp.groups = e.target.value
                        .split(',')
                        .map((value) => value.trim())
                        .filter(Boolean);
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label ui-inline-flex-center" style={{ fontSize: '10px' }}>
                    <input
                      type="checkbox"
                      style={{ marginRight: '5px' }}
                      checked={!!comp.protected}
                      onChange={(e) => {
                        comp.protected = e.target.checked;
                        incrementObjectVersion();
                      }}
                    />
                    Protected
                  </label>
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Item IDs
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={Array.isArray(comp.items) ? comp.items.join(', ') : ''}
                    onChange={(e) => {
                      comp.items = e.target.value
                        .split(',')
                        .map((value) => value.trim())
                        .filter(Boolean);
                      incrementObjectVersion();
                    }}
                  />
                </div>
              </>
            )}

            {comp.type === 'Surface' && (
              <>
                <div
                  style={{
                    fontSize: '10px',
                    color: 'var(--ui-label-color)',
                    fontStyle: 'italic',
                    marginBottom: '4px',
                  }}
                >
                  Accepts placed items and keeps their local positions.
                </div>
                {hasTitle && (
                  <SpatialRelationSelect
                    comp={comp}
                    idx={idx}
                    onRelationChange={handleSpatialRelationChange}
                  />
                )}
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Capacity
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="e-input"
                    value={comp.capacity ?? 0}
                    onChange={(e) => {
                      comp.capacity = Math.max(0, parseInt(e.target.value || '0', 10) || 0);
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Allowed Groups
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={Array.isArray(comp.groups) ? comp.groups.join(', ') : ''}
                    onChange={(e) => {
                      comp.groups = e.target.value
                        .split(',')
                        .map((value) => value.trim())
                        .filter(Boolean);
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Items Preview
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={
                      Array.isArray(comp.items)
                        ? comp.items
                            .map((item: any) => item?.id)
                            .filter(Boolean)
                            .join(', ')
                        : ''
                    }
                    onChange={(e) => {
                      comp.items = e.target.value
                        .split(',')
                        .map((value) => value.trim())
                        .filter(Boolean)
                        .map((id) => ({ id, x: 0, y: 0 }));
                      incrementObjectVersion();
                    }}
                  />
                </div>
              </>
            )}

            {comp.type === 'Subscene' && (
              <>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Target ID(s)
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={comp.targetGroupId || ''}
                    onChange={(e) => {
                      comp.targetGroupId = e.target.value;
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Title
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={comp.title || ''}
                    onChange={(e) => {
                      comp.title = e.target.value;
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Item Scale
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    className="e-input"
                    value={
                      typeof comp.itemScale === 'number' && Number.isFinite(comp.itemScale)
                        ? comp.itemScale
                        : 1
                    }
                    onChange={(e) => {
                      const parsed = Number(e.target.value);
                      comp.itemScale = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Description
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={comp.description || ''}
                    onChange={(e) => {
                      comp.description = e.target.value;
                      incrementObjectVersion();
                    }}
                  />
                </div>
              </>
            )}

            {comp.type === 'Subtrigger' && (
              <>
                <div className="e-row">
                  <div
                    style={{
                      fontSize: '10px',
                      color: 'var(--ui-label-color)',
                      fontStyle: 'italic',
                      marginBottom: '4px',
                    }}
                  >
                    Delegates click to another Triggerbox.
                  </div>
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Target Trigger (Name/ID)
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={comp.target || ''}
                    onChange={(e) => {
                      comp.target = e.target.value;
                      incrementObjectVersion();
                    }}
                  />
                </div>
              </>
            )}

            {comp.type === 'Exit' && (
              <>
                <div className="e-row">
                  <div
                    style={{
                      fontSize: '10px',
                      color: 'var(--ui-label-color)',
                      fontStyle: 'italic',
                      marginBottom: '4px',
                    }}
                  >
                    Transitions an Actor to another scene and Entry point.
                  </div>
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Target Scene ID (e.g. room2.json)
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={comp.targetSceneId || ''}
                    onChange={(e) => {
                      comp.targetSceneId = e.target.value;
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Target Entry ID (Trigger Name)
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={comp.targetEntryId || ''}
                    onChange={(e) => {
                      comp.targetEntryId = e.target.value;
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Maximum P difference (default 0.15)
                  </label>
                  <input
                    type="number"
                    className="e-input"
                    min="0"
                    max="1"
                    step="0.01"
                    value={comp.depthTolerance ?? 0.15}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      if (Number.isFinite(value) && value >= 0) comp.depthTolerance = value;
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Trigger Options
                  </label>
                  <div
                    style={{
                      display: 'flex',
                      gap: '8px',
                      fontSize: '10px',
                      color: 'var(--ui-label-color)',
                    }}
                  >
                    <label
                      className="e-label"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontWeight: 'normal',
                        marginBottom: 0,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={comp.collider !== false}
                        onChange={(e) => {
                          comp.collider = e.target.checked;
                          incrementObjectVersion();
                        }}
                      />
                      Collider
                    </label>
                    <label
                      className="e-label"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontWeight: 'normal',
                        marginBottom: 0,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={!!comp.portal}
                        onChange={(e) => {
                          comp.portal = e.target.checked;
                          incrementObjectVersion();
                        }}
                      />
                      Activator
                    </label>
                  </div>
                </div>
                <div className="e-row">
                  <button
                    className="e-button"
                    style={{ marginTop: '4px' }}
                    onClick={() => {
                      let sceneId = comp.targetSceneId?.trim() || '';
                      if (sceneId.toLowerCase().endsWith('.json')) {
                        sceneId = sceneId.slice(0, -5);
                      }

                      const entryId = comp.targetEntryId?.trim();
                      if (!sceneId) {
                        sceneId = game.sceneManager.currentScene?.id || '';
                      }
                      if (!sceneId) {
                        game.onMessage?.(
                          'Error: Target Scene ID is empty and no current scene loaded.'
                        );
                        return;
                      }

                      const targetScene = game.sceneManager.scenes.get(sceneId);
                      const descriptor = game.sceneManager.sceneRegistry.get(sceneId);

                      if (!targetScene && !descriptor) {
                        game.onMessage?.(`Error: Scene "${sceneId}" not found in registry.`);
                        return;
                      }

                      let msg = `Scene "${sceneId}" found.`;

                      const targetTitle = targetScene?.name || descriptor?.title;

                      if (!targetTitle?.trim()) {
                        msg += ' Warning: Target scene has no Title.';
                      } else {
                        msg += ` Title: "${targetTitle}".`;
                      }

                      if (entryId) {
                        if (targetScene) {
                          const targetObj = targetScene.getObjectByName(entryId);
                          const hasEntry =
                            targetObj && targetObj.components?.some((c: any) => c.type === 'Entry');
                          if (!hasEntry) {
                            game.onMessage?.(
                              msg + ` Error: Entry "${entryId}" not found in loaded scene.`
                            );
                            return;
                          }
                          msg += ` Entry "${entryId}" found.`;
                        } else if (descriptor?.sourceData) {
                          const sd = descriptor.sourceData;
                          const allObjects = [...(sd.entities || []), ...(sd.triggerboxes || [])];
                          const hasEntry = allObjects.some(
                            (e: any) =>
                              String(e.name || '').trim() === entryId &&
                              (e.components || []).some((c: any) => c.type === 'Entry')
                          );
                          if (!hasEntry) {
                            game.onMessage?.(
                              msg + ` Error: Entry "${entryId}" not found in scene data.`
                            );
                            return;
                          }
                          msg += ` Entry "${entryId}" found.`;
                        } else {
                          msg += ` (Scene not loaded, entry check skipped).`;
                        }
                      }

                      game.onMessage?.(msg);
                    }}
                  >
                    Check
                  </button>
                </div>
              </>
            )}

            {comp.type === 'Portal' && (
              <>
                <div className="e-row">
                  <div
                    style={{
                      fontSize: '10px',
                      color: 'var(--ui-label-color)',
                      fontStyle: 'italic',
                      marginBottom: '4px',
                    }}
                  >
                    Two-way transition and landing point.
                  </div>
                </div>
                {portalField(comp, 'targetSceneId', 'Target Scene ID', comp.targetSceneId || '')}
                {portalField(
                  comp,
                  'targetPortalId',
                  'Target Portal ID (Object Name)',
                  comp.targetPortalId || ''
                )}
                {portalField(
                  comp,
                  'depthTolerance',
                  'Maximum P difference',
                  comp.depthTolerance ?? 0.15,
                  'number',
                  '0.01'
                )}
                {portalField(
                  comp,
                  'entryOffsetX',
                  'Entry Offset X',
                  comp.entryOffsetX ?? 0,
                  'number',
                  '1'
                )}
                {portalField(
                  comp,
                  'entryOffsetY',
                  'Entry Offset Y',
                  comp.entryOffsetY ?? 0,
                  'number',
                  '1'
                )}
                {portalField(
                  comp,
                  'entryParallax',
                  'Entry Parallax (P)',
                  comp.entryParallax ?? 1,
                  'number',
                  '0.01'
                )}
                {portalField(
                  comp,
                  'entryLayer',
                  'Entry Layer',
                  comp.entryLayer ?? o.layer ?? 0,
                  'number',
                  '1'
                )}
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Entry Direction
                  </label>
                  <Select
                    value={comp.entryDirection || 'down'}
                    onChange={(value) => {
                      comp.entryDirection = value as 'up' | 'down' | 'left' | 'right';
                      incrementObjectVersion();
                    }}
                    options={directionOptions}
                    style={{ width: '100%' }}
                  />
                </div>
                {portalField(comp, 'exitSound', 'Exit Sound', comp.exitSound || '')}
                {portalField(comp, 'entrySound', 'Entry Sound', comp.entrySound || '')}
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Trigger Options
                  </label>
                  <div
                    style={{
                      display: 'flex',
                      gap: '8px',
                      fontSize: '10px',
                      color: 'var(--ui-label-color)',
                    }}
                  >
                    {(['collider', 'portal'] as const).map((field) => (
                      <label
                        key={field}
                        className="e-label"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontWeight: 'normal',
                          marginBottom: 0,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={
                            field === 'collider' ? comp.collider !== false : comp.portal !== false
                          }
                          onChange={(event) => {
                            comp[field] = event.target.checked;
                            incrementObjectVersion();
                          }}
                        />
                        {field === 'collider' ? 'Collider' : 'Activator'}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="e-row">
                  <button
                    className="e-button"
                    style={{ marginTop: '4px' }}
                    onClick={() => checkSetPortal(comp)}
                  >
                    CHECK / SET
                  </button>
                </div>
              </>
            )}

            {comp.type === 'Entry' && (
              <>
                <div className="e-row">
                  <div
                    style={{
                      fontSize: '10px',
                      color: 'var(--ui-label-color)',
                      fontStyle: 'italic',
                      marginBottom: '4px',
                    }}
                  >
                    Defines a landing point for scene transitions.
                  </div>
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Facing Direction
                  </label>
                  <Select
                    value={comp.direction || 'down'}
                    onChange={(value) => {
                      comp.direction = value as 'up' | 'down' | 'left' | 'right';
                      incrementObjectVersion();
                    }}
                    options={directionOptions}
                    style={{ width: '100%' }}
                  />
                </div>
              </>
            )}

            {comp.type === '3d-parallax' && (
              <>
                <div className="e-row">
                  <div
                    style={{
                      fontSize: '10px',
                      color: 'var(--ui-label-color)',
                      fontStyle: 'italic',
                    }}
                  >
                    Interpolates Actor Parallax based on Quad's vertexes P.
                  </div>
                </div>
              </>
            )}

            {comp.type === 'VisualMod' && (
              <>
                <div className="e-row">
                  <label className="e-label">
                    <input
                      type="checkbox"
                      checked={comp.enabled !== false}
                      onChange={(e) => {
                        comp.enabled = e.target.checked;
                        incrementObjectVersion();
                      }}
                    />{' '}
                    Enabled
                  </label>
                  <label className="e-label">
                    <input
                      type="checkbox"
                      checked={!!comp.blockExternal}
                      onChange={(e) => {
                        comp.blockExternal = e.target.checked;
                        incrementObjectVersion();
                      }}
                    />{' '}
                    Block external Visual Mods
                  </label>
                </div>
                {comp.enabled !== false && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
                    {VISUAL_VALUE_KEYS.map((key) => (
                      <label className="e-label" key={key}>
                        {key} {key === 'blur' ? '(px)' : key === 'hueShift' ? '(degrees)' : '(pp)'}
                        <VisualModNumberInput
                          key={`${o.name || selectedObjectType}:${idx}:${key}`}
                          value={Number(comp.modifiers?.[key] ?? 0)}
                          className="e-input"
                          onBegin={() => game.editor?.saveUndoState()}
                          onCommit={(value) => {
                            comp.modifiers = { ...comp.modifiers, [key]: value };
                            incrementObjectVersion();
                          }}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}

            {comp.type === 'Depth scaling controller' && (
              <div className="e-row">
                <div
                  style={{
                    fontSize: '10px',
                    color: 'var(--ui-label-color)',
                    fontStyle: 'italic',
                    marginBottom: '5px',
                  }}
                >
                  Controls depth scaling inside this Quad from its top edge to its bottom edge.
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
                  <label className="e-label">
                    Min
                    <input
                      type="number"
                      step="0.01"
                      className="e-input"
                      value={comp.min ?? 0.5}
                      onChange={(event) => {
                        comp.min = Number(event.target.value) || 0;
                        incrementObjectVersion();
                      }}
                    />
                  </label>
                  <label className="e-label">
                    Max
                    <input
                      type="number"
                      step="0.01"
                      className="e-input"
                      value={comp.max ?? 1}
                      onChange={(event) => {
                        comp.max = Number(event.target.value) || 0;
                        incrementObjectVersion();
                      }}
                    />
                  </label>
                </div>
              </div>
            )}

            {comp.type === 'WalkBox' && (
              <>
                <div className="e-row">
                  <div
                    style={{
                      fontSize: '10px',
                      color: 'var(--ui-label-color)',
                      fontStyle: 'italic',
                      marginBottom: '5px',
                    }}
                  >
                    Treats this Quad as a Walkbox collider.
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <label className="e-label" style={{ marginRight: '5px' }}>
                      Mode:
                    </label>
                    <Select
                      value={comp.mode || 'Invert'}
                      onChange={(value) => {
                        comp.mode = value;
                        incrementObjectVersion();
                      }}
                      options={[
                        { value: 'Invert', label: 'Invert (Walk Inside)' },
                        { value: 'Add', label: 'Add (Walk Inside)' },
                        { value: 'Subtract', label: 'Subtract (Hole)' },
                      ]}
                      style={{ width: '100%' }}
                    />
                  </div>
                  {(obj as any)?.type === 'Quad' && (
                    <div className="e-row" style={{ marginTop: '8px' }}>
                      <label
                        className="e-label"
                        style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}
                      >
                        <input
                          type="checkbox"
                          checked={!!(comp as any).perspectiveWalk3D}
                          onChange={(e) => {
                            (comp as any).perspectiveWalk3D = e.target.checked;
                            incrementObjectVersion();
                          }}
                          style={{ marginRight: '6px' }}
                        />
                        3d-perspective walk
                      </label>
                    </div>
                  )}
                </div>
              </>
            )}

            {comp.type === 'Switch' && (
              <>
                <div className="e-row" style={{ display: 'flex', gap: '2px' }}>
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '9px' }}>
                      Target(s) 1
                    </label>
                    <input
                      type="text"
                      className="e-input"
                      style={{ width: '100%' }}
                      value={comp.groupId1 || ''}
                      onChange={(e) => {
                        comp.groupId1 = e.target.value;
                        incrementObjectVersion();
                      }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '9px' }}>
                      Target(s) 2
                    </label>
                    <input
                      type="text"
                      className="e-input"
                      style={{ width: '100%' }}
                      value={comp.groupId2 || ''}
                      onChange={(e) => {
                        comp.groupId2 = e.target.value;
                        incrementObjectVersion();
                      }}
                    />
                  </div>
                </div>

                <div
                  className="e-row"
                  style={{ display: 'flex', gap: '5px', alignItems: 'center' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <label className="e-label" style={{ fontSize: '10px', marginRight: '5px' }}>
                      State:
                    </label>
                    <Select
                      value={String(comp.state)}
                      onChange={(value) => {
                        comp.state = parseInt(value);
                        incrementObjectVersion();
                      }}
                      options={[
                        { value: '1', label: '1' },
                        { value: '2', label: '2' },
                      ]}
                      style={{ width: '40px' }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '9px' }}>
                      Key Item ID
                    </label>
                    <input
                      type="text"
                      className="e-input"
                      style={{ width: '100%' }}
                      value={comp.keyId || ''}
                      onChange={(e) => {
                        comp.keyId = e.target.value;
                        incrementObjectVersion();
                      }}
                    />
                  </div>
                </div>

                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Blocked Relation
                  </label>
                  <Select
                    value={comp.blockedRelation || 'in'}
                    onChange={(value) => {
                      comp.blockedRelation = value;
                      incrementObjectVersion();
                    }}
                    options={blockedRelationOptions}
                    style={{ width: '100%' }}
                  />
                </div>

                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    <input
                      type="checkbox"
                      checked={!!comp.transparent}
                      onChange={(e) => {
                        comp.transparent = e.target.checked;
                        incrementObjectVersion();
                      }}
                    />{' '}
                    Transparent
                  </label>
                </div>

                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    <input
                      type="checkbox"
                      checked={!!comp.clearlyOpenable}
                      onChange={(e) => {
                        comp.clearlyOpenable = e.target.checked;
                        incrementObjectVersion();
                      }}
                    />{' '}
                    Clearly Openable
                  </label>
                </div>

                <div
                  className="e-row"
                  style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}
                >
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '9px' }}>
                      Sound 1
                    </label>
                    <div style={{ display: 'flex' }}>
                      <input
                        type="text"
                        className="e-input"
                        style={{ width: '100%' }}
                        value={comp.sound1 || ''}
                        onChange={(e) => {
                          comp.sound1 = e.target.value;
                          incrementObjectVersion();
                        }}
                      />
                      <button
                        className="e-btn"
                        style={{ fontSize: '10px', padding: '0 4px', marginLeft: '2px' }}
                        onClick={() => {
                          if (game) {
                            game.openFileBrowser(
                              'load',
                              'public/sounds',
                              (file) => {
                                comp.sound1 = normalizeSoundPath(file);
                                incrementObjectVersion();
                              },
                              '.mp3,.wav'
                            );
                          }
                        }}
                      >
                        ...
                      </button>
                    </div>
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '9px' }}>
                      Sound 2
                    </label>
                    <div style={{ display: 'flex' }}>
                      <input
                        type="text"
                        className="e-input"
                        style={{ width: '100%' }}
                        value={comp.sound2 || ''}
                        onChange={(e) => {
                          comp.sound2 = e.target.value;
                          incrementObjectVersion();
                        }}
                      />
                      <button
                        className="e-btn"
                        style={{ fontSize: '10px', padding: '0 4px', marginLeft: '2px' }}
                        onClick={() => {
                          if (game) {
                            game.openFileBrowser(
                              'load',
                              'public/sounds',
                              (file) => {
                                comp.sound2 = normalizeSoundPath(file);
                                incrementObjectVersion();
                              },
                              '.mp3,.wav'
                            );
                          }
                        }}
                      >
                        ...
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {comp.type === 'Blocker' && (
              <>
                <div
                  style={{
                    fontSize: '10px',
                    color: 'var(--ui-label-color)',
                    fontStyle: 'italic',
                    marginBottom: '4px',
                  }}
                >
                  Semantically blocks objects on a chosen spatial relation.
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Blocked Relation
                  </label>
                  <Select
                    value={comp.blockedRelation || 'in'}
                    onChange={(value) => {
                      comp.blockedRelation = value;
                      incrementObjectVersion();
                    }}
                    options={blockedRelationOptions}
                    style={{ width: '100%' }}
                  />
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    <input
                      type="checkbox"
                      checked={!!comp.transparent}
                      onChange={(e) => {
                        comp.transparent = e.target.checked;
                        incrementObjectVersion();
                      }}
                    />{' '}
                    Transparent
                  </label>
                </div>
              </>
            )}

            {comp.type === 'Shadow' && (
              <>
                <div className="e-row">
                  <div
                    style={{
                      fontSize: '10px',
                      color: 'var(--ui-label-color)',
                      fontStyle: 'italic',
                      marginBottom: '4px',
                    }}
                  >
                    Controls a shadow quad based on trigger zones.
                  </div>
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Shadow Quad ID
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={comp.shadowQuadId || ''}
                    onChange={(e) => {
                      comp.shadowQuadId = e.target.value;
                      incrementObjectVersion();
                    }}
                  />
                </div>
                <div className="e-row" style={{ display: 'flex', gap: '5px' }}>
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '10px' }}>
                      Offset X
                    </label>
                    <input
                      type="number"
                      className="e-input"
                      value={comp.offsetX || 0}
                      onChange={(e) => {
                        comp.offsetX = parseFloat(e.target.value);
                        incrementObjectVersion();
                      }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="e-label" style={{ fontSize: '10px' }}>
                      Offset Y
                    </label>
                    <input
                      type="number"
                      className="e-input"
                      value={comp.offsetY || 0}
                      onChange={(e) => {
                        comp.offsetY = parseFloat(e.target.value);
                        incrementObjectVersion();
                      }}
                    />
                  </div>
                </div>
                <div className="e-row">
                  <label className="e-label" style={{ fontSize: '10px' }}>
                    Trigger ID(s) (Zone)
                  </label>
                  <input
                    type="text"
                    className="e-input"
                    value={comp.triggerId || ''}
                    onChange={(e) => {
                      comp.triggerId = e.target.value;
                      incrementObjectVersion();
                    }}
                  />
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
};
