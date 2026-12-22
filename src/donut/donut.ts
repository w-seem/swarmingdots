import { IDENTITY, multiply, rotation, tidy, turn, unturn, type Mat3, type Vec3 } from './rotate.ts';

/**
 * The dotted globe from wseem.com (its DotText.tsx and OrbitStage.tsx), in black, which comes apart
 * into a donut and stays one.
 *
 * The globe: dots filling a ball, each showing the globe's face in front of it, a face cut into five
 * bands by blank gaps along waves. The donut: the same dots, two to a place, in lanes that run round
 * the ring, one row of dots to a lane. Every lane goes at its own speed, and carries a few runs of
 * dots that swell towards their front, so the lanes can be seen racing one another. A donut's worth
 * of depth is drawn first, unseen, so its far side is hidden by its near one.
 *
 * Dragging turns the whole thing any way round; let go, it glides to a stop. One instanced WebGL2
 * draw: every dot's place is a function of the time and two rotations.
 */

/** How fast the globe turns, in radians a second (as at the foot of wseem.com), and its axis's lean from upright. */
const SPIN = 0.9;
const TILT = 0.35;
/** How far round it starts: at 0 its dots line up into the spiral they were laid out on. */
const HEAD_START = 1;
const globeAt = (age: number) => rotation(AXIS, -HEAD_START - SPIN * age);
/** As many dots as wseem.com's intro has, and the share of the globe's disc they cover between them. */
const DOTS = 20_300;
const COVER = 0.6;
/** A dot is a square with its corners rounded to this share of a side (Geist Pixel Circle's dot). */
const ROUND = 0.42;

/** Seconds the globe is a globe, seconds it takes to become the donut, and the share of that by which the last dot leaves after the first. */
const HOLD = 1.3;
const MORPH = 1.9;
const STAGGER = 0.4;

/** Sizes, as shares of half the stage: the globe, and the donut's ring (to the middle of its tube) and tube. */
const GLOBE = 0.8;
const RING = 0.63;
const TUBE = 0.3;
/** How the donut first sits: leaning back from face on, then rolled. */
const LEAN = 0.95;
const ROLL = -0.35;
/** How far off the eye is, in halves of the stage. */
const EYE = 5;

/**
 * Lanes go at whole multiples of STEP radians a second, so that after LOOP seconds every one is back
 * where it began and the clock can start again. The fastest moves less than half the gap between two
 * dots each frame: any faster and it would seem to run backwards.
 */
const STEP = 0.05;
const LOOP = (Math.PI * 2) / STEP;
const SLOWEST = 3;
const FASTEST = 13;

/** How quickly a let-go drag dies away (per second), and how far an arrow key turns it (radians). */
const DRAG_DECAY = 1.8;
const KEY_TURN = 0.2;

/** Shared by the dots and the unseen donut: from the donut's own space, or the globe's, to the screen. */
const VIEW = `
vec4 view(vec3 p, float depth) {
  float near = mix(1.0, ${EYE.toFixed(1)} / (${EYE.toFixed(1)} - p.z), depth);
  return vec4(p.x * near, -p.y * near, -p.z * 0.5, 1.0);
}
vec3 onTube(float around, float across, float tube) {
  float out_ = ${RING} + tube * cos(across);
  return vec3(out_ * cos(around), out_ * sin(around), tube * sin(across));
}`;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 a_corner; // of the dot's square, -1 to 1
layout(location=1) in vec3 a_ball;   // its place in the globe, of radius 1
layout(location=2) in vec2 a_place;  // on the donut: round the ring at the start, and round the tube
layout(location=3) in vec3 a_lane;   // its lane's speed in steps, runs of dots, and where they start
layout(location=4) in float a_delay; // how late it leaves, 0 to 1
uniform mat3 u_globe, u_donut;
uniform float u_time, u_morph, u_half, u_globeDot, u_donutDot; // sizes in canvas pixels
out vec2 v_pos;
out float v_dot;
${VIEW}
// A blank gap where one of the globe's bands meets the next; body is a point on its surface.
bool inGap(vec3 body) {
  float f = -body.y + 0.32 * sin(2.6 * body.x + 1.7 * body.z + 0.6) + 0.12 * body.x;
  float level = (1.25 - f) / 0.5;
  return level > 1.0 && level < 5.0 && fract(level) < 0.16;
}

