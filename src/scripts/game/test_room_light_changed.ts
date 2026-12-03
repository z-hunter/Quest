import { ScriptRegistry } from '../../core/ScriptRegistry';

ScriptRegistry.register('test_room_light_changed', ({ api, args, scene }) => {
  if (!scene || typeof args?.value !== 'boolean') return;
  api.setVisualMod(scene, { enabled: !args.value });
});
