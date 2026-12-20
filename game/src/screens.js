// screens.js — the hangar door: title menu with the three sorties, the
// how-to-fly card, pause, and the debrief after landing or crashing.

import { MISSIONS, missionScore } from './missions.js';

const INK = '#f7ead0';
const AMBER = '#ffb84d';
const TEAL = '#5edcd6';

function panel(ctx, x, y, w, h, r = 18) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(16,18,30,0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,150,0.4)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = INK, weight = 700, align = 'left') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

// Buttons are returned so the main loop can hit-test mouse clicks.
export function drawMenu(ctx, view, state, time) {
  const buttons = [];
  // Title block, top-left over the dawn valley, on a soft dark scrim so
  // the sunrise never washes the words out.
  ctx.beginPath(); ctx.roundRect(38, 30, 668, 198, 18);
  ctx.fillStyle = 'rgba(16,18,30,0.42)'; ctx.fill();
  text(ctx, 'EMBERWING', 56, 96, 64, INK, 900);
  text(ctx, 'DAWN RUN', 58, 150, 64, AMBER, 900);
  text(ctx, 'Fly the mail through the valley rings, then land her home.', 60, 186, 20, 'rgba(247,234,208,0.92)', 600);
  text(ctx, 'Three sorties · fuel, hull and the clock all count', 60, 214, 17, TEAL, 600);

  MISSIONS.forEach((mission, i) => {
    const x = 56, y = 244 + i * 104, w = 560, h = 90;
    const selected = state.missionIndex === i;
    panel(ctx, x, y, w, h, 16);
    if (selected) {
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 16);
      ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.stroke();
    }
    text(ctx, mission.name, x + 24, y + 38, 23, selected ? AMBER : INK, 800);
    const brief = mission.brief.length > 52 ? mission.brief.slice(0, 51) + '…' : mission.brief;
    text(ctx, brief, x + 24, y + 66, 16.5, 'rgba(247,234,208,0.85)', 500);
    text(ctx, `${mission.rings.length} rings`, x + w - 24, y + 38, 17, TEAL, 700, 'right');
    text(ctx, `fuel ${mission.fuel}`, x + w - 24, y + 66, 15,
         mission.fuel < 80 ? '#ff9a7a' : 'rgba(247,234,208,0.7)', 600, 'right');
    buttons.push({ id: 'mission-' + i, x, y, w, h });
  });

  const flyY = 244 + MISSIONS.length * 104 + 8;
  const pulse = 1 + Math.sin(time * 3.2) * 0.012;
  ctx.save();
  ctx.translate(56 + 170, flyY + 34);
  ctx.scale(pulse, pulse);
  ctx.beginPath(); ctx.roundRect(-170, -34, 340, 68, 16);
  ctx.fillStyle = '#c65336'; ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, '▶  TAKE OFF  (Enter)', 0, 10, 26, '#fff6e0', 900, 'center');
  ctx.restore();
  buttons.push({ id: 'takeoff', x: 56, y: flyY, w: 340, h: 68 });
  text(ctx, 'click a sortie, or press 1 · 2 · 3', 424, flyY + 42, 16, 'rgba(247,234,208,0.75)', 600);

  drawControlsCard(ctx, view);
  return buttons;
}

function drawControlsCard(ctx, view) {
  const w = 372, h = 362, x = view.w - w - 44, y = view.h - h - 36;
  panel(ctx, x, y, w, h, 16);
  text(ctx, 'HOW TO FLY', x + 26, y + 42, 20, AMBER, 900);
  const rows = [
    ['W / S', 'throttle up / down'],
    ['↑ ↓ or mouse drag', 'climb / dive'],
    ['← → or A / D', 'bank left / right'],
    ['Shift', 'full throttle'],
    ['B', 'wheel brakes'],
    ['P', 'pause'],
    ['M', 'mute engine'],
    ['R', 'restart sortie'],
  ];
  rows.forEach(([key, what], i) => {
    const ry = y + 80 + i * 30;
    ctx.beginPath(); ctx.roundRect(x + 24, ry - 19, 138, 25, 7);
    ctx.fillStyle = 'rgba(247,234,208,0.13)'; ctx.fill();
    text(ctx, key, x + 93, ry, 14.5, INK, 700, 'center');
    text(ctx, what, x + 178, ry, 15.5, 'rgba(247,234,208,0.88)', 500);
  });
  text(ctx, 'Take off: full throttle, then ↑ at 95 kt.', x + 26, y + h - 42, 15.5, TEAL, 700);
  text(ctx, 'Land slow and flat on the strip to finish.', x + 26, y + h - 18, 15.5, TEAL, 700);
}

