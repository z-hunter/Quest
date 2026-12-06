import { ScriptRegistry } from '../../core/ScriptRegistry';
import { QuadObject } from '../../entities/QuadObject';
import type { Scene } from '../../scene/Scene';

const CONFIG = {
  gridSize: 24,
  terrainSize: 640,
  heightScale: 45,
  peaks: 7,
  valleys: 4,
  yaw: 25,
  pitch: 25,
  cameraDistance: 620,
  focalLength: 550,
  fillColor: '#526fba',
  lineColor: '#263b71',
  layer: 100,
  prefix: '__terrain_demo_',
};

type ProjectedVertex = {
  x: number;
  y: number;
  depth: number;
  p: number;
  wx: number;
  wy: number;
  wz: number;
};
type Face = {
  vertices: ProjectedVertex[];
  depth: number;
  normal: [number, number, number];
  center: [number, number, number];
};
type LightSource = { x: number; y: number; z: number };
let terrain: {
  scene: Scene;
  heightmap: number[][];
  yaw: number;
  heightScale: number;
  offsetX: number;
  offsetY: number;
  quads: QuadObject[];
  light?: LightSource;
} | null = null;

const random = (min: number, max: number) => min + Math.random() * (max - min);
const radians = (degrees: number) => (degrees * Math.PI) / 180;

function generateHeightmap(size: number): number[][] {
  const features = Array.from({ length: CONFIG.peaks + CONFIG.valleys }, (_, i) => ({
    x: random(0, 1),
    z: random(0, 1),
    amplitude: i < CONFIG.peaks ? random(0.5, 1) : -random(0.3, 0.8),
    radius: i < CONFIG.peaks ? random(0.08, 0.22) : random(0.1, 0.25),
  }));

  return Array.from({ length: size }, (_, z) =>
    Array.from({ length: size }, (_, x) => {
      const u = x / (size - 1);
      const v = z / (size - 1);
      return (
        features.reduce((height, feature) => {
          const distanceSq = (u - feature.x) ** 2 + (v - feature.z) ** 2;
          return height + feature.amplitude * Math.exp(-distanceSq / (2 * feature.radius ** 2));
        }, 0) * CONFIG.heightScale
      );
    })
  );
}

function generateFaces(heights: number[][], yawDegrees: number): Face[] {
  const size = heights.length;
  const step = CONFIG.terrainSize / (size - 1);
  const half = CONFIG.terrainSize / 2;
  const yaw = radians(yawDegrees);
  const pitch = radians(CONFIG.pitch);
  const project = (x: number, z: number, height: number): ProjectedVertex => {
    const rotatedX = x * Math.cos(yaw) - z * Math.sin(yaw);
    const rotatedZ = x * Math.sin(yaw) + z * Math.cos(yaw);
    const y = height * Math.cos(pitch) + rotatedZ * Math.sin(pitch);
    const depth = rotatedZ * Math.cos(pitch) - height * Math.sin(pitch) + CONFIG.cameraDistance;
    const scale = CONFIG.focalLength / depth;
    return {
      x: rotatedX * scale,
      y: -y * scale,
      depth,
      p: 1,
      wx: rotatedX,
      wy: height,
      wz: rotatedZ,
    };
  };

  const vertices = heights.map((row, z) =>
    row.map((height, x) => project(x * step - half, z * step - half, height))
  );
  const nearestDepth = Math.min(...vertices.flat().map((vertex) => vertex.depth));
  for (const row of vertices) {
    for (const vertex of row) vertex.p = nearestDepth / vertex.depth;
  }
  const faces: Face[] = [];
  for (let z = 0; z < size - 1; z++) {
    for (let x = 0; x < size - 1; x++) {
      const corners = [
        vertices[z][x],
        vertices[z][x + 1],
        vertices[z + 1][x + 1],
        vertices[z + 1][x],
      ];
      const a = [
        corners[3].wx - corners[0].wx,
        corners[3].wy - corners[0].wy,
        corners[3].wz - corners[0].wz,
      ];
      const b = [
        corners[1].wx - corners[0].wx,
        corners[1].wy - corners[0].wy,
        corners[1].wz - corners[0].wz,
      ];
      const cross = [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
      ];
      const length = Math.hypot(...cross);
      const normal = cross.map((value) => value / length) as [number, number, number];
      const center = [0, 1, 2].map(
        (axis) =>
          corners.reduce((sum, vertex) => sum + [vertex.wx, vertex.wy, vertex.wz][axis], 0) / 4
      ) as [number, number, number];
      faces.push({
        vertices: corners,
        depth: corners.reduce((sum, vertex) => sum + vertex.depth, 0) / 4,
        normal,
        center,
      });
    }
  }
  return faces.sort((a, b) => b.depth - a.depth);
}

function clearTerrain(scene: Scene) {
  for (const entity of scene.entities.filter((entity) => entity.name.startsWith(CONFIG.prefix))) {
    scene.removeEntity(entity);
  }
}

