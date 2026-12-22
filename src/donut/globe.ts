/**
 * The dotted globe from wseem.com (its DotText.tsx and OrbitStage.tsx), in black and on its own:
 * no text to burst into, no planets, no colours.
 *
 * The dots fill a ball so that they look even over its disc however it is turned. Every dot, wherever
 * it is in the ball, shows the globe's face in front of it, and that face is cut into five bands by
 * blank gaps along waves, so the bands read as solid and turn with it. One instanced WebGL2 draw;
 * only the angle changes from frame to frame.
 */

/** How fast it turns, in radians a second: the globe at the foot of wseem.com. */
const SPIN = 0.9;
/** Radians its axis leans from upright. */
const TILT = 0.35;
/** As many dots as wseem.com's intro has, and the share of the disc they cover between them. */
const DOTS = 20_300;
const COVER = 0.6;
/** A dot is a square with its corners rounded to this share of a side (Geist Pixel Circle's dot). */
const ROUND = 0.42;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 a_corner; // of the dot's square, -1 to 1
layout(location=1) in vec3 a_place;  // in the globe, of radius 1
uniform float u_angle, u_radius, u_dot, u_size; // the last three in canvas pixels
uniform vec3 u_axis;
out vec2 v_pos;

// p turned by a about u_axis.
vec3 spin(vec3 p, float a) {
  return p * cos(a) + cross(u_axis, p) * sin(a) + u_axis * dot(u_axis, p) * (1.0 - cos(a));
}

// A blank gap where one band meets the next; body is a point on the globe's own surface.
bool inGap(vec3 body) {
  float f = -body.y + 0.32 * sin(2.6 * body.x + 1.7 * body.z + 0.6) + 0.12 * body.x;
  float level = (1.25 - f) / 0.5;
  return level > 1.0 && level < 5.0 && fract(level) < 0.16;
}

void main() {
  vec2 p = spin(a_place, u_angle).xy;
  vec3 front = vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))));
  if (inGap(spin(front, -u_angle))) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0); // off the canvas
    return;
  }
  // A pixel of room round the dot for its soft edge.
  v_pos = a_corner * (u_dot * 0.5 + 1.0);
  vec2 n = (p * u_radius + v_pos) / (u_size * 0.5);
  gl_Position = vec4(n.x, -n.y, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 v_pos;
uniform float u_dot;
out vec4 o;
void main() {
  float r = ${ROUND} * u_dot;
  vec2 q = abs(v_pos) - (u_dot * 0.5 - r);
  float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  o = vec4(0.0, 0.0, 0.0, clamp(0.5 - edge, 0.0, 1.0));
}`;

/** Where the dots are: a sunflower spiral over the disc, each at a random depth in the ball. */
function places(): Float32Array {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const out = new Float32Array(DOTS * 3);
  for (let i = 0; i < DOTS; i++) {
    const r = Math.sqrt((i + 0.5) / DOTS);
    const depth = Math.sin(Math.PI * (Math.random() - 0.5));
    out.set([r * Math.cos(i * golden), r * Math.sin(i * golden), Math.sqrt(1 - r * r) * depth], i * 3);
  }
  return out;
}

function compile(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VS],
    [gl.FRAGMENT_SHADER, FS],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

/** Puts a turning globe in `stage`, filling it. Returns what takes it away again. */
export function createGlobe(stage: HTMLElement): () => void {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) return () => {};
  stage.append(canvas);

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const dots = places();
  let angleAt: WebGLUniformLocation | null = null;
  let sizeAt: Record<'radius' | 'dot' | 'size', WebGLUniformLocation | null>;
  let angle = 0;
  let last = 0;
  let frame = 0;

  const setup = () => {
    const program = compile(gl);
    gl.useProgram(program);
    const at = (name: string) => gl.getUniformLocation(program, name);
    angleAt = at('u_angle');
    sizeAt = { radius: at('u_radius'), dot: at('u_dot'), size: at('u_size') };
    gl.uniform3f(at('u_axis'), Math.sin(TILT), Math.cos(TILT), 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, dots, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(1, 1);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  };

  const draw = () => {
    gl.uniform1f(angleAt, angle);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DOTS);
  };

  const resize = () => {
    const size = Math.max(1, Math.round(stage.clientWidth * (window.devicePixelRatio || 1)));
    canvas.width = canvas.height = size;
    gl.viewport(0, 0, size, size);
    // The dots at the rim reach half a dot past the radius, and their soft edge a pixel more.
    const share = Math.sqrt((COVER * Math.PI) / DOTS); // a dot's side over the radius
    const radius = Math.max(1, (size / 2 - 1) / (1 + share / 2));
    gl.uniform1f(sizeAt.radius, radius);
    gl.uniform1f(sizeAt.dot, radius * share);
    gl.uniform1f(sizeAt.size, size);
    draw();
  };

  const tick = (now: number) => {
    // Kept within one turn, so it stays exact however long the page is open.
    if (last) angle = (angle - (SPIN * (now - last)) / 1000) % (Math.PI * 2);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  };

  /** Turning, or, with less motion asked for, holding still. */
  const run = () => {
    cancelAnimationFrame(frame);
    last = 0;
    if (!still.matches) frame = requestAnimationFrame(tick);
  };

  // Phones short of memory take GPU contexts back; when it returns, start over from where it was.
  const onLost = (event: Event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
  };
  const onRestored = () => {
    setup();
    resize();
    run();
  };

  setup();
  resize();
  run();
  const sized = new ResizeObserver(resize);
  sized.observe(stage);
  still.addEventListener('change', run);
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  return () => {
    cancelAnimationFrame(frame);
    sized.disconnect();
    still.removeEventListener('change', run);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  };
}
