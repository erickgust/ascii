type Kernel = Array<[number, number]>;

interface CharVec {
  ch: string;
  vec: number[];
}

const POS: ReadonlyArray<[number, number]> = [
  [0.3, 0.27],
  [0.7, 0.2],
  [0.3, 0.53],
  [0.7, 0.47],
  [0.3, 0.8],
  [0.7, 0.73],
];

const EXT_POS: ReadonlyArray<[number, number]> = [
  [0.3, -0.18],
  [0.7, -0.18],
  [-0.18, 0.38],
  [1.18, 0.32],
  [-0.18, 0.53],
  [1.18, 0.47],
  [-0.18, 0.68],
  [1.18, 0.62],
  [0.3, 1.18],
  [0.7, 1.18],
];

export const AFFECTING_EXTERNAL_INDICES: ReadonlyArray<number[]> = [
  [0, 1, 2, 4],
  [0, 1, 3, 5],
  [2, 4, 6],
  [3, 5, 7],
  [4, 6, 8, 9],
  [5, 7, 8, 9],
];

export const FONT_FAMILY = "'JetBrains Mono', monospace";
export const CELL_W = 9;
export const CELL_H = 15;
export const MATCH_CACHE_LIMIT = 1 << 18;
const RADIUS = 3.1;

function circleKernel(nx: number, ny: number, clipToCell: boolean): Kernel {
  const cx = nx * CELL_W;
  const cy = ny * CELL_H;
  const r2 = RADIUS * RADIUS;
  const x0 = clipToCell ? 0 : Math.floor(cx - RADIUS);
  const x1 = clipToCell ? CELL_W - 1 : Math.ceil(cx + RADIUS);
  const y0 = clipToCell ? 0 : Math.floor(cy - RADIUS);
  const y1 = clipToCell ? CELL_H - 1 : Math.ceil(cy + RADIUS);
  const list: Kernel = [];
  for (let oy = y0; oy <= y1; oy++)
    for (let ox = x0; ox <= x1; ox++) {
      const dx = ox + 0.5 - cx;
      const dy = oy + 0.5 - cy;
      if (dx * dx + dy * dy <= r2) list.push([ox, oy]);
    }
  if (!list.length)
    list.push(
      clipToCell
        ? [Math.min(CELL_W - 1, Math.round(cx)), Math.min(CELL_H - 1, Math.round(cy))]
        : [Math.round(cx), Math.round(cy)],
    );
  return list;
}

export const INTERNAL_KERNELS: Kernel[] = POS.map(([x, y]) => circleKernel(x, y, true));
export const EXTERNAL_KERNELS: Kernel[] = EXT_POS.map(([x, y]) => circleKernel(x, y, false));

export interface KernelOffsets {
  inner: Int32Array[];
  outer: Int32Array[];
}

const OUTER_X = EXTERNAL_KERNELS.flat().map(([x]) => x);
const OUTER_Y = EXTERNAL_KERNELS.flat().map(([, y]) => y);
const OUTER_MIN_X = Math.min(0, ...OUTER_X);
const OUTER_MAX_X = Math.max(0, ...OUTER_X);
const OUTER_MIN_Y = Math.min(0, ...OUTER_Y);
const OUTER_MAX_Y = Math.max(0, ...OUTER_Y);

export function kernelOffsets(width: number): KernelOffsets {
  const flat = (kernels: Kernel[]) =>
    kernels.map((ker) => Int32Array.from(ker, ([ox, oy]) => oy * width + ox));
  return { inner: flat(INTERNAL_KERNELS), outer: flat(EXTERNAL_KERNELS) };
}

