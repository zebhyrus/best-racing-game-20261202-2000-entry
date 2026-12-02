// Input: keyboard (arrows/WASD, Space to drift, P to pause) and the
// on-screen touch buttons (steer left/right, gas, brake), so the game plays
// on a phone with no keyboard at all. Touch buttons are real DOM elements
// in index.html; this module only wires their pressed state.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  const touch = { left: false, right: false, gas: false, brake: false, drift: false };

  function bindButton(id, name) {
    const el = document.getElementById(id);
    if (!el) return;
    const on = (event) => {
      event.preventDefault();
      touch[name] = true;
    };
    const off = (event) => {
      event.preventDefault();
      touch[name] = false;
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
  }
  bindButton('btn-left', 'left');
  bindButton('btn-right', 'right');
  bindButton('btn-gas', 'gas');
  bindButton('btn-brake', 'brake');
  bindButton('btn-drift', 'drift');

  // Tapping START on the title screen (or anywhere on the canvas) confirms.
  const startButton = document.getElementById('btn-start');
  if (startButton) {
    startButton.addEventListener('click', () => {
      actions |= ACTION_CONFIRM;
    });
  }
  canvas.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    }
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    touch.left = touch.right = touch.gas = touch.brake = touch.drift = false;
  });

  function held(...codes) {
    return codes.some((code) => keys.has(code));
  }

  return {
    /** { throttle, steer, drift } for this frame, keyboard or touch. */
    drive() {
      const left = held('ArrowLeft', 'KeyA') || touch.left;
      const right = held('ArrowRight', 'KeyD') || touch.right;
      const gas = held('ArrowUp', 'KeyW') || touch.gas;
      const brake = held('ArrowDown', 'KeyS') || touch.brake;
      return {
        throttle: gas ? 1 : brake ? -1 : 0,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        drift: keys.has('Space') || touch.drift,
      };
    },
    /** True while the brake pedal (keyboard or touch) is held. */
    braking() {
      return held('ArrowDown', 'KeyS') || touch.brake;
    },
    /** Confirm/pause/restart presses since the last call, then cleared. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
