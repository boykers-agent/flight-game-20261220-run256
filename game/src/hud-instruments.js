// hud-instruments.js — a lit instrument panel over the valley: round
// gauges with needles, altitude and speed tapes, a compass ribbon, the
// mission card, a valley minimap and warnings that mean it.

import { clamp, headingDegrees, compassPoint, STALL_SPEED } from './aircraft-physics.js';
import { riverCentreX, WORLD } from './world-terrain.js';

const INK = '#f7ead0';
const AMBER = '#ffb84d';
const TEAL = '#5edcd6';
const PANEL = 'rgba(18,20,30,0.72)';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,150,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, colour = 'rgba(247,234,208,0.75)', align = 'center') {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

function value(ctx, text, x, y, size = 26, colour = INK, align = 'center') {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

// One round gauge: bezel, tick ring, coloured arc, needle, hub, caption.
function roundGauge(ctx, cx, cy, r, frac, caption, text, arcColour, dangerFrom = null) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10,12,20,0.88)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,150,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  ctx.beginPath(); ctx.arc(cx, cy, r - 7, a0, a1);
  ctx.strokeStyle = 'rgba(247,234,208,0.22)'; ctx.lineWidth = 5; ctx.stroke();
  if (dangerFrom !== null) {
    ctx.beginPath(); ctx.arc(cx, cy, r - 7, a0 + (a1 - a0) * dangerFrom, a1);
    ctx.strokeStyle = 'rgba(255,90,70,0.85)'; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(cx, cy, r - 7, a0, a0 + (a1 - a0) * clamp(frac, 0, 1));
  ctx.strokeStyle = arcColour; ctx.lineWidth = 5; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (a1 - a0) * (i / 10);
    const inner = r - (i % 5 === 0 ? 18 : 14);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * (r - 11), cy + Math.sin(a) * (r - 11));
    ctx.strokeStyle = 'rgba(247,234,208,0.7)'; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.4;
    ctx.stroke();
  }
  const na = a0 + (a1 - a0) * clamp(frac, 0, 1);
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * (r - 16), cy + Math.sin(na) * (r - 16));
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd98a'; ctx.fill();
  value(ctx, text, cx, cy + r * 0.52, Math.round(r * 0.42));
  label(ctx, caption, cx, cy + r * 0.52 + 17, 11);
}

// Artificial horizon: sky/ground ball that rolls and pitches with the plane.
function horizonGauge(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll);
  const pitchPx = clamp(plane.pitch, -0.6, 0.6) * r * 1.15;
  ctx.fillStyle = '#4d8fc4';
  ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#f7ead0';
  ctx.fillRect(-r * 1.5, pitchPx - 1.5, r * 3, 3);
  ctx.strokeStyle = 'rgba(247,234,208,0.8)'; ctx.lineWidth = 2;
  for (const dy of [-0.45, -0.22, 0.22, 0.45]) {
    const w = Math.abs(dy) < 0.3 ? r * 0.5 : r * 0.3;
    ctx.beginPath();
    ctx.moveTo(-w, pitchPx + dy * r); ctx.lineTo(w, pitchPx + dy * r);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,210,150,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx, cy + r * 0.14);
  ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd98a'; ctx.fill();
  label(ctx, 'ATTITUDE', cx, cy + r + 16, 11);
}

function compassRibbon(ctx, view, plane) {
  const w = 430, x = view.w / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 52, 12);
  const deg = headingDegrees(plane);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, 44, 9); ctx.clip();
  for (let mark = Math.floor((deg - 62) / 5) * 5; mark <= deg + 62; mark += 5) {
    const heading = ((mark % 360) + 360) % 360;
    const d = mark - deg;
    const px = view.w / 2 + d * 3.4;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? INK : 'rgba(247,234,208,0.45)';
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, y + (major ? 30 : 36));
    ctx.lineTo(px, y + 44);
    ctx.stroke();
    if (major) {
      const name = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15',
                     180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' }[heading];
      value(ctx, name, px, y + 24, heading % 90 === 0 ? 19 : 14,
            heading === 0 ? AMBER : INK);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(view.w / 2 - 8, y + 2); ctx.lineTo(view.w / 2 + 8, y + 2); ctx.lineTo(view.w / 2, y + 13);
  ctx.closePath(); ctx.fill();
  value(ctx, `${String(deg).padStart(3, '0')}° ${compassPoint(deg)}`, view.w / 2, y + 76, 19, AMBER);
}

