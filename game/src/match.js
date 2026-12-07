// The match: teams, score, clock, kickoff, goals, full time, extra time,
// penalties and the Floodlight Cup bracket. Physics and AI live elsewhere;
// this file decides what a goal means and what happens next.

import {
  DIFFICULTY, EXTRA_TIME_MINUTES, GOAL, MATCH_MINUTES, MODES, PITCH,
  SECONDS_PER_GAME_MINUTE, STEP, TACKLE_COOLDOWN, TEAMS, teamById,
} from './config.js';
import { createRandom, pick, range } from './random.js';
import { attackGoalX, dribbleBall, kickBall, makeBall, makePlayer, movePlayer, pitchCenterY, resolveBallBounds, separatePlayers, stepBall } from './physics.js';
import { formationSpot, nearestOutfield, passToTeammate, stepAiPlayer, tryControl } from './ai.js';

export const PHASE = {
  MENU: 'menu',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  DEADBALL: 'deadball',
  FULLTIME: 'fulltime',
  EXTRATIME: 'extratime',
  PENALTIES: 'penalties',
  OVER: 'over',
};

/** A penalty shootout: five rounds each, then sudden death. */
export function createShootout(random) {
  return {
    round: 1,
    kicks: { 0: [], 1: [] },
    turn: 0,
    aimX: 0,
    aimY: 0,
    state: 'aim', // aim | run | done
    timer: 0,
    message: '',
    keeperDive: 0,
    ballX: 0,
    ballY: 0,
    ballMoving: false,
    scored: null,
    random,
  };
}

/** A fresh match between two teams in a mode. */
export function createMatch({ mode = 'quick', homeId = 'foxes', awayId = 'herons', difficulty = 'pro', seed = 1, cupRound = '' } = {}) {
  const random = createRandom(seed);
  const home = teamById(homeId);
  const away = teamById(awayId);
  const match = {
    mode,
    modeLabel: MODES[mode].label,
    cupRound,
    difficulty,
    diff: DIFFICULTY[difficulty],
    random,
    home,
    away,
    score: [0, 0],
    clockMinutes: 0,
    clockSeconds: 0,
    half: 1,
    phase: PHASE.KICKOFF,
    phaseTimer: 1.2,
    kickoffTeam: 0,
    lastEvent: '',
    banner: '',
    bannerTimer: 0,
    scorer: null,
    ball: makeBall(),
    players: [],
    carrier: null,
    controlled: null,
    now: 0,
    events: [],
    crowd: 0,
    confetti: [],
    shootout: null,
    extraTime: false,
    winner: null,
    cup: null,
    stats: { shots: [0, 0], passes: [0, 0], tackles: [0, 0], saves: [0, 0] },
    onEvent: () => {},
  };
  placeTeams(match);
  if (mode === 'shootout') {
    match.phase = PHASE.PENALTIES;
    match.shootout = createShootout(random);
    setupPenaltyKick(match);
  }
  return match;
}

function placeTeams(match) {
  const { home, away, random } = match;
  match.players = [];
  for (let t = 0; t < 2; t++) {
    const team = t === 0 ? home : away;
    team.players.forEach((def, i) => {
      const spot = formationSpot(t, def.role, (random() - 0.5) * 0.06);
      match.players.push(makePlayer(t, def, spot.x, spot.y));
    });
  }
  match.ball = makeBall();
  match.carrier = null;
  match.controlled = null;
}

/** Line both teams up for a kickoff, the kicking team at the centre. */
export function kickoff(match, teamIndex) {
  placeTeams(match);
  match.kickoffTeam = teamIndex;
  const kicker = match.players.find((p) => p.team === teamIndex && p.role === 'ST');
  const mid = match.players.find((p) => p.team === teamIndex && p.role === 'CM');
  if (kicker && mid) {
    kicker.x = PITCH.x + PITCH.w / 2 - 30;
    kicker.y = pitchCenterY();
    mid.x = PITCH.x + PITCH.w / 2 + 30;
    mid.y = pitchCenterY() + 24;
  }
  match.ball.x = PITCH.x + PITCH.w / 2;
  match.ball.y = pitchCenterY();
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.z = 0;
  match.phase = PHASE.KICKOFF;
  match.phaseTimer = 1.0;
  if (kicker) {
    kicker.hasBall = true;
    match.carrier = kicker;
  }
}

