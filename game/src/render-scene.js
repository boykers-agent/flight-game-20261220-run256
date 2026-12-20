// render-scene.js — painting the valley: dawn sky, low-poly terrain lit by
// a low sun, the river and lake, pine slopes, the mail town, the runway,
// glowing course rings, clouds, and the Emberwing herself in chase view.

import { terrainHeight, isOverWater, riverCentreX, WORLD, scatterTrees,
         townHouses, cloudBank, project } from './world-terrain.js';
import { clamp, lerp } from './aircraft-physics.js';

export const SKIES = {
  dawn:    { top: '#27406e', mid: '#7d6a9e', horizon: '#ffb36b', sun: '#ffd9a0',
             fog: 'rgba(255,179,107,', groundTint: 1.0 },
  morning: { top: '#2f6fb4', mid: '#7db6dd', horizon: '#e8f3e2', sun: '#fff3cf',
             fog: 'rgba(210,232,240,', groundTint: 1.06 },
  dusk:    { top: '#1d2347', mid: '#6b4470', horizon: '#ff8a5c', sun: '#ffb37a',
             fog: 'rgba(255,138,92,', groundTint: 0.82 },
};

const HOUSES = townHouses();
const CLOUDS = cloudBank();

// Soft projection for terrain: never null, near points clamp so the ground
// fills the bottom of the frame instead of tearing open under the camera.
function projectSoft(camera, view, x, y, z) {
  const dx = x - camera.pos.x, dy = y - camera.pos.y, dz = z - camera.pos.z;
  const cz = Math.max(8, dx * camera.fwd.x + dy * camera.fwd.y + dz * camera.fwd.z);
  const cx = dx * camera.right.x + dy * camera.right.y + dz * camera.right.z;
  const cy = dx * camera.up.x + dy * camera.up.y + dz * camera.up.z;
  const focal = view.h * 0.92;
  return { x: view.w / 2 + (cx / cz) * focal, y: view.h / 2 - (cy / cz) * focal, depth: cz };
}

export function drawSky(ctx, view, sky, camera, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.h * 0.78);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.55, sky.mid);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);
  // The sun sits low over the far end of the valley; project its direction.
  const sunDir = { x: 0.34, y: 0.16, z: 1 };
  const p = project(camera, view,
    camera.pos.x + sunDir.x * 9000, camera.pos.y + sunDir.y * 9000,
    camera.pos.z + sunDir.z * 9000);
  if (p) {
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 250);
    glow.addColorStop(0, sky.sun);
    glow.addColorStop(0.18, sky.fog + '0.38)');
    glow.addColorStop(1, sky.fog + '0)');
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - 250, p.y - 250, 500, 500);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6dd';
    ctx.fill();
  }
  // Early stars fading near the zenith at dawn and dusk.
  if (sky !== SKIES.morning) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 70; i++) {
      const sx = ((i * 173.3) % view.w);
      const sy = ((i * 97.7) % (view.h * 0.34));
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.7 + i));
      ctx.globalAlpha = tw * (1 - sy / (view.h * 0.4)) * 0.7;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
}

function terrainColour(h, slope, sunFace, sky, water) {
  if (water) return null;
  let r, g, b;
  if (h < 40)       { r = 148; g = 158; b = 92; }    // valley meadow
  else if (h < 150) { r = 106; g = 138; b = 74; }    // pasture
  else if (h < 300) { r = 66;  g = 104; b = 66; }    // pine slopes
  else if (h < 480) { r = 96;  g = 92;  b = 84; }    // rock
  else if (h < 620) { r = 138; g = 132; b = 128; }   // high rock
  else              { r = 238; g = 240; b = 246; }   // snow
  const light = clamp(0.62 + sunFace * 0.55 - slope * 0.22, 0.42, 1.22) * sky.groundTint;
  // Dawn warmth on lit faces.
  const warm = clamp(sunFace, 0, 1) * 26;
  return `rgb(${Math.round(clamp(r * light + warm, 0, 255))},${Math.round(clamp(g * light + warm * 0.45, 0, 255))},${Math.round(clamp(b * light, 0, 255))})`;
}

