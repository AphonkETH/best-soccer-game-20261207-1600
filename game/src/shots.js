// The screenshot scenes behind ?shot=menu|play|goal|end. Each one plays the
// real match forward from a fresh match for a fixed number of steps, steered
// by a simple autopilot (chase the ball, dribble up the pitch, shoot in
// range, pass when pressed), so the frame is what a real game looks like and
// the same seed always gives the same frame. The clock, score and banner of
// each scene are then staged to the moment the scene is meant to show.

import { STEP } from './config.js';
import { attackGoalX, pitchCenterY } from './physics.js';
import { PHASE, createMatch, kickoff, stepMatch } from './match.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_STEPS = 60 * 42;
const GOAL_STEPS = 60 * 55;
const END_STEPS = 60 * 70;

/** The autopilot's human input for one step: chase, dribble, shoot, pass. */
function autopilot(match, random) {
  const ball = match.ball;
  const controlled = match.controlled;
  const human = { dx: 0, dy: 0, sprint: false, passPressed: false, shootReleased: false, shotPower: 0.6, aimY: 0 };
  if (!controlled) return human;
  const goalX = attackGoalX(0);
  if (controlled.hasBall) {
    const distGoal = Math.abs(goalX - controlled.x);
    if (distGoal < 300 && random() < 0.05) {
      human.shootReleased = true;
      human.shotPower = 0.5 + random() * 0.5;
      human.aimY = random() - 0.5;
      return human;
    }
    // Pressed by an opponent: pass it off instead of dribbling into the tackle.
    const pressed = match.players.some(
      (o) => o.team !== 0 && o.role !== 'GK' && Math.hypot(o.x - controlled.x, o.y - controlled.y) < 80,
    );
    if (pressed && random() < 0.06) {
      human.passPressed = true;
      return human;
    }
    if (random() < 0.005) {
      human.passPressed = true;
      return human;
    }
    human.dx = goalX > controlled.x ? 1 : -1;
    human.dy = (pitchCenterY() - controlled.y) * 0.004;
    human.sprint = distGoal > 380;
    return human;
  }
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const len = Math.hypot(dx, dy) || 1;
  human.dx = dx / len;
  human.dy = dy / len;
  human.sprint = len > 260;
  return human;
}

/** Run the match forward, the autopilot driving the human side. */
function simulate(match, steps) {
  for (let i = 0; i < steps; i++) {
    if (match.phase === PHASE.OVER) break;
    stepMatch(match, autopilot(match, match.random), STEP);
  }
}

/**
 * Set `match` to the named scene (menu, play, goal or end; any other name is
 * menu) and return the screen to draw over it.
 */
export function stageShot(name, match) {
  if (name === 'play') {
    simulate(match, PLAY_STEPS);
    if (match.phase !== PHASE.PLAY) kickoff(match, 0);
    match.clockMinutes = 67;
    match.clockSeconds = 12;
    match.half = 2;
    match.score = [1, 0];
    match.phase = PHASE.PLAY;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    simulate(match, GOAL_STEPS);
    match.score = [2, 1];
    match.clockMinutes = 78;
    match.clockSeconds = 41;
    match.half = 2;
    match.phase = PHASE.GOAL;
    match.phaseTimer = 2.6;
    match.banner = 'GOAL! Ember Foxes 2–1';
    match.bannerTimer = 2.6;
    match.scorer = 'Sinta Wulandari';
    match.crowd = 1;
    match.ball.x = 1200;
    match.ball.y = pitchCenterY() + 12;
    match.ball.vx = 0;
    match.ball.vy = 0;
    match.ball.z = 0;
    for (let i = 0; i < 70; i++) {
      match.confetti.push({
        x: 1100 + match.random() * 160,
        y: 240 + match.random() * 160,
        vx: (match.random() - 0.5) * 160,
        vy: -40 - match.random() * 140,
        color: ['#ffd166', '#e8542f', '#ffffff', '#2fae5f'][i % 4],
        life: 1.5 + match.random(),
      });
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    simulate(match, END_STEPS);
    match.score = [3, 2];
    match.clockMinutes = 90;
    match.clockSeconds = 0;
    match.half = 2;
    match.phase = PHASE.OVER;
    match.winner = 0;
    match.scorer = '';
    match.banner = 'FULL TIME — 3–2. Ember Foxes win it.';
    match.bannerTimer = 6;
    match.events = [
      '12:04 — GOAL! Ember Foxes — Sinta Wulandari',
      '38:31 — GOAL! Azure Herons — Nadia Rahman',
      '67:12 — GOAL! Ember Foxes — Dimas Prasetyo',
      '78:41 — GOAL! Ember Foxes — Sinta Wulandari',
      '84:05 — GOAL! Azure Herons — Leo Tanaka',
      'Full time: Ember Foxes 3–2 Azure Herons. Ember Foxes win it.',
    ];
    return { screen: SCREEN_OVER };
  }
  return { screen: SCREEN_TITLE };
}

/** A fresh match for the menu scene, never simulated. */
export function menuMatch() {
  return createMatch({ mode: 'quick', homeId: 'foxes', awayId: 'herons', difficulty: 'pro', seed: 7 });
}