export function cellVector(
  lum: Float32Array,
  width: number,
  height: number,
  offsets: KernelOffsets,
  baseX: number,
  baseY: number,
  exp: number,
  sv: number[],
  ev: number[],
): void {
  const origin = baseY * width + baseX;
  for (let k = 0; k < 6; k++) {
    const off = offsets.inner[k];
    let sum = 0;
    for (let j = 0; j < off.length; j++) sum += lum[origin + off[j]];
    sv[k] = sum / off.length;
  }
  if (exp <= 1.001) return;
  const inside =
    baseX + OUTER_MIN_X >= 0 &&
    baseX + OUTER_MAX_X < width &&
    baseY + OUTER_MIN_Y >= 0 &&
    baseY + OUTER_MAX_Y < height;
  for (let k = 0; k < 10; k++) {
    let sum = 0;
    if (inside) {
      const off = offsets.outer[k];
      for (let j = 0; j < off.length; j++) sum += lum[origin + off[j]];
    } else {
      for (const [ox, oy] of EXTERNAL_KERNELS[k]) {
        const xx = Math.min(width - 1, Math.max(0, baseX + ox));
        const yy = Math.min(height - 1, Math.max(0, baseY + oy));
        sum += lum[yy * width + xx];
      }
    }
    ev[k] = sum / EXTERNAL_KERNELS[k].length;
  }
  for (let k = 0; k < 6; k++) {
    let mx = sv[k];
    for (const a of AFFECTING_EXTERNAL_INDICES[k]) if (ev[a] > mx) mx = ev[a];
    if (mx > 0) sv[k] = Math.pow(sv[k] / mx, exp) * mx;
  }
  let mx = 0;
  for (let k = 0; k < 6; k++) if (sv[k] > mx) mx = sv[k];
  if (mx > 0) for (let k = 0; k < 6; k++) sv[k] = Math.pow(sv[k] / mx, exp) * mx;
}

export class ShapeMatcher {
  private charVecs: CharVec[] = [];
  private cache = new Map<number, string>();

  get ready(): boolean {
    return this.charVecs.length > 0;
  }

  build(): void {
    const S = 4;
    const big = document.createElement("canvas");
    big.width = CELL_W * S;
    big.height = CELL_H * S;
    const small = document.createElement("canvas");
    small.width = CELL_W;
    small.height = CELL_H;
    const bctx = big.getContext("2d");
    const sctx = small.getContext("2d", { willReadFrequently: true });
    if (!bctx || !sctx)
      throw new Error("ShapeMatcher.build(): could not acquire a 2D canvas context");

    let chars = " ";
    for (let c = 33; c <= 126; c++) chars += String.fromCharCode(c);

    const vecs: CharVec[] = [];
    for (const ch of chars) {
      bctx.fillStyle = "#000";
      bctx.fillRect(0, 0, big.width, big.height);
      bctx.fillStyle = "#fff";
      bctx.font = `700 ${CELL_H * S}px ${FONT_FAMILY}`;
      bctx.textBaseline = "top";
      bctx.fillText(ch, 0, 0);
      sctx.clearRect(0, 0, CELL_W, CELL_H);
      sctx.drawImage(big, 0, 0, CELL_W, CELL_H);
      const d = sctx.getImageData(0, 0, CELL_W, CELL_H).data;
      const vec = INTERNAL_KERNELS.map((ker) => {
        let sum = 0;
        for (const [ox, oy] of ker) sum += d[(oy * CELL_W + ox) * 4];
        return sum / (ker.length * 255);
      });
      vecs.push({ ch, vec });
    }

    const max = [0, 0, 0, 0, 0, 0];
    for (const o of vecs) for (let k = 0; k < 6; k++) if (o.vec[k] > max[k]) max[k] = o.vec[k];
    for (const o of vecs) for (let k = 0; k < 6; k++) o.vec[k] = max[k] > 0 ? o.vec[k] / max[k] : 0;

    this.charVecs = vecs;
    this.cache = new Map();
  }

  lookup(sv: number[]): string {
    if (!this.ready) this.build();
    let key = 0;
    for (let k = 0; k < 6; k++) {
      let q = (sv[k] * 16) | 0;
      if (q > 15) q = 15;
      else if (q < 0) q = 0;
      key = key * 16 + q;
    }
    const cached = this.cache.get(key);
    if (cached !== undefined) return cached;

    let best = " ";
    let bd = Infinity;
    for (const { ch, vec } of this.charVecs) {
      let s = 0;
      for (let k = 0; k < 6; k++) {
        const dd = sv[k] - vec[k];
        s += dd * dd;
      }
      if (s < bd) {
        bd = s;
        best = ch;
      }
    }
    if (this.cache.size >= MATCH_CACHE_LIMIT) this.cache.clear();
    this.cache.set(key, best);
    return best;
  }
}