/** The clock as a string: 67:12, with the half beside it. */
export function clockText(match) {
  const total = Math.floor(match.clockMinutes);
  const mins = String(total).padStart(2, '0');
  const secs = String(Math.floor(match.clockSeconds)).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function halfText(match) {
  if (match.mode === 'free') return 'FREE PLAY';
  if (match.phase === PHASE.PENALTIES) return 'PENALTIES';
  if (match.extraTime) return match.clockMinutes >= 105 ? 'ET 2ND HALF' : 'ET 1ST HALF';
  return match.half === 1 ? '1ST HALF' : '2ND HALF';
}

function logEvent(match, text) {
  match.events.push(`${clockText(match)} — ${text}`);
  if (match.events.length > 40) match.events.shift();
  match.lastEvent = text;
}

function celebrate(match, text) {
  match.banner = text;
  match.bannerTimer = 2.6;
  match.crowd = 1;
  match.onEvent('goal');
  for (let i = 0; i < 90; i++) {
    match.confetti.push({
      x: match.ball.x + range(match.random, -60, 60),
      y: match.ball.y + range(match.random, -40, 40),
      vx: range(match.random, -90, 90),
      vy: range(match.random, -160, -20),
      color: pick(match.random, ['#ffd166', '#e8542f', '#2f7fe8', '#ffffff', '#2fae5f']),
      life: range(match.random, 1.2, 2.4),
    });
  }
}

function onGoal(match, scoringTeam) {
  match.score[scoringTeam] += 1;
  const scorer = match.carrier ?? match.players.find((p) => p.team === scoringTeam && p.role === 'ST');
  match.scorer = scorer ? scorer.name : '';
  const team = scoringTeam === 0 ? match.home : match.away;
  logEvent(match, `GOAL! ${team.name} — ${match.scorer}`);
  celebrate(match, `GOAL! ${team.name} ${match.score[0]}–${match.score[1]}`);
  match.phase = PHASE.GOAL;
  match.phaseTimer = 2.8;
  match.carrier = null;
  match.restartTeam = 1 - scoringTeam;
  // Golden goal: in extra time the next goal wins the tie outright.
  match.goldenGoal = match.extraTime;
  for (const p of match.players) p.hasBall = false;
}

function endOfMatch(match) {
  if (match.score[0] === match.score[1] && match.mode === 'cup') {
    if (!match.extraTime) {
      match.extraTime = true;
      match.clockMinutes = 90;
      match.phase = PHASE.EXTRATIME;
      match.phaseTimer = 1.6;
      match.banner = 'EXTRA TIME — GOLDEN GOAL';
      match.bannerTimer = 2.4;
      match.onEvent('whistle');
      logEvent(match, 'Full time — level. Extra time begins.');
      return;
    }
    startPenalties(match, 'The final is level after extra time.');
    return;
  }
  if (match.score[0] === match.score[1] && match.mode === 'quick') {
    startPenalties(match, 'Level after 90 minutes — penalties decide it.');
    return;
  }
  finishMatch(match);
}

function finishMatch(match) {
  match.phase = PHASE.OVER;
  match.scorer = '';
  match.winner = match.score[0] > match.score[1] ? 0 : match.score[0] < match.score[1] ? 1 : null;
  const home = match.home.name;
  const away = match.away.name;
  const result = match.winner === null ? 'It ends level.' : `${match.winner === 0 ? home : away} win it.`;
  match.banner = `FULL TIME — ${match.score[0]}–${match.score[1]}. ${result}`;
  match.bannerTimer = 6;
  match.onEvent('whistle');
  logEvent(match, `Full time: ${home} ${match.score[0]}–${match.score[1]} ${away}. ${result}`);
}

function startPenalties(match, reason) {
  match.phase = PHASE.PENALTIES;
  match.shootout = createShootout(match.random);
  match.banner = reason;
  match.bannerTimer = 2.4;
  setupPenaltyKick(match);
  logEvent(match, reason);
}

function setupPenaltyKick(match) {
  const s = match.shootout;
  const kickerTeam = s.turn;
  placeTeams(match);
  const kicker = match.players.find((p) => p.team === kickerTeam && p.role === 'ST');
  const keeper = match.players.find((p) => p.team === 1 - kickerTeam && p.role === 'GK');
  const goalX = attackGoalX(kickerTeam);
  const gx = kickerTeam === 0 ? goalX - 190 : goalX + 190;
  if (kicker) {
    kicker.x = gx;
    kicker.y = pitchCenterY();
  }
  if (keeper) {
    keeper.x = kickerTeam === 0 ? PITCH.x + PITCH.w - 14 : PITCH.x + 14;
    keeper.y = pitchCenterY();
  }
  match.ball.x = gx;
  match.ball.y = pitchCenterY();
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.z = 0;
  s.aimX = 0;
  s.aimY = 0;
  s.state = 'aim';
  s.timer = 0;
  s.scored = null;
  s.ballMoving = false;
  s.message = kickerTeam === 0
    ? 'Your kick — aim with the arrows, Space to shoot.'
    : `${match.away.name} to take their kick…`;
}

/** Resolve one penalty kick once the ball stops. */
function resolvePenalty(match) {
  const s = match.shootout;
  const kickerTeam = s.turn;
  const goalX = attackGoalX(kickerTeam);
  const crossed = kickerTeam === 0 ? match.ball.x >= goalX - 4 : match.ball.x <= goalX + 4;
  const inMouth = Math.abs(match.ball.y - pitchCenterY()) < GOAL.halfHeight - 4;
  const scored = crossed && inMouth && match.ball.z < 46;
  s.scored = scored;
  s.kicks[kickerTeam].push(scored);
  if (scored) {
    match.score[kickerTeam] += 1;
    s.message = kickerTeam === 0 ? 'SCORED! Top corner stuff.' : `${match.away.name} score.`;
    celebrate(match, 'PENALTY SCORED!');
  } else {
    s.message = kickerTeam === 0 ? 'Saved! The keeper read it.' : 'Saved! Your keeper read it.';
    match.stats.saves[1 - kickerTeam] += 1;
    match.onEvent('save');
  }
  logEvent(match, `Penalty ${s.round} ${kickerTeam === 0 ? match.home.short : match.away.short}: ${scored ? 'scored' : 'saved'}`);
  s.state = 'done';
  s.timer = 0;
}

function nextPenalty(match) {
  const s = match.shootout;
  const a = s.kicks[0].filter(Boolean).length;
  const b = s.kicks[1].filter(Boolean).length;
  const ra = 5 - s.kicks[0].length;
  const rb = 5 - s.kicks[1].length;
  // Early decision: one side cannot be caught.
  if (s.kicks[0].length >= 3 && s.kicks[1].length >= 3) {
    if (a > b + rb || b > a + ra) return finishShootout(match);
  }
  if (s.kicks[0].length === 5 && s.kicks[1].length === 5) {
    if (a !== b) return finishShootout(match);
    s.round += 1; // Sudden death: one kick each per round.
  }
  s.turn = 1 - s.turn;
  setupPenaltyKick(match);
}

function finishShootout(match) {
  const a = match.shootout.kicks[0].filter(Boolean).length;
  const b = match.shootout.kicks[1].filter(Boolean).length;
  match.winner = a > b ? 0 : 1;
  match.phase = PHASE.OVER;
  match.banner = `PENALTIES ${a}–${b} — ${match.winner === 0 ? match.home.name : match.away.name} WIN!`;
  match.bannerTimer = 6;
  match.onEvent('goal');
  logEvent(match, `Penalties ${a}–${b}. ${match.winner === 0 ? match.home.name : match.away.name} win the shootout.`);
}

/** The human takes a penalty: aim with the arrows, Space shoots. */
export function takePenaltyKick(match, aimX, aimY) {
  const s = match.shootout;
  if (!s || s.state !== 'aim' || s.turn !== 0) return;
  const goalX = attackGoalX(0);
  const targetY = pitchCenterY() + aimY * (GOAL.halfHeight - 14);
  const err = (match.random() - 0.5) * 26;
  match.ball.vx = 760;
  match.ball.vy = ((targetY + err) - match.ball.y) * 2.4;
  match.ball.vz = 120 + Math.abs(aimY) * 120;
  s.ballMoving = true;
  s.state = 'run';
  s.keeperDive = Math.sign(targetY - pitchCenterY()) * (0.5 + match.random() * 0.5);
  match.stats.shots[0] += 1;
  match.onEvent('kick', 0.9);
}

/** The AI takes a penalty after a short pause. */
function aiPenaltyKick(match) {
  const s = match.shootout;
  const goalX = attackGoalX(1);
  const aim = (match.random() - 0.5) * 2;
  const targetY = pitchCenterY() + aim * (GOAL.halfHeight - 16);
  match.ball.vx = -760;
  match.ball.vy = ((targetY + (match.random() - 0.5) * 40) - match.ball.y) * 2.4;
  match.ball.vz = 120 + Math.abs(aim) * 120;
  s.ballMoving = true;
  s.state = 'run';
  // The human keeper guesses: a dive in the right direction saves it.
  s.keeperDive = (match.random() - 0.5) * 2;
  match.stats.shots[1] += 1;
  match.onEvent('kick', 0.9);
}

/** One fixed simulation step of the match. `human` carries this frame's input. */
export function stepMatch(match, human, dt) {
  match.now += dt;
  if (match.bannerTimer > 0) match.bannerTimer -= dt;
  if (match.crowd > 0) match.crowd = Math.max(0, match.crowd - dt * 0.35);
  for (const c of match.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 260 * dt;
    c.life -= dt;
  }
  match.confetti = match.confetti.filter((c) => c.life > 0);

  if (match.phase === PHASE.PENALTIES) {
    stepPenalties(match, human, dt);
    return;
  }
  if (match.phase === PHASE.OVER || match.phase === PHASE.MENU) return;

  if (match.phase === PHASE.KICKOFF || match.phase === PHASE.EXTRATIME) {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) match.phase = PHASE.PLAY;
    return;
  }
  if (match.phase === PHASE.GOAL) {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) {
      if (match.goldenGoal) {
        match.goldenGoal = false;
        finishMatch(match);
        return;
      }
      match.phase = PHASE.DEADBALL;
      match.phaseTimer = 0.4;
    }
    return;
  }
  if (match.phase === PHASE.DEADBALL) {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) kickoff(match, match.restartTeam ?? 1 - match.kickoffTeam);
    return;
  }

  // PLAY: the clock runs, the ball moves, players decide.
  const minutes = dt / SECONDS_PER_GAME_MINUTE;
  match.clockMinutes += minutes;
  match.clockSeconds += (minutes % 1) * 60;
  if (match.clockSeconds >= 60) {
    match.clockSeconds -= 60;
  }
  if (match.clockMinutes >= 45 && match.half === 1 && !match.extraTime) {
    match.half = 2;
    match.clockMinutes = 45;
    logEvent(match, 'Half time — the Foxes regroup.');
    kickoff(match, 1 - match.kickoffTeam);
    return;
  }
  const limit = match.mode === 'free' ? Infinity : match.extraTime ? MATCH_MINUTES + EXTRA_TIME_MINUTES : MATCH_MINUTES;
  if (match.mode !== 'free' && match.clockMinutes >= limit) {
    match.clockMinutes = limit;
    endOfMatch(match);
    return;
  }

  stepPlay(match, human, dt);
}