void main() {
  float k = clamp((u_morph - a_delay * ${STAGGER}) / ${1 - STAGGER}, 0.0, 1.0);
  float e = k * k * k * (k * (6.0 * k - 15.0) + 10.0);

  vec3 ball = u_globe * a_ball;
  vec3 front = vec3(ball.xy, sqrt(max(0.0, 1.0 - dot(ball.xy, ball.xy))));
  float globeDot = inGap(front * u_globe) ? 0.0 : u_globeDot;

  float around = a_place.x + a_lane.x * ${STEP} * u_time;
  vec3 ring = u_donut * onTube(around, a_place.y, ${TUBE});
  vec3 normal = u_donut * vec3(cos(a_place.y) * vec2(cos(around), sin(around)), sin(a_place.y));
  // Bigger towards the front of its run, and away from a light up and to the left.
  float run = fract(a_lane.y * a_place.x / ${(Math.PI * 2).toFixed(7)} + a_lane.z);
  float shade = 0.5 - 0.5 * dot(normal, normalize(vec3(-0.5, -0.65, 0.6)));
  float donutDot = u_donutDot * (0.35 + 0.46 * run * run * run + 0.3 * shade) * smoothstep(-0.15, 0.3, normal.z);
  // On its way, every dot shows; the far side goes only once there is a near one to hide it.
  donutDot = mix(u_globeDot, donutDot, smoothstep(0.55, 1.0, k));

  v_dot = mix(globeDot, donutDot, smoothstep(0.0, 0.45, k));
  if (v_dot <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // off the canvas
    return;
  }
  // A pixel of room round the dot for its soft edge.
  v_pos = a_corner * (v_dot * 0.5 + 1.0);
  gl_Position = view(mix(ball * ${GLOBE}, ring, e), e);
  gl_Position.xy += vec2(v_pos.x, -v_pos.y) / u_half;
}`;

const FS = `#version 300 es
precision highp float;
in vec2 v_pos;
in float v_dot;
out vec4 o;
void main() {
  float r = ${ROUND} * v_dot;
  vec2 q = abs(v_pos) - (v_dot * 0.5 - r);
  float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  // Smaller than a pixel, a dot is fainter instead.
  o = vec4(0.0, 0.0, 0.0, clamp(0.5 - edge, 0.0, 1.0) * min(1.0, v_dot));
}`;

/** The unseen donut that hides the far side: a grid wrapped round the tube, only its depth drawn. */
const AROUND = 96;
const ACROSS = 32;
const HIDE_VS = `#version 300 es
precision highp float;
uniform mat3 u_donut;
uniform float u_tube;
${VIEW}
void main() {
  // Two triangles to a square of the grid.
  int square = gl_VertexID / 6, corner = gl_VertexID % 6;
  int x = corner == 1 || corner == 2 || corner == 4 ? 1 : 0;
  int y = corner == 2 || corner == 4 || corner == 5 ? 1 : 0;
  float around = float(square % ${AROUND} + x) * ${((Math.PI * 2) / AROUND).toFixed(7)};
  float across = float(square / ${AROUND} + y) * ${((Math.PI * 2) / ACROSS).toFixed(7)};
  gl_Position = view(u_donut * onTube(around, across, u_tube), 1.0);
}`;
const HIDE_FS = `#version 300 es
precision mediump float;
out vec4 o;
void main() { o = vec4(0.0); }`;

/** Where the donut sits before anyone turns it. */
const SEAT = multiply(rotation([0, 0, 1], ROLL), rotation([1, 0, 0], LEAN));
const AXIS: Vec3 = [Math.sin(TILT), Math.cos(TILT), 0];

const FLOATS = 9;

/** Every dot: its place in the globe, its place on the donut, its lane, and when it leaves. */
function plan(): { data: Float32Array; gap: number } {
  // The donut's places: lanes round the tube, each with as many dots as fit it at one even gap.
  const gap = Math.sqrt((4 * Math.PI * Math.PI * RING * TUBE) / (DOTS / 2));
  const lanes = Math.round((Math.PI * 2 * TUBE) / gap);
  const places: { around: number; across: number; lane: Vec3 }[] = [];
  let speed = 0;
  for (let l = 0; l < lanes; l++) {
    const across = (l / lanes) * Math.PI * 2;
    const n = Math.round((Math.PI * 2 * (RING + TUBE * Math.cos(across))) / gap);
    // Never near the speed of the lane beside it, or the two would run as one.
    let next = speed;
    while (Math.abs(next - speed) < 3) next = SLOWEST + Math.floor(Math.random() * (FASTEST - SLOWEST + 1));
    speed = next;
    const lane: Vec3 = [speed, 2 + Math.floor(Math.random() * 4), Math.random()];
    const start = Math.random();
    for (let i = 0; i < n; i++) places.push({ around: ((i + start) / n) * Math.PI * 2, across, lane });
  }

  // The globe's: a sunflower spiral over the disc, each at a random depth in the ball.
  const golden = Math.PI * (3 - Math.sqrt(5));
  // How the globe stands, seen from the donut, halfway through the change.
  const midway = globeAt(HOLD + MORPH / 2);
  const balls = Array.from({ length: DOTS }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / DOTS);
    const depth = Math.sin(Math.PI * (Math.random() - 0.5));
    const at: Vec3 = [r * Math.cos(i * golden), r * Math.sin(i * golden), Math.sqrt(1 - r * r) * depth];
    const [x, y, z] = unturn(SEAT, turn(midway, at));
    return { at, around: Math.atan2(y, x), across: Math.atan2(z, Math.hypot(x, y) - 0.6) };
  });

  // Each dot goes to a place on its own side of the donut: slice by slice round the ring, and in
  // order round the tube within a slice, so the hole opens from the middle and few dots cross.
  const wrap = (a: number) => (a + Math.PI * 4) % (Math.PI * 2);
  const slices = 90;
  const inOrder = (list: { around: number; across: number }[]) => {
    const order = list.map((_, i) => i).sort((a, b) => wrap(list[a].around) - wrap(list[b].around));
    const out: number[] = [];
    for (let s = 0; s < slices; s++) {
      const slice = order.slice(Math.floor((s * order.length) / slices), Math.floor(((s + 1) * order.length) / slices));
      out.push(...slice.sort((a, b) => wrap(list[a].across) - wrap(list[b].across)));
    }
    return out;
  };
  const from = inOrder(balls);
  const to = inOrder(places);

  const data = new Float32Array(DOTS * FLOATS);
  from.forEach((b, rank) => {
    const place = places[to[Math.floor((rank * places.length) / DOTS)]];
    data.set([...balls[b].at, place.around, place.across, ...place.lane, Math.random()], rank * FLOATS);
  });
  return { data, gap };
}

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return { program, at: (name: string) => gl.getUniformLocation(program, name) };
}

/** Puts the globe that becomes a donut in `stage`, filling it. Returns what takes it away again. */
export function createDonut(stage: HTMLElement): () => void {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false, depth: true });
  if (!gl) return () => {};
  stage.append(canvas);

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const { data, gap } = plan();
  let dots: ReturnType<typeof compile>;
  let hide: ReturnType<typeof compile>;
  let frame = 0;
  let last = 0;
  /** Seconds since it began, for the change; and the lanes' clock, which starts again every LOOP. */
  let age = 0;
  let lanes = 0;
  /** How it has been turned by hand, and how it is still turning (radians a second, right and down). */
  let turned: Mat3 = IDENTITY;
  let glide = { x: 0, y: 0 };

  const setup = () => {
    hide = compile(gl, HIDE_VS, HIDE_FS);
    dots = compile(gl, VS, FS);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let offset = 0;
    [3, 2, 3, 1].forEach((size, i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
      gl.vertexAttribDivisor(i + 1, 1);
      offset += size;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
  };

  const draw = () => {
    const morph = still.matches ? 1 : Math.min(1, Math.max(0, (age - HOLD) / MORPH));
    const donut = multiply(turned, SEAT);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Swelling from nothing inside the tube as the dots arrive on it.
    const swell = Math.min(1, Math.max(0, (morph - 0.6) / 0.4));
    if (swell > 0) {
      gl.useProgram(hide.program);
      gl.uniformMatrix3fv(hide.at('u_donut'), false, donut);
      gl.uniform1f(hide.at('u_tube'), TUBE * 0.96 * swell);
      gl.colorMask(false, false, false, false);
      gl.drawArrays(gl.TRIANGLES, 0, AROUND * ACROSS * 6);
      gl.colorMask(true, true, true, true);
    }

    const half = canvas.width / 2;
    gl.depthMask(false);
    gl.useProgram(dots.program);
    gl.uniformMatrix3fv(dots.at('u_globe'), false, multiply(turned, globeAt(age)));
    gl.uniformMatrix3fv(dots.at('u_donut'), false, donut);
    gl.uniform1f(dots.at('u_time'), lanes);
    gl.uniform1f(dots.at('u_morph'), morph);
    gl.uniform1f(dots.at('u_half'), half);
    gl.uniform1f(dots.at('u_globeDot'), half * GLOBE * Math.sqrt((COVER * Math.PI) / DOTS));
    gl.uniform1f(dots.at('u_donutDot'), half * gap);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DOTS);
  };

  const resize = () => {
    canvas.width = canvas.height = Math.max(1, Math.round(stage.clientWidth * (window.devicePixelRatio || 1)));
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw();
  };

  /** Turns it as if the point facing you were pushed `x` right and `y` down (radians). */
  const push = (x: number, y: number) => {
    const angle = Math.hypot(x, y);
    if (angle) turned = tidy(multiply(rotation([-y / angle, x / angle, 0], angle), turned));
  };

  const tick = (now: number) => {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    age = Math.min(age + dt, HOLD + MORPH);
    lanes = (lanes + dt) % LOOP;
    if (!held) {
      push(glide.x * dt, glide.y * dt);
      const keep = Math.exp(-DRAG_DECAY * dt);
      glide = { x: glide.x * keep, y: glide.y * keep };
    }
    draw();
    frame = requestAnimationFrame(tick);
  };

  /** Going, or, with less motion asked for, a donut that only moves when it is dragged. */
  const run = () => {
    cancelAnimationFrame(frame);
    last = 0;
    glide = { x: 0, y: 0 };
    if (still.matches) draw();
    else frame = requestAnimationFrame(tick);
  };

  let held: { id: number; x: number; y: number; at: number } | null = null;
  const onDown = (e: PointerEvent) => {
    if (held || e.button !== 0) return;
    held = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp };
    glide = { x: 0, y: 0 };
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== held?.id) return;
    // The donut's edge moves with the finger: half the stage is one radian.
    const half = stage.clientWidth / 2;
    const x = (e.clientX - held.x) / half;
    const y = (e.clientY - held.y) / half;
    const dt = Math.max(0.001, (e.timeStamp - held.at) / 1000);
    held = { id: held.id, x: e.clientX, y: e.clientY, at: e.timeStamp };
    push(x, y);
    // The speed it is let go at, evened out over the last few moves.
    const mix = 1 - Math.exp(-dt / 0.04);
    glide = { x: glide.x + (x / dt - glide.x) * mix, y: glide.y + (y / dt - glide.y) * mix };
    if (still.matches) draw();
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== held?.id) return;
    // Held still before letting go: it stays where it was put.
    if (e.timeStamp - held.at > 80 || still.matches) glide = { x: 0, y: 0 };
    held = null;
  };
  const onKey = (e: KeyboardEvent) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!way) return;
    e.preventDefault();
    push(way[0] * KEY_TURN, way[1] * KEY_TURN);
    if (still.matches) draw();
  };

  // Phones short of memory take GPU contexts back; when it returns, carry on from where it was.
  const onLost = (e: Event) => {
    e.preventDefault();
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
  const listening = new AbortController();
  const { signal } = listening;
  still.addEventListener('change', run, { signal });
  canvas.addEventListener('pointerdown', onDown, { signal });
  canvas.addEventListener('pointermove', onMove, { signal });
  canvas.addEventListener('pointerup', onUp, { signal });
  canvas.addEventListener('pointercancel', onUp, { signal });
  stage.addEventListener('keydown', onKey, { signal });
  canvas.addEventListener('webglcontextlost', onLost, { signal });
  canvas.addEventListener('webglcontextrestored', onRestored, { signal });

  return () => {
    cancelAnimationFrame(frame);
    sized.disconnect();
    listening.abort();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  };
}
