// main-loop.js — Emberwing Dawn Run: input, the sortie state machine
// (menu → flying → debrief), ring threading, landings, crashes, particles
// and the render dispatch. Deterministic ?shot=start|play|end scenes let
// the maker photograph the game exactly as it plays.

import { terrainHeight, makeCamera, project, WORLD } from './world-terrain.js';
import { freshPlane, stepPlane, clamp } from './aircraft-physics.js';
import { MISSIONS } from './missions.js';
import { SKIES, drawSky, drawTerrain, drawRunway, drawTownAndTrees,
         drawClouds, drawRings, drawParticles, drawAircraft,
         drawGroundShadow } from './render-scene.js';
import { drawHud, drawTargetGuide } from './hud-instruments.js';
import { drawMenu, drawPause, drawDebrief, drawTakeoffHint } from './screens.js';
import { AudioEngine } from './audio-engine.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const view = { w: canvas.width, h: canvas.height };
const audio = new AudioEngine();
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot'); // start | play | end | null

const state = {
  mode: 'menu', // menu | fly | pause | done
  missionIndex: 0,
  mission: MISSIONS[0],
  plane: freshPlane(),
  nextRing: 0,
  ringsHit: 0,
  elapsed: 0,
  score: 0,
  combo: 0,
  banner: '',
  bannerUntil: 0,
  outcome: '',
  outcomeText: '',
  landingQuality: '',
  groundClearance: 999,
  shake: { x: 0, y: 0, amount: 0 },
  particles: [],
  buttons: [],
  time: 0,
};

const keys = new Set();
const mouse = { down: false, x: 0, y: 0, steerUntil: 0 };

function startMission(index) {
  state.missionIndex = clamp(index, 0, MISSIONS.length - 1);
  state.mission = MISSIONS[state.missionIndex];
  state.plane = freshPlane();
  state.plane.fuel = state.mission.fuel;
  state.plane.y = terrainHeight(state.plane.x, state.plane.z) + 3.2;
  state.nextRing = 0;
  state.ringsHit = 0;
  state.elapsed = 0;
  state.score = 0;
  state.combo = 0;
  state.banner = '';
  state.outcome = '';
  state.outcomeText = '';
  state.landingQuality = '';
  state.particles = [];
  state.mode = 'fly';
}

function endSortie(outcome, text) {
  state.mode = 'done';
  state.outcome = outcome;
  state.outcomeText = text;
  if (outcome === 'landed') audio.fanfare();
  else audio.crash();
}

function readInput(dt) {
  const input = { pitch: 0, roll: 0, throttleDelta: 0 };
  if (keys.has('arrowup')) input.pitch += 1;
  if (keys.has('arrowdown')) input.pitch -= 1;
  if (keys.has('arrowleft') || keys.has('a')) input.roll -= 1;
  if (keys.has('arrowright') || keys.has('d')) input.roll += 1;
  if (keys.has('w')) input.throttleDelta += 1;
  if (keys.has('s')) input.throttleDelta -= 1;
  if (keys.has('shift')) state.plane.throttle = 1;
  if (keys.has('b') && !state.plane.airborne) {
    state.plane.speed = Math.max(0, state.plane.speed - 26 * dt);
  }
  if (mouse.down && performance.now() < mouse.steerUntil) {
    input.roll += clamp((mouse.x / view.w - 0.5) * 2.6, -1, 1);
    input.pitch += clamp((0.5 - mouse.y / view.h) * 2.6, -1, 1);
  }
  input.pitch = clamp(input.pitch, -1, 1);
  input.roll = clamp(input.roll, -1, 1);
  return input;
}

function spawnParticles(x, y, z, count, colour, speed, life, size) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = Math.random() * 0.9;
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * Math.random(),
      vy: up * speed,
      vz: Math.sin(a) * speed * Math.random(),
      life: life * (0.6 + Math.random() * 0.7),
      maxLife: life,
      colour, size: size * (0.7 + Math.random() * 0.8),
      screen: null,
    });
  }
}

