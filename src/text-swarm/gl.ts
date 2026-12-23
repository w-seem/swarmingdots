import { isStraight, type Shape } from '../morph/variants';

// Draws a word's dots with WebGL: one instanced draw call however many dots,
// each one anywhere between two shapes, so it can be round in flight and turn
// into the typeface's own pixel as it lands. Every word shares one hidden WebGL
// canvas (browsers allow only a few contexts per page); each word's dots are
// drawn there and copied straight into the word's own canvas, so the layout and
// the real text are untouched. Without WebGL, or once its context is lost,
// glDots returns false and the caller draws with Canvas 2D.

// `from` and `to` are the same point of the two shapes. Per dot: x, y (cells),
// and how far it has turned from the first shape into the second, 0 to 1.
const VERTEX = `#version 300 es
in vec2 from;
in vec2 to;
in vec3 dot;
uniform float cell;
uniform vec2 size;
void main() {
  vec2 p = (dot.xy + mix(from, to, dot.z)) * cell;
  gl_Position = vec4(p / size * 2.0 - 1.0, 0.0, 1.0);
  gl_Position.y = -gl_Position.y;
}`;

// The edges are smoothed by multisampling, so dots that touch meet without a seam.
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec4 color;
out vec4 outColor;
void main() {
  outColor = vec4(color.rgb * color.a, color.a);
}`;

// How finely a dot is cut, by its size on screen in device pixels. A shape's outline is eight
// quadratic sides, each drawn as this many straight pieces. 0 is for dots too small to tell a
// circle from a square: four corners holding the same area, two triangles a dot, so a long text
// is as light on a phone as it can be.
const piecesFor = (cell: number) => (cell < 3.5 ? 0 : cell < 8 ? 2 : cell < 14 ? 3 : 6);

// A shape's outline as [x, y] points. The even points are the middles of its sides, the odd ones its corners.
function points(s: Shape, pieces: number): Float32Array {
  const out = new Float32Array(16 * Math.max(1, pieces));
  for (let k = 0; k < 8; k++) {
    const i = k * 4;
    const next = (i + 4) % 32;
    for (let j = 0; j < Math.max(1, pieces); j++) {
      const t = j / Math.max(1, pieces);
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const c = t * t;
      const p = (k * Math.max(1, pieces) + j) * 2;
      out[p] = a * s[i] + b * s[i + 2] + c * s[next];
      out[p + 1] = a * s[i + 1] + b * s[i + 3] + c * s[next + 1];
    }
  }
  return out;
}

function area(xy: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < xy.length; i += 2) {
    const n = (i + 2) % xy.length;
    sum += xy[i] * xy[n + 1] - xy[n] * xy[i + 1];
  }
  return Math.abs(sum) / 2;
}

/** The four corners of a shape, spread about their middle to hold the area the whole shape does. A rectangle's are its own. */
export function corners(s: Shape): Float32Array {
  const out = new Float32Array(8);
  for (let c = 0; c < 4; c++) out.set([s[(c * 2 + 1) * 4], s[(c * 2 + 1) * 4 + 1]], c * 2);
  const x = (out[0] + out[2] + out[4] + out[6]) / 4;
  const y = (out[1] + out[3] + out[5] + out[7]) / 4;
  const own = area(out);
  const scale = own > 0 ? Math.sqrt(area(points(s, 4)) / own) : 1;
  for (let i = 0; i < 8; i += 2) {
    out[i] = x + (out[i] - x) * scale;
    out[i + 1] = y + (out[i + 1] - y) * scale;
  }
  return out;
}

// Both shapes' outlines, point by point: [from x, from y, to x, to y].
function outline(from: Shape, to: Shape, pieces: number): Float32Array {
  const a = pieces === 0 ? corners(from) : points(from, pieces);
  const b = pieces === 0 ? corners(to) : points(to, pieces);
  const out = new Float32Array(a.length * 2);
  for (let i = 0; i < a.length; i += 2) out.set([a[i], a[i + 1], b[i], b[i + 1]], i * 2);
  return out;
}

// The outline as triangles from its first point: every shape here, and every step between two, bulges outward all round.
function triangles(pieces: number): Uint16Array {
  const ring = pieces === 0 ? 4 : 8 * pieces;
  return Uint16Array.from({ length: (ring - 2) * 3 }, (_, i) => (i % 3 === 0 ? 0 : Math.floor(i / 3) + (i % 3)));
}

type Renderer = {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  uniforms: Record<'cell' | 'size' | 'color', WebGLUniformLocation | null>;
  shapes: WebGLBuffer;
  buffer: WebGLBuffer;
  capacity: number;
  /** What the index buffer is cut for now. */
  pieces: number;
};

let renderer: Renderer | null | undefined;

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
  return shader;
}

function create(): Renderer | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true, alpha: true });
    if (!gl) return null;
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    const shapes = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, shapes);
    ['from', 'to'].forEach((name, i) => {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 16, i * 8);
    });

    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const dot = gl.getAttribLocation(program, 'dot');
    gl.enableVertexAttribArray(dot);
    gl.vertexAttribPointer(dot, 3, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(dot, 1);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const r: Renderer = {
      canvas,
      gl,
      uniforms: { cell: uniform('cell'), size: uniform('size'), color: uniform('color') },
      shapes,
      buffer,
      capacity: 0,
      pieces: -1,
    };
    canvas.addEventListener('webglcontextlost', () => {
      renderer = null;
    });
    return r;
  } catch {
    return null;
  }
}

// CSS colour -> premultiplied-ready [r, g, b, a] in 0..1, read back from a 1px canvas once per colour.
const colours = new Map<string, [number, number, number, number]>();
let probe: CanvasRenderingContext2D | null = null;
function rgba(color: string): [number, number, number, number] {
  const hit = colours.get(color);
  if (hit) return hit;
  probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  let out: [number, number, number, number] = [0, 0, 0, 1];
  if (probe) {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = color;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
    out = [r / 255, g / 255, b / 255, a / 255];
  }
  colours.set(color, out);
  return out;
}

export type GlDots = {
  /** How many dots, and for each its [x, y] in cells and how far it has turned from `from` into `to`, 0 to 1. */
  n: number;
  dots: Float32Array;
  from: Shape;
  to: Shape;
  /** One cell in device pixels. */
  cell: number;
  color: string;
};

/**
 * Draws the dots into `target` (cleared first), whose backing store is
 * bw x bh device pixels. Returns false if WebGL is not available, so the
 * caller can draw them another way.
 */
export function glDots(target: CanvasRenderingContext2D, bw: number, bh: number, { n, dots, from, to, cell, color }: GlDots): boolean {
  if (renderer === undefined) renderer = create();
  const r = renderer;
  if (!r || r.gl.isContextLost()) return false;
  const { gl, canvas, uniforms: u } = r;

  // The shared canvas only ever grows, so words of different sizes do not keep reallocating it.
  if (canvas.width < bw || canvas.height < bh) {
    canvas.width = Math.max(canvas.width, bw);
    canvas.height = Math.max(canvas.height, bh);
  }
  // Draw into its top-left bw x bh corner (WebGL counts y from the bottom).
  gl.viewport(0, canvas.height - bh, bw, bh);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, canvas.height - bh, bw, bh);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);

  // Straight sides need no cutting, whatever the size.
  const pieces = Math.min(piecesFor(cell), isStraight(from) && isStraight(to) ? 1 : 6);
  if (r.pieces !== pieces) {
    r.pieces = pieces;
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles(pieces), gl.STATIC_DRAW);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, r.shapes);
  gl.bufferData(gl.ARRAY_BUFFER, outline(from, to, pieces), gl.DYNAMIC_DRAW);

  gl.bindBuffer(gl.ARRAY_BUFFER, r.buffer);
  if (r.capacity < n) {
    r.capacity = Math.max(n, r.capacity * 2, 256);
    gl.bufferData(gl.ARRAY_BUFFER, r.capacity * 3 * 4, gl.DYNAMIC_DRAW);
  }
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, dots, 0, n * 3);

  gl.uniform1f(u.cell, cell);
  gl.uniform2f(u.size, bw, bh);
  gl.uniform4f(u.color, ...rgba(color));
  gl.drawElementsInstanced(gl.TRIANGLES, pieces === 0 ? 6 : (8 * pieces - 2) * 3, gl.UNSIGNED_SHORT, 0, n);

  target.setTransform(1, 0, 0, 1, 0, 0);
  target.clearRect(0, 0, bw, bh);
  target.drawImage(canvas, 0, 0, bw, bh, 0, 0, bw, bh);
  return true;
}
