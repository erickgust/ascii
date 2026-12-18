export type DitherMode = "none" | "bayer" | "blue-noise" | "atkinson" | "floyd-steinberg";

type Threshold = (x: number, y: number) => number;

interface DiffWeight {
  dx: number;
  dy: number;
  w: number;
}

const FLOYD: DiffWeight[] = [
  { dx: 1, dy: 0, w: 7 / 16 },
  { dx: -1, dy: 1, w: 3 / 16 },
  { dx: 0, dy: 1, w: 5 / 16 },
  { dx: 1, dy: 1, w: 1 / 16 },
];

const ATKINSON: DiffWeight[] = [
  { dx: 1, dy: 0, w: 1 / 8 },
  { dx: 2, dy: 0, w: 1 / 8 },
  { dx: -1, dy: 1, w: 1 / 8 },
  { dx: 0, dy: 1, w: 1 / 8 },
  { dx: 1, dy: 1, w: 1 / 8 },
  { dx: 0, dy: 2, w: 1 / 8 },
];

const BAYER8 = buildBayer8();
const BLUE_SIZE = 32;
let blueNoise: Float32Array | null = null;

export function ditherIndices(
  lum: Float32Array,
  w: number,
  h: number,
  levels: number,
  mode: DitherMode,
): Uint8Array {
  if (levels < 2) return new Uint8Array(w * h);
  switch (mode) {
    case "bayer":
      return orderedDither(lum, w, h, levels, (x, y) => BAYER8[(y & 7) * 8 + (x & 7)]);
    case "blue-noise": {
      blueNoise ??= voidAndCluster(BLUE_SIZE, 1.9);
      const tex = blueNoise;
      return orderedDither(
        lum,
        w,
        h,
        levels,
        (x, y) => tex[(y % BLUE_SIZE) * BLUE_SIZE + (x % BLUE_SIZE)],
      );
    }
    case "floyd-steinberg":
      return errorDiffuse(lum, w, h, levels, FLOYD);
    case "atkinson":
      return errorDiffuse(lum, w, h, levels, ATKINSON);
    case "none":
      return roundIndices(lum, levels);
  }
}

function roundIndices(lum: Float32Array, levels: number): Uint8Array {
  const out = new Uint8Array(lum.length);
  const max = levels - 1;
  for (let i = 0; i < lum.length; i++) {
    const idx = Math.round(lum[i] * max);
    out[i] = idx < 0 ? 0 : idx > max ? max : idx;
  }
  return out;
}

function buildBayer8(): Float32Array {
  let m = [
    [0, 2],
    [3, 1],
  ];
  for (let size = 2; size < 8; size *= 2) {
    const n = size * 2;
    const next = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = m[y][x];
        next[y][x] = 4 * v;
        next[y][x + size] = 4 * v + 2;
        next[y + size][x] = 4 * v + 3;
        next[y + size][x + size] = 4 * v + 1;
      }
    }
    m = next;
  }
  const out = new Float32Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) out[y * 8 + x] = (m[y][x] + 0.5) / 64;
  return out;
}

function orderedDither(
  lum: Float32Array,
  w: number,
  h: number,
  levels: number,
  thr: Threshold,
): Uint8Array {
  const out = new Uint8Array(w * h);
  const max = levels - 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = lum[i] * max;
      const base = Math.floor(v);
      const idx = base + (v - base > thr(x, y) ? 1 : 0);
      out[i] = idx < 0 ? 0 : idx > max ? max : idx;
    }
  }
  return out;
}

function errorDiffuse(
  lum: Float32Array,
  w: number,
  h: number,
  levels: number,
  kernel: DiffWeight[],
): Uint8Array {
  const buf = Float32Array.from(lum);
  const out = new Uint8Array(w * h);
  const max = levels - 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const old = buf[i];
      let idx = Math.round(old * max);
      idx = idx < 0 ? 0 : idx > max ? max : idx;
      out[i] = idx;
      const err = old - idx / max;
      for (const k of kernel) {
        const nx = x + k.dx;
        const ny = y + k.dy;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        buf[ny * w + nx] += err * k.w;
      }
    }
  }
  return out;
}

function voidAndCluster(n: number, sigma: number): Float32Array {
  const size = n * n;
  const bin = new Uint8Array(size);
  const radius = Math.max(1, Math.ceil(sigma * 2.5));
  const kernel: DiffWeight[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const w = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
      if (w > 1e-4) kernel.push({ dx, dy, w });
    }
  }
  const energy = new Float32Array(size);
  const splat = (idx: number, sign: number) => {
    const x = idx % n;
    const y = (idx / n) | 0;
    for (const k of kernel) energy[((y + k.dy + n) % n) * n + ((x + k.dx + n) % n)] += sign * k.w;
  };
  const tightestCluster = (b: Uint8Array): number => {
    let bestI = -1;
    let bestE = -Infinity;
    for (let i = 0; i < size; i++)
      if (b[i] && energy[i] > bestE) {
        bestE = energy[i];
        bestI = i;
      }
    return bestI;
  };
  const largestVoid = (b: Uint8Array): number => {
    let bestI = -1;
    let bestE = Infinity;
    for (let i = 0; i < size; i++)
      if (!b[i] && energy[i] < bestE) {
        bestE = energy[i];
        bestI = i;
      }
    return bestI;
  };

  let seed = 0x9e3779b9 >>> 0;
  const rnd = () => {
    seed ^= seed << 13;
    seed >>>= 0;
    seed ^= seed >> 17;
    seed ^= seed << 5;
    seed >>>= 0;
    return seed / 0xffffffff;
  };
  let ones = 0;
  const target = Math.max(1, Math.floor(size / 10));
  while (ones < target) {
    const i = (rnd() * size) | 0;
    if (!bin[i]) {
      bin[i] = 1;
      splat(i, 1);
      ones++;
    }
  }

  for (let iter = 0; iter < size; iter++) {
    const c = tightestCluster(bin);
    bin[c] = 0;
    splat(c, -1);
    const v = largestVoid(bin);
    if (v === c || v < 0) {
      bin[c] = 1;
      splat(c, 1);
      break;
    }
    bin[v] = 1;
    splat(v, 1);
  }

  const rank = new Int32Array(size).fill(-1);
  const reset = (b: Uint8Array) => {
    energy.fill(0);
    for (let i = 0; i < size; i++) if (b[i]) splat(i, 1);
  };

  const work = Uint8Array.from(bin);
  reset(work);
  let onesLeft = 0;
  for (let i = 0; i < size; i++) if (work[i]) onesLeft++;
  for (let r = onesLeft - 1; r >= 0; r--) {
    const c = tightestCluster(work);
    rank[c] = r;
    work[c] = 0;
    splat(c, -1);
  }

  const fill = Uint8Array.from(bin);
  reset(fill);
  for (let r = onesLeft; r < size; r++) {
    const v = largestVoid(fill);
    rank[v] = r;
    fill[v] = 1;
    splat(v, 1);
  }

  const out = new Float32Array(size);
  for (let i = 0; i < size; i++) out[i] = (rank[i] + 0.5) / size;
  return out;
}
