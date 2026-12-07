// Ember Derby — input.
// One job: read the keyboard and the mouse, and remember what the
// player is asking for this frame. Nothing here moves a player or a
// ball; the loop asks, then acts.
//
// The wiring is a table, not a chain of ifs: one row per key that does
// something, one row per direction key, and the listeners are built
// from those rows.

export function listenForInput(canvas) {
  // The input state: held keys, the mouse position in canvas pixels,
  // and the one-shot actions queued to be spent once.
  const queueFlags = ['clickQueued', 'shootQueued', 'switchQueued', 'restartQueued', 'pauseQueued'];
  const input = { keys: new Set(), mouseX: 0, mouseY: 0, clickX: 0, clickY: 0 };
  for (const flag of queueFlags) input[flag] = false;

  // One-shot actions, keyed by the flag they raise on the input.
  const ACTION_KEYS = [
    [' ', 'shootQueued'],
    ['q', 'switchQueued'],
    ['Q', 'switchQueued'],
    ['r', 'restartQueued'],
    ['R', 'restartQueued'],
    ['p', 'pauseQueued'],
    ['P', 'pauseQueued'],
  ];
  const actionByKey = new Map(ACTION_KEYS);

  // Keys that would scroll the page if the browser got them.
  const SCROLL_KEYS = new Set([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);

  // Keyboard: one-shot actions fire on the press, movement keys are
  // remembered until released, and the page never scrolls.
  const onKeyDown = (event) => {
    if (event.repeat) return;
    input.keys.add(event.key.toLowerCase());
    const flag = actionByKey.get(event.key);
    if (flag) input[flag] = true;
    if (SCROLL_KEYS.has(event.key.toLowerCase())) {
      event.preventDefault();
    }
  };
  const onKeyUp = (event) => {
    input.keys.delete(event.key.toLowerCase());
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => input.keys.clear());

  // Canvas pixels from a pointer event, so the game works at any size.
  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('mousemove', (event) => {
    const at = toCanvas(event);
    input.mouseX = at.x;
    input.mouseY = at.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const at = toCanvas(event);
    input.clickX = at.x;
    input.clickY = at.y;
    input.clickQueued = true;
  });

  return input;
}

// Held movement keys, as a table of (key, x, y) steps. The wanted
// direction is the sum of the steps for the keys held down, normalised
// — a unit vector, or (0, 0) when nothing is held.
const MOVE_STEPS = [
  ['a', -1, 0],
  ['arrowleft', -1, 0],
  ['d', 1, 0],
  ['arrowright', 1, 0],
  ['w', 0, -1],
  ['arrowup', 0, -1],
  ['s', 0, 1],
  ['arrowdown', 0, 1],
];

export function wantedDirection(input) {
  let x = 0;
  let y = 0;
  for (const [key, dx, dy] of MOVE_STEPS) {
    if (input.keys.has(key)) {
      x += dx;
      y += dy;
    }
  }
  if (x === 0 && y === 0) return { x: 0, y: 0 };
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

export function wantsSprint(input) {
  return input.keys.has('shift');
}

// The queued one-shot actions, as a spec: each row names the flag on
// the input and the field it becomes on the drained result. Draining
// takes the actions out, so each press acts exactly once.
const QUEUE_SPEC = [
  ['clickQueued', 'click', (input) => ({ x: input.clickX, y: input.clickY })],
  ['shootQueued', 'shoot', () => true],
  ['switchQueued', 'switchPlayer', () => true],
  ['restartQueued', 'restart', () => true],
  ['pauseQueued', 'pause', () => true],
];

export function drainQueued(input) {
  const queued = { click: null, shoot: false, switchPlayer: false, restart: false, pause: false };
  for (const [flag, field, valueOf] of QUEUE_SPEC) {
    if (input[flag]) queued[field] = valueOf(input);
    input[flag] = false;
  }
  return queued;
}
