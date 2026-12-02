import { ScriptRegistry } from '../../core/ScriptRegistry';

const placements = [
  ['Desk', 'under'],
  ['Sofa', 'under'],
  ['sofa_pillow1', 'under'],
  ['sofa_pillow2', 'under'],
  ['TV_cabinet', 'behind'],
  ['shoe_cabinet', 'under'],
  ['shoe_cabinet', 'in'],
  ['clothing', 'in'],
] as const;

ScriptRegistry.register('test_room_place_keys', ({ scene }) => {
  if (!scene) throw new Error('test_room is unavailable');
  const keys = scene.findEntity('keys_Miles_car');
  if (!keys) throw new Error('keys_Miles_car is missing');

  const [parentNodeId, relation] = placements[Math.floor(Math.random() * placements.length)];
  const anchor = scene.getObjectByName(parentNodeId);
  if (!anchor) throw new Error(`Placement anchor '${parentNodeId}' is missing`);
  keys.spatial = { parentNodeId, relation };
  // shortcut: temporary placement diagnostics, remove after placement is verified.
  console.info(`[test_room] keys_Miles_car placed ${relation} ${parentNodeId}`);
});
