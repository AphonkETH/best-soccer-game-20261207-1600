// Drawing only: match state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred. The pitch, the
// stands, the floodlights, the players, the ball, the scoreboard and the
// menus are all drawn here; the game logic never draws.

import { FONT, GOAL, MODES, PALETTE, PITCH, PLAYER_R, TEAMS, teamById } from './config.js';
import { createRandom } from './random.js';
import { goalYRange, pitchCenterY } from './physics.js';
import { PHASE, clockText, halfText } from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_CUP = 'cup';

const W = 1280;
const H = 720;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let buttons = [];

  // The crowd never moves: one seeded scatter of dots per stand, drawn every frame.
  const crowd = [];
  {
    const rng = createRandom(20261207);
    const cols = ['#ffd166', '#f4f7fb', '#e8542f', '#2f7fe8', '#2fae5f', '#c084fc'];
    for (let i = 0; i < 420; i++) {
      const side = i % 2 === 0 ? 'top' : 'bottom';
      crowd.push({
        x: 20 + rng() * (W - 40),
        y: side === 'top' ? 8 + rng() * 52 : H - 60 + rng() * 52,
        r: 2 + rng() * 2.5,
        color: cols[Math.floor(rng() * cols.length)],
        wave: rng() * Math.PI * 2,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / W, height / H);
    view.x = (width - W * view.scale) / 2;
    view.y = (height - H * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`.trim());
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawStands(match, now) {
    context.fillStyle = PALETTE.night;
    context.fillRect(0, 0, W, H);
    // Floodlight glow in the four corners.
    for (const [lx, ly] of [[40, 30], [W - 40, 30], [40, H - 30], [W - 40, H - 30]]) {
      const g = context.createRadialGradient(lx, ly, 4, lx, ly, 150);
      g.addColorStop(0, 'rgba(255,244,200,0.5)');
      g.addColorStop(1, 'rgba(255,244,200,0)');
      context.fillStyle = g;
      context.fillRect(lx - 150, ly - 150, 300, 300);
      context.fillStyle = '#fff8dc';
      context.beginPath();
      context.arc(lx, ly, 7, 0, Math.PI * 2);
      context.fill();
    }
    // The crowd, waving harder after a goal.
    const cheer = match ? match.crowd : 0;
    for (const c of crowd) {
      const bob = cheer > 0 ? Math.sin(now * 9 + c.wave) * 3 * cheer : 0;
      context.fillStyle = c.color;
      context.beginPath();
      context.arc(c.x, c.y + bob, c.r, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    // Mowing stripes.
    for (let i = 0; i < 10; i++) {
      context.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      context.fillRect(PITCH.x + (PITCH.w / 10) * i, PITCH.y, PITCH.w / 10, PITCH.h);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.w / 2, pitchCenterY(), 74, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.w / 2, pitchCenterY(), 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const left of [true, false]) {
      const x = left ? PITCH.x : PITCH.x + PITCH.w;
      const dir = left ? 1 : -1;
      context.strokeRect(left ? x : x - 150, pitchCenterY() - 150, 150 * dir, 300);
      context.strokeRect(left ? x : x - 62, pitchCenterY() - 82, 62 * dir, 164);
      // Penalty spot and corner arcs.
      context.beginPath();
      context.arc(x + dir * 104, pitchCenterY(), 4, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(left ? PITCH.x : PITCH.x + PITCH.w, left ? PITCH.y : PITCH.y, 14, left ? 0 : Math.PI / 2, left ? Math.PI / 2 : Math.PI);
      context.stroke();
      context.beginPath();
      context.arc(left ? PITCH.x : PITCH.x + PITCH.w, left ? PITCH.y + PITCH.h : PITCH.y + PITCH.h, 14, left ? -Math.PI / 2 : Math.PI, left ? 0 : Math.PI * 1.5);
      context.stroke();
    }
  }

  function drawGoals() {
    const { top, bottom } = goalYRange();
    for (const left of [true, false]) {
      const x = left ? PITCH.x : PITCH.x + PITCH.w;
      const gx = left ? x - GOAL.depth : x;
      context.fillStyle = 'rgba(255,255,255,0.14)';
      context.fillRect(gx, top, GOAL.depth, bottom - top);
      context.strokeStyle = '#ffffff';
      context.lineWidth = 4;
      context.strokeRect(gx, top, GOAL.depth, bottom - top);
      // Net mesh.
      context.strokeStyle = 'rgba(255,255,255,0.45)';
      context.lineWidth = 1;
      for (let ny = top + 12; ny < bottom; ny += 12) {
        context.beginPath();
        context.moveTo(gx, ny);
        context.lineTo(gx + GOAL.depth, ny);
        context.stroke();
      }
      for (let nx = gx + 8; nx < gx + GOAL.depth; nx += 8) {
        context.beginPath();
        context.moveTo(nx, top);
        context.lineTo(nx, bottom);
        context.stroke();
      }
    }
  }

  function drawPlayer(p, controlled, now) {
    const kit = p.role === 'GK' ? '#facc15' : (p.team === 0 ? '#e8542f' : '#2f7fe8');
    // Shadow.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(p.x + 2, p.y + PLAYER_R - 3, PLAYER_R, 5, 0, 0, Math.PI * 2);
    context.fill();
    // Body: kit circle, trim ring, number.
    context.fillStyle = kit;
    context.beginPath();
    context.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = '#ffffff';
    context.font = `bold 13px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(p.num), p.x, p.y + 0.5);
    // Facing tick.
    context.strokeStyle = 'rgba(255,255,255,0.9)';
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(p.x, p.y);
    context.lineTo(p.x + p.dirX * (PLAYER_R + 5), p.y + p.dirY * (PLAYER_R + 5));
    context.stroke();
    // Ball carrier ring.
    if (p.hasBall) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2);
      context.stroke();
    }
    // Controlled player: gold ring, name and YOU tag.
    if (p === controlled) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER_R + 9, 0, Math.PI * 2);
      context.stroke();
      text('YOU', p.x, p.y - PLAYER_R - 14, 11, PALETTE.gold, 'center', 'bold');
    }
    // Readable AI state over the pressing attacker and the ball carrier's marker.
    if (p !== controlled && (p.state === 'press' || p.state === 'attack')) {
      text(p.state.toUpperCase(), p.x, p.y - PLAYER_R - 8, 10, 'rgba(255,255,255,0.75)', 'center', 'bold');
    }
    void now;
  }

  function drawBall(ball) {
    const lift = ball.z * 0.4;
    const shadowScale = Math.max(0.4, 1 - ball.z / 220);
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x, ball.y + 5, 9 * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, 8, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#1f2937';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#1f2937';
    context.beginPath();
    context.arc(ball.x, ball.y - lift, 2.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawConfetti(match) {
    for (const c of match.confetti) {
      context.globalAlpha = Math.max(0, Math.min(1, c.life));
      context.fillStyle = c.color;
      context.fillRect(c.x - 3, c.y - 3, 6, 6);
    }
    context.globalAlpha = 1;
  }

  function drawHud(match, ui) {
    // Top bar: kits, names, score, clock.
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, W, 64);
    context.fillStyle = PALETTE.hudEdge;
    context.fillRect(0, 64, W, 2);
    const home = match.home;
    const away = match.away;
    context.fillStyle = home.kit;
    context.beginPath();
    context.arc(36, 32, 13, 0, Math.PI * 2);
    context.fill();
    text(home.name.toUpperCase(), 58, 40, 20, PALETTE.text, 'left', 'bold');
    context.fillStyle = away.kit;
    context.beginPath();
    context.arc(W - 36, 32, 13, 0, Math.PI * 2);
    context.fill();
    text(away.name.toUpperCase(), W - 58, 40, 20, PALETTE.text, 'right', 'bold');
    text(`${match.score[0]} — ${match.score[1]}`, W / 2, 40, 30, PALETTE.text, 'center', 'bold');
    text(clockText(match), W / 2 - 150, 40, 22, PALETTE.gold, 'center', 'bold');
    text(halfText(match), W / 2 + 150, 40, 15, PALETTE.muted, 'center', 'bold');
  }

  function drawMeters(match, ui) {
    const c = match.controlled;
    if (c && match.phase === PHASE.PLAY) {
      // Stamina block, bottom left, on its own dark pill so it reads over the crowd.
      context.fillStyle = 'rgba(8,12,24,0.6)';
      roundRect(14, H - 62, 200, 52, 10);
      context.fill();
      text('STAMINA', 24, H - 44, 12, PALETTE.muted, 'left', 'bold');
      context.fillStyle = 'rgba(0,0,0,0.45)';
      roundRect(24, H - 38, 180, 12, 6);
      context.fill();
      const frac = Math.max(0, c.stamina / c.staminaMax);
      context.fillStyle = frac < 0.25 ? '#ef4444' : frac < 0.55 ? '#f59e0b' : '#34d399';
      roundRect(24, H - 38, 180 * frac, 12, 6);
      context.fill();
      text(c.name, 24, H - 14, 13, PALETTE.text, 'left', 'bold');
    }
    // Shot power while charging.
    if (ui.shotCharging && match.phase === PHASE.PLAY) {
      const w = 260;
      const x = (W - w) / 2;
      text('SHOT POWER', W / 2, H - 66, 13, PALETTE.gold, 'center', 'bold');
      context.fillStyle = 'rgba(0,0,0,0.5)';
      roundRect(x, H - 58, w, 14, 7);
      context.fill();
      const p = Math.min(1, ui.shotPower);
      context.fillStyle = p > 0.75 ? '#ef4444' : p > 0.4 ? '#f59e0b' : '#34d399';
      roundRect(x, H - 58, w * p, 14, 7);
      context.fill();
    }
    text('Move WASD/Arrows · Space shoot (hold) · X pass · Shift sprint · P pause · M sound', W / 2, H - 14, 13, 'rgba(255,255,255,0.55)', 'center');
  }

  function drawBanner(match) {
    if (match.bannerTimer <= 0 || !match.banner) return;
    const alpha = Math.min(1, match.bannerTimer);
    context.globalAlpha = alpha;
    context.fillStyle = 'rgba(10,14,26,0.72)';
    context.fillRect(0, 250, W, 92);
    text(match.banner, W / 2, 310, 40, PALETTE.gold, 'center', 'bold');
    if (match.scorer) text(`Scored by ${match.scorer}`, W / 2, 336, 18, PALETTE.text, 'center');
    context.globalAlpha = 1;
  }

  function drawPenaltyOverlay(match) {
    const s = match.shootout;
    if (!s) return;
    const a = s.kicks[0].filter(Boolean).length;
    const b = s.kicks[1].filter(Boolean).length;
    text(`PENALTIES — ${match.home.short} ${a} : ${b} ${match.away.short}   (Round ${s.round})`, W / 2, 120, 20, PALETTE.text, 'center', 'bold');
    // Kick dots.
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < 5; i++) {
        const done = s.kicks[t][i] !== undefined;
        const x = W / 2 - 120 + t * 190 + i * 24;
        context.fillStyle = !done ? 'rgba(255,255,255,0.25)' : s.kicks[t][i] ? '#34d399' : '#ef4444';
        context.beginPath();
        context.arc(x, 142, 8, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (s.message) text(s.message, W / 2, 178, 18, PALETTE.gold, 'center', 'bold');
    if (s.state === 'aim' && s.turn === 0) {
      // Aim reticle inside the goal mouth.
      const gy = pitchCenterY() + s.aimY * (GOAL.halfHeight - 14);
      const gx = PITCH.x + PITCH.w - 14;
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(gx, gy, 12, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(gx - 18, gy);
      context.lineTo(gx + 18, gy);
      context.moveTo(gx, gy - 18);
      context.lineTo(gx, gy + 18);
      context.stroke();
    }
  }

  function drawButton(b, hover) {
    context.fillStyle = b.primary ? '#e8542f' : hover ? '#2b3a55' : '#1d2740';
    roundRect(b.x, b.y, b.w, b.h, 10);
    context.fill();
    context.strokeStyle = b.primary ? '#ffd166' : '#2b3a55';
    context.lineWidth = 2;
    context.stroke();
    if (b.sub) {
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 - 4, 20, PALETTE.text, 'center', 'bold');
      text(b.sub, b.x + b.w / 2, b.y + b.h / 2 + 20, 12, PALETTE.muted, 'center');
    } else {
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 7, 20, PALETTE.text, 'center', 'bold');
    }
  }

  function drawTitle(match, ui) {
    drawStands(null, ui.now);
    drawPitch();
    drawGoals();
    // Dim the pitch behind the title.
    context.fillStyle = 'rgba(8,12,24,0.55)';
    context.fillRect(0, 0, W, H);
    text('FLOODLIGHT CUP', W / 2, 128, 64, '#ffd166', 'center', 'bold');
    text('The neighbourhood final under the lights — five-a-side, ninety minutes, one cup.', W / 2, 162, 18, PALETTE.text, 'center');
    buttons = [];
    const modes = ['quick', 'cup', 'shootout', 'free'];
    modes.forEach((m, i) => {
      const b = { id: `mode:${m}`, label: MODES[m].label, sub: MODES[m].blurb, x: 120 + i * 272, y: 210, w: 252, h: 76, primary: ui.mode === m };
      buttons.push(b);
      drawButton(b, ui.hover === b.id);
    });
    // Difficulty row.
    text('DIFFICULTY', W / 2, 330, 14, PALETTE.muted, 'center', 'bold');
    ['amateur', 'pro', 'legend'].forEach((d, i) => {
      const b = { id: `diff:${d}`, label: d[0].toUpperCase() + d.slice(1), x: 430 + i * 150, y: 344, w: 130, h: 48, primary: ui.difficulty === d };
      buttons.push(b);
      drawButton(b, ui.hover === b.id);
    });
    // Opponent picker.
    const opp = teamById(ui.opponentId);
    text('OPPONENT', W / 2, 436, 14, PALETTE.muted, 'center', 'bold');
    const prev = { id: 'opp:prev', label: '‹', x: 440, y: 448, w: 56, h: 52 };
    const next = { id: 'opp:next', label: '›', x: 784, y: 448, w: 56, h: 52 };
    buttons.push(prev, next);
    drawButton(prev, ui.hover === prev.id);
    drawButton(next, ui.hover === next.id);
    context.fillStyle = opp.kit;
    context.font = `bold 22px ${FONT}`;
    const nameWidth = context.measureText(opp.name.toUpperCase()).width;
    context.beginPath();
    context.arc(640 - nameWidth / 2 - 26, 472, 14, 0, Math.PI * 2);
    context.fill();
    text(opp.name.toUpperCase(), 640, 480, 22, PALETTE.text, 'center', 'bold');
    text(opp.players.map((p) => `${p.name} #${p.num}`).join('  ·  '), W / 2, 512, 13, PALETTE.muted, 'center');
    // Start button.
    const start = { id: 'start', label: 'KICK OFF', sub: 'or press Enter', x: 490, y: 540, w: 300, h: 64, primary: true };
    buttons.push(start);
    drawButton(start, ui.hover === start.id);
    text('Move WASD / Arrows · Hold Space to shoot · X pass · Shift sprint · P pause · M mute', W / 2, 648, 14, 'rgba(255,255,255,0.65)', 'center');
    if (ui.best) text(ui.best, W / 2, 676, 13, PALETTE.gold, 'center');
  }

  function drawPaused(match) {
    context.fillStyle = 'rgba(8,12,24,0.72)';
    context.fillRect(0, 0, W, H);
    text('PAUSED', W / 2, 300, 52, PALETTE.text, 'center', 'bold');
    text(`${match.home.name} ${match.score[0]} — ${match.score[1]} ${match.away.name} · ${clockText(match)}`, W / 2, 340, 20, PALETTE.muted, 'center');
    text('Press P or click to resume · Esc quits to the title', W / 2, 380, 17, PALETTE.gold, 'center');
  }

  function drawOver(match, ui) {
    context.fillStyle = 'rgba(8,12,24,0.66)';
    context.fillRect(0, 0, W, H);
    const win = match.winner === 0;
    const draw = match.winner === null;
    text(draw ? 'IT ENDS LEVEL' : win ? 'YOU WIN THE CUP!' : `${match.away.name.toUpperCase()} WIN IT`, W / 2, 220, 52, win ? PALETTE.gold : PALETTE.text, 'center', 'bold');
    text(`${match.home.name} ${match.score[0]} — ${match.score[1]} ${match.away.name}`, W / 2, 272, 30, PALETTE.text, 'center', 'bold');
    text(match.mode === 'cup' && match.cupRound ? `${match.modeLabel} · ${match.cupRound}` : match.modeLabel, W / 2, 306, 17, PALETTE.muted, 'center');
    // Match stats.
    const s = match.stats;
    text(`Shots ${s.shots[0]}–${s.shots[1]}    Passes ${s.passes[0]}–${s.passes[1]}    Tackles ${s.tackles[0]}–${s.tackles[1]}    Saves ${s.saves[0]}–${s.saves[1]}`, W / 2, 352, 17, PALETTE.text, 'center');
    // Scorers / events.
    const recent = match.events.slice(-4);
    recent.forEach((e, i) => text(e, W / 2, 396 + i * 24, 15, PALETTE.muted, 'center'));
    buttons = [];
    const again = { id: 'again', label: 'PLAY AGAIN', x: 390, y: 500, w: 220, h: 56, primary: true };
    const menu = { id: 'menu', label: 'TITLE SCREEN', x: 670, y: 500, w: 220, h: 56 };
    buttons.push(again, menu);
    drawButton(again, ui.hover === again.id);
    drawButton(menu, ui.hover === menu.id);
    if (ui.cupNote) text(ui.cupNote, W / 2, 596, 16, PALETTE.gold, 'center', 'bold');
  }

  function drawCup(match, ui) {
    drawStands(null, ui.now);
    context.fillStyle = 'rgba(8,12,24,0.6)';
    context.fillRect(0, 0, W, H);
    text('FLOODLIGHT CUP', W / 2, 120, 48, PALETTE.gold, 'center', 'bold');
    const cup = ui.cup;
    if (!cup) return;
    const semi = (title, m, y) => {
      text(title, W / 2, y, 18, PALETTE.muted, 'center', 'bold');
      const line = m.score ? `${m.home.name} ${m.score[0]} — ${m.score[1]} ${m.away.name}` : `${m.home.name} vs ${m.away.name}`;
      text(line, W / 2, y + 34, 24, PALETTE.text, 'center', 'bold');
      if (m.played && m.winner !== undefined) text(`${(m.winner === 0 ? m.home : m.away).name} go through`, W / 2, y + 62, 15, PALETTE.gold, 'center');
    };
    semi('SEMI-FINAL 1 — YOU', cup.semi1, 190);
    semi('SEMI-FINAL 2', cup.semi2, 300);
    if (cup.final) {
      text('THE FINAL', W / 2, 430, 18, PALETTE.muted, 'center', 'bold');
      text(`${cup.final.home.name} vs ${cup.final.away.name}`, W / 2, 464, 24, PALETTE.text, 'center', 'bold');
    }
    buttons = [];
    const next = { id: 'cup:next', label: cup.final ? 'PLAY THE FINAL' : 'PLAY SEMI-FINAL 2 RESULT', sub: '', x: 490, y: 540, w: 300, h: 64, primary: true };
    buttons.push(next);
    drawButton(next, ui.hover === next.id);
    text('Press Enter or click to continue', W / 2, 648, 14, 'rgba(255,255,255,0.65)', 'center');
  }

  /** Paint one frame from the view the loop hands over. */
  function draw(viewState) {
    const { match, screen, ui } = viewState;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.night;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    buttons = [];
    if (screen === SCREEN_TITLE) {
      drawTitle(match, ui);
      return;
    }
    if (screen === SCREEN_CUP) {
      drawCup(match, ui);
      return;
    }
    drawStands(match, ui.now);
    drawPitch();
    drawGoals();
    for (const p of match.players) drawPlayer(p, match.controlled, ui.now);
    drawBall(match.ball);
    drawConfetti(match);
    drawHud(match, ui);
    if (match.phase === PHASE.PENALTIES) drawPenaltyOverlay(match);
    drawMeters(match, ui);
    // The big banner only over live play: the over screen has its own title.
    if (screen === SCREEN_PLAY) drawBanner(match);
    if (screen === SCREEN_PAUSED) drawPaused(match);
    else if (screen === SCREEN_OVER) drawOver(match, ui);
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** The clickable buttons of the last drawn screen, in logical coordinates. */
    buttons() {
      return buttons;
    },
  };
}
