import { useEffect, useRef } from 'react';
import { DESIGN_H, DESIGN_W, DOT_COUNT, SEQUENCE, SHAPES } from './dots';
import './shapes.css';

const HOLD_MS = 600;
const MORPH_MS = 1200;
/** With reduced motion nothing travels: each shape simply stays up this long. */
const STILL_MS = 2500;

const DOT = 6;
const RADIUS = 2.4;
const COLOR = '#2244ff';

const PHONE = 640;

const shapes = SEQUENCE.map((name) => SHAPES[name]);

/** Quintic ease-in-out. */
const ease = (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2);

/** A random shape other than `not`, so every turn changes something. */
function pick(not: number) {
  const i = Math.floor(Math.random() * (shapes.length - 1));
  return i >= not ? i + 1 : i;
}

/** 530 dots that hold a shape, then each travel in a straight line to its place in another, for ever. */
export default function ShapeMorph() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!stage || !canvas || !ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let from = Math.floor(Math.random() * shapes.length);
    let to = pick(from);
    let since: number | null = null;
    let raf = 0;

    const resize = () => {
      const maxW = window.innerWidth <= PHONE ? 300 : DESIGN_W;
      const fit = Math.min(maxW / DESIGN_W, stage.clientWidth / DESIGN_W, stage.clientHeight / DESIGN_H);
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(DESIGN_W * fit);
      const h = Math.round(DESIGN_H * fit);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };

    const draw = (t: number) => {
      const scale = canvas.width / DESIGN_W;
      const size = DOT * scale;
      const a = shapes[from];
      const b = shapes[to];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = COLOR;
      ctx.beginPath();
      for (let i = 0; i < DOT_COUNT; i++) {
        const x = (a[i][0] + (b[i][0] - a[i][0]) * t) * scale;
        const y = (a[i][1] + (b[i][1] - a[i][1]) * t) * scale;
        ctx.roundRect(x, y, size, size, RADIUS * scale);
      }
      ctx.fill();
    };

    const frame = (now: number) => {
      since ??= now;
      const hold = reduced.matches ? STILL_MS : HOLD_MS;
      const move = reduced.matches ? 0 : MORPH_MS;
      if (now - since >= hold + move) {
        since = now;
        from = to;
        to = pick(from);
      }
      const moved = now - since - hold;
      draw(move > 0 && moved > 0 ? ease(moved / move) : 0);
      raf = requestAnimationFrame(frame);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="shapes" ref={stageRef}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Blue dots morphing between a grid, the name waseem, the World Trade Center, Valluvar Kottam, a fighter jet, the letters ikhtc and a bonsai tree"
      />
    </div>
  );
}
