// Ember Derby — seeded randomness.
// One small generator so a staged scene (?shot=…&seed=N) and a kick-off
// layout come out the same every time they are asked for. The live
// match seeds itself from Math.random instead; screenshots always use
// seed 1, so they are reproducible.
//
// The core below is mulberry32, a tiny well-known generator. Its
// arithmetic is left exactly as it is — changing it would change every
// scene — and the two pickers are built on one shared draw so the
// module has a single place where a random value becomes a choice.

export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let mix = Math.imul(state ^ (state >>> 15), 1 | state);
    mix = (mix + Math.imul(mix ^ (mix >>> 7), 61 | mix)) ^ mix;
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296;
  };
}

// One draw turned into an index: the single place a unit random value
// becomes a whole-number choice. Both pickers below go through here.
function drawIndex(rng, count) {
  return Math.floor(rng() * count);
}

export function pickRandom(rng, list) {
  return list[drawIndex(rng, list.length)];
}

export function rangeRandom(rng, min, max) {
  const span = max - min;
  return min + rng() * span;
}
