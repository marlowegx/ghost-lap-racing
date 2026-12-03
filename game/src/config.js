// GHOST LAP — every tuning number, colour and track point in one place.
// The world is a night city in world units; the renderer scales it to the
// window, so no rule below depends on the screen size. Palette comes from
// the subject: wet night asphalt, amber streetlight, one solid yellow car
// against one transparent cyan ghost.

// Tokens (Hallmark floor: every colour through a token declared here).
export const PALETTE = {
  night: '#070d18',        // sky / void outside the city
  block: '#0e1830',        // city blocks between streets
  blockLit: '#13203c',     // a lit block face
  windowAmber: '#ffc44d',
  windowCyan: '#59e3ff',
  curb: '#4a5c80',         // road edge
  asphalt: '#1d2a42',      // road surface
  asphaltInner: '#223350',
  centreDash: '#ffd23f',
  edgeLine: '#dfe8f5',
  player: '#ffd23f',       // the one solid car: yellow
  ghost: '#59e3ff',        // the ghost: transparent cyan
  deltaGood: '#2fe38c',    // ahead of the ghost
  deltaBad: '#ff5d5d',     // behind the ghost
  ink: '#eef3f8',
  muted: '#93a5bb',
  panel: '#0b1220',
  headlight: '#ffe9a8',
  taillight: '#ff4d4d',
  chevron: '#ffd23f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Logical canvas size the HUD is laid out against. */
export const VIEW = { width: 1280, height: 720 };

/** A 3-lap race against your own best lap. */
export const RACE_LAPS = 3;

/** Road half-width in world units. */
export const ROAD_HALF = 62;

/** Car body, in world units (top-down). */
export const CAR = {
  length: 42,
  width: 22,
  accel: 470,        // world units / s^2
  brake: 820,
  reverseAccel: 300,
  maxSpeed: 640,
  maxReverse: 170,
  drag: 0.10,        // per second, gentle
  offroadDrag: 1.15, // per second, heavy
  offroadMax: 250,
  steerRate: 3.4,    // rad/s at full lock, scaled by speed
  driftSpeed: 320,   // above this, hard steering slides
  grip: 6.0,         // lateral velocity decay per second
  driftGrip: 1.6,    // ...while drifting
};

/** Two autopilot paces. The ghost drives the cautious one; the player's
 *  staged lap drives the committed one, so the cover delta is a real
 *  measured gap between two different laps, never an invented number. */
export const GHOST_PACE = { speedFactor: 0.88 };
export const PLAYER_PACE = { speedFactor: 1.0, aggressive: true };

/** Countdown lights: seconds per light, then GO. */
export const COUNTDOWN = { lightSeconds: 0.7, goSeconds: 0.9 };

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'ghost-lap.best';

/**
 * The night-city circuit, closed loop, clockwise. Start/finish sits on the
 * long straight at the bottom; the hairpin at the top-right is the corner
 * the cover duel happens in. Points are Catmull-Rom control points.
 */
export const TRACK_POINTS = [
  { x: 320, y: 1180 },
  { x: 900, y: 1180 },
  { x: 1520, y: 1180 },
  { x: 1960, y: 1100 },
  { x: 2160, y: 860 },
  { x: 2060, y: 560 },   // hairpin, top-right
  { x: 1760, y: 400 },
  { x: 1420, y: 470 },   // S-curve
  { x: 1160, y: 300 },
  { x: 800, y: 350 },
  { x: 510, y: 560 },
  { x: 360, y: 820 },
  { x: 300, y: 1010 },
];

/** World bounds the camera clamps to (track plus margin). */
export const WORLD = { minX: 80, minY: 80, maxX: 2380, maxY: 1400 };