function tape(ctx, x, y, h, current, step, format, caption, colour, dangerBelow = null) {
  panel(ctx, x, y, 86, h, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, 80, h - 6, 9); ctx.clip();
  const pxPerUnit = h / (step * 6);
  const first = Math.floor((current - step * 3) / step) * step;
  for (let v = first; v <= current + step * 3; v += step) {
    if (v < 0) continue;
    const py = y + h / 2 - (v - current) * pxPerUnit;
    if (py < y + 34 || py > y + h - 14) continue;
    ctx.strokeStyle = 'rgba(247,234,208,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 58, py); ctx.lineTo(x + 76, py); ctx.stroke();
    value(ctx, String(v), x + 30, py + 5, 15, 'rgba(247,234,208,0.85)');
  }
  if (dangerBelow !== null) {
    const py = y + h / 2 - (dangerBelow - current) * pxPerUnit;
    ctx.fillStyle = 'rgba(255,90,70,0.35)';
    ctx.fillRect(x + 66, py, 12, y + h - py);
  }
  ctx.restore();
  // Readout window in the middle.
  ctx.beginPath(); ctx.roundRect(x + 6, y + h / 2 - 21, 74, 42, 8);
  ctx.fillStyle = 'rgba(8,10,16,0.94)'; ctx.fill();
  ctx.strokeStyle = colour; ctx.lineWidth = 2; ctx.stroke();
  value(ctx, format(current), x + 43, y + h / 2 + 9, 25, colour);
  label(ctx, caption, x + 43, y + 20, 11.5, colour);
}

function bar(ctx, x, y, w, frac, colour, caption, text) {
  label(ctx, caption, x, y - 5, 11.5, 'rgba(247,234,208,0.75)', 'left');
  value(ctx, text, x + w, y - 5, 14, colour, 'right');
  ctx.beginPath(); ctx.roundRect(x, y, w, 11, 5);
  ctx.fillStyle = 'rgba(247,234,208,0.16)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(11, w * clamp(frac, 0, 1)), 11, 5);
  ctx.fillStyle = colour; ctx.fill();
}

function missionCard(ctx, state) {
  const { mission, plane } = state;
  panel(ctx, 18, 16, 322, 128, 14);
  value(ctx, mission.name, 36, 46, 19, AMBER, 'left');
  ctx.font = '500 14.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(247,234,208,0.88)';
  ctx.textAlign = 'left';
  wrapText(ctx, mission.brief, 36, 70, 288, 19);
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  value(ctx, `${mins}:${String(secs).padStart(2, '0')}`, 36, 130, 22, INK, 'left');
  label(ctx, `par ${Math.floor(mission.parTime / 60)}:${String(mission.parTime % 60).padStart(2, '0')}`,
        104, 130, 13, 'rgba(247,234,208,0.65)', 'left');
  value(ctx, `SCORE ${state.score}`, 322, 130, 19, TEAL, 'right');
  // Ring pips.
  mission.rings.forEach((ring, i) => {
    const px = 40 + i * 24, py = 104;
    ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2);
    if (i < state.nextRing) { ctx.fillStyle = '#6ee6a0'; ctx.fill(); }
    else if (i === state.nextRing) {
      ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fillStyle = AMBER; ctx.fill();
    } else { ctx.strokeStyle = 'rgba(94,220,214,0.6)'; ctx.lineWidth = 2.2; ctx.stroke(); }
  });
  label(ctx, state.nextRing < mission.rings.length
    ? `ring ${state.nextRing + 1} of ${mission.rings.length}` : 'land it!',
    322, 109, 13.5, AMBER, 'right');
  void plane;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word; cy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
}

