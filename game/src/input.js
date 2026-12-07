// Keyboard and mouse: arrows/WASD move, Space charges a shot, X passes,
// Shift sprints, P pauses, M mutes. Menus are clicked with the mouse.
// The game reads a snapshot each frame; edge-triggered presses are consumed.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_BACK = 8;

export function createInput(canvas) {
  const keys = new Set();
  const clickQueue = [];
  let shotCharge = 0;
  let shotCharging = false;
  let shotReleased = false;
  let passPressed = false;
  let actions = 0;

  function keyName(e) {
    // Always lower-case: 'Enter', 'ArrowLeft', 'Shift' and 'Escape' arrive
    // with capitals, and every check below compares lower-case names.
    return e.key.toLowerCase();
  }

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ' || k === 'enter') {
      actions |= ACTION_CONFIRM;
      if (k === ' ') {
        shotCharging = true;
        shotCharge = 0;
      }
    }
    if (k === 'p' || k === 'escape') actions |= ACTION_PAUSE;
    if (k === 'm') actions |= ACTION_MUTE;
    if (k === 'x' || k === 'k') passPressed = true;
    if (k === 'backspace') actions |= ACTION_BACK;
  });

  window.addEventListener('keyup', (e) => {
    const k = keyName(e);
    keys.delete(k);
    if (k === ' ' && shotCharging) {
      shotCharging = false;
      shotReleased = true;
    }
  });

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 1280,
      y: ((clientY - rect.top) / rect.height) * 720,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = toLogical(e.clientX, e.clientY);
    clickQueue.push(p);
    actions |= ACTION_CONFIRM;
    if (e.button === 0) {
      shotCharging = true;
      shotCharge = 0;
    }
  });
  window.addEventListener('pointerup', (e) => {
    if (e.button === 0 && shotCharging) {
      shotCharging = false;
      shotReleased = true;
    }
  });

  return {
    /** Movement direction this frame, from keys. */
    direction() {
      let dx = 0;
      let dy = 0;
      if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
      if (keys.has('arrowright') || keys.has('d')) dx += 1;
      if (keys.has('arrowup') || keys.has('w')) dy -= 1;
      if (keys.has('arrowdown') || keys.has('s')) dy += 1;
      return { dx, dy };
    },
    get sprint() {
      return keys.has('shift');
    },
    /** One frame's human input for the match: movement, pass, shot. */
    takeHuman() {
      const { dx, dy } = this.direction();
      const out = {
        dx, dy,
        sprint: this.sprint,
        aimY: dy,
        passPressed,
        shootReleased: shotReleased,
        shotPower: Math.min(1, shotCharge),
        shotCharging,
      };
      passPressed = false;
      shotReleased = false;
      return out;
    },
    /** Charge the shot while Space (or the mouse) is held. */
    chargeShot(dt) {
      if (shotCharging) shotCharge = Math.min(1, shotCharge + dt / 0.8);
    },
    /** Drop a half-charged shot: a click on a menu button must not fire the
     *  kick the new match starts with (its release would shoot at once). */
    clearShot() {
      shotCharging = false;
      shotCharge = 0;
      shotReleased = false;
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    /** Drop pending one-shot presses: a click that hit a menu button already
     *  acted, and its confirm flag must not also start the game. */
    clearActions() {
      actions = 0;
    },
    takeClicks() {
      return clickQueue.splice(0, clickQueue.length);
    },
  };
}