function litColor(face: Face, light?: LightSource): string {
  if (!light) return CONFIG.fillColor;
  const direction = [light.x - face.center[0], light.y - face.center[1], light.z - face.center[2]];
  const length = Math.hypot(...direction);
  const diffuse = Math.max(
    0,
    face.normal.reduce((sum, value, axis) => sum + (value * direction[axis]) / length, 0)
  );
  const brightness = 0.55 + diffuse * 0.65;
  const channels = [1, 3, 5].map((index) =>
    Math.min(255, Math.round(parseInt(CONFIG.fillColor.slice(index, index + 2), 16) * brightness))
  );
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function currentHeightmap() {
  return terrain!.heightmap.map((row) => row.map((height) => height * terrain!.heightScale));
}

function drawTerrain(
  game: any,
  scene: Scene,
  heights: number[][],
  yaw: number,
  offsetX: number,
  offsetY: number
) {
  if (!terrain || terrain.scene !== scene) return;

  const faces = generateFaces(heights, yaw);
  if (terrain.quads.length !== faces.length) {
    clearTerrain(scene);
    terrain.quads = faces.map((_, index) => {
      const quad = new QuadObject(game, `${CONFIG.prefix}${index}`);
      quad.parallax = 1;
      quad.perspective = false;
      quad.perspectiveAmount = 0;
      quad.filled = true;
      quad.isGrid = true;
      quad.gridLinesX = 0;
      quad.gridLinesY = 0;
      quad.gridColor = CONFIG.lineColor;
      quad.lineWidth = 1;
      quad.layer = CONFIG.layer;
      quad.sortMode = 'ignore';
      scene.addEntity(quad);
      return quad;
    });
  }

  for (const [index, face] of faces.entries()) {
    const quad = terrain.quads[index];
    for (let vertexIndex = 0; vertexIndex < face.vertices.length; vertexIndex++) {
      const source = face.vertices[vertexIndex];
      const target = quad.vertices[vertexIndex];
      target.x = source.x + offsetX;
      target.y = source.y + offsetY;
      target.p = source.p;
    }
    quad.color = litColor(face, terrain.light);
  }
}

ScriptRegistry.register('terrain_demo', ({ game, api, args }) => {
  const scene = api.scene;
  if (!scene) return api.log('Terrain: no active scene.');

  const requestedSize = Number(args?.[0]);
  const size = Number.isFinite(requestedSize)
    ? Math.max(4, Math.min(64, Math.floor(requestedSize)))
    : CONFIG.gridSize;
  terrain = {
    scene,
    heightmap: generateHeightmap(size),
    yaw: CONFIG.yaw,
    heightScale: 1,
    offsetX: scene.camera.x,
    offsetY: scene.camera.y,
    quads: [],
  };
  drawTerrain(game, scene, terrain.heightmap, terrain.yaw, terrain.offsetX, terrain.offsetY);
  api.log(`Terrain generated: ${size * size} vertices, ${(size - 1) ** 2} quads.`);
});

ScriptRegistry.register('terrain_rotate', ({ game, api, args }) => {
  const scene = api.scene;
  if (!scene || !terrain || terrain.scene !== scene) {
    return api.log('Terrain: generate a landscape in this scene first.');
  }
  const requestedAngle = Number(args?.[0]);
  const angle = Number.isFinite(requestedAngle) ? requestedAngle : 15;
  terrain.yaw = (terrain.yaw + angle) % 360;
  drawTerrain(game, scene, currentHeightmap(), terrain.yaw, terrain.offsetX, terrain.offsetY);
  api.log(`Terrain rotated to ${terrain.yaw}°.`);
});

ScriptRegistry.register('terrain_light', ({ game, api }) => {
  const scene = api.scene;
  if (!scene || !terrain || terrain.scene !== scene) {
    return api.log('Terrain: generate a landscape in this scene first.');
  }
  const azimuth = random(0, Math.PI * 2);
  const elevation = radians(random(30, 70));
  const distance = CONFIG.terrainSize * 1.5;
  terrain.light = {
    x: Math.cos(azimuth) * Math.cos(elevation) * distance,
    y: Math.sin(elevation) * distance,
    z: Math.sin(azimuth) * Math.cos(elevation) * distance,
  };
  drawTerrain(game, scene, currentHeightmap(), terrain.yaw, terrain.offsetX, terrain.offsetY);
  api.log(
    `Terrain lit from (${Math.round(terrain.light.x)}, ${Math.round(terrain.light.y)}, ${Math.round(terrain.light.z)}).`
  );
});

ScriptRegistry.register('terrain_breathe', ({ game, api }) => {
  const scene = api.scene;
  if (!scene || !terrain || terrain.scene !== scene) {
    return api.log('Terrain: generate a landscape in this scene first.');
  }

  const frameMs = 120;
  const periodMs = 8000;
  let elapsed = 0;
  api.setInterval(() => {
    if (terrain?.scene !== scene) return;
    elapsed += frameMs;
    terrain.heightScale = 1 + 0.3 * Math.sin((elapsed * 2 * Math.PI) / periodMs);
    drawTerrain(game, scene, currentHeightmap(), terrain.yaw, terrain.offsetX, terrain.offsetY);
  }, frameMs);
  api.log('Terrain breathing started. Stop with #HALT terrain_breathe.');
});

ScriptRegistry.register('terrain_clear', ({ api }) => {
  if (!api.scene) return api.log('Terrain: no active scene.');
  ScriptRegistry.stop('terrain_breathe', api.scene.id);
  clearTerrain(api.scene);
  if (terrain?.scene === api.scene) terrain = null;
  api.log('Terrain cleared.');
});