function updateParticles(dt, camera) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= 4.5 * dt;
    p.screen = project(camera, view, p.x, p.y, p.z);
    if (p.screen) p.size = clamp(p.size, 1, 26);
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function onRunway(plane) {
  return Math.abs(plane.x - WORLD.runway.x) < WORLD.runway.width * 0.85
      && Math.abs(plane.z - WORLD.runway.z) < WORLD.runway.length / 2 + 30;
}

function handleTouchdown(hit) {
  const plane = state.plane;
  const sink = hit.sinkRate;
  spawnParticles(plane.x, plane.y, plane.z, 26, 'rgba(216,198,160,0.8)', 9, 1.1, 5);
  if (sink > 17 || hit.speed > 96 || Math.abs(plane.roll) > 0.85) {
    plane.hull = 0;
    spawnParticles(plane.x, plane.y + 4, plane.z, 70, 'rgba(255,140,60,0.9)', 20, 1.6, 8);
    state.shake.amount = 16;
    endSortie('crashed', 'She came down too hard. The valley keeps the mail tonight.');
    return;
  }
  const rough = sink > 9 || hit.speed > 72 || !onRunway(plane);
  const damage = rough ? 16 + sink * 1.6 : sink * 0.7;
  plane.hull = Math.max(0, plane.hull - damage);
  state.shake.amount = rough ? 9 : 3.5;
  audio.touchdown(rough);
  if (plane.hull <= 0) {
    endSortie('crashed', 'The undercarriage folded. Walk the mail home.');
    return;
  }
  if (onRunway(plane)) {
    state.landingQuality = sink < 3.4 && hit.speed < 58 ? 'greaser'
      : sink < 7 ? 'firm' : 'rough';
    if (state.nextRing >= state.mission.rings.length) {
      state.banner = 'Touchdown! Roll to a stop…';
      state.bannerUntil = state.time + 3;
    } else {
      state.banner = 'Down safe — but rings remain. Take off again!';
      state.bannerUntil = state.time + 3.4;
    }
  } else {
    state.banner = 'Field landing! Hull hurt — climb out when ready.';
    state.bannerUntil = state.time + 3.4;
  }
}

function updateFlight(dt) {
  const plane = state.plane;
  state.elapsed += dt;
  const input = readInput(dt);
  const ground = terrainHeight(plane.x, plane.z);
  state.groundClearance = plane.y - ground;
  const touchdown = stepPlane(plane, input, dt, state.mission.wind, ground);
  if (touchdown) handleTouchdown(touchdown);
  if (state.mode !== 'fly') return;

  // Exhaust puffs and wingtip vapour at speed.
  if (plane.throttle > 0.25 && Math.random() < 0.75) {
    spawnParticles(plane.x - Math.sin(plane.heading) * 8, plane.y - 1,
                   plane.z - Math.cos(plane.heading) * 8,
                   1, 'rgba(240,235,225,0.5)', 2.2, 0.9, 4);
  }
  if (plane.airborne && plane.speed > 105) {
    state.shake.amount = Math.max(state.shake.amount, 1.1);
  }
  if (plane.stalled) {
    state.shake.amount = Math.max(state.shake.amount, 3.2);
    if (Math.random() < dt * 2.2) audio.stallHorn();
  }
  if (plane.fuel < 18 && plane.fuel > 0 && Math.random() < dt * 0.7) audio.warningBeep();

  // Threading the next ring.
  const ring = state.mission.rings[state.nextRing];
  if (ring && plane.airborne) {
    const dist = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
    if (dist < ring.r * 0.94) {
      state.nextRing += 1;
      state.ringsHit += 1;
      state.combo += 1;
      const gained = 1000 + state.combo * 60;
      state.score += gained;
      state.banner = state.nextRing >= state.mission.rings.length
        ? 'All rings! Land on the home strip ✈'
        : `Ring ${state.ringsHit} threaded  +${gained}`;
      state.bannerUntil = state.time + 2.6;
      spawnParticles(ring.x, ring.y, ring.z, 60, 'rgba(255,196,90,0.95)', 26, 1.3, 6);
      spawnParticles(ring.x, ring.y, ring.z, 30, 'rgba(120,240,220,0.9)', 17, 1.1, 5);
      audio.ringChime(state.combo);
    }
  }

  // Win: every ring flown and rolled to a stop on the strip.
  if (!plane.airborne && onRunway(plane) && plane.speed < 7
      && state.nextRing >= state.mission.rings.length && state.elapsed > 20) {
    endSortie('landed', `${state.mission.name} complete.`);
    return;
  }
  // Stranded: no fuel, no speed, rings still out there.
  if (!plane.airborne && plane.fuel <= 0 && plane.speed < 3 && state.elapsed > 20) {
    endSortie('stranded', 'Out of fuel in the long grass. The mail walks from here.');
    return;
  }
  audio.setFlight(plane.throttle, plane.speed, plane.stalled);
}

