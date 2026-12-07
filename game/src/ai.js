// Team AI: every outfield player holds one readable state — attack, press,
// defend, support or mark — and the goalkeeper guards its line. The human
// team uses the same states for its off-ball players; only the controlled
// player is driven by input. Difficulty tunes speed, reaction and error.

import {
  CONTROL_RADIUS, DIFFICULTY, GOAL, PASS_SPEED, PITCH, SHOOT_MAX_SPEED,
  SHOOT_MIN_SPEED, TACKLE_COOLDOWN, TACKLE_RADIUS,
} from './config.js';
import { attackGoalX, clamp, dist, kickBall, movePlayer, pitchCenterY } from './physics.js';
import { range } from './random.js';

/** The formation slots (fractions of the pitch) each role starts from. */
const FORMATION = {
  GK: { x: 0.04, y: 0.5 },
  CB: { x: 0.28, y: 0.5 },
  CM: { x: 0.45, y: 0.32 },
  RW: { x: 0.48, y: 0.78 },
  LW: { x: 0.48, y: 0.22 },
  ST: { x: 0.62, y: 0.5 },
};

export function formationSpot(teamIndex, role, yJitter = 0) {
  const slot = FORMATION[role] ?? FORMATION.CM;
  const fx = teamIndex === 0 ? slot.x : 1 - slot.x;
  return { x: PITCH.x + PITCH.w * fx, y: PITCH.y + PITCH.h * (slot.y + yJitter) };
}

