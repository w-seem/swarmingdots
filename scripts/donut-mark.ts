import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Draws the donut mark, the twin of wseem.com's globe mark: a solid donut in one ink, cut by blank
// gaps that bend round it as the globe's do, in the same 30-unit box (radius 14.5). Every point of a
// fine grid is looked up on the donut, and the edges of the ink are traced into one path.
//
//   npm run donut-mark   # writes src/donut/donut-mark.svg

const TUBE = 0.46; // the ring's radius is 1
const LEAN = 0.6;
const ROLL = -0.35;
const SCALE = 14.5 / (1 + TUBE);
const N = 480; // grid squares a side
const SAMPLES = 5; // looked up per square, each way, so the edge is known more finely than the grid
const NEAR = 0.02; // how far a point may be from the line it is dropped for, in units

const TURN = Math.PI * 2;
const inGap = (around: number, across: number) => {
  const level = (across / TURN) * 3 + (around / TURN) * 5 + 0.2 * Math.sin(across + 0.5) + 0.4;
  return level - Math.floor(level) < 0.14;
};

/** Whether there is ink at (x, y), y down: the donut is there, and what is seen of it is not a gap. */
function inked(x: number, y: number): boolean {
  const [cr, sr, cl, sl] = [Math.cos(ROLL), Math.sin(ROLL), Math.cos(LEAN), Math.sin(LEAN)];
  const px = (cr * x + sr * y) / SCALE;
  const py = -(cr * y - sr * x) / SCALE;
  // March towards the donut from in front, a safe step at a time.
  for (let t = 0, i = 0; t < 6 && i < 200; i++) {
    const z = 3 - t;
    const by = cl * py + sl * z;
    const bz = cl * z - sl * py;
    const out = Math.hypot(px, by) - 1;
    const gap = Math.hypot(out, bz) - TUBE;
    if (gap < 1e-4) return !inGap(Math.atan2(by, px), Math.atan2(bz, out));
    t += gap;
  }
  return false;
}

const at = (i: number) => (i / N) * 30 - 15;
const cover = new Float32Array((N + 1) * (N + 1));
for (let j = 0; j <= N; j++) {
  for (let i = 0; i <= N; i++) {
    let n = 0;
    for (let b = 0; b < SAMPLES; b++) {
      for (let a = 0; a < SAMPLES; a++) {
        if (inked(at(i + (a + 0.5) / SAMPLES - 0.5), at(j + (b + 0.5) / SAMPLES - 0.5))) n++;
      }
    }
    cover[j * (N + 1) + i] = n / SAMPLES ** 2 - 0.5 + 1e-6;
  }
}

// Marching squares: each grid square the edge crosses gives a piece of it, with the ink on its right.
type Point = [number, number];
const next = new Map<string, { to: string; point: Point }>();
for (let j = 0; j < N; j++) {
  for (let i = 0; i < N; i++) {
    const corners: Point[] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    const v = corners.map(([x, y]) => cover[y * (N + 1) + x]);
    const starts: number[] = [];
    const ends: number[] = [];
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4;
      if (v[k] <= 0 && v[m] > 0) starts.push(k);
      if (v[k] > 0 && v[m] <= 0) ends.push(k);
    }
    const crossing = (k: number) => {
      const m = (k + 1) % 4;
      const f = v[k] / (v[k] - v[m]);
      const point: Point = [at(corners[k][0] + (corners[m][0] - corners[k][0]) * f), at(corners[k][1] + (corners[m][1] - corners[k][1]) * f)];
      const key = [corners[k], corners[m]].map(String).sort().join(' ');
      return { key, point };
    };
    for (const s of starts) {
      // The first way out going round from the way in, so two pieces in one square never cross.
      const e = ends.reduce((a, b) => ((b - s + 4) % 4 < (a - s + 4) % 4 ? b : a));
      const from = crossing(s);
      next.set(from.key, { to: crossing(e).key, point: from.point });
    }
  }
}

/** Drops the points that a straight line passes near enough to (Ramer-Douglas-Peucker). */
function simplify(points: Point[]): Point[] {
  const [a, b] = [points[0], points[points.length - 1]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0;
  let worst = NEAR;
  points.forEach((p, i) => {
    const d = len ? Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / len : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (i > 0 && i < points.length - 1 && d > worst) [worst, far] = [d, i];
  });
  if (!far) return [a, b];
  return [...simplify(points.slice(0, far + 1)).slice(0, -1), ...simplify(points.slice(far))];
}

let d = '';
while (next.size) {
  const loop: Point[] = [];
  let key: string | undefined = next.keys().next().value;
  while (key !== undefined && next.has(key)) {
    const step: { to: string; point: Point } = next.get(key)!;
    next.delete(key);
    loop.push(step.point);
    key = step.to;
  }
  const area = loop.reduce((sum, [x, y], i) => sum + x * loop[(i + 1) % loop.length][1] - y * loop[(i + 1) % loop.length][0], 0) / 2;
  // Slivers at the rim, too small to see, are left out.
  if (Math.abs(area) < 0.15) continue;
  const points = simplify([...loop, loop[0]]).slice(0, -1);
  d += `M${points.map(([x, y]) => `${+x.toFixed(2)} ${+y.toFixed(2)}`).join('L')}Z`;
}

const file = join(process.cwd(), 'src', 'donut', 'donut-mark.svg');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="30" height="30" fill="#111"><path fill-rule="evenodd" d="${d}"/></svg>\n`;
writeFileSync(file, svg);
console.log(`${file}: ${svg.length} bytes`);