function stepPlay(match, human, dt) {
  const { ball, players, random } = match;

  // The human drives the nearest outfield Fox to the ball.
  if (!match.controlled || match.controlled.hasBall === false && match.carrier) {
    const candidate = nearestOutfield(players, 0, ball.x, ball.y);
    if (candidate && candidate !== match.controlled) match.controlled = candidate;
  }
  const controlled = match.controlled;

  for (const p of players) {
    if (p === controlled) continue;
    stepAiPlayer(p, aiContext(match), dt);
  }

  // Human input: move, sprint, pass, charge a shot — and tackle by running into the carrier.
  if (controlled && human) {
    movePlayer(controlled, human.dx, human.dy, dt, human.sprint);
    if (controlled.hasBall) dribbleBall(ball, controlled);
    // A tackle: run into the opposing carrier and win the ball.
    if (match.carrier && match.carrier.team !== 0
      && Math.hypot(controlled.x - match.carrier.x, controlled.y - match.carrier.y) < 34
      && match.now - controlled.tackleAt > TACKLE_COOLDOWN && random() < 0.4) {
      controlled.tackleAt = match.now;
      match.carrier.hasBall = false;
      controlled.hasBall = true;
      match.carrier = controlled;
      match.stats.tackles[0] += 1;
      match.onEvent('tackle', 0);
    }
    if (human.passPressed && controlled.hasBall) {
      passToTeammate(controlled, aiContext(match));
      match.stats.passes[0] += 1;
    }
    if (human.shootReleased && controlled.hasBall) {
      const power = human.shotPower ?? 0.5;
      const goalX = attackGoalX(0);
      const aimY = pitchCenterY() + (human.aimY ?? 0) * 60 + (random() - 0.5) * (1 - power) * 60;
      const speed = 520 + power * 420;
      kickBall(ball, goalX - ball.x, aimY - ball.y, speed, 100 + power * 220);
      controlled.hasBall = false;
      match.carrier = null;
      match.stats.shots[0] += 1;
      match.onEvent('kick', power);
    }
  }

  // A loose ball can be won by whoever reaches it first.
  if (!match.carrier) {
    const won = tryControl(ball, players, match.now);
    if (won) match.carrier = won;
  } else {
    dribbleBall(ball, match.carrier);
  }

  stepBall(ball, dt);
  // Goalkeeper save: a loose, fast ball heading for the goal, close to the
  // keeper, is parried away. A dribbled ball is never a save, and one shot
  // earns at most one save a second.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  for (const gk of players) {
    if (gk.role !== 'GK') continue;
    const goalX = gk.team === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const towardGoal = gk.team === 0 ? ball.vx < -350 : ball.vx > 350;
    const nearLine = Math.abs(ball.x - goalX) < 160;
    const inReach = Math.abs(ball.y - gk.y) < 58 && ball.z < 50;
    const cooled = match.now - (gk.saveAt ?? -99) > 1.0;
    if (!match.carrier && towardGoal && nearLine && inReach && cooled && ballSpeed > 350 && random() < 0.5) {
      gk.saveAt = match.now;
      ball.vx = -ball.vx * 0.35 + (random() - 0.5) * 140;
      ball.vy = (random() - 0.5) * 520;
      ball.vz = 160;
      match.stats.saves[gk.team] += 1;
      match.onEvent('save');
      break;
    }
  }
  const result = resolveBallBounds(ball);
  if (result && result.goal !== undefined) {
    onGoal(match, result.goal);
    return;
  }
  if (result && result.out === 'over') {
    logEvent(match, 'Over the bar — goal kick.');
    match.phase = PHASE.DEADBALL;
    match.phaseTimer = 0.8;
    match.carrier = null;
    for (const p of players) p.hasBall = false;
    return;
  }
  separatePlayers(players);
}