export function drawTerrain(ctx, view, camera, sky, time) {
  const step = 175, extent = 5600;
  const cx = Math.round(camera.pos.x / step) * step;
  const cz = Math.round(camera.pos.z / step) * step;
  const cells = [];
  for (let gx = cx - extent; gx < cx + extent; gx += step) {
    for (let gz = cz - extent; gz < cz + extent; gz += step) {
      const mx = gx + step / 2, mz = gz + step / 2;
      const dist = Math.hypot(mx - camera.pos.x, mz - camera.pos.z);
      if (dist > extent) continue;
      cells.push({ gx, gz, dist });
    }
  }
  cells.sort((a, b) => b.dist - a.dist);
  for (const cell of cells) {
    const { gx, gz } = cell;
    const corners = [
      [gx, gz], [gx + step, gz], [gx + step, gz + step], [gx, gz + step],
    ].map(([x, z]) => ({ x, z, h: terrainHeight(x, z) }));
    const midH = corners.reduce((s, c) => s + c.h, 0) / 4;
    const midX = gx + step / 2, midZ = gz + step / 2;
    const water = isOverWater(midX, midZ) && midH < 42;
    const slope = Math.abs(corners[1].h - corners[0].h) / step
                + Math.abs(corners[3].h - corners[0].h) / step;
    const sunFace = clamp(((corners[0].h - corners[1].h) / step) * 1.6
                        + ((corners[0].h - corners[3].h) / step) * 0.8, -1, 1);
    ctx.beginPath();
    corners.forEach((c, i) => {
      const p = projectSoft(camera, view, c.x, water ? 14 : c.h, c.z);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    if (water) {
      const shimmer = 0.5 + 0.5 * Math.sin(time * 1.6 + midX * 0.01 + midZ * 0.013);
      ctx.fillStyle = `rgb(${Math.round(58 + shimmer * 40)},${Math.round(112 + shimmer * 42)},${Math.round(158 + shimmer * 40)})`;
    } else {
      ctx.fillStyle = terrainColour(midH, slope, sunFace, sky, false);
    }
    ctx.fill();
    // Distance haze melts the far valley into the horizon colour.
    if (cell.dist > 2600) {
      ctx.fillStyle = sky.fog + clamp((cell.dist - 2600) / 3400, 0, 0.82).toFixed(3) + ')';
      ctx.fill();
    }
  }
}

function polygon(ctx, pts, fill) {
  if (pts.some((p) => !p)) return false;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return true;
}

export function drawRunway(ctx, view, camera, time) {
  const r = WORLD.runway;
  const hw = r.width / 2, hl = r.length / 2;
  const y = terrainHeight(r.x, r.z) + 1.2;
  const corner = (dx, dz) => projectSoft(camera, view, r.x + dx, y, r.z + dz);
  // Apron, strip, threshold bars and centreline dashes.
  polygon(ctx, [corner(-hw - 26, -hl - 30), corner(hw + 26, -hl - 30),
                corner(hw + 26, hl + 30), corner(-hw - 26, hl + 30)], '#5d6b4a');
  polygon(ctx, [corner(-hw, -hl), corner(hw, -hl), corner(hw, hl), corner(-hw, hl)], '#3c4148');
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const dx = i * (hw / 5);
    polygon(ctx, [corner(dx - 1.6, -hl + 6), corner(dx + 1.6, -hl + 6),
                  corner(dx + 1.6, -hl + 52), corner(dx - 1.6, -hl + 52)], '#e8e4d8');
    polygon(ctx, [corner(dx - 1.6, hl - 52), corner(dx + 1.6, hl - 52),
                  corner(dx + 1.6, hl - 6), corner(dx - 1.6, hl - 6)], '#e8e4d8');
  }
  for (let dz = -hl + 90; dz < hl - 80; dz += 76) {
    polygon(ctx, [corner(-1.8, dz), corner(1.8, dz), corner(1.8, dz + 38), corner(-1.8, dz + 38)], '#f2e9c9');
  }
  // Edge lights, lit amber, and a small hangar with a windsock.
  for (let dz = -hl; dz <= hl; dz += 62) {
    for (const dx of [-hw - 4, hw + 4]) {
      const p = project(camera, view, r.x + dx, y + 2, r.z + dz);
      if (!p) continue;
      const s = clamp(p.scale * 2.4, 1.5, 7);
      ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
      ctx.fillStyle = '#ffc46b'; ctx.fill();
    }
  }
  drawHangar(ctx, view, camera, time);
}

function drawHangar(ctx, view, camera, time) {
  const hx = 120, hz = -190, hy = terrainHeight(hx, hz);
  const c = (dx, dy, dz) => projectSoft(camera, view, hx + dx, hy + dy, hz + dz);
  polygon(ctx, [c(-52, 0, -34), c(52, 0, -34), c(52, 34, -34), c(-52, 34, -34)], '#7a5c44');
  polygon(ctx, [c(-58, 34, -40), c(58, 34, -40), c(0, 56, -40)], '#54402f');
  polygon(ctx, [c(-30, 0, -35), c(30, 0, -35), c(30, 28, -35), c(-30, 28, -35)], '#2c2f36');
  // Windsock on a pole beside the strip, streaming with the breeze.
  const px = -86, pz = 170, py = terrainHeight(px, pz);
  const base = project(camera, view, px, py, pz);
  const top = project(camera, view, px, py + 34, pz);
  if (base && top) {
    ctx.strokeStyle = '#d8d2c4'; ctx.lineWidth = Math.max(1.5, top.scale * 1.6);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const flap = Math.sin(time * 5) * 4;
    const tip = project(camera, view, px + 26, py + 30 + flap * 0.3, pz + 6);
    if (tip) {
      ctx.strokeStyle = '#ff7a3c'; ctx.lineWidth = clamp(top.scale * 4, 2.5, 9);
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    }
  }
}

export function drawTownAndTrees(ctx, view, camera, sky) {
  const items = [];
  for (const house of HOUSES) {
    const d = Math.hypot(house.x - camera.pos.x, house.z - camera.pos.z);
    if (d < 5200) items.push({ kind: 'house', ...house, dist: d });
  }
  for (const tree of scatterTrees(camera.pos.z, camera.pos.x, 2400)) {
    const d = Math.hypot(tree.x - camera.pos.x, tree.z - camera.pos.z);
    items.push({ kind: 'tree', ...tree, dist: d });
  }
  items.sort((a, b) => b.dist - a.dist);
  for (const item of items) {
    if (item.kind === 'tree') drawPine(ctx, view, camera, item);
    else drawHouse(ctx, view, camera, item, sky);
  }
}

function drawPine(ctx, view, camera, tree) {
  const base = project(camera, view, tree.x, tree.y, tree.z);
  const tip = project(camera, view, tree.x, tree.y + tree.size * 2.1, tree.z);
  if (!base || !tip) return;
  const w = Math.max(1.2, tree.size * 0.62 * base.scale);
  if (w < 1.4 && tree.dist > 1500) return;
  const dark = `rgb(${Math.round(28 + tree.tone * 22)},${Math.round(66 + tree.tone * 30)},${Math.round(40 + tree.tone * 16)})`;
  ctx.fillStyle = dark;
  for (let tier = 0; tier < 3; tier++) {
    const ty = lerp(base.y, tip.y, tier * 0.3);
    const tw = w * (1 - tier * 0.28);
    ctx.beginPath();
    ctx.moveTo(base.x - tw, ty);
    ctx.lineTo(base.x + tw, ty);
    ctx.lineTo(base.x, lerp(base.y, tip.y, 0.45 + tier * 0.28));
    ctx.closePath(); ctx.fill();
  }
}

function drawHouse(ctx, view, camera, house, sky) {
  const { x, z, y, w, d, h } = house;
  const c = (dx, dy, dz) => projectSoft(camera, view, x + dx, y + dy, z + dz);
  const wall = ['#cbb59a', '#b7c0c4', '#d8c8a8', '#c4a48e'][Math.floor(house.hue * 4) % 4];
  const roof = ['#8a4a38', '#5d6b7a', '#74513a', '#93503c'][Math.floor(house.roof * 4) % 4];
  polygon(ctx, [c(-w / 2, 0, -d / 2), c(w / 2, 0, -d / 2), c(w / 2, h, -d / 2), c(-w / 2, h, -d / 2)], wall);
  polygon(ctx, [c(w / 2, 0, -d / 2), c(w / 2, 0, d / 2), c(w / 2, h, d / 2), c(w / 2, h, -d / 2)], shade(wall, 0.78));
  polygon(ctx, [c(-w / 2 - 3, h, -d / 2 - 3), c(w / 2 + 3, h, -d / 2 - 3), c(0, h + w * 0.34, -d / 2 - 3)], roof);
  polygon(ctx, [c(-w / 2 - 3, h, -d / 2 - 3), c(0, h + w * 0.34, -d / 2 - 3),
                c(0, h + w * 0.34, d / 2 + 3), c(-w / 2 - 3, h, d / 2 + 3)], shade(roof, 0.85));
  // Windows lit for the dawn post round.
  const win = project(camera, view, x, y + h * 0.55, z - d / 2 - 1);
  if (win && win.scale > 0.012) {
    const s = clamp(win.scale * 7, 1.5, 9);
    ctx.fillStyle = sky === SKIES.morning ? '#5a6a72' : '#ffd98a';
    ctx.fillRect(win.x - s * 1.6, win.y - s * 0.6, s, s * 1.2);
    ctx.fillRect(win.x + s * 0.7, win.y - s * 0.6, s, s * 1.2);
  }
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
  return `rgb(${r},${g},${b})`;
}

export function drawClouds(ctx, view, camera, sky, time) {
  const sorted = [...CLOUDS].sort((a, b) =>
    Math.hypot(b.x - camera.pos.x, b.z - camera.pos.z) - Math.hypot(a.x - camera.pos.x, a.z - camera.pos.z));
  for (const cloud of sorted) {
    const drift = (time * 6 + cloud.seed * 40) % 900;
    const p = project(camera, view, cloud.x + drift, cloud.y, cloud.z);
    if (!p || p.depth > 9000) continue;
    const w = cloud.size * p.scale;
    if (w < 24) continue;
    for (let i = 0; i < cloud.puff; i++) {
      const ox = (i - (cloud.puff - 1) / 2) * w * 0.34;
      const oy = Math.sin(cloud.seed + i * 1.7) * w * 0.05;
      const rw = w * (0.34 - Math.abs(i - (cloud.puff - 1) / 2) * 0.05);
      const grad = ctx.createRadialGradient(p.x + ox, p.y + oy - rw * 0.3, 0, p.x + ox, p.y + oy, rw);
      grad.addColorStop(0, 'rgba(255,246,235,0.85)');
      grad.addColorStop(0.65, sky.fog + '0.42)');
      grad.addColorStop(1, sky.fog + '0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, rw, rw * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Course rings: the next one burns amber with a light pillar, later rings
// wait teal, flown rings fade green. Billboarded so they always read.
export function drawRings(ctx, view, camera, rings, nextIndex, time) {
  const order = rings.map((ring, i) => ({ ring, i,
    dist: Math.hypot(ring.x - camera.pos.x, ring.z - camera.pos.z) }))
    .sort((a, b) => b.dist - a.dist);
  for (const { ring, i } of order) {
    const centre = project(camera, view, ring.x, ring.y, ring.z);
    if (!centre) continue;
    const radiusPx = ring.r * centre.scale;
    if (radiusPx < 3) continue;
    const isNext = i === nextIndex;
    const done = i < nextIndex;
    if (isNext) {
      const ground = projectSoft(camera, view, ring.x, terrainHeight(ring.x, ring.z), ring.z);
      const beam = ctx.createLinearGradient(centre.x, centre.y, ground.x, ground.y);
      beam.addColorStop(0, 'rgba(255,190,80,0.5)');
      beam.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.strokeStyle = beam;
      ctx.lineWidth = Math.max(3, radiusPx * 0.16);
      ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(ground.x, ground.y); ctx.stroke();
    }
    const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radiusPx * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = done ? 'rgba(110,230,160,0.4)'
      : isNext ? '#ffb84d' : 'rgba(94,220,214,0.75)';
    ctx.lineWidth = clamp(radiusPx * 0.09, 2.5, 15);
    ctx.shadowColor = isNext ? 'rgba(255,170,60,0.95)' : 'rgba(94,220,214,0.6)';
    ctx.shadowBlur = isNext ? 26 : 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radiusPx * pulse * 0.9, 0, Math.PI * 2);
    ctx.strokeStyle = done ? 'rgba(110,230,160,0.18)'
      : isNext ? 'rgba(255,230,180,0.9)' : 'rgba(200,250,246,0.4)';
    ctx.lineWidth = clamp(radiusPx * 0.03, 1.2, 5);
    ctx.stroke();
    // Orbiting chevrons on the live ring say "through here".
    if (isNext) {
      ctx.fillStyle = '#ffe2ae';
      for (let k = 0; k < 4; k++) {
        const a = time * 1.8 + k * Math.PI / 2;
        const cxp = centre.x + Math.cos(a) * radiusPx * pulse;
        const cyp = centre.y + Math.sin(a) * radiusPx * pulse;
        const s = clamp(radiusPx * 0.11, 4, 16);
        ctx.save();
        ctx.translate(cxp, cyp);
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.6); ctx.lineTo(-s * 0.7, s * 0.6);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.font = `700 ${clamp(radiusPx * 0.34, 13, 34)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(40,26,8,0.55)';
      ctx.fillText(String(i + 1), centre.x + 2, centre.y + radiusPx * 0.13 + 2);
      ctx.fillStyle = '#ffe9c4';
      ctx.fillText(String(i + 1), centre.x, centre.y + radiusPx * 0.13);
    }
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    if (!p.screen) continue;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.85;
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.screen.x, p.screen.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The Emberwing in chase view: cream-and-ember mail plane, banking with the
// roll, prop disc spinning, nav lights blinking, mail sacks in the back.
export function drawAircraft(ctx, view, plane, time, shake) {
  const cx = view.w / 2 + shake.x;
  const cy = view.h * 0.66 - plane.pitch * 130 + shake.y;
  const s = view.h / 720;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.78);
  ctx.scale(s, s);
  const bob = Math.sin(time * 7) * 1.6;
  ctx.translate(0, bob);
  // Soft shadow blob is drawn on the ground by the caller; here: tailplane.
  ctx.fillStyle = '#a8432c';
  ctx.beginPath();
  ctx.moveTo(-86, 66); ctx.lineTo(-18, 44); ctx.lineTo(18, 44); ctx.lineTo(86, 66);
  ctx.lineTo(78, 84); ctx.lineTo(-78, 84); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c65336';
  ctx.beginPath();
  ctx.moveTo(-7, 30); ctx.lineTo(0, -6); ctx.lineTo(9, 30); ctx.lineTo(12, 78); ctx.lineTo(-10, 78);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4e3c2';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('E', 1, 52);
  // Main wing with ember tips and aileron lines.
  const wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
  wingGrad.addColorStop(0, '#c65336');
  wingGrad.addColorStop(0.16, '#f0dcba');
  wingGrad.addColorStop(0.5, '#f7ead0');
  wingGrad.addColorStop(0.84, '#f0dcba');
  wingGrad.addColorStop(1, '#c65336');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-262, 26); ctx.lineTo(-70, -14); ctx.lineTo(70, -14); ctx.lineTo(262, 26);
  ctx.lineTo(252, 52); ctx.lineTo(66, 26); ctx.lineTo(-66, 26); ctx.lineTo(-252, 52);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,40,0.45)';
  ctx.lineWidth = 2;
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx * 150, 2); ctx.lineTo(sx * 196, 40);
    ctx.moveTo(sx * 96, -6); ctx.lineTo(sx * 118, 32);
    ctx.stroke();
    // Roundels on the wings.
    ctx.beginPath(); ctx.arc(sx * 205, 24, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#b84a30'; ctx.fill();
    ctx.beginPath(); ctx.arc(sx * 205, 24, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#f7ead0'; ctx.fill();
    ctx.beginPath(); ctx.arc(sx * 205, 24, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#31517d'; ctx.fill();
  }
  // Fuselage, spine stripe, canopy glass with dawn glint, mail sacks.
  const bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  bodyGrad.addColorStop(0, '#d9c49c');
  bodyGrad.addColorStop(0.5, '#fbf0d8');
  bodyGrad.addColorStop(1, '#d9c49c');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-34, 74);
  ctx.bezierCurveTo(-44, 20, -38, -34, -20, -74);
  ctx.bezierCurveTo(-10, -96, 10, -96, 20, -74);
  ctx.bezierCurveTo(38, -34, 44, 20, 34, 74);
  ctx.bezierCurveTo(16, 92, -16, 92, -34, 74);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c65336';
  ctx.beginPath();
  ctx.moveTo(-9, 84); ctx.lineTo(-6, -40); ctx.lineTo(6, -40); ctx.lineTo(9, 84);
  ctx.bezierCurveTo(3, 90, -3, 90, -9, 84);
  ctx.closePath(); ctx.fill();
  const glass = ctx.createLinearGradient(-24, -70, 24, -6);
  glass.addColorStop(0, '#bfe3f2');
  glass.addColorStop(0.45, '#4d7fa8');
  glass.addColorStop(1, '#274b6e');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -38, 21, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,240,210,0.75)';
  ctx.beginPath();
  ctx.ellipse(-8, -56, 6, 13, -0.4, 0, Math.PI * 2);
  ctx.fill();
  // Pilot helmet peeking in the canopy.
  ctx.beginPath(); ctx.arc(0, -30, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#8a5a3b'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, -33, 9, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#e8e0cc'; ctx.fill();
  // Exhaust stubs and fixed gear with spats.
  ctx.fillStyle = '#4a4238';
  ctx.fillRect(-40, -58, 9, 20);
  ctx.fillRect(31, -58, 9, 20);
  for (const sx of [-1, 1]) {
    ctx.strokeStyle = '#6b5a44'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(sx * 26, 30); ctx.lineTo(sx * 58, 74); ctx.stroke();
    ctx.fillStyle = '#c65336';
    ctx.beginPath(); ctx.ellipse(sx * 62, 80, 13, 19, sx * 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c2c30';
    ctx.beginPath(); ctx.ellipse(sx * 62, 92, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Propeller disc: translucent blur plus two blades at speed.
  const propSpeed = 6 + plane.throttle * 46;
  ctx.beginPath();
  ctx.ellipse(0, -88, 74, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(60,50,44,0.20)';
  ctx.fill();
  ctx.save();
  ctx.translate(0, -88);
  ctx.rotate(time * propSpeed);
  ctx.fillStyle = 'rgba(74,56,40,0.85)';
  ctx.beginPath(); ctx.ellipse(0, 0, 70, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4e3c2';
  ctx.fillRect(-70, -6.5, 12, 13);
  ctx.fillRect(58, -6.5, 12, 13);
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, -88, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#b84a30'; ctx.fill();
  // Nav lights: port red, starboard green, tail strobe.
  const blink = (time % 1.1) < 0.12;
  ctx.beginPath(); ctx.arc(-258, 30, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#ff4a3c'; ctx.shadowColor = '#ff4a3c'; ctx.shadowBlur = 14; ctx.fill();
  ctx.beginPath(); ctx.arc(258, 30, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#3ce88a'; ctx.shadowColor = '#3ce88a'; ctx.fill();
  if (blink) {
    ctx.beginPath(); ctx.arc(0, 86, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#fff'; ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.restore();
}

export function drawGroundShadow(ctx, view, camera, plane) {
  const groundY = terrainHeight(plane.x, plane.z);
  const p = project(camera, view, plane.x, groundY + 1, plane.z);
  if (!p) return;
  const alt = Math.max(0, plane.y - groundY);
  const w = clamp(190 * p.scale, 4, 190) * clamp(1 - alt / 900, 0.25, 1);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-plane.roll * 0.4);
  ctx.fillStyle = `rgba(24,30,20,${clamp(0.34 - alt / 2600, 0.05, 0.34)})`;
  ctx.beginPath(); ctx.ellipse(0, 0, w, w * 0.24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

