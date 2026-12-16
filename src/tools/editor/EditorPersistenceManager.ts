import { SceneEditor } from '../SceneEditor';
import { Entity } from '../../entities/Entity';
import { SceneObject } from '../../entities/SceneObject';
import { SceneSpatialValidator } from '../../scene/SceneSpatialValidator';
import { useEditorStore } from '../../store/editorStore';
import { readProjectFileExisting, saveProjectFile } from '../../platform/fileApi';

export class EditorPersistenceManager {
  private editor: SceneEditor;
  private trackedSceneRef: object | null = null;
  private pendingSceneSave: Promise<boolean> | null = null;
  private pendingPortalLinks = new Map<
    string,
    { sourceSceneId: string; sourceId: string; targetSceneId: string; targetId: string }
  >();

  stagePortalLink(
    sourceSceneId: string,
    sourceId: string,
    targetSceneId: string,
    targetId: string
  ): void {
    if (sourceSceneId === targetSceneId) return;
    this.pendingPortalLinks.set(`${sourceSceneId}/${sourceId}`, {
      sourceSceneId,
      sourceId,
      targetSceneId,
      targetId,
    });
  }

  private async savePortalLinks(sourceScene: any): Promise<void> {
    for (const [key, link] of this.pendingPortalLinks) {
      if (link.sourceSceneId !== sourceScene.id) continue;
      const source = sourceScene.getObjectByName(link.sourceId);
      const portal = source?.components?.find((item: any) => item.type === 'Portal');
      if (
        !portal ||
        portal.targetSceneId !== link.targetSceneId ||
        portal.targetPortalId !== link.targetId
      ) {
        this.pendingPortalLinks.delete(key);
        continue;
      }
      const manager = this.editor.game.sceneManager;
      const descriptor = manager.sceneRegistry.get(link.targetSceneId);
      if (!descriptor?.path)
        throw new Error(`Portal target scene ${link.targetSceneId} has no file path.`);
      const path = `public/scenes/${descriptor.path.replace(/\\/g, '/')}`;
      const data = JSON.parse(await readProjectFileExisting(path));
      const object = [
        ...(data.entities || []),
        ...(data.triggerboxes || []),
        ...(data.walkbox || []),
      ].find((item: any) => item.name === link.targetId);
      const target = object?.components?.find((item: any) => item.type === 'Portal');
      if (!target)
        throw new Error(`Portal target ${link.targetId} is missing in ${link.targetSceneId}.`);
      const previousScene = target.targetSceneId?.trim() || link.targetSceneId;
      if (
        target.targetPortalId?.trim() &&
        (target.targetPortalId.trim() !== link.sourceId || previousScene !== link.sourceSceneId)
      ) {
        throw new Error(`Portal target ${link.targetId} is linked to another Portal on disk.`);
      }
      target.targetSceneId = link.sourceSceneId;
      target.targetPortalId = link.sourceId;
      const liveTarget =
        manager.scenes.get(link.targetSceneId)?.getObjectByName(link.targetId) ||
        [
          ...(descriptor.sourceData?.entities || []),
          ...(descriptor.sourceData?.triggerboxes || []),
          ...(descriptor.sourceData?.walkbox || []),
        ].find((item: any) => item.name === link.targetId);
      for (const state of object.components.filter((item: any) => item.type === 'State')) {
        const live = liveTarget?.components?.find(
          (item: any) =>
            item.type === 'State' && item.id === state.id && item.valueType === state.valueType
        );
        if (live) {
          state.initialValue = live.initialValue;
          state.value = live.value;
        }
      }
      await saveProjectFile(path, JSON.stringify(data, null, 2));
      manager.updateAuthoredSceneData?.(link.targetSceneId, data);
      this.pendingPortalLinks.delete(key);
    }
  }

  constructor(editor: SceneEditor) {
    this.editor = editor;
  }

  ensureCurrentSceneBaseline(): void {
    const scene = this.editor.game.sceneManager.currentScene;
    if (!scene) return;
    if (this.trackedSceneRef === scene) return;
    this.trackedSceneRef = scene;
    this.editor.undoManager.resetForCleanScene();
  }

  markSceneSaved(): void {
    this.editor.undoManager.markSaved();
  }

  private reportSceneSpatialValidation(phase: 'load' | 'save') {
    const scene = this.editor.game.sceneManager.currentScene;
    if (!scene) return null;

    const result = SceneSpatialValidator.validate(scene, this.editor.game as any);
    if (result.issues.length === 0) {
      console.info(`[SceneSpatialValidator] ${phase}: '${scene.name}' has no issues.`);
      return result;
    }

    const summary = `Spatial validation ${phase}: ${result.errors.length} error(s), ${result.warnings.length} warning(s)`;
    this.editor.game.showNotification(summary);
    const logMethod = result.errors.length > 0 ? console.warn : console.info;
    logMethod(`[SceneSpatialValidator] ${summary} in '${scene.name}'.`, result.issues);
    return result;
  }

