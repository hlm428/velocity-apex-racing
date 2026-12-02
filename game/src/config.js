// Velocity Apex — tuning, track shape and driver roster.
// One job: every number the rest of the game reads, in one place.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TOTAL_LAPS = 3;

// Closed-loop centreline control points (world units). The loop runs
// clockwise from the long bottom straight: hairpin on the right, an
// S-bend across the top, a sweeper down the left side. The list starts
// mid-straight so the start/finish line sits on straight asphalt.
export const TRACK_POINTS = [
  [1300, 1450],
  [2050, 1400],
  [2380, 1150],
  [2300, 820],
  [1950, 640],
  [1650, 820],
  [1350, 620],
  [1000, 780],
  [650, 560],
  [320, 750],
  [240, 1100],
  [350, 1450],
];

export const TRACK_HALF_WIDTH = 62;
export const TRACK_SAMPLES = 800;

// Nitro pads sit on the two straights (fractions of lap length).
export const NITRO_PADS = [0.06, 0.52];

// Checkpoints that stop corner-cutting (fractions of lap length).
export const GATES = [0.25, 0.5, 0.75];

// Player physics (speeds in world px per second).
export const PLAYER = {
  accel: 430,
  brake: 760,
  reverseMax: 150,
  maxSpeed: 560,
  nitroMaxSpeed: 730,
  drag: 0.32,
  grassDrag: 1.9,
  grassMaxSpeed: 230,
  turnRate: 3.1,
  driftSpeed: 380,
  nitroSeconds: 2.2,
  maxCharges: 2,
};

// Display speed: world px/s * this = km/h shown on the HUD.
export const KMH = 0.45;

// AI roster: name, colour, base pace, cornering skill.
export const DRIVERS = [
  { name: 'YOU', color: '#ffb300', dark: '#c68400', number: 7, skill: 1.0, isPlayer: true },
  { name: 'SCARLET', color: '#e53935', dark: '#9e1b18', number: 21, skill: 1.02, isPlayer: false },
  { name: 'AZURE', color: '#1e88e5', dark: '#0d4f92', number: 44, skill: 0.99, isPlayer: false },
  { name: 'VIOLET', color: '#8e24aa', dark: '#571366', number: 88, skill: 0.965, isPlayer: false },
];

export const AI_BASE_SPEED = 428;
export const AI_CORNER_SLOW = 0.5;

// Dusk palette.
export const PALETTE = {
  grassA: '#1d4d2b',
  grassB: '#173d22',
  asphalt: '#2e3238',
  asphaltEdge: '#454b54',
  curbRed: '#d43d2a',
  curbWhite: '#f2ede2',
  lineWhite: '#e8e6df',
  skyTop: '#2b1a4e',
  skyMid: '#7a2d5e',
  skyLow: '#e2703a',
  hudPanel: 'rgba(12, 12, 24, 0.72)',
  hudText: '#ffffff',
  hudAccent: '#ffb300',
  hudDim: '#b9c0cc',
};
