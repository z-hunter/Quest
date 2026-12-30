import type { AnyComponent } from '../systems/ComponentSystem';
import { normalizeGroupIdList } from '../utils/GroupIds';
import { normalizeMirrorWetSurface } from '../systems/MirrorWetSurface';

export class SceneObject {
  name: string;
  type: string;

  protected _parallax: number = 1.0;
  get parallax(): number {
    return this._parallax;
  }
  set parallax(val: number) {
    this._parallax = val;
  }

  // @ts-ignore
  scene: any; // Reference to the Scene instance

  // Editor-only lock for transform/selection UX.
  locked: boolean = false;
  // Runtime-only transient interaction suppression. Never serialized.
  interactionLocked: boolean = false;
  // Runtime visual override for fades; authored opacity remains serializable.
  runtimeOpacity: number | null = null;
  disabled: boolean = false;
  // Comma-separated list of group IDs (each starting with #).
  groupID: string | null = null;

  // User-facing name for parser (e.g. "Pillar" instead of "Pillar_01")
  customName: string = '';
  textRedirects: Record<string, string> = {};

  // Script bindings for verbs: { "LOOK": "script.id", "USE": "script.id" }
  interactions: Record<string, string> = {};
  interactionParams: Record<string, string> = {};

  // Components (e.g. { type: 'Item' }, { type: 'Switch', ... })
  components: AnyComponent[] = [];

  // Stable folder ID this object belongs to (null = top-level).
  folder: string | null = null;

  // Properties inherited from parent folder (not manually overridden).
  inheritedProps: Set<string> = new Set();

  layer: number = 0;
  visible: boolean = true; // Controls rendering only (optimization/culling)
  hidden: false | 'lookable' | 'examinable' = false;
  spatial: {
    parentNodeId?: string | null;
    relation?: 'in' | 'on' | 'under' | 'behind' | null;
    surfaceSide?: 'front' | 'back';
  } = {};

  /**
   * List of properties to be serialized to/from JSON.
   * Subclasses should extend this list.
   */
  static SERIALIZABLE_PROPS: string[] = [
    'name',
    'type',
    'locked',
    'disabled',
    'groupID',
    'customName',
    'textRedirects',
    'interactions',
    'interactionParams',
    'components',
    'folder',
    'inheritedProps',
    'layer',
    'visible',
    'hidden',
    'spatial',
    'parallax',
  ];

  constructor(name: string, type: string) {
    this.name = name.trim();
    this.type = type;
    this.locked = false;
    this.interactionLocked = false;
    this.runtimeOpacity = null;
    this.disabled = false;
    this.layer = 0;
    this.visible = true;
    this.folder = null;
    this.inheritedProps = new Set();
    this.hidden = false;
    this.spatial = {};
    this.customName = '';
    this.textRedirects = {};
    this.interactions = {};
    this.interactionParams = {};
    this.components = [];
  }

  toJSON(): any {
    const json: any = {};
    const props =
      (this.constructor as typeof SceneObject).SERIALIZABLE_PROPS || SceneObject.SERIALIZABLE_PROPS;

    props.forEach((prop) => {
      const value = (this as any)[prop];
      if (value !== undefined) {
        if (prop === 'disabled' && (this as any).__box3dInheritedDisabled) {
          json[prop] = !!(this as any).__box3dInheritedDisabled.authoredDisabled;
          return;
        }
        // Skip null folder — no need to serialize default
        if (prop === 'folder' && value === null) return;
        // Serialize inheritedProps Set as array, skip if empty
        if (prop === 'inheritedProps') {
          if (value instanceof Set && value.size > 0) {
            json[prop] = Array.from(value);
          }
          return;
        }
        if (prop === 'groupID' && typeof value === 'string') {
          json[prop] = normalizeGroupIdList(value);
          return;
        }
        if (prop === 'components' && Array.isArray(value)) {
          const components = JSON.parse(JSON.stringify(value));
          for (const component of components) {
            if (component?.type !== 'Surface' || !Array.isArray(component.items)) continue;
            component.items = component.items.map((item: any) => ({ id: item?.id }));
          }
          json[prop] = components;
          return;
        }
        if (
          prop === 'spatial' &&
          value &&
          typeof value === 'object' &&
          !Array.isArray(value) &&
          !value.parentNodeId &&
          !value.relation
        ) {
          return;
        }
        // Deep clone objects and arrays to prevent reference sharing
        if (typeof value === 'object' && value !== null) {
          json[prop] = JSON.parse(JSON.stringify(value));
        } else {
          json[prop] = value;
        }
      }
    });

    return json;
  }

  load(data: any): void {
    this.interactionLocked = false;
    this.runtimeOpacity = null;

    const props =
      (this.constructor as typeof SceneObject).SERIALIZABLE_PROPS || SceneObject.SERIALIZABLE_PROPS;

    props.forEach((prop) => {
      if (data[prop] !== undefined) {
        const value = data[prop];
        if (prop === 'inheritedProps') {
          if (Array.isArray(value)) {
            this.inheritedProps = new Set(value);
          }
          return;
        }
        if (prop === 'groupID' && typeof value === 'string') {
          (this as any)[prop] = normalizeGroupIdList(value);
          return;
        }
        // Deep clone objects and arrays
        if (typeof value === 'object' && value !== null) {
          (this as any)[prop] = JSON.parse(JSON.stringify(value));
        } else {
          (this as any)[prop] = value;
        }
      }
    });
    for (const component of this.components) {
      if (component?.type === 'Mirror' && component.wetSurface !== undefined) {
        component.wetSurface = normalizeMirrorWetSurface(component.wetSurface);
      }
    }
  }

  setTextRedirect(field: string, targetField: string): void {
    const source = String(field || '').trim();
    const target = String(targetField || '').trim();
    if (!source || !target) return;
    this.textRedirects[source] = target;
    this.notifyTextRedirectChanged();
  }

  clearTextRedirect(field: string): void {
    const source = String(field || '').trim();
    if (!source) return;
    if (this.textRedirects[source] === undefined) return;
    delete this.textRedirects[source];
    this.notifyTextRedirectChanged();
  }

  private notifyTextRedirectChanged(): void {
    const game = (this as any).game;
    if (game?.editor?.selectionManager) {
      game.editor.selectionManager.notifyObjectChanged(this);
    }
  }

  /**
   * Checks if a World Coordinate point hits this object.
   * Base implementation returns false. Subclasses should override.
   */
  hitTest(_x: number, _y: number): boolean {
    return false;
  }

  /**
   * Checks whether a point is inside the object's zone for non-interaction systems.
   * By default this uses hitTest, but subclasses may ignore interaction-only state
   * such as editor lock or transient interaction suppression while still
   * respecting real visibility/disabled state.
   */
  containsPoint(x: number, y: number): boolean {
    return this.hitTest(x, y);
  }
}
