// world-terrain.js — the Emberwing valley: a dawn alpine valley with a
// meandering river, a mail town, pine slopes and one grass-and-asphalt
// runway. Everything is a pure function of (x, z) so the world is the
// same on every load and in every screenshot.

export const WORLD = {
  runway: { x: 0, z: 0, heading: 0, length: 620, width: 46 },
  town: { x: 430, z: 1150 },
  lake: { x: -780, z: 2600, r: 520 },
};

// Deterministic hash noise: value noise on an integer lattice, smoothed.
function latticeHash(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function valueNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = latticeHash(ix, iz), b = latticeHash(ix + 1, iz);
  const c = latticeHash(ix, iz + 1), d = latticeHash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// The river snakes down the valley floor; its centre line in x for a given z.
export function riverCentreX(z) {
  return Math.sin(z * 0.00042) * 420 + Math.sin(z * 0.0017 + 1.3) * 90;
}

// Terrain height in metres. Valley walls rise east and west, peaks get
// rugged with two octaves of noise, the floor stays gentle for flying low.
export function terrainHeight(x, z) {
  const riverX = riverCentreX(z);
  const fromRiver = Math.abs(x - riverX);
  const wall = Math.pow(Math.max(0, Math.abs(x) - 620) / 900, 1.65) * 780;
  const ridge = (valueNoise(x, z, 1500) - 0.5) * 420
              + (valueNoise(x + 9000, z - 4000, 520) - 0.5) * 190
              + (valueNoise(x - 3000, z + 7000, 190) - 0.5) * 46;
  const wallWeight = Math.min(1, Math.max(0, (Math.abs(x) - 480) / 1100));
  let h = 26 + wall + ridge * (0.12 + 0.88 * wallWeight);
  // Carve the river channel.
  const channel = Math.exp(-(fromRiver * fromRiver) / (2 * 95 * 95));
  h -= channel * 30;
  // Flatten a shelf for the town and a pad for the runway.
  h = blendToFlat(h, x, z, WORLD.town.x, WORLD.town.z, 420, 44);
  h = blendToFlat(h, x, z, WORLD.runway.x, WORLD.runway.z, 560, 30);
  // The lake basin.
  const dl = Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z);
  if (dl < WORLD.lake.r) h = Math.min(h, 8 + (dl / WORLD.lake.r) * 26);
  return h;
}

function blendToFlat(h, x, z, cx, cz, radius, flat) {
  const d = Math.hypot(x - cx, z - cz);
  if (d >= radius) return h;
  const t = d / radius;
  const s = t * t * (3 - 2 * t);
  return flat + (h - flat) * s;
}

export function isOverWater(x, z) {
  if (Math.hypot(x - WORLD.runway.x, z - WORLD.runway.z) < 500) return false;
  if (Math.abs(x - riverCentreX(z)) < 62) return true;
  return Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z) < WORLD.lake.r * 0.82;
}

// Camera basis from heading / pitch / roll, and world -> screen projection.
// Heading 0 faces +z (north up the valley), pitch positive climbs,
// roll positive banks right. Returns null behind the camera.
export function makeCamera(plane, lift = 9, back = 34) {
  const ch = Math.cos(plane.heading), sh = Math.sin(plane.heading);
  const cp = Math.cos(plane.pitch), sp = Math.sin(plane.pitch);
  const fwd = { x: sh * cp, y: sp, z: ch * cp };
  const right0 = { x: ch, y: 0, z: -sh };
  const up0 = {
    x: fwd.y * right0.z - fwd.z * right0.y,
    y: fwd.z * right0.x - fwd.x * right0.z,
    z: fwd.x * right0.y - fwd.y * right0.x,
  };
  // The chase camera follows only part of the bank, so the horizon tilts
  // against the turn while the aircraft still visibly leans into it.
  const cr = Math.cos(plane.roll * 0.55), sr = Math.sin(plane.roll * 0.55);
  const right = {
    x: right0.x * cr - up0.x * sr,
    y: right0.y * cr - up0.y * sr,
    z: right0.z * cr - up0.z * sr,
  };
  const up = {
    x: up0.x * cr + right0.x * sr,
    y: up0.y * cr + right0.y * sr,
    z: up0.z * cr + right0.z * sr,
  };
  return {
    pos: {
      x: plane.x - fwd.x * back,
      y: plane.y - fwd.y * back + lift,
      z: plane.z - fwd.z * back,
    },
    fwd, right, up,
  };
}

