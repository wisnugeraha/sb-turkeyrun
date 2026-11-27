// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
// Turkey Run: a side-scrolling escape runner. The turkey auto-runs to the right; the world
// scrolls left. Jump over fences, hay bales, ovens and pumpkins; duck under the swinging
// carving knives. Reach 1000 m and the turkey is free.
export const FIELD = { width: 1280, height: 720, groundY: 620 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Distance (metres) the turkey must cover to escape the farm and win. */
export const WIN_DISTANCE = 1000;

export const PLAYER = {
  x: 230,
  width: 64,
  height: 58,
  duckHeight: 34,
  jumpVelocity: 1180,
  doubleJumpVelocity: 900,
  gravity: 2300,
  invulnerable: 1.6,
};

export const RUN = {
  baseSpeed: 380,
  speedPerLevel: 34,
  maxSpeed: 730,
  /** Pixels of scroll per metre of distance. */
  pxPerMetre: 50,
};

/** The farmer: how far behind the turkey he starts, and how much closer each hit brings him. */
export const FARMER = { startGap: 175, lungePerHit: 55, minGap: 28 };

export const LIVES = 3;

/** Seconds of play per level, and the last level: speeds and spawn rates stop growing there. */
export const LEVEL = { seconds: 15, max: 10 };

export const OBSTACLE = {
  minGap: 330,
  maxGap: 640,
  gapShrinkPerLevel: 22,
};

export const PICKUP = {
  cornPoints: 10,
  drumstickPoints: 25,
  interval: 1.15,
  intervalJitter: 0.9,
};

export const POOL_SIZE = 96;

export const PALETTE = {
  backdrop: '#1c1410',
  // Sky gradient stops shift with the time of day (afternoon -> sunset -> dusk).
  skyTop: ['#7ec8f2', '#f2a65e', '#3b2a5e'],
  skyBottom: ['#dff3ff', '#ffd9a0', '#7a4a6e'],
  sun: ['#ffe9a3', '#ff8c42', '#f4f1de'],
  hillFar: ['#8fbf7f', '#c98a4b', '#4a3560'],
  hillNear: ['#6da85e', '#a86a35', '#3a2a4e'],
  ground: ['#b98a4e', '#a06a35', '#5e4632'],
  groundDark: ['#8a6234', '#7a4e26', '#46301f'],
  grass: ['#5da24a', '#7a8a3a', '#3f5a3a'],
  barn: '#a63d2f',
  barnRoof: '#7e2c22',
  player: '#8a5230',
  playerDark: '#6b3d22',
  tail: ['#a0522d', '#d2691e', '#e8a33c', '#c96a2e'],
  head: '#e8e2d5',
  wattle: '#e5534b',
  beak: '#f2a93b',
  knife: '#d7dde6',
  knifeEdge: '#f4f7fb',
  handle: '#5a3a22',
  rope: '#c9b18a',
  corn: '#f2c94c',
  cornHusk: '#5da24a',
  drumstick: '#a8642f',
  bone: '#f4ede0',
  oven: '#3a3f4a',
  ovenGlow: '#ff7a2a',
  fence: '#8a6234',
  hay: '#e0b64f',
  pumpkin: '#e07b28',
  pumpkinDark: '#b85c14',
  farmerShirt: '#4a7ec2',
  farmerOveralls: '#3a5a8a',
  farmerSkin: '#e8b98a',
  farmerHat: '#e0c25a',
  panel: 'rgba(24, 16, 10, 0.92)',
  panelEdge: '#e8a33c',
  text: '#fff6e8',
  muted: '#d8c9a8',
  danger: '#ff5a4a',
  gold: '#ffd34d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'turkey-run.best';
export const BEST_DIST_KEY = 'turkey-run.best-distance';
