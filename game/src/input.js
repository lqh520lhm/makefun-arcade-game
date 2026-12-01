// Keyboard + mouse input. One object owns the whole input state; the
// simulation reads a plain ControlFrame each tick, so ?shot= autopilot can
// feed the same shape without touching the DOM.
export function bindInput(canvas) {
  const keys = new Set();
  const state = {
    mouseX: 640,
    mouseY: 300,
    mouseDown: false,
    pressed: new Set(), // edge-triggered keys, consumed once per tick
  };

  const code = (e) => e.code;
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) state.pressed.add(code(e));
    keys.add(code(e));
  });
  window.addEventListener('keyup', (e) => keys.delete(code(e)));
  window.addEventListener('blur', () => {
    keys.clear();
    state.mouseDown = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouseX = ((e.clientX - r.left) / r.width) * 1280;
    state.mouseY = ((e.clientY - r.top) / r.height) * 720;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      state.mouseDown = true;
      state.pressed.add('Mouse');
    }
  });
  window.addEventListener('mouseup', () => {
    state.mouseDown = false;
  });

  return { keys, state };
}

// Read one tick's control frame. `held` is for continuous actions (move,
// fire), `pressed` fires once per key press (pause, restart, mute).
export function readInput(handle) {
  const k = handle.keys;
  const p = handle.state.pressed;
  const frame = {
    up: k.has('KeyW') || k.has('ArrowUp'),
    down: k.has('KeyS') || k.has('ArrowDown'),
    left: k.has('KeyA') || k.has('ArrowLeft'),
    right: k.has('KeyD') || k.has('ArrowRight'),
    fireHeld: k.has('Space') || handle.state.mouseDown,
    firePressed: p.has('Space') || p.has('Mouse'),
    pausePressed: p.has('KeyP'),
    restartPressed: p.has('KeyR'),
    mutePressed: p.has('KeyM'),
    startPressed: p.has('Enter') || p.has('Space') || p.has('Mouse'),
    aimX: handle.state.mouseX,
    aimY: handle.state.mouseY,
  };
  p.clear();
  return frame;
}

// A blank frame for autopilot / shot staging to fill in itself.
export function blankFrame() {
  return {
    up: false, down: false, left: false, right: false,
    fireHeld: false, firePressed: false,
    pausePressed: false, restartPressed: false, mutePressed: false,
    startPressed: false, aimX: 640, aimY: 300,
  };
}
