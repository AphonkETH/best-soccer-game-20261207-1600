// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between five screens: title, play, paused, cup bracket and match over.
//
// ?seed=N fixes the match. ?shot=menu|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP, TEAMS, teamById } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_MUTE } from './input.js';
import { createMatch, createCup, PHASE, stepMatch } from './match.js';
import { createRenderer, SCREEN_CUP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { menuMatch, stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const input = createInput(canvas);
const renderer = createRenderer(canvas);

const ui = {
  mode: 'quick',
  difficulty: 'pro',
  opponentId: 'herons',
  hover: null,
  muted: false,
  best: '',
  shotPower: 0,
  shotCharging: false,
  now: 0,
  cup: null,
  cupNote: '',
};
let screen = SCREEN_TITLE;
let match = menuMatch();
let cupStage = 'semi';
let frameCount = 0;

// A read-only handle for play-testing the live loop from the browser console.
window.__floodlight = {
  get screen() {
    return screen;
  },
  get phase() {
    return match.phase;
  },
  get clockMinutes() {
    return match.clockMinutes;
  },
  get ball() {
    return { x: match.ball.x, y: match.ball.y, vx: match.ball.vx, vy: match.ball.vy };
  },
  get shootout() {
    const s = match.shootout;
    return s ? { turn: s.turn, state: s.state, kicks: s.kicks } : null;
  },
  get frames() {
    return frameCount;
  },
};

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function wireAudio(m) {
  m.onEvent = (type, power) => {
    if (type === 'kick') audio.kick(typeof power === 'number' ? power : 0.5);
    else if (type === 'goal') audio.goal();
    else if (type === 'whistle') audio.whistle(true);
    else if (type === 'save') audio.save();
    else if (type === 'pass') audio.pass();
    else if (type === 'tackle') audio.bounce();
  };
}

function startMatch(mode, opponentId, difficulty, cupRound) {
  const m = createMatch({ mode, homeId: 'foxes', awayId: opponentId, difficulty, seed, cupRound });
  wireAudio(m);
  audio.startCrowd();
  match = m;
  screen = SCREEN_PLAY;
  announce(`${m.modeLabel}. ${m.home.name} against ${m.away.name}. Kick off!`);
}

function startCup() {
  ui.cup = createCup(createRandom(seed));
  cupStage = 'semi';
  screen = SCREEN_CUP;
  announce('Floodlight Cup. Semi-final against the Azure Herons.');
}

function startCupMatch() {
  if (cupStage === 'semi') {
    startMatch('cup', 'herons', ui.difficulty, 'Semi-final');
  } else if (cupStage === 'final' && ui.cup.final) {
    startMatch('cup', ui.cup.final.away.id, ui.difficulty, 'The Final');
  }
}

/** After a cup match ends: record it, and decide what the bracket shows next. */
function advanceCup() {
  const cup = ui.cup;
  if (!cup) return;
  if (cupStage === 'semi') {
    cup.semi1.played = true;
    cup.semi1.score = [...match.score];
    cup.semi1.winner = match.winner;
    if (match.winner !== 0) {
      ui.cupNote = 'Knocked out in the semi-final. The cup goes on without you.';
      return;
    }
    const finalist = cup.semi2.winner === 0 ? cup.semi2.home : cup.semi2.away;
    cup.final = { home: TEAMS[0], away: finalist };
    cupStage = 'final';
    screen = SCREEN_CUP;
    announce(`Through to the final, against ${finalist.name}.`);
  } else if (cupStage === 'final') {
    cupStage = 'done';
    ui.cupNote = match.winner === 0
      ? 'CHAMPIONS! The Floodlight Cup is yours — the foxes lift it under the lights.'
      : 'Runners-up. So close — the cup slips away in the final.';
  }
}

function finishMatch() {
  const result = `${match.home.name} ${match.score[0]}–${match.score[1]} ${match.away.name}`;
  if (match.mode === 'cup') {
    advanceCup();
    if (screen === SCREEN_CUP) return;
  }
  const best = `${result} · ${match.modeLabel}`;
  saveBest(best);
  ui.best = `Last result: ${best}`;
  screen = SCREEN_OVER;
  announce(`Full time. ${result}.`);
}

function backToTitle() {
  match = menuMatch();
  ui.cup = null;
  ui.cupNote = '';
  screen = SCREEN_TITLE;
  announce('Floodlight Cup. Choose a mode and kick off.');
}

function cycleOpponent(dir) {
  const ids = TEAMS.filter((t) => t.id !== 'foxes').map((t) => t.id);
  const i = ids.indexOf(ui.opponentId);
  ui.opponentId = ids[(i + dir + ids.length) % ids.length];
}

function handleButton(id) {
  if (!id) return;
  audio.unlock();
  audio.click();
  input.clearShot();
  if (id.startsWith('mode:')) {
    ui.mode = id.slice(5);
    return;
  }
  if (id.startsWith('diff:')) {
    ui.difficulty = id.slice(5);
    return;
  }
  if (id === 'opp:prev') cycleOpponent(-1);
  else if (id === 'opp:next') cycleOpponent(1);
  else if (id === 'start') {
    if (ui.mode === 'cup') startCup();
    else startMatch(ui.mode, ui.opponentId, ui.difficulty, 'Quick Match');
  } else if (id === 'again') {
    if (match.mode === 'cup' && cupStage === 'done') backToTitle();
    else if (match.mode === 'cup') startCupMatch();
    else startMatch(match.mode, match.away.id, match.difficulty, match.cupRound);
  } else if (id === 'menu') backToTitle();
  else if (id === 'cup:next') startCupMatch();
}

function handleClicks() {
  for (const click of input.takeClicks()) {
    const hit = renderer.buttons().find(
      (b) => click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h,
    );
    if (hit) {
      handleButton(hit.id);
      input.clearActions();
      return;
    }
    if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
  }
}

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * 1280;
  const y = ((e.clientY - rect.top) / rect.height) * 720;
  const hit = renderer.buttons().find(
    (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
  );
  ui.hover = hit ? hit.id : null;
});

function runShot(name) {
  const staged = stageShot(name, match);
  let painted = 0;
  function paint() {
    ui.now = performance.now() / 1000;
    renderer.draw({ match, screen: staged.screen, ui });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  // Seconds, like the frame timestamps below: mixing ms and s here once
  // froze the whole match at kickoff, the clock never moving.
  let last = performance.now() / 1000;
  ui.best = readBest() ? `Last result: ${readBest()}` : '';

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      ui.muted = audio.toggleMute();
      announce(ui.muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE && (actions & ACTION_CONFIRM)) {
      handleButton('start');
    } else if (screen === SCREEN_CUP && (actions & ACTION_CONFIRM)) {
      handleButton('cup:next');
    } else if (screen === SCREEN_OVER && (actions & ACTION_CONFIRM)) {
      handleButton('again');
    } else if (screen === SCREEN_PLAY && (actions & ACTION_PAUSE)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && (actions & ACTION_PAUSE)) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame(nowMs) {
    requestAnimationFrame(frame);
    frameCount += 1;
    const now = nowMs / 1000;
    ui.now = now;
    accumulator += Math.min(now - last, MAX_FRAME);
    last = now;
    handleClicks();
    handleActions();
    input.chargeShot(STEP);
    if (screen === SCREEN_PLAY) {
      const human = input.takeHuman();
      ui.shotPower = human.shotPower;
      ui.shotCharging = human.shotCharging;
      while (accumulator >= STEP) {
        stepMatch(match, human, STEP);
        accumulator -= STEP;
        if (match.phase === PHASE.OVER) {
          finishMatch();
          break;
        }
      }
    } else {
      accumulator = 0;
    }
    renderer.draw({ match, screen, ui });
  }

  // Leaving the tab pauses a running match rather than letting it play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Floodlight Cup. Choose a mode and kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
