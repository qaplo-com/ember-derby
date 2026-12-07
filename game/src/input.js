// Ember Derby — input.
// One job: read the keyboard and the mouse, and remember what the
// player is asking for this frame. Nothing here moves a player or a
// ball; the loop asks, then acts.

export function listenForInput(canvas) {
  const input = {
    keys: new Set(),
    // Mouse position in canvas pixels, and a click queued to be spent once.
    mouseX: 0,
    mouseY: 0,
    clickQueued: false,
    clickX: 0,
    clickY: 0,
    shootQueued: false,
    switchQueued: false,
    restartQueued: false,
    pauseQueued: false,
  };

  const KEY_TO_ACTION = {
    ' ': 'shoot',
    q: 'switch',
    Q: 'switch',
    r: 'restart',
    R: 'restart',
    p: 'pause',
    P: 'pause',
  };

  const SCROLL_KEYS = [' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    input.keys.add(event.key.toLowerCase());
    const action = KEY_TO_ACTION[event.key];
    if (action === 'shoot') input.shootQueued = true;
    if (action === 'switch') input.switchQueued = true;
    if (action === 'restart') input.restartQueued = true;
    if (action === 'pause') input.pauseQueued = true;
    if (SCROLL_KEYS.includes(event.key.toLowerCase())) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    input.clickX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.clickY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.clickQueued = true;
  });

  return input;
}

// The move direction the held keys ask for, as a unit vector (or 0,0).
export function wantedDirection(input) {
  let x = 0;
  let y = 0;
  if (input.keys.has('a') || input.keys.has('arrowleft')) x -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) x += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) y -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) y += 1;
  if (x === 0 && y === 0) return { x: 0, y: 0 };
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

export function wantsSprint(input) {
  return input.keys.has('shift');
}

// Take the queued one-shot actions out of the input, so each press
// acts exactly once.
export function drainQueued(input) {
  const queued = {
    click: input.clickQueued ? { x: input.clickX, y: input.clickY } : null,
    shoot: input.shootQueued,
    switchPlayer: input.switchQueued,
    restart: input.restartQueued,
    pause: input.pauseQueued,
  };
  input.clickQueued = false;
  input.shootQueued = false;
  input.switchQueued = false;
  input.restartQueued = false;
  input.pauseQueued = false;
  return queued;
}
