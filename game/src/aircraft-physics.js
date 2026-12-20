// aircraft-physics.js — the Emberwing mail plane: a forgiving but honest
// little taildragger. Throttle makes speed, speed makes lift, bank makes
// turns, and slow-plus-nose-high makes the wing let go.

export function freshPlane() {
  return {
    x: 0, y: 34, z: -260,
    heading: 0, pitch: 0, roll: 0,
    speed: 0,            // metres per second
    throttle: 0,         // 0..1
    fuel: 100, hull: 100,
    airborne: false, stalled: false,
    verticalSpeed: 0,
  };
}

const GRAVITY_PULL = 9.8;
export const STALL_SPEED = 34;      // m/s; below this the wing quits
export const CRUISE_SPEED = 88;
export const MAX_SPEED = 138;

// input: { pitch: -1..1 (positive = nose up), roll: -1..1, throttleDelta }
export function stepPlane(plane, input, dt, wind, groundHeight) {
  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  plane.fuel = Math.max(0, plane.fuel - plane.throttle * dt * 0.62);

  const authority = clamp(plane.speed / 70, 0.55, 1.15);
  const targetRoll = input.roll * 1.05;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.4);
  const targetPitch = input.pitch * 0.46;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 3.4 * authority);

  // Engine thrust against drag; climbing bleeds speed, diving gains it.
  const thrust = plane.throttle * 27;
  const drag = 0.0031 * plane.speed * plane.speed + 1.2;
  const gravityAlongPath = Math.sin(plane.pitch) * GRAVITY_PULL * 1.55;
  plane.speed = clamp(plane.speed + (thrust - drag - gravityAlongPath) * dt, 0, MAX_SPEED + 26);

  plane.stalled = plane.airborne && plane.speed < STALL_SPEED;
  if (plane.stalled) {
    plane.pitch += (-0.42 - plane.pitch) * Math.min(1, dt * 2.2); // nose drops
    plane.roll += Math.sin(performance.now() * 0.012) * dt * 0.35; // wing rock
  }

  // Banked turn: rate grows with bank, shrinks with speed.
  if (plane.airborne) {
    plane.heading += Math.tan(clamp(plane.roll, -1.1, 1.1)) * (GRAVITY_PULL / Math.max(38, plane.speed)) * dt * 1.9;
  } else if (plane.speed > 4) {
    plane.heading += input.roll * dt * 0.22; // rudder steering on the roll
  }

  const ch = Math.cos(plane.heading), sh = Math.sin(plane.heading);
  const climb = plane.airborne
    ? Math.sin(plane.pitch) * plane.speed - (plane.stalled ? 13 : 0)
    : 0;
  plane.verticalSpeed = climb;
  plane.x += (sh * Math.cos(plane.pitch) * plane.speed + wind) * dt;
  plane.z += ch * Math.cos(plane.pitch) * plane.speed * dt;
  plane.y += climb * dt;

  // Liftoff and touchdown against the ground under the wheels.
  const floor = groundHeight + 3.2;
  if (!plane.airborne && plane.speed > 46 && plane.pitch > 0.05) {
    plane.airborne = true;
    plane.y = floor + 1.4; // wheels leave the strip this frame
  }
  if (plane.y <= floor && climb <= 1) {
    const wasAirborne = plane.airborne;
    plane.y = floor;
    if (wasAirborne) {
      plane.airborne = false;
      return { touchedDown: true, sinkRate: -climb, speed: plane.speed };
    }
    if (plane.pitch < 0) plane.pitch *= 0.6;
  }
  return null;
}

export function speedKnots(plane) { return plane.speed * 1.944; }
export function altitudeFeet(plane) { return Math.max(0, (plane.y - 30) * 3.281); }

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function headingDegrees(plane) {
  const deg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  return Math.round(deg);
}
export function compassPoint(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(deg / 45) % 8];
}