export function project(camera, view, x, y, z) {
  const dx = x - camera.pos.x, dy = y - camera.pos.y, dz = z - camera.pos.z;
  const cz = dx * camera.fwd.x + dy * camera.fwd.y + dz * camera.fwd.z;
  if (cz < 6) return null;
  const cx = dx * camera.right.x + dy * camera.right.y + dz * camera.right.z;
  const cy = dx * camera.up.x + dy * camera.up.y + dz * camera.up.z;
  const focal = view.h * 0.92;
  return {
    x: view.w / 2 + (cx / cz) * focal,
    y: view.h / 2 - (cy / cz) * focal,
    depth: cz,
    scale: focal / cz,
  };
}

// Scattered set dressing, placed by hash so it never moves between frames.
export function scatterTrees(cameraZ, cameraX, radius) {
  const trees = [];
  const cell = 130;
  const x0 = Math.floor((cameraX - radius) / cell), x1 = Math.floor((cameraX + radius) / cell);
  const z0 = Math.floor((cameraZ - radius) / cell), z1 = Math.floor((cameraZ + radius) / cell);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const r = latticeHash(ix * 3 + 11, iz * 7 - 5);
      if (r < 0.42) continue;
      const x = ix * cell + latticeHash(ix, iz + 40) * cell;
      const z = iz * cell + latticeHash(ix + 40, iz) * cell;
      const h = terrainHeight(x, z);
      if (h < 34 || h > 430 || isOverWater(x, z)) continue;
      if (Math.hypot(x - WORLD.runway.x, z - WORLD.runway.z) < 430) continue;
      if (Math.hypot(x - WORLD.town.x, z - WORLD.town.z) < 330) continue;
      trees.push({ x, y: h, z, size: 13 + r * 15, tone: latticeHash(ix - 9, iz + 3) });
    }
  }
  return trees;
}

export function townHouses() {
  const houses = [];
  for (let i = 0; i < 46; i++) {
    const a = latticeHash(i * 13 + 2, 77) * Math.PI * 2;
    const d = 40 + latticeHash(i * 5 + 1, 31) * 270;
    const x = WORLD.town.x + Math.cos(a) * d;
    const z = WORLD.town.z + Math.sin(a) * d * 1.25;
    houses.push({
      x, z, y: terrainHeight(x, z),
      w: 26 + latticeHash(i, 8) * 30,
      d: 24 + latticeHash(i, 9) * 26,
      h: 16 + latticeHash(i, 10) * 30,
      hue: latticeHash(i, 12),
      roof: latticeHash(i, 14),
    });
  }
  return houses;
}

// Named landmarks a pilot can navigate by, shown on the valley minimap.
export function valleyLandmarks() {
  return [
    { name: 'Home Strip', x: WORLD.runway.x, z: WORLD.runway.z },
    { name: 'Post Town', x: WORLD.town.x, z: WORLD.town.z },
    { name: 'Mirror Lake', x: WORLD.lake.x, z: WORLD.lake.z },
  ];
}

export function cloudBank() {
  const clouds = [];
  for (let i = 0; i < 34; i++) {
    clouds.push({
      x: (latticeHash(i * 17, 3) - 0.5) * 7200,
      y: 640 + latticeHash(i * 7, 4) * 420,
      z: latticeHash(i * 11, 5) * 7600 - 1600,
      size: 260 + latticeHash(i, 6) * 420,
      puff: 3 + Math.floor(latticeHash(i, 7) * 4),
      seed: i * 1.37,
    });
  }
  return clouds;
}