// Valley minimap: river, town, strip, rings and the plane as an arrow.
function minimap(ctx, view, state) {
  const w = 196, h = 224, x = view.w - w - 18, y = 16;
  panel(ctx, x, y, w, h, 14);
  label(ctx, 'EMBERWING VALLEY', x + w / 2, y + 22, 12, AMBER);
  const mapX = (wx) => x + w / 2 + wx * 0.052;
  const mapY = (wz) => y + h - 26 - (wz + 700) * 0.034;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 6, y + 30, w - 12, h - 40, 10); ctx.clip();
  ctx.fillStyle = 'rgba(52,84,58,0.85)';
  ctx.fillRect(x + 6, y + 30, w - 12, h - 40);
  ctx.fillStyle = 'rgba(120,110,96,0.8)';
  ctx.fillRect(x + 6, y + 30, 26, h - 40);
  ctx.fillRect(x + w - 32, y + 30, 26, h - 40);
  ctx.strokeStyle = '#6db3d8'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let wz = -700; wz <= 6200; wz += 260) {
    const px = mapX(riverCentreX(wz)), py = mapY(wz);
    if (wz === -700) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(mapX(WORLD.lake.x), mapY(WORLD.lake.z), 27, 18, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#6db3d8'; ctx.fill();
  // Town dots and the runway.
  ctx.fillStyle = '#ffd98a';
  for (let i = 0; i < 14; i++) {
    ctx.fillRect(mapX(WORLD.town.x + Math.sin(i * 2.4) * 190) - 2,
                 mapY(WORLD.town.z + Math.cos(i * 1.9) * 240) - 2, 4, 4);
  }
  ctx.fillStyle = '#e8e4d8';
  ctx.fillRect(mapX(0) - 3, mapY(310), 6, mapY(-310) - mapY(310));
  // Rings.
  state.mission.rings.forEach((ring, i) => {
    ctx.beginPath(); ctx.arc(mapX(ring.x), mapY(ring.z), i === state.nextRing ? 7 : 5, 0, Math.PI * 2);
    ctx.strokeStyle = i < state.nextRing ? '#6ee6a0' : i === state.nextRing ? AMBER : TEAL;
    ctx.lineWidth = 2.6; ctx.stroke();
  });
  // Plane arrow.
  const px = mapX(state.plane.x), py = mapY(state.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#b84a30'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  label(ctx, 'N ↑', x + w - 30, y + 48, 13, INK);
}

// Arrow at the screen edge pointing to the next ring when it is off-frame,
// plus a distance readout when it is in frame (drawn by the caller).
export function drawTargetGuide(ctx, view, screenPos, distance, bearingDiff) {
  if (screenPos && screenPos.x > 60 && screenPos.x < view.w - 60 &&
      screenPos.y > 60 && screenPos.y < view.h - 60) {
    label(ctx, `${Math.round(distance)} m`, screenPos.x, screenPos.y - 58, 16, AMBER);
    return;
  }
  const cx = view.w / 2, cy = view.h / 2;
  const ang = Math.atan2(Math.sin(bearingDiff), Math.cos(bearingDiff));
  const rx = view.w * 0.40, ry = view.h * 0.36;
  const px = cx + Math.sin(ang) * rx;
  const py = cy - Math.cos(ang) * ry * 0.4 - Math.abs(Math.sin(ang)) * 10;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(ang);
  ctx.fillStyle = AMBER;
  ctx.shadowColor = 'rgba(255,170,60,0.9)'; ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(0, -22); ctx.lineTo(15, 12); ctx.lineTo(0, 4); ctx.lineTo(-15, 12);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  value(ctx, `${Math.round(distance)} m`, px, py + 40, 17, AMBER);
}

export function drawWarnings(ctx, view, state, time) {
  const { plane } = state;
  const warnings = [];
  if (plane.stalled) warnings.push({ text: '⚠ STALL — nose down, add power', colour: '#ff6a55' });
  else if (plane.airborne && plane.speed < STALL_SPEED + 12) {
    warnings.push({ text: 'airspeed low', colour: AMBER });
  }
  if (plane.fuel <= 0) warnings.push({ text: '⛽ ENGINE STARVED — glide home', colour: '#ff6a55' });
  else if (plane.fuel < 18) warnings.push({ text: 'fuel low', colour: AMBER });
  if (plane.hull < 45) warnings.push({ text: 'hull damaged — land gently', colour: AMBER });
  if (state.groundClearance < 55 && plane.airborne && plane.verticalSpeed < -9) {
    warnings.push({ text: '⚠ TERRAIN — pull up', colour: '#ff6a55' });
  }
  warnings.slice(0, 2).forEach((warning, i) => {
    if (Math.sin(time * 6) < -0.55 && warning.colour === '#ff6a55') return;
    const y = view.h * 0.30 + i * 44;
    ctx.font = '800 25px system-ui, sans-serif';
    const w = ctx.measureText(warning.text).width + 44;
    panel(ctx, view.w / 2 - w / 2, y - 30, w, 42, 10);
    value(ctx, warning.text, view.w / 2, y, 25, warning.colour);
  });
  if (state.banner && state.bannerUntil > time) {
    value(ctx, state.banner, view.w / 2, view.h * 0.22, 40, AMBER);
  }
}

// The whole panel: compass, mission card, minimap, tapes, gauges, bars.
export function drawHud(ctx, view, state, time) {
  const { plane } = state;
  compassRibbon(ctx, view, plane);
  missionCard(ctx, state);
  minimap(ctx, view, state);
  const knots = plane.speed * 1.944;
  const feet = Math.max(0, (plane.y - 30) * 3.281);
  tape(ctx, 24, view.h / 2 - 98, 282, knots, 20,
       (v) => String(Math.round(v)), 'AIRSPEED kt', TEAL, STALL_SPEED * 1.944);
  tape(ctx, view.w - 110, view.h / 2 - 98, 282, feet, 200,
       (v) => String(Math.round(v)), 'ALTITUDE ft', AMBER);
  // Bottom instrument cluster.
  const baseY = view.h - 96;
  panel(ctx, view.w / 2 - 372, baseY - 74, 744, 168, 18);
  horizonGauge(ctx, view.w / 2 - 268, baseY + 4, 56, plane);
  roundGauge(ctx, view.w / 2 - 118, baseY + 4, 56, knots / 300, 'KNOTS',
             String(Math.round(knots)), TEAL);
  roundGauge(ctx, view.w / 2 + 32, baseY + 4, 56, feet / 6000, 'FEET',
             String(Math.round(feet)), AMBER);
  roundGauge(ctx, view.w / 2 + 182, baseY + 4, 56, plane.throttle, 'THROTTLE',
             `${Math.round(plane.throttle * 100)}%`, '#ff9a5c', 0.92);
  const rightX = view.w / 2 + 262;
  bar(ctx, rightX, baseY - 34, 92, plane.fuel / 100,
      plane.fuel < 18 ? '#ff6a55' : '#6ee6a0', 'FUEL', `${Math.round(plane.fuel)}`);
  bar(ctx, rightX, baseY + 2, 92, plane.hull / 100,
      plane.hull < 45 ? '#ff6a55' : TEAL, 'HULL', `${Math.round(plane.hull)}`);
  bar(ctx, rightX, baseY + 38, 92, clamp((plane.verticalSpeed + 18) / 36, 0, 1),
      INK, 'CLIMB', `${plane.verticalSpeed >= 0 ? '+' : ''}${Math.round(plane.verticalSpeed * 196.85)}`);
  drawWarnings(ctx, view, state, time);
}

