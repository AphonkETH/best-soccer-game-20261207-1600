// Ball and player movement: friction, dribbling, tackles, posts, and the
// lines. Nothing here knows about score or screens; match.js owns those.

import {
  BALL_FRICTION, BALL_MAX_SPEED, BALL_R, DRIBBLE_OFFSET, GOAL, PITCH,
  PLAYER_R, PLAYER_SPEED, SPRINT_SPEED, STAMINA,
} from './config.js';

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A fresh player on the pitch: position, velocity, stamina, role. */
export function makePlayer(teamIndex, def, x, y) {
  return {
    team: teamIndex,
    name: def.name,
    num: def.num,
    role: def.role,
    pace: def.pace,
    shot: def.shot,
    staminaMax: def.stamina,
    x, y, vx: 0, vy: 0,
    dirX: teamIndex === 0 ? 1 : -1, dirY: 0,
    stamina: def.stamina,
    hasBall: false,
    tackleAt: -99,
    state: 'support',
    aiTimer: 0,
    aiTargetX: x, aiTargetY: y,
  };
}

/** A fresh ball at the centre spot, still. */
export function makeBall() {
  return { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, vx: 0, vy: 0, z: 0, vz: 0 };
}

export function pitchCenterY() {
  return PITCH.y + PITCH.h / 2;
}

export function goalYRange() {
  return { top: pitchCenterY() - GOAL.halfHeight, bottom: pitchCenterY() + GOAL.halfHeight };
}

/** Which goal a team attacks: team 0 attacks right, team 1 attacks left. */
export function attackGoalX(teamIndex) {
  return teamIndex === 0 ? PITCH.x + PITCH.w : PITCH.x;
}

/** Move a player by a direction vector for one step, with stamina and sprint. */
export function movePlayer(p, dx, dy, dt, sprinting) {
  const len = Math.hypot(dx, dy);
  if (len < 0.01) {
    p.vx = 0;
    p.vy = 0;
    p.stamina = Math.min(p.staminaMax, p.stamina + STAMINA.regen * dt);
    return;
  }
  const nx = dx / len;
  const ny = dy / len;
  const tired = p.stamina < STAMINA.tiredBelow;
  const paceFactor = 0.75 + (p.pace / 100) * 0.5;
  let speed = PLAYER_SPEED * paceFactor;
  if (sprinting && p.stamina > 0 && !tired) {
    speed = SPRINT_SPEED * paceFactor;
    p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
  } else {
    p.stamina = Math.min(p.staminaMax, p.stamina + STAMINA.regen * dt * 0.6);
  }
  if (tired) speed *= 0.82;
  p.vx = nx * speed;
  p.vy = ny * speed;
  p.x = clamp(p.x + p.vx * dt, PITCH.x - GOAL.depth, PITCH.x + PITCH.w + GOAL.depth);
  p.y = clamp(p.y + p.vy * dt, PITCH.y, PITCH.y + PITCH.h);
  p.dirX = nx;
  p.dirY = ny;
}

/** Advance the ball one step: friction, height arc, posts, and the lines. */
export function stepBall(ball, dt) {
  const damp = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 1400 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
      ball.vx *= 0.6;
      ball.vy *= 0.6;
    }
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL_MAX_SPEED) {
    ball.vx = (ball.vx / speed) * BALL_MAX_SPEED;
    ball.vy = (ball.vy / speed) * BALL_MAX_SPEED;
  }
}

/** Kick the ball in a direction at a speed, with an optional lift. */
export function kickBall(ball, dirX, dirY, speed, lift = 0) {
  const len = Math.hypot(dirX, dirY) || 1;
  ball.vx = (dirX / len) * speed;
  ball.vy = (dirY / len) * speed;
  ball.vz = lift;
  if (lift > 0) ball.z = Math.max(ball.z, 1);
}

/** Keep the ball inside the pitch walls, bouncing off the posts. Returns 'goal' with the team index, or null. */
export function resolveBallBounds(ball) {
  const { top, bottom } = goalYRange();
  const inMouth = ball.y > top && ball.y < bottom;

  // Goal lines: inside the mouth a low crossing is a goal; a high ball sails over the bar.
  if (ball.x < PITCH.x) {
    if (inMouth && ball.z < 40) return { goal: 1 };
    if (inMouth) return { out: 'over' };
    ball.x = PITCH.x;
    ball.vx = Math.abs(ball.vx) * 0.45;
  }
  if (ball.x > PITCH.x + PITCH.w) {
    if (inMouth && ball.z < 40) return { goal: 0 };
    if (inMouth) return { out: 'over' };
    ball.x = PITCH.x + PITCH.w;
    ball.vx = -Math.abs(ball.vx) * 0.45;
  }
  if (ball.y < PITCH.y) {
    ball.y = PITCH.y;
    ball.vy = Math.abs(ball.vy) * 0.45;
  }
  if (ball.y > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h;
    ball.vy = -Math.abs(ball.vy) * 0.45;
  }
  // Goal posts: the two mouth corners bounce the ball back.
  for (const px of [PITCH.x, PITCH.x + PITCH.w]) {
    for (const py of [top, bottom]) {
      const d = dist(ball.x, ball.y, px, py);
      if (d < BALL_R + 5 && d > 0.01) {
        const nx = (ball.x - px) / d;
        const ny = (ball.y - py) / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.7;
          ball.vy *= 0.7;
        }
        ball.x = px + nx * (BALL_R + 5);
        ball.y = py + ny * (BALL_R + 5);
      }
    }
  }
  return null;
}

/** Push overlapping players apart, gently: at most ~1.5 px a step each, so the
 *  pack never stacks into one dot but separation can never pin a player to a wall. */
export function separatePlayers(players) {
  const maxPush = 1.5;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 4;
      if (d > 0.01 && d < min) {
        const push = Math.min((min - d) / 2, maxPush);
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/** The ball sticks a step ahead of its carrier while dribbling. */
export function dribbleBall(ball, carrier) {
  ball.x = carrier.x + carrier.dirX * DRIBBLE_OFFSET;
  ball.y = carrier.y + carrier.dirY * DRIBBLE_OFFSET;
  ball.vx = carrier.vx * 0.9;
  ball.vy = carrier.vy * 0.9;
  ball.z = 0;
  ball.vz = 0;
}
