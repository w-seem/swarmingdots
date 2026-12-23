import { paintPixels } from '../morph/paint';
import type { Shape } from '../morph/variants';

// How many steps the change from one shape to the other is drawn in: every dot
// on the same step is the same shape, so each step is one batch.
const LEVELS = 6;
const between = new Float32Array(32);

/** The same picture as glDots, drawn with Canvas 2D, for when WebGL is not available. `cell` is in the context's own px. */
export function paintDots(ctx: CanvasRenderingContext2D, n: number, dots: Float32Array, from: Shape, to: Shape, cell: number) {
  const levels: number[][] = Array.from({ length: LEVELS + 1 }, () => []);
  for (let i = 0; i < n; i++) levels[Math.round(dots[i * 3 + 2] * LEVELS)].push(dots[i * 3] * cell, dots[i * 3 + 1] * cell);
  levels.forEach((xy, level) => {
    if (xy.length === 0) return;
    const t = level / LEVELS;
    for (let k = 0; k < 32; k++) between[k] = from[k] + (to[k] - from[k]) * t;
    paintPixels(ctx, Float32Array.from(xy), cell, between);
  });
}