  isCurrentSceneDirty(): boolean {
    return this.editor.undoManager.isDirty();
  }

  private async confirmProceedWithUnsavedChanges(): Promise<'save' | 'discard' | 'cancel'> {
    const game = this.editor.game;
    const choice = await game.requestChoiceDialog(
      'Unsaved Changes',
      'The current scene has unsaved changes. What would you like to do?',
      [
        { id: 'save', label: 'Save and Continue', variant: 'primary' },
        { id: 'discard', label: 'Continue Without Saving', variant: 'danger' },
        { id: 'cancel', label: 'Cancel', variant: 'neutral' },
      ]
    );

    if (choice === 'save' || choice === 'discard') return choice;
    return 'cancel';
  }

  async runWithUnsavedChangesGuard(action: () => Promise<void> | void): Promise<void> {
    if (this.pendingSceneSave) {
      const saveResult = await this.pendingSceneSave;
      if (!saveResult && this.isCurrentSceneDirty()) {
        return;
      }
    }

    if (!this.isCurrentSceneDirty()) {
      await action();
      return;
    }

    const choice = await this.confirmProceedWithUnsavedChanges();
    if (choice === 'cancel') return;

    if (choice === 'save') {
      const saved = await this.saveScene(false);
      if (!saved) return;
    }

    await action();
  }

  // --- Scene Saving ---

  async saveScene(saveAs: boolean = false): Promise<boolean> {
    if (this.pendingSceneSave) {
      return this.pendingSceneSave;
    }

    const savePromise = this.saveSceneInternal(saveAs);
    this.pendingSceneSave = savePromise;
    try {
      return await savePromise;
    } finally {
      if (this.pendingSceneSave === savePromise) {
        this.pendingSceneSave = null;
      }
    }
  }

