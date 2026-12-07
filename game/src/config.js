// Floodlight Cup — every tuning number, team and player in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch rectangle, inside the stands. Goals sit on its left and right edges. */
export const PITCH = { x: 70, y: 90, w: 1140, h: 540 };
export const GOAL = { halfHeight: 72, depth: 26 };
export const BALL_R = 9;
export const PLAYER_R = 18;

/** One game minute lasts this many real seconds: a 90-minute match is 135 s. */
export const SECONDS_PER_GAME_MINUTE = 1.5;
export const MATCH_MINUTES = 90;
export const EXTRA_TIME_MINUTES = 30;

/** Movement and ball tuning. */
export const PLAYER_SPEED = 265;
export const SPRINT_SPEED = 345;
export const GK_SPEED = 300;
export const BALL_FRICTION = 1.15; // exponential damping per second while rolling
export const BALL_MAX_SPEED = 980;
export const SHOOT_MIN_SPEED = 520;
export const SHOOT_MAX_SPEED = 940;
export const PASS_SPEED = 620;
export const DRIBBLE_OFFSET = 20;
export const CONTROL_RADIUS = 24;
export const TACKLE_RADIUS = 34;
export const TACKLE_COOLDOWN = 1.1;

/** Stamina: sprinting drains, standing and jogging refill. */
export const STAMINA = { max: 100, sprintDrain: 26, regen: 9, tiredBelow: 25 };

/** How the three difficulties tune the AI. */
export const DIFFICULTY = {
  amateur: { label: 'Amateur', aiSpeed: 0.82, aiReact: 0.5, aiShotError: 70, gkReach: 0.8, aiPass: 0.45 },
  pro: { label: 'Pro', aiSpeed: 0.95, aiReact: 0.28, aiShotError: 48, gkReach: 1.0, aiPass: 0.65 },
  legend: { label: 'Legend', aiSpeed: 1.06, aiReact: 0.14, aiShotError: 30, gkReach: 1.2, aiPass: 0.8 },
};

/** The four ways to play. */
export const MODES = {
  quick: { label: 'Quick Match', blurb: 'One match, 90 minutes.' },
  cup: { label: 'Floodlight Cup', blurb: 'Semi-final, then the final.' },
  shootout: { label: 'Penalty Shootout', blurb: 'Five kicks each.' },
  free: { label: 'Free Play', blurb: 'No clock, no whistle.' },
};

