// Teluk Senja Sprint: tuning, track shape, colours and race rules.
// One file holds every number a designer would tweak, so the rest of the
// code reads like rules, not magic constants.
export const STEP = 1 / 60;
export const LAPS = 3;
export const CAR_COUNT = 4;
export const BEST_KEY = 'teluk-senja-sprint-best-lap';

/** Logical view the camera is tuned for; the canvas scales to the window. */
export const VIEW = { width: 1280, height: 720 };

/** The harbour loop, as control points a closed Catmull-Rom spline runs through. */
export const TRACK_POINTS = [
  [620, 520], [1420, 380], [2220, 430], [2820, 660],
  [3060, 1160], [2760, 1620], [2920, 2060], [2300, 2260],
  [1600, 2120], [1300, 1760], [900, 1960], [460, 1700],
  [300, 1160], [360, 800],
];
export const ROAD_HALF_WIDTH = 78;
export const WALL_SLACK = 26;

/** Car physics, in world units (about 3 px = 1 m at the camera's scale). */
export const CAR = {
  length: 46,
  width: 24,
  maxSpeed: 640,
  maxReverse: 170,
  accel: 540,
  brake: 980,
  drag: 0.22,
  offTrackDrag: 2.4,
  offTrackMax: 200,
  grip: 7.5,
  driftGrip: 2.1,
  steerMax: 0.62,
  turnRate: 2.9,
  wallBounce: 0.45,
};

/** km/h shown for a world speed: 640 u/s reads as 246 km/h on the straight. */
export const SPEED_KMH = 0.385;

/** The four cars: the player is the sunset-orange one, AI the other three. */
export const CARS = [
  { name: 'Zeph', color: '#ff7a1a', roof: '#ffd23e', stripe: '#ffffff', skill: 1.0, player: true },
  { name: 'Mira', color: '#19c2b8', roof: '#0d5f6b', stripe: '#e8fffb', skill: 1.03, player: false },
  { name: 'Danu', color: '#e5488f', roof: '#6b0d3d', stripe: '#ffe3f0', skill: 0.99, player: false },
  { name: 'Kala', color: '#8fd41e', roof: '#2c4d05', stripe: '#f2ffd6', skill: 0.96, player: false },
];

/** Night-harbour palette: water, concrete, containers, lamps. */
export const PALETTE = {
  water: '#0a1826',
  waterDeep: '#081221',
  dock: '#1c2733',
  dockLine: '#2c3a48',
  asphalt: '#2b2f36',
  asphaltWear: '#242830',
  edgeWhite: '#e8e6da',
  edgeYellow: '#e8c33c',
  curbRed: '#c23b2e',
  curbWhite: '#e8e6da',
  grass: '#12291d',
  containerA: '#b3541e',
  containerB: '#1e6db3',
  containerC: '#3f7d4e',
  containerD: '#8a6d1f',
  lamp: '#ffb84d',
  lampGlow: 'rgba(255, 184, 77, 0.16)',
};

/** Countdown lights: 3 red, then green. Seconds per light. */
export const COUNTDOWN_STEP = 0.8;