  private async saveSceneInternal(saveAs: boolean = false): Promise<boolean> {
    const scene = this.editor.game.sceneManager.currentScene;
    if (!scene) return false;
    const previousSceneId = scene.id || '';

    const id = scene.id || '';
    // Allow backslashes for subfolders
    const isValidId = id && id !== 'new_scene';

    if (!saveAs && isValidId) {
      // Smart Save
      // Ensure filename property matches ID (normalized for file system)
      scene.filename = id.replace(/\\/g, '/');
      return this.performSaveScene(scene.filename, previousSceneId);
    }

    // Fallback / Save As
    return new Promise((resolve) => {
      this.editor.game.openFileBrowser(
        'save',
        'public/scenes',
        async (filename: string) => {
          // Update Filename from browser selection
          const name = filename.replace('.json', '');

          // Normalize slashes for ID: use backslash for subfolders
          const idFromName = name.replace(/\//g, '\\');

          scene.filename = name;
          scene.id = idFromName;
          this.editor.game.sceneManager.syncSceneRegistration(scene, previousSceneId);

          this.editor.syncUI(); // Refresh UI to show new Filename
          const result = await this.performSaveScene(scene.filename, previousSceneId);
          resolve(result);
        },
        undefined,
        undefined,
        () => resolve(false)
      );
    });
  }

  async performSaveScene(filenameId: string, previousSceneId?: string): Promise<boolean> {
    const scene = this.editor.game.sceneManager.currentScene;
    if (!scene) return false;
    const validation = this.reportSceneSpatialValidation('save');
    if (validation && validation.errors.length > 0) {
      const errorLines = validation.errors
        .map((e) => `- ${e.objectId || 'Unknown Object'}: ${e.message}`)
        .join('\n');
      const message = `Scene has ${validation.errors.length} spatial validation error(s) and will be saved anyway:\n\n${errorLines}`;

      await this.editor.game.requestChoiceDialog('Validation Errors', message, [
        { id: 'ok', label: 'OK', variant: 'primary' },
      ]);
    }

    // Ensure filenameId uses forward slashes for URL/Path
    const normalizedPath = filenameId.replace(/\\/g, '/');

    const data = scene.toJSON();
    const json = JSON.stringify(data, null, 2);
    const filePath = `public/scenes/${normalizedPath}.json`;

    try {
      await this.savePortalLinks(scene);
      await saveProjectFile(filePath, json);
      this.editor.game.sceneManager.syncSceneRegistration(scene, previousSceneId, data);
      await this.editor.game.textAssets.carrySceneAssetIfNeeded(previousSceneId, scene);
      this.markSceneSaved();
      // Use Toast Message
      this.editor.game.showNotification(`Scene saved as ${normalizedPath}.json`);
      return true;
    } catch (e) {
      console.error('Failed to save scene:', e);
      this.editor.game.showNotification(`Error saving scene: ${e}`);
      return false;
    }
  }

  // --- Scene Loading ---

  promptLoadScene(): void {
    void this.runWithUnsavedChangesGuard(async () => {
      this.editor.game.openFileBrowser('load', 'public/scenes', async (filename: string) => {
        await this.editor.game.sceneManager.loadScene(filename);
        this.editor.syncUI();
        this.editor.refreshHierarchy();
        this.editor.selectObject(null);
        const scene = this.editor.game.sceneManager.currentScene;
        if (scene) {
          this.trackedSceneRef = scene;
          this.editor.undoManager.resetForCleanScene();
          this.reportSceneSpatialValidation('load');
        }
      });
    });
  }

  // --- Prefab Saving ---

  async saveObject(): Promise<void> {
    const payload = this.editor.selectionManager.buildSelectionPayload('prefab-save');
    if (!payload) {
      this.editor.game.showNotification('Select an Object to Save');
      return;
    }
    this.editor.game.openFileBrowser('save', 'public/prefabs', (filename: string) => {
      this.performSaveObject(
        filename,
        [],
        payload.items.length === 1 ? payload.items[0] : { ...payload, kind: 'group_prefab' }
      );
    });
  }

  async performSaveObject(
    filename: string,
    selection: SceneObject[],
    preparedData?: any
  ): Promise<void> {
    if (!selection.length && !preparedData) return;

    const serialized = selection.map((obj) => obj.toJSON());
    const data =
      preparedData ||
      (serialized.length === 1
        ? serialized[0]
        : {
            kind: 'group_prefab',
            version: 1,
            items: serialized,
            order: serialized.map((item) => `${item.type || 'Entity'}:${item.name || 'Object'}`),
            anchorKey: `${serialized[0]?.type || 'Entity'}:${serialized[0]?.name || 'Object'}`,
            meta: { source: 'prefab-save', timestamp: Date.now() },
          });

    const json = JSON.stringify(data, null, 2);
    const filePath = `public/prefabs/${filename}`;

    try {
      await saveProjectFile(filePath, json);
      this.editor.game.showNotification(`Prefab Saved: ${filename}`);
    } catch (e) {
      console.error('Failed to save prefab:', e);
      this.editor.game.showNotification(`Error: ${e}`);
    }
  }

  // --- Prefab Loading ---

  async loadObject(mode: 'default' | 'cursor' = 'default'): Promise<void> {
    if (!this.editor.game.sceneManager.currentScene) return;
    const insertionWorldPos = mode === 'cursor' ? this.editor.getMouseWorldPosIfOverCanvas() : null;
    this.editor.game.openFileBrowser('load', 'public/prefabs', (filename: string) => {
      this.performLoadObject(filename, mode, insertionWorldPos);
    });
  }

  async performLoadObject(
    filename: string,
    mode: 'default' | 'cursor' = 'default',
    insertionWorldPos: { x: number; y: number } | null = null
  ): Promise<void> {
    try {
      const response = await fetch(`/prefabs/${filename}?t=${Date.now()}`);
      if (!response.ok) throw new Error('File not found');
      const data = await response.json();

      // Backward compatibility for single-object prefabs:
      // keep previous naming behavior based on file path.
      const isGroupPrefab =
        data &&
        typeof data === 'object' &&
        data.kind === 'group_prefab' &&
        Array.isArray(data.items);

      let payload: any = data;
      if (!isGroupPrefab) {
        if (!payload.type) payload.type = 'Static';
        const baseId = filename.replace('.json', '').replace(/\//g, '\\');
        payload = { ...payload, name: baseId };
      }

      const resolvedInsertionPoint = mode === 'cursor' ? insertionWorldPos : null;

      const created = this.editor.selectionManager.instantiateFromSerializedData(payload, {
        saveUndo: true,
        // For Ctrl+O we must use cursor position captured at hotkey time only.
        // If it was outside canvas, selection manager will fall back to center view.
        preferCursor: false,
        insertionWorldPos: resolvedInsertionPoint,
        preserveOriginalPosition: mode === 'default',
      });
      if (mode === 'cursor' && !resolvedInsertionPoint) {
        this.editor.game.showNotification('Prefab loaded: cursor not on canvas, used center view');
      }
      if (!created.length) {
        this.editor.game.showNotification('Failed to instantiate prefab');
      }
    } catch (e) {
      console.error(e);
      this.editor.game.showNotification('Failed to load prefab');
    }
  }

  promptSetSprite(): void {
    if (!this.editor.selectedObject || !(this.editor.selectedObject instanceof Entity)) return;

    this.editor.game.openFileBrowser('load', 'public/sprites', (filename: string) => {
      // Logic to set sprite
      const ent = this.editor.selectedObject as Entity;
      // Assume browser returns "chars/hero.json" or "folder/hero.json"

      const spriteName = filename.replace('.json', '');
      ent.setSprite(spriteName);
      useEditorStore.getState().incrementObjectVersion();
    });
  }
}
