// Ridge Runner — tuning, sizes, colours and mission text. One place for every number a
// designer would want to change; the physics in world.js and the drawing in render.js read
// from here and nowhere else.
export const STEP = 1 / 60;
export const VIEW = { width: 1280, height: 800, fov: 70 };

// The aircraft: speeds in metres per second, angles in degrees where a name says so.
export const PLANE = {
  minSpeed: 18,
  cruiseSpeed: 62,
  maxSpeed: 96,
  stallSpeed: 30,
  climbRate: 9,
  rollRate: 150,
  pitchRate: 55,
  turnGain: 3.0,
  fuelBurnIdle: 0.05,
  fuelBurnFull: 0.34,
  fuelStart: 100,
  damageHardLanding: 55,
};

// The world: a valley around the origin, a runway down its middle, a lake to the east.
export const WORLD = {
  seed: 20261127,
  terrainCell: 30,
  terrainHalf: 20,
  waterLevel: 4,
  runway: { x: 0, z: 80, length: 600, width: 34, heading: 0, flat: 12 },
  lake: { x: 520, z: -320, rx: 230, rz: 180 },
  treeCount: 150,
  cloudCount: 22,
  cloudMinY: 230,
  cloudMaxY: 380,
};

// The ring course: eight glowing rings along a loop through the valley. Each ring's altitude
// is above the terrain at its spot, so the course rises and falls with the land.
export const RINGS = [
  { x: 0, z: -420, alt: 55, r: 20 },
  { x: 260, z: -260, alt: 70, r: 20 },
  { x: 360, z: 20, alt: 75, r: 20 },
  { x: 210, z: 260, alt: 60, r: 20 },
  { x: -90, z: 360, alt: 65, r: 20 },
  { x: -310, z: 160, alt: 80, r: 20 },
  { x: -360, z: -160, alt: 70, r: 20 },
  { x: -160, z: -360, alt: 55, r: 20 },
];

export const MISSIONS = [
  {
    id: 'rings',
    name: 'Ring Run',
    blurb: 'Fly the loop: 8 rings, in order, as fast as you can.',
    timeLimit: 0,
  },
  {
    id: 'sprint',
    name: 'Canyon Sprint',
    blurb: 'The same 8 rings against the clock — 180 seconds, no second chances.',
    timeLimit: 180,
  },
  {
    id: 'landing',
    name: 'Touchdown',
    blurb: 'Bring her home: line up on the runway and set her down gently.',
    timeLimit: 0,
  },
];

export const SCORES = { ring: 100, mission: 250, landing: 500, timeBonus: 5 };

// Palette: one dusk-valley style across sky, land, aircraft and HUD.
export const PALETTE = {
  skyTop: '#2e5d8f',
  skyMid: '#7fb0d8',
  skyLow: '#f2c98a',
  sun: '#fff3c4',
  terrainLow: '#4a7a3d',
  terrainMid: '#6d8f4a',
  terrainHigh: '#8a7a52',
  terrainRock: '#7d7468',
  terrainSnow: '#e8ecf0',
  water: '#3f7fb8',
  runway: '#3a3f46',
  runwayMark: '#f5f5e8',
  ring: '#ffb020',
  ringNext: '#ffd75e',
  hud: '#eaf6ff',
  hudDim: '#9db8cc',
  hudWarn: '#ff5a4e',
  hudOk: '#7ddc8a',
  planeBody: '#e8e4da',
  planeTrim: '#c23b2e',
  planeGlass: '#9fd4ef',
};

export const BEST_KEY = 'ridge-runner-best';
export const MISSION_KEY = 'ridge-runner-mission';