export function drawPause(ctx, view) {
  ctx.fillStyle = 'rgba(10,12,22,0.45)';
  ctx.fillRect(0, 0, view.w, view.h);
  panel(ctx, view.w / 2 - 240, view.h / 2 - 130, 480, 260, 18);
  text(ctx, 'PAUSED', view.w / 2, view.h / 2 - 52, 44, AMBER, 900, 'center');
  text(ctx, 'The valley waits. The mail does not mind.', view.w / 2, view.h / 2 - 8, 18, INK, 500, 'center');
  text(ctx, 'P resume · R restart · M mute', view.w / 2, view.h / 2 + 52, 18, TEAL, 700, 'center');
}

export function drawDebrief(ctx, view, state, time) {
  const buttons = [];
  const won = state.outcome === 'landed';
  const w = 640, h = 520, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h, 20);
  text(ctx, won ? '✉  MAIL DELIVERED' : '✈  SORTIE OVER',
       view.w / 2, y + 74, 46, won ? '#6ee6a0' : '#ff8a70', 900, 'center');
  text(ctx, state.outcomeText, view.w / 2, y + 116, 20, INK, 600, 'center');
  if (won && state.landingQuality) {
    const praise = { greaser: 'A greaser — the passengers applauded.',
                     firm: 'Firm, honest, down in one piece.',
                     rough: 'Rough, but the mail is dry.' }[state.landingQuality];
    text(ctx, praise, view.w / 2, y + 148, 17.5, TEAL, 600, 'center');
  }
  const score = missionScore(state);
  const rows = [
    [`Rings threaded  ${state.ringsHit} / ${state.mission.rings.length}`, score.ringPoints],
    ['Time bonus', score.timeBonus],
    [`Fuel remaining  ${Math.round(state.plane.fuel)}`, score.fuelBonus],
    [`Hull remaining  ${Math.round(state.plane.hull)}`, score.hullBonus],
    ['Landing', score.landingBonus],
  ];
  rows.forEach(([name, points], i) => {
    const ry = y + 196 + i * 38;
    text(ctx, name, x + 64, ry, 19, 'rgba(247,234,208,0.9)', 600);
    text(ctx, String(points), x + w - 64, ry, 19, INK, 800, 'right');
    ctx.strokeStyle = 'rgba(247,234,208,0.14)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 64, ry + 12); ctx.lineTo(x + w - 64, ry + 12); ctx.stroke();
  });
  text(ctx, 'TOTAL', x + 64, y + 196 + rows.length * 38 + 16, 24, AMBER, 900);
  text(ctx, String(score.total), x + w - 64, y + 196 + rows.length * 38 + 16, 30, AMBER, 900, 'right');
  const hasNext = won && state.missionIndex < MISSIONS.length - 1;
  const label = hasNext ? '▶  NEXT SORTIE  (Enter)' : '↻  FLY AGAIN  (Enter)';
  const bx = view.w / 2 - 190, by = y + h - 88;
  const pulse = 1 + Math.sin(time * 3.2) * 0.012;
  ctx.save();
  ctx.translate(view.w / 2, by + 32);
  ctx.scale(pulse, pulse);
  ctx.beginPath(); ctx.roundRect(-190, -32, 380, 64, 15);
  ctx.fillStyle = '#c65336'; ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, label, 0, 10, 24, '#fff6e0', 900, 'center');
  ctx.restore();
  buttons.push({ id: hasNext ? 'next' : 'again', x: bx, y: by, w: 380, h: 64 });
  return buttons;
}

export function drawTakeoffHint(ctx, view, state) {
  if (state.plane.airborne || state.elapsed > 26) return;
  const msg = state.plane.throttle < 0.85
    ? 'Hold W (or Shift) for full throttle…'
    : state.plane.speed < 46
      ? `Rolling… ${Math.round(state.plane.speed * 1.944)} kt — rotate at 95 kt with ↑`
      : 'Now ↑ — climb away over the river!';
  ctx.font = '800 24px system-ui, sans-serif';
  const w = ctx.measureText(msg).width + 52;
  panel(ctx, view.w / 2 - w / 2, view.h - 252, w, 50, 12);
  text(ctx, msg, view.w / 2, view.h - 219, 24, AMBER, 800, 'center');
}

