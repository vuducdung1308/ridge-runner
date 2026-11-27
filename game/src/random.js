// A seeded random source and 2D value noise, written for this game. The terrain, the trees
// and the clouds all draw from one seed, so the same seed always builds the same valley and
// the screenshots never change between runs.

/** mulberry32: a small seeded generator with a long period and no surprises. */
export function createRandom(seed) {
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
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
  };
}

function hash2(ix, iz, seed) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** Value noise on a grid of `cell` metres, smooth between lattice points. */
export function valueNoise(x, z, cell, seed) {
  const gx = x / cell;
  const gz = z / cell;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = smooth(gx - ix);
  const fz = smooth(gz - iz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/** Fractal noise: `octaves` layers of value noise, each half the strength of the last. */
export function fbm(x, z, cell, octaves, seed) {
  let sum = 0;
  let amp = 1;
  let total = 0;
  let c = cell;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * valueNoise(x, z, c, seed + o * 131);
    total += amp;
    amp *= 0.5;
    c *= 0.5;
  }
  return sum / total;
}

/** A smooth 0..1 blend between `edge0` and `edge1` (smoothstep). */
export function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