function aiContext(match) {
  return {
    ball: match.ball,
    // The carrier lives on the match: reads and writes here must reach it,
    // or a kicked ball is dribbled straight back to its carrier.
    get carrier() {
      return match.carrier;
    },
    set carrier(v) {
      match.carrier = v;
    },
    players: match.players,
    random: match.random,
    difficulty: match.difficulty,
    now: match.now,
    onKick(type, p, speed) {
      if (type === 'shoot') match.stats.shots[p.team] += 1;
      if (type === 'pass') match.stats.passes[p.team] += 1;
      if (type === 'tackle') match.stats.tackles[p.team] += 1;
      match.onEvent(type === 'shoot' ? 'kick' : type, speed);
    },
  };
}

function stepPenalties(match, human, dt) {
  const s = match.shootout;
  if (!s) return;
  const keeper = match.players.find((p) => p.team === 1 - s.turn && p.role === 'GK');
  // The keeper dives toward the ball's side once the kick is struck.
  if (s.ballMoving && keeper) {
    keeper.y += s.keeperDive * 420 * dt;
    keeper.y = Math.max(PITCH.y + 60, Math.min(PITCH.y + PITCH.h - 60, keeper.y));
  }
  if (s.state === 'aim' && s.turn === 1) {
    s.timer += dt;
    if (s.timer > 1.1) aiPenaltyKick(match);
    return;
  }
  if (s.state === 'aim') {
    s.aimX = human ? human.dx : 0;
    s.aimY = human ? human.dy : 0;
    if (human && human.shootReleased) takePenaltyKick(match, s.aimX, s.aimY);
    return;
  }
  if (s.state === 'run') {
    stepBall(match.ball, dt);
    const moving = Math.hypot(match.ball.vx, match.ball.vy) > 60;
    const pastLine = s.turn === 0 ? match.ball.x >= attackGoalX(0) - 2 : match.ball.x <= attackGoalX(1) + 2;
    const keeperGotIt = keeper && Math.hypot(keeper.x - match.ball.x, keeper.y - match.ball.y) < 34 && match.ball.z < 46;
    if (keeperGotIt) {
      match.ball.vx *= -0.3;
      match.ball.vy *= -0.3;
      s.scored = false;
      s.kicks[s.turn].push(false);
      s.message = s.turn === 0 ? 'Saved! The keeper read it.' : 'Saved! Your keeper read it.';
      match.stats.saves[1 - s.turn] += 1;
      match.onEvent('save');
      s.state = 'done';
      s.timer = 0;
      return;
    }
    if (!moving || pastLine || match.ball.x < PITCH.x - 40 || match.ball.x > PITCH.x + PITCH.w + 40) {
      resolvePenalty(match);
    }
    return;
  }
  if (s.state === 'done') {
    s.timer += dt;
    if (s.timer > 1.6) nextPenalty(match);
  }
}

/** Simulate a match the player is not in (the other cup semi-final). */
export function simulateResult(random, home, away) {
  const a = Math.floor(range(random, 0, 3.4));
  const b = Math.floor(range(random, 0, 3.2));
  return { home, away, score: [a, b], winner: a === b ? (random() < 0.5 ? 0 : 1) : a > b ? 0 : 1 };
}

/** Build the cup bracket around the player's semi-final. */
export function createCup(random) {
  const other = simulateResult(random, TEAMS[2], TEAMS[3]);
  return {
    semi1: { home: TEAMS[0], away: TEAMS[1], played: false, score: null },
    semi2: { home: other.home, away: other.away, played: true, score: other.score, winner: other.winner },
    final: null,
  };
}