function render() {
  const plane = state.plane;
  const sky = SKIES[state.mission.sky];
  const camera = makeCamera(plane);
  state.shake.amount *= 0.88;
  state.shake.x = (Math.random() - 0.5) * state.shake.amount;
  state.shake.y = (Math.random() - 0.5) * state.shake.amount;
  ctx.save();
  ctx.translate(state.shake.x * 0.4, state.shake.y * 0.4);
  drawSky(ctx, view, sky, camera, state.time);
  drawTerrain(ctx, view, camera, sky, state.time);
  drawRunway(ctx, view, camera, state.time);
  drawTownAndTrees(ctx, view, camera, sky);
  drawGroundShadow(ctx, view, camera, plane);
  drawRings(ctx, view, camera, state.mission.rings, state.nextRing, state.time);
  drawClouds(ctx, view, camera, sky, state.time);
  updateParticles(0, camera);
  drawParticles(ctx, state.particles);
  ctx.restore();
  drawAircraft(ctx, view, plane, state.time, state.shake);

  if (state.mode === 'menu') {
    state.buttons = drawMenu(ctx, view, state, state.time);
  } else if (state.mode === 'done') {
    drawHud(ctx, view, state, state.time);
    state.buttons = drawDebrief(ctx, view, state, state.time);
  } else {
    drawHud(ctx, view, state, state.time);
    const ring = state.mission.rings[state.nextRing];
    if (ring) {
      const screenPos = project(camera, view, ring.x, ring.y, ring.z);
      const dist = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
      const bearing = Math.atan2(ring.x - plane.x, ring.z - plane.z);
      drawTargetGuide(ctx, view, screenPos, dist, bearing - plane.heading);
    } else if (state.mode === 'fly') {
      const strip = project(camera, view, WORLD.runway.x, 60, WORLD.runway.z);
      const dist = Math.hypot(plane.x - WORLD.runway.x, plane.z - WORLD.runway.z);
      const bearing = Math.atan2(WORLD.runway.x - plane.x, WORLD.runway.z - plane.z);
      drawTargetGuide(ctx, view, strip, dist, bearing - plane.heading);
    }
    drawTakeoffHint(ctx, view, state);
    if (state.mode === 'pause') drawPause(ctx, view);
    state.buttons = [];
  }
}

// Deterministic scenes for screenshots: same seed, same photograph.
function poseForShot(kind) {
  state.time = 12.34;
  if (kind === 'start') {
    state.missionIndex = 0;
    state.mission = MISSIONS[0];
    Object.assign(state.plane, { x: 240, y: 372, z: -160, heading: -0.16,
      pitch: 0.03, roll: -0.20, speed: 92, throttle: 0.74, fuel: 100,
      hull: 100, airborne: true });
    state.mode = 'menu';
  } else if (kind === 'play') {
    state.missionIndex = 0;
    state.mission = MISSIONS[0];
    Object.assign(state.plane, { x: 26, y: 262, z: 300, heading: 0.05,
      pitch: -0.015, roll: 0.24, speed: 78, throttle: 0.8, fuel: 86,
      hull: 100, airborne: true, verticalSpeed: 3 });
    state.nextRing = 0;
    state.ringsHit = 0;
    state.elapsed = 47;
    state.score = 0;
    state.mode = 'fly';
    state.groundClearance = 220;
  } else if (kind === 'end') {
    state.missionIndex = 0;
    state.mission = MISSIONS[0];
    const groundY = terrainHeight(0, -170) + 3.2;
    Object.assign(state.plane, { x: 0, y: groundY, z: -170, heading: 0.02,
      pitch: 0.01, roll: 0.03, speed: 0, throttle: 0, fuel: 61,
      hull: 94, airborne: false, verticalSpeed: 0 });
    state.nextRing = state.mission.rings.length;
    state.ringsHit = state.mission.rings.length;
    state.elapsed = 131;
    state.score = 8960;
    state.landingQuality = 'greaser';
    state.outcome = 'landed';
    state.outcomeText = 'Sortie 1 · First Light Post complete.';
    state.mode = 'done';
  }
}