/** Eight neighbourhood clubs. The player always starts as the Ember Foxes. */
export const TEAMS = [
  {
    id: 'foxes', name: 'Ember Foxes', short: 'FOX', home: true,
    kit: '#e8542f', kitTrim: '#ffd166', socks: '#7a1f0e', skin: '#f2c49b',
    players: [
      { name: 'Rafi Kurnia', num: 1, role: 'GK', pace: 72, shot: 40, stamina: 88 },
      { name: 'Dimas Prasetyo', num: 7, role: 'RW', pace: 91, shot: 84, stamina: 86 },
      { name: 'Sinta Wulandari', num: 10, role: 'ST', pace: 88, shot: 93, stamina: 82 },
      { name: 'Agus Wijaya', num: 4, role: 'CB', pace: 76, shot: 62, stamina: 90 },
      { name: 'Larasati Dewi', num: 8, role: 'CM', pace: 84, shot: 78, stamina: 92 },
    ],
  },
  {
    id: 'herons', name: 'Azure Herons', short: 'HER',
    kit: '#2f7fe8', kitTrim: '#bfe3ff', socks: '#123a6e', skin: '#e8b98a',
    players: [
      { name: 'Maya Chen', num: 1, role: 'GK', pace: 74, shot: 38, stamina: 86 },
      { name: 'Leo Tanaka', num: 8, role: 'CM', pace: 86, shot: 80, stamina: 90 },
      { name: 'Nadia Rahman', num: 9, role: 'ST', pace: 90, shot: 92, stamina: 84 },
      { name: 'Omar Haddad', num: 5, role: 'CB', pace: 78, shot: 60, stamina: 91 },
      { name: 'Felix Braun', num: 11, role: 'LW', pace: 92, shot: 82, stamina: 85 },
    ],
  },
  {
    id: 'gulls', name: 'Golden Gulls', short: 'GUL',
    kit: '#f2b705', kitTrim: '#3a2e00', socks: '#8a6d00', skin: '#d9a06b',
    players: [
      { name: 'Tomas Rivera', num: 1, role: 'GK', pace: 70, shot: 42, stamina: 84 },
      { name: 'Aisha Bello', num: 9, role: 'ST', pace: 89, shot: 90, stamina: 83 },
      { name: 'Jonas Lind', num: 6, role: 'CM', pace: 82, shot: 74, stamina: 89 },
      { name: 'Petra Novak', num: 3, role: 'CB', pace: 75, shot: 58, stamina: 92 },
      { name: 'Kofi Mensah', num: 7, role: 'RW', pace: 93, shot: 81, stamina: 86 },
    ],
  },
  {
    id: 'badgers', name: 'Iron Badgers', short: 'BAD',
    kit: '#6b7280', kitTrim: '#f97316', socks: '#1f2937', skin: '#c98d5f',
    players: [
      { name: 'Ivan Petrov', num: 1, role: 'GK', pace: 71, shot: 40, stamina: 87 },
      { name: 'Greta Hoff', num: 10, role: 'ST', pace: 87, shot: 91, stamina: 81 },
      { name: 'Sam Okafor', num: 8, role: 'CM', pace: 83, shot: 76, stamina: 90 },
      { name: 'Lena Fischer', num: 4, role: 'CB', pace: 77, shot: 61, stamina: 93 },
      { name: 'Diego Costa', num: 11, role: 'LW', pace: 90, shot: 83, stamina: 84 },
    ],
  },
  {
    id: 'sharks', name: 'Coral Sharks', short: 'SHA',
    kit: '#ff6b81', kitTrim: '#0f3b4c', socks: '#7a1030', skin: '#f0c297',
    players: [
      { name: 'Nina Petrova', num: 1, role: 'GK', pace: 73, shot: 39, stamina: 85 },
      { name: 'Ryu Sato', num: 9, role: 'ST', pace: 91, shot: 89, stamina: 82 },
      { name: 'Elena Rossi', num: 7, role: 'RW', pace: 88, shot: 80, stamina: 87 },
      { name: 'Marco Diaz', num: 5, role: 'CB', pace: 79, shot: 63, stamina: 90 },
      { name: 'Zoe Kim', num: 6, role: 'CM', pace: 85, shot: 77, stamina: 91 },
    ],
  },
  {
    id: 'wolves', name: 'Mist Wolves', short: 'WOL',
    kit: '#14b8a6', kitTrim: '#e2e8f0', socks: '#0f766e', skin: '#e5b184',
    players: [
      { name: 'Anders Berg', num: 1, role: 'GK', pace: 72, shot: 41, stamina: 88 },
      { name: 'Hana Yuki', num: 10, role: 'ST', pace: 89, shot: 92, stamina: 83 },
      { name: 'Pavel Orlov', num: 8, role: 'CM', pace: 84, shot: 78, stamina: 89 },
      { name: 'Sara Lima', num: 3, role: 'CB', pace: 76, shot: 59, stamina: 91 },
      { name: 'Theo Marsh', num: 11, role: 'LW', pace: 92, shot: 84, stamina: 85 },
    ],
  },
  {
    id: 'falcons', name: 'Solar Falcons', short: 'FAL',
    kit: '#f59e0b', kitTrim: '#7c2d12', socks: '#451a03', skin: '#d8a878',
    players: [
      { name: 'Omar Sy', num: 1, role: 'GK', pace: 74, shot: 40, stamina: 86 },
      { name: 'Ivy Chen', num: 9, role: 'ST', pace: 90, shot: 91, stamina: 84 },
      { name: 'Lucas Meyer', num: 7, role: 'RW', pace: 91, shot: 82, stamina: 86 },
      { name: 'Anya Volkov', num: 4, role: 'CB', pace: 78, shot: 62, stamina: 92 },
      { name: 'Ben Osei', num: 6, role: 'CM', pace: 85, shot: 75, stamina: 90 },
    ],
  },
  {
    id: 'vipers', name: 'Violet Vipers', short: 'VIP',
    kit: '#8b5cf6', kitTrim: '#fde68a', socks: '#4c1d95', skin: '#eec39a',
    players: [
      { name: 'Lara Novak', num: 1, role: 'GK', pace: 71, shot: 38, stamina: 87 },
      { name: 'Kai Tanaka', num: 10, role: 'ST', pace: 88, shot: 90, stamina: 82 },
      { name: 'Mila Horvat', num: 8, role: 'CM', pace: 83, shot: 79, stamina: 91 },
      { name: 'Noah Webb', num: 5, role: 'CB', pace: 77, shot: 60, stamina: 90 },
      { name: 'Rosa Silva', num: 11, role: 'LW', pace: 90, shot: 83, stamina: 85 },
    ],
  },
];

export function teamById(id) {
  return TEAMS.find((t) => t.id === id) ?? TEAMS[0];
}

export const PALETTE = {
  night: '#0b1020',
  stand: '#141a2e',
  pitchA: '#2fae5f',
  pitchB: '#2a9e55',
  line: '#eaf7ee',
  hud: '#10182b',
  hudEdge: '#2b3a55',
  text: '#f4f7fb',
  muted: '#9aa8c0',
  gold: '#ffd166',
  ball: '#ffffff',
  shadow: 'rgba(0,0,0,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'floodlight-cup.best';
