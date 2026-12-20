// missions.js — three dawn sorties over the Emberwing valley. Each is a
// ring course with a different job, then a landing back on the home strip.
// Fuel, time and hull turn every sortie into decisions, not just steering.

export const MISSIONS = [
  {
    id: 'first-light',
    name: 'Sortie 1 · First Light Post',
    brief: 'Thread the amber rings up the river and bring the mail home.',
    sky: 'dawn',
    fuel: 100,
    parTime: 150,
    wind: 0,
    rings: [
      { x: 60, y: 240, z: 950, r: 95 },
      { x: 330, y: 300, z: 1750, r: 90 },
      { x: -80, y: 360, z: 2650, r: 90 },
      { x: -560, y: 330, z: 3500, r: 95 },
      { x: -120, y: 290, z: 4400, r: 90 },
      { x: 380, y: 250, z: 3600, r: 90 },
      { x: 240, y: 210, z: 2300, r: 95 },
      { x: 40, y: 180, z: 1200, r: 100 },
    ],
  },
  {
    id: 'canyon-express',
    name: 'Sortie 2 · Canyon Express',
    brief: 'Low, fast and close to the pines. The valley walls are not forgiving.',
    sky: 'morning',
    fuel: 82,
    parTime: 170,
    wind: 3.5,
    rings: [
      { x: -260, y: 190, z: 1100, r: 78 },
      { x: 240, y: 170, z: 2000, r: 74 },
      { x: -420, y: 220, z: 2900, r: 74 },
      { x: 120, y: 200, z: 3800, r: 70 },
      { x: 640, y: 280, z: 4600, r: 78 },
      { x: 900, y: 420, z: 3700, r: 84 },
      { x: 520, y: 300, z: 2500, r: 78 },
      { x: -60, y: 220, z: 1500, r: 84 },
      { x: 30, y: 175, z: 900, r: 92 },
    ],
  },
  {
    id: 'storm-lantern',
    name: 'Sortie 3 · Storm Lantern',
    brief: 'Dusk, a crosswind, and the clinic parcel cannot wait for morning.',
    sky: 'dusk',
    fuel: 74,
    parTime: 190,
    wind: 7,
    rings: [
      { x: 420, y: 320, z: 1300, r: 84 },
      { x: -180, y: 430, z: 2300, r: 80 },
      { x: -760, y: 380, z: 3300, r: 84 },
      { x: -240, y: 300, z: 4500, r: 78 },
      { x: 560, y: 360, z: 5200, r: 84 },
      { x: 980, y: 480, z: 4200, r: 90 },
      { x: 620, y: 320, z: 2900, r: 84 },
      { x: 120, y: 230, z: 1700, r: 90 },
      { x: 20, y: 185, z: 950, r: 96 },
    ],
  },
];

// A one-line hint for the debrief and menu: what makes this sortie bite.
export function missionWarning(mission) {
  if (mission.wind >= 6) return 'Strong crosswind — crab into it on final.';
  if (mission.fuel < 85) return 'Tight fuel — throttle discipline pays.';
  return 'A gentle dawn. Learn the valley, grease the landing.';
}

export function missionScore(state) {
  const ringPoints = state.ringsHit * 1000;
  const timeBonus = Math.max(0, Math.round((state.mission.parTime - state.elapsed) * 12));
  const fuelBonus = Math.round(state.plane.fuel * 6);
  const hullBonus = Math.round(state.plane.hull * 4);
  const landingBonus = state.landingQuality === 'greaser' ? 1500
    : state.landingQuality === 'firm' ? 800
    : state.landingQuality === 'rough' ? 300 : 0;
  return { ringPoints, timeBonus, fuelBonus, hullBonus, landingBonus,
           total: ringPoints + timeBonus + fuelBonus + hullBonus + landingBonus };
}