let lastStamp = performance.now();
function frame(stamp) {
  const dt = clamp((stamp - lastStamp) / 1000, 0, 0.05);
  lastStamp = stamp;
  if (!shotMode) {
    state.time += dt;
    if (state.mode === 'fly') updateFlight(dt);
    if (state.mode === 'menu') {
      // Gentle scenic drift behind the menu.
      state.plane.heading += dt * 0.016;
      state.plane.x += Math.sin(state.plane.heading) * 26 * dt;
      state.plane.z += Math.cos(state.plane.heading) * 26 * dt;
      state.plane.roll = Math.sin(state.time * 0.24) * 0.22;
      state.plane.y = 330 + Math.sin(state.time * 0.4) * 16;
    }
    const camera = makeCamera(state.plane);
    updateParticles(dt, camera);
  }
  render();
  requestAnimationFrame(frame);
}

function pressButton(id) {
  audio.unlock();
  audio.click();
  if (id.startsWith('mission-')) {
    state.missionIndex = Number(id.slice('mission-'.length));
    state.mission = MISSIONS[state.missionIndex];
  } else if (id === 'takeoff' || id === 'again') {
    startMission(state.missionIndex);
  } else if (id === 'next') {
    startMission(state.missionIndex + 1);
  }
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    event.preventDefault();
  }
  keys.add(key);
  audio.unlock();
  if (state.mode === 'menu') {
    if (key === '1' || key === '2' || key === '3') {
      state.missionIndex = Number(key) - 1;
      state.mission = MISSIONS[state.missionIndex];
      audio.click();
    }
    if (key === 'enter') startMission(state.missionIndex);
  } else if (state.mode === 'done') {
    if (key === 'enter') {
      const next = state.outcome === 'landed' && state.missionIndex < MISSIONS.length - 1;
      startMission(next ? state.missionIndex + 1 : state.missionIndex);
    }
    if (key === 'r') startMission(state.missionIndex);
  } else {
    if (key === 'p' || key === 'escape') {
      state.mode = state.mode === 'pause' ? 'fly' : 'pause';
    }
    if (key === 'r') startMission(state.missionIndex);
  }
  if (key === 'm') {
    const muted = audio.toggleMute();
    state.banner = muted ? 'Engine muted' : 'Engine sound on';
    state.bannerUntil = state.time + 1.6;
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (view.w / rect.width),
    y: (event.clientY - rect.top) * (view.h / rect.height),
  };
}
canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  const point = canvasPoint(event);
  mouse.down = true;
  mouse.x = point.x;
  mouse.y = point.y;
  mouse.steerUntil = performance.now() + 4000;
  const hit = state.buttons.find((b) =>
    point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  if (hit) pressButton(hit.id);
});
canvas.addEventListener('pointermove', (event) => {
  if (!mouse.down) return;
  const point = canvasPoint(event);
  mouse.x = point.x;
  mouse.y = point.y;
  mouse.steerUntil = performance.now() + 4000;
});
window.addEventListener('pointerup', () => { mouse.down = false; });

// Boot: scenic menu pose, or the deterministic screenshot pose.
Object.assign(state.plane, { x: 240, y: 372, z: -160, heading: -0.16,
  pitch: 0.03, roll: -0.2, speed: 92, throttle: 0.74, airborne: true });
if (shotMode) poseForShot(shotMode);
requestAnimationFrame(frame);


