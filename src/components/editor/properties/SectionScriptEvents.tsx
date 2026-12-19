import React from 'react';
import { usePropertiesContext } from './PropertiesContext';
import { Select } from '../../common/Select';
import { ComponentSystem } from '../../../systems/ComponentSystem';

import {
  buildScriptEventAddOptions,
  formatInteractionLabel,
  getInteractionKeyForAddValue,
  getStateEventSelectOptions,
  parseStateEventKey,
  renameInteractionKey,
} from './SectionScriptEventsUtils';

export const SectionScriptEvents: React.FC<{ stateOnly?: boolean }> = ({ stateOnly = false }) => {
  const { game, obj, selectedObjectType, setSectionRef, incrementObjectVersion } =
    usePropertiesContext();
  const o = obj as any;
  const stateIds = ComponentSystem.getStateComponents(o).map((state) => state.id);
  const canAddActorMove = ['Actor', 'Entity', 'Static', 'Quad'].includes(
    String(selectedObjectType)
  );
  const addOptions = buildScriptEventAddOptions(stateIds, stateOnly).filter(
    (option) => option.value !== 'onactormove' || canAddActorMove
  );
  const interactionKeys = Object.keys(o.interactions || {}).filter((key) =>
    stateOnly ? parseStateEventKey(key).isState : true
  );
  const hasInteractions = interactionKeys.length > 0;
  const sectionRef = React.useRef<HTMLDivElement | null>(null);

  const selectedObject =
    selectedObjectType === 'SCENE' ? null : (game.editor.selectedObject as any);

  const ensureInteractions = () => {
    if (!o.interactions) o.interactions = {};
    if (selectedObject && !selectedObject.interactions) {
      selectedObject.interactions = {};
    }
  };

  const setInteractionScript = (key: string, scriptId: string) => {
    ensureInteractions();
    o.interactions[key] = scriptId;
    if (selectedObject) {
      selectedObject.interactions[key] = scriptId;
    }
    incrementObjectVersion();
  };

  const setInteractionParams = (key: string, params: string) => {
    if (!o.interactionParams) o.interactionParams = {};
    o.interactionParams[key] = params;
    if (selectedObject) {
      if (!selectedObject.interactionParams) selectedObject.interactionParams = {};
      selectedObject.interactionParams[key] = params;
    }
    incrementObjectVersion();
  };

  const deleteInteraction = (key: string) => {
    if (o.interactions) delete o.interactions[key];
    if (selectedObject?.interactions) {
      delete selectedObject.interactions[key];
    }
    if (o.interactionParams) delete o.interactionParams[key];
    if (selectedObject?.interactionParams) delete selectedObject.interactionParams[key];
    incrementObjectVersion();
  };

  const renameInteraction = (oldKey: string, newKey: string) => {
    ensureInteractions();
    const renamed = renameInteractionKey(o.interactions, oldKey, newKey);
    if (!renamed) return;
    if (selectedObject?.interactions) {
      renameInteractionKey(selectedObject.interactions, oldKey, newKey);
    }
    if (o.interactionParams?.[oldKey] !== undefined) {
      o.interactionParams[newKey] = o.interactionParams[oldKey];
      delete o.interactionParams[oldKey];
    }
    if (selectedObject?.interactionParams?.[oldKey] !== undefined) {
      selectedObject.interactionParams[newKey] = selectedObject.interactionParams[oldKey];
      delete selectedObject.interactionParams[oldKey];
    }
    incrementObjectVersion();
  };

  React.useEffect(() => {
    if (hasInteractions) {
      sectionRef.current?.classList.remove('collapsed');
    }
  }, [hasInteractions]);

  return (
    <div
      ref={(node) => {
        sectionRef.current = node;
        setSectionRef(5)(node);
      }}
      className={`properties-section-block ${hasInteractions ? '' : 'properties-section-empty'}`}
      data-section={5}
    >
      <div className="properties-section-header properties-section-purple">
        <div className="properties-section-title">
          <span className="properties-section-number properties-section-purple">5</span>
          <span className="properties-section-label">SCRIPT EVENTS</span>
        </div>
        <div className="properties-section-actions">
          <Select
            value=""
            className="compact-action-select header-dropdown"
            placeholder="+ ADD"
            onChange={(value) => {
              const key = getInteractionKeyForAddValue(value, stateIds);
              if (!key) return;
              ensureInteractions();
              if (!o.interactions[key]) {
                setInteractionScript(key, '');
              }
            }}
            options={addOptions}
            style={{ width: '8em' }}
          />
        </div>
      </div>

      {interactionKeys.map((verb) => {
        const stateEvent = parseStateEventKey(verb);
        const stateSelectOptions = getStateEventSelectOptions(stateIds, stateEvent.stateId);

        return (
          <div key={verb} style={{ display: 'flex', alignItems: 'center', marginTop: '2px' }}>
            <div
              className="ui-text-light"
              style={{ width: stateEvent.isState ? '44px' : '50px', fontSize: '0.85em' }}
            >
              {formatInteractionLabel(verb)}
            </div>
            {stateEvent.isState && !stateEvent.isValueSpecific && (
              <Select
                value={stateEvent.stateId}
                className="compact-action-select"
                onChange={(stateId) => renameInteraction(verb, `state:${stateId}`)}
                options={stateSelectOptions}
                style={{ width: '6.25em', marginRight: '4px', flexShrink: 0 }}
              />
            )}
            <input
              type="text"
              className="e-input"
              style={{ flex: '1 1 120px', minWidth: '90px', fontSize: '0.85em' }}
              placeholder="Script ID"
              value={o.interactions[verb]}
              onChange={(e) => {
                setInteractionScript(verb, e.target.value);
              }}
            />
            <input
              type="text"
              className="e-input"
              style={{ flex: '1 1 120px', minWidth: '90px', fontSize: '0.85em', marginLeft: '3px' }}
              placeholder="Params (comma-separated)"
              value={o.interactionParams?.[verb] || ''}
              onChange={(e) => setInteractionParams(verb, e.target.value)}
            />
            <button
              className="e-btn e-btn-red e-action-delete-btn"
              style={{ marginLeft: '2px' }}
              aria-label={`Delete interaction ${verb}`}
              onClick={() => {
                deleteInteraction(verb);
              }}
            >
              x
            </button>
          </div>
        );
      })}
    </div>
  );
};
