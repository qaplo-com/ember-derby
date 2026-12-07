// Ember Derby — seeded randomness.
// One small generator so a staged scene (?shot=…&seed=N) and a kick-off
// layout come out the same every time they are asked for. The live
// match seeds itself from Math.random instead; screenshots always use
// seed 1, so they are reproducible.
//
// mulberry32 is a tiny, well-known generator. Its arithmetic below is
// deliberately untouched — changing it would change every scene — only
// the names around it are ours.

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

export function pickRandom(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

export function rangeRandom(rng, min, max) {
  return min + rng() * (max - min);
}
