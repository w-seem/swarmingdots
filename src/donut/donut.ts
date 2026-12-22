import { IDENTITY, multiply, rotation, tidy, turn, unturn, type Mat3, type Vec3 } from './rotate.ts';

/**
 * The dotted globe from wseem.com (its DotText.tsx and OrbitStage.tsx), in black, which comes apart
 * into a donut, and back again when asked (the switch under it, Donut.tsx).
 *
 * The globe: dots filling a ball, each showing the globe's face in front of it, a face cut into five
 * bands by blank gaps along waves. The donut: the same dots all through its inside, as they are in the
 * globe, so it is seen through in the same way, and with no gaps. They run round the ring in lanes,
 * every lane at its own speed. Every dot is the same size, always: on the globe, on its way and on
 * the donut, near or far.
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
/** As many dots as wseem.com's intro has, each half as wide as its footer's: between them they would cover about a quarter of the globe's disc. */
const DOTS = 20_300;
const COVER = 1.07 / 4;
/** A dot is a square with its corners rounded to this share of a side (Geist Pixel Circle's dot). */
const ROUND = 0.42;

/** Seconds the globe is a globe at first, seconds one takes to become the other, and the share of that by which the last dot leaves after the first. */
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
 * Lanes, side by side round the tube. They go at whole multiples of STEP radians a second, so that
 * after LOOP seconds every one is back where it began and the clock can start again.
 */
const LANES = 96;
const STEP = 0.05;
const LOOP = (Math.PI * 2) / STEP;
const SLOWEST = 3;
const FASTEST = 16;

/** How quickly a let-go drag dies away, per second. */
const DRAG_DECAY = 1.8;
/**
 * Arrow keys push it: the speed one held down brings it to (radians a second), the speed it has at
 * once, so that a tap is felt, and how quickly it gets there and stops again, per second.
 */