/** The nearest outfield player of a team to a point. */
export function nearestOutfield(players, teamIndex, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== teamIndex || p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function goalkeeperSpot(p, ball, diff) {
  const ownGoalX = p.team === 0 ? PITCH.x : PITCH.x + PITCH.w;
  const gx = p.team === 0 ? ownGoalX + 26 : ownGoalX - 26;
  const toward = clamp((ball.y - pitchCenterY()) / (PITCH.h / 2), -1, 1);
  const reach = 52 * diff.gkReach;
  return { x: gx, y: pitchCenterY() + toward * reach };
}

/** One AI decision tick for a player. `controlled` is the human-driven player (or null). */
export function stepAiPlayer(p, ctx, dt) {
  const { ball, carrier, players, random, difficulty, now } = ctx;
  const diff = DIFFICULTY[difficulty];
  p.aiTimer -= dt;
  const myTeamHasBall = carrier && carrier.team === p.team;
  const oppGoalX = attackGoalX(p.team);
  const ownGoalX = attackGoalX(1 - p.team);

  if (p.role === 'GK') {
    p.state = 'defend';
    const spot = goalkeeperSpot(p, ball, diff);
    // A goalkeeper dives at a close, fast ball heading for its goal.
    const ballComing = p.team === 0 ? ball.vx < -260 : ball.vx > 260;
    const close = Math.abs(ball.x - ownGoalX) < 190 && Math.abs(ball.y - pitchCenterY()) < 110;
    if (ballComing && close && ball.z < 50) {
      movePlayer(p, ball.x - p.x, ball.y - p.y, dt, true);
      p.state = 'press';
      return;
    }
    movePlayer(p, spot.x - p.x, spot.y - p.y, dt, false);
    return;
  }

  // With the ball: dribble up the pitch, shoot in range, pass when pressed.
  // Shooting and passing are decisions, made a few times a second, not every step.
  if (carrier === p) {
    p.state = 'attack';
    // A goalkeeper who wins the ball clears it to a teammate at once.
    if (p.role === 'GK') {
      passToTeammate(p, ctx);
      return;
    }
    const distGoal = Math.abs(oppGoalX - p.x);
    const inRange = distGoal < 330 && Math.abs(ball.y - pitchCenterY()) < 190;
    const pressed = players.some(
      (o) => o.team !== p.team && o.role !== 'GK' && dist(o.x, o.y, p.x, p.y) < 70,
    );
    if (p.aiTimer <= 0) {
      p.aiTimer = 0.35 + random() * 0.35;
      if (inRange && random() < 0.18 + (1 - distGoal / 330) * 0.25) {
        const err = (random() - 0.5) * 2 * diff.aiShotError;
        const speed = SHOOT_MIN_SPEED + (p.shot / 100) * (SHOOT_MAX_SPEED - SHOOT_MIN_SPEED) * 0.85;
        kickBall(ball, oppGoalX - p.x, pitchCenterY() + err - p.y, speed, 120 + random() * 160);
        ctx.onKick('shoot', p, speed);
        p.hasBall = false;
        ctx.carrier = null;
        return;
      }
      if (pressed && random() < diff.aiPass) {
        passToTeammate(p, ctx);
        return;
      }
    }
    const pushX = (oppGoalX - p.x) * 0.6;
    const pushY = (pitchCenterY() - p.y) * 0.25 + (p.y < PITCH.y + 90 ? 40 : p.y > PITCH.y + PITCH.h - 90 ? -40 : 0);
    movePlayer(p, pushX, pushY, dt, distGoal > 420);
    return;
  }

  // Without the ball: the nearest chases, the rest hold shape.
  if (myTeamHasBall) {
    // Support: run into space ahead of the carrier, goal-side.
    if (p.aiTimer <= 0) {
      p.aiTimer = diff.aiReact + random() * 0.3;
      const ahead = p.team === 0 ? 1 : -1;
      p.aiTargetX = clamp(p.x + ahead * range(random, 60, 190), PITCH.x + 40, PITCH.x + PITCH.w - 40);
      p.aiTargetY = clamp(p.y + range(random, -130, 130), PITCH.y + 40, PITCH.y + PITCH.h - 40);
      // Keep a lane open: drift away from the carrier's line.
      if (Math.abs(p.aiTargetY - ball.y) < 50) p.aiTargetY += ball.y < pitchCenterY() ? 90 : -90;
    }
    p.state = 'support';
    movePlayer(p, p.aiTargetX - p.x, p.aiTargetY - p.y, dt, false);
    return;
  }

  const chaser = nearestOutfield(players, p.team, ball.x, ball.y);
  if (chaser === p) {
    p.state = 'press';
    movePlayer(p, ball.x - p.x, ball.y - p.y, dt, true);
    // A tackle: close to the ball carrier, with a cooldown, wins the ball.
    if (carrier && carrier.team !== p.team && dist(p.x, p.y, carrier.x, carrier.y) < TACKLE_RADIUS
      && now - p.tackleAt > TACKLE_COOLDOWN && random() < 0.4) {
      p.tackleAt = now;
      carrier.hasBall = false;
      p.hasBall = true;
      ctx.carrier = p;
      ctx.onKick('tackle', p, 0);
    }
    return;
  }

  // Mark: stay goal-side of the nearest opponent, between them and our goal.
  const opp = nearestOpponent(p, players);
  if (opp && dist(p.x, p.y, ball.x, ball.y) < 420) {
    p.state = 'mark';
    const gx = ownGoalX;
    const mx = opp.x + (gx - opp.x) * 0.3;
    const my = opp.y + (pitchCenterY() - opp.y) * 0.3;
    movePlayer(p, mx - p.x, my - p.y, dt, false);
    return;
  }

  // Defend: fall back to formation shape, shifted toward the ball.
  p.state = 'defend';
  const spot = formationSpot(p.team, p.role, 0);
  const shiftX = (ball.x - (PITCH.x + PITCH.w / 2)) * 0.18;
  const shiftY = (ball.y - pitchCenterY()) * 0.22;
  movePlayer(p, spot.x + shiftX - p.x, spot.y + shiftY - p.y, dt, false);
}

function nearestOpponent(p, players) {
  let best = null;
  let bestD = Infinity;
  for (const o of players) {
    if (o.team === p.team) continue;
    const d = dist(p.x, p.y, o.x, o.y);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

/** Pass to the teammate best placed ahead of the passer. */
export function passToTeammate(passer, ctx) {
  const { players, ball, random } = ctx;
  const ahead = passer.team === 0 ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of players) {
    if (mate.team !== passer.team || mate === passer || mate.role === 'GK') continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const forward = dx * ahead;
    if (forward < -30) continue;
    const score = forward * 1.4 - Math.abs(dy) * 0.8 + (mate.role === 'ST' ? 60 : 0) + random() * 40;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  const lead = 0.35;
  const tx = best.x + best.vx * lead;
  const ty = best.y + best.vy * lead;
  kickBall(ball, tx - ball.x, ty - ball.y, PASS_SPEED, 0);
  passer.hasBall = false;
  ctx.carrier = null;
  ctx.onKick('pass', passer, PASS_SPEED);
  return true;
}

/** Give the ball to the nearest player of a team when it goes loose. */
export function tryControl(ball, players, now) {
  if (Math.hypot(ball.vx, ball.vy) > 240 || ball.z > 30) return null;
  let best = null;
  let bestD = CONTROL_RADIUS;
  for (const p of players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) {
    best.hasBall = true;
    return best;
  }
  return null;
}
