// Seeded RNG (mulberry32). The whole simulation draws randomness only
// from here, so a fixed seed replays the exact same game — that is what
// makes the ?shot= screenshots deterministic. Never use Math.random()
// or Date.now() inside game state.
export function createRng(seed) {
  let a = seed >>> 0;
  return {
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + this.next() * (max - min);
    },
    int(min, max) {
      return Math.floor(this.range(min, max + 1));
    },
    angle() {
      return this.next() * Math.PI * 2;
    },
    pick(arr) {
      return arr[Math.floor(this.next() * arr.length)];
    },
  };
}