const KEY_SPEED = 1.6;
const KEY_KICK = 0.5;
const KEY_EASE = 6;
/** With less motion asked for there is no gliding: a key turns it this far at a time, in radians. */
const KEY_TURN = 0.2;
const KEYS: Record<string, [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 a_corner; // of the dot's square, -1 to 1
layout(location=1) in vec3 a_ball;   // its place in the globe, of radius 1
layout(location=2) in vec3 a_place;  // on the donut: round the ring at the start, round the tube, and how far out in it
layout(location=3) in float a_speed; // its lane's, in steps
layout(location=4) in float a_delay; // how late it leaves, 0 to 1
uniform mat3 u_globe, u_donut;
uniform float u_time, u_morph, u_half, u_dot; // the last two in canvas pixels
out vec2 v_pos;
out float v_alpha;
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

  float around = a_place.x + a_speed * ${STEP} * u_time;
  float out_ = ${RING} + a_place.z * cos(a_place.y);
  vec3 ring = u_donut * vec3(out_ * cos(around), out_ * sin(around), a_place.z * sin(a_place.y));

  // The globe's gaps fill in as it comes apart: all of the donut is dotted.
  v_alpha = mix(inGap(front * u_globe) ? 0.0 : 1.0, 1.0, smoothstep(0.0, 0.45, k));
  if (v_alpha <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // off the canvas
    return;
  }
  // A pixel of room round the dot for its soft edge.
  v_pos = a_corner * (u_dot * 0.5 + 1.0);
  vec3 at = mix(ball * ${GLOBE}, ring, e);
  float near = mix(1.0, ${EYE.toFixed(1)} / (${EYE.toFixed(1)} - at.z), e);
  vec2 n = at.xy * near + v_pos / u_half;
  gl_Position = vec4(n.x, -n.y, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 v_pos;
in float v_alpha;
uniform float u_dot;
out vec4 o;
void main() {
  float r = ${ROUND} * u_dot;
  vec2 q = abs(v_pos) - (u_dot * 0.5 - r);
  float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  o = vec4(0.0, 0.0, 0.0, clamp(0.5 - edge, 0.0, 1.0) * v_alpha);
}`;

/** Where the donut sits before anyone turns it. */
const SEAT = multiply(rotation([0, 0, 1], ROLL), rotation([1, 0, 0], LEAN));
const AXIS: Vec3 = [Math.sin(TILT), Math.cos(TILT), 0];

const FLOATS = 8;

/** Every dot: its place in the globe, its place on the donut, its lane's speed, and when it leaves. */
function plan(): Float32Array {
  // The donut's places. A lane further out is longer, so it has more of the dots; each is near its
  // even share of the way round, and as deep in the tube as chance has it, at the one spread of
  // depths that looks even from every side (as the globe's does).
  const places: { around: number; across: number; depth: number; speed: number }[] = [];
  let speed = 0;
  let share = 0;
  for (let l = 0; l < LANES; l++) {
    const across = (l / LANES) * Math.PI * 2;
    share += (1 + ((TUBE * Math.PI) / 4 / RING) * Math.cos(across)) / LANES;
    const n = Math.round(share * DOTS) - places.length;
    // Never near the speed of the lane beside it, or the two would run as one.
    let next = speed;
    while (Math.abs(next - speed) < 3) next = SLOWEST + Math.floor(Math.random() * (FASTEST - SLOWEST + 1));
    speed = next;
    for (let i = 0; i < n; i++) {
      const depth = TUBE * Math.sqrt(1 - Math.random() ** 2);
      places.push({ around: ((i + Math.random()) / n) * Math.PI * 2, across, depth, speed });
    }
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
    const place = places[to[rank]];
    data.set([...balls[b].at, place.around, place.across, place.depth, place.speed, Math.random()], rank * FLOATS);
  });
  return data;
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

export type Shape = 'globe' | 'donut';

/**
 * Puts the globe that becomes a donut in `stage`, filling it. `onShape` hears which it is, or is on
 * its way to being, each time that changes. Returns what changes it and what takes it away again.
 */
export function createDonut(stage: HTMLElement, onShape: (shape: Shape) => void) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) return { show: onShape, remove: () => {} };
  stage.append(canvas);

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const data = plan();
  let dots: ReturnType<typeof compile>;
  let frame = 0;
  let last = 0;
  /** Which it is to be, how far it is from globe (0) to donut (1), and the seconds left until it first changes by itself. */
  let shape: Shape = still.matches ? 'donut' : 'globe';
  let morph = still.matches ? 1 : 0;
  let hold = HOLD;
  /** The globe's clock, which starts again every full turn; and the lanes', every LOOP. */
  let age = 0;
  let lanes = 0;
  /** How it has been turned by hand, and how it is still turning (radians a second, right and down). */
  let turned: Mat3 = IDENTITY;
  let glide = { x: 0, y: 0 };
  /** How quickly that dies away, and the arrow keys held down. */
  let decay = DRAG_DECAY;
  const keys = new Set<string>();

  const setup = () => {
    dots = compile(gl, VS, FS);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let offset = 0;
    [3, 3, 1, 1].forEach((size, i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
      gl.vertexAttribDivisor(i + 1, 1);
      offset += size;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  };

  const draw = () => {
    const donut = multiply(turned, SEAT);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const half = canvas.width / 2;
    gl.useProgram(dots.program);
    gl.uniformMatrix3fv(dots.at('u_globe'), false, multiply(turned, globeAt(age)));
    gl.uniformMatrix3fv(dots.at('u_donut'), false, donut);
    gl.uniform1f(dots.at('u_time'), lanes);
    gl.uniform1f(dots.at('u_morph'), morph);
    gl.uniform1f(dots.at('u_half'), half);
    gl.uniform1f(dots.at('u_dot'), half * GLOBE * Math.sqrt((COVER * Math.PI) / DOTS));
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
    age = (age + dt) % ((Math.PI * 2) / SPIN);
    if (hold > 0 && (hold -= dt) <= 0) show('donut');
    morph = shape === 'donut' ? Math.min(1, morph + dt / MORPH) : Math.max(0, morph - dt / MORPH);
    lanes = (lanes + dt) % LOOP;
    if (!held) {
      push(glide.x * dt, glide.y * dt);
      // Eased to the keys' speed while any are held (as fast slantwise as straight), or to a stop.
      let [x, y] = [0, 0];
      for (const key of keys) [x, y] = [x + KEYS[key][0], y + KEYS[key][1]];
      const speed = KEY_SPEED / Math.max(1, Math.hypot(x, y));
      const keep = Math.exp(-decay * dt);
      glide = { x: x * speed + (glide.x - x * speed) * keep, y: y * speed + (glide.y - y * speed) * keep };
    }
    draw();
    frame = requestAnimationFrame(tick);
  };

  /** Changes it, from wherever it has got to; with less motion asked for, at once. */
  const show = (to: Shape) => {
    hold = 0;
    shape = to;
    onShape(to);
    if (still.matches) {
      morph = to === 'donut' ? 1 : 0;
      draw();
    }
  };

  /** Going, or, with less motion asked for, still until it is dragged. */
  const run = () => {
    cancelAnimationFrame(frame);
    last = 0;
    glide = { x: 0, y: 0 };
    if (still.matches) show(hold > 0 ? 'donut' : shape);
    else frame = requestAnimationFrame(tick);
  };

  let held: { id: number; x: number; y: number; at: number } | null = null;
  const onDown = (e: PointerEvent) => {
    if (held || e.button !== 0) return;
    held = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp };
    glide = { x: 0, y: 0 };
    decay = DRAG_DECAY;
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
  // The keys turn it while it has the focus, or nothing has.
  const onKey = (e: KeyboardEvent) => {
    const way = KEYS[e.key];
    const elsewhere = e.target !== stage && e.target !== document.body;
    if (!way || elsewhere || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (still.matches) {
      push(way[0] * KEY_TURN, way[1] * KEY_TURN);
      draw();
    } else if (!keys.has(e.key)) {
      keys.add(e.key);
      decay = KEY_EASE;
      glide = { x: glide.x + way[0] * KEY_KICK, y: glide.y + way[1] * KEY_KICK };
    }
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key);
  // A key let go of in another window is never heard of here.
  const onBlur = () => keys.clear();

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
  window.addEventListener('keydown', onKey, { signal });
  window.addEventListener('keyup', onKeyUp, { signal });
  window.addEventListener('blur', onBlur, { signal });
  canvas.addEventListener('webglcontextlost', onLost, { signal });
  canvas.addEventListener('webglcontextrestored', onRestored, { signal });

  return {
    show,
    remove: () => {
      cancelAnimationFrame(frame);
      sized.disconnect();
      listening.abort();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    },
  };
}
