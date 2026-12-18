export interface GradientField {
  mag: Float32Array;
  dir: Float32Array;
}

const SCHARR_X = [-3, 0, 3, -10, 0, 10, -3, 0, 3];
const SCHARR_Y = [-3, -10, -3, 0, 0, 0, 3, 10, 3];

const clampIdx = (v: number, n: number): number => (v < 0 ? 0 : v >= n ? n - 1 : v);

export function gradientField(lum: Float32Array, w: number, h: number): GradientField {
  const mag = new Float32Array(w * h);
  const dir = new Float32Array(w * h);
  let maxMag = 1e-6;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let gx = 0;
      let gy = 0;
      let k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = clampIdx(y + dy, h);
        for (let dx = -1; dx <= 1; dx++, k++) {
          const v = lum[yy * w + clampIdx(x + dx, w)];
          gx += v * SCHARR_X[k];
          gy += v * SCHARR_Y[k];
        }
      }
      const m = Math.sqrt(gx * gx + gy * gy);
      const i = y * w + x;
      mag[i] = m;
      dir[i] = Math.atan2(gy, gx);
      if (m > maxMag) maxMag = m;
    }
  }
  const inv = 1 / maxMag;
  for (let i = 0; i < mag.length; i++) mag[i] *= inv;
  return { mag, dir };
}
