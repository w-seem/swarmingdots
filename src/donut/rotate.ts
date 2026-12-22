/** Rotations as 3 by 3 matrices, column by column, as WebGL takes them. */
export type Vec3 = [number, number, number];
export type Mat3 = number[];

export const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** By `a` radians about the unit axis (Rodrigues). */
export function rotation([x, y, z]: Vec3, a: number): Mat3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const t = 1 - c;
  return [
    c + x * x * t, x * y * t + z * s, x * z * t - y * s,
    x * y * t - z * s, c + y * y * t, y * z * t + x * s,
    x * z * t + y * s, y * z * t - x * s, c + z * z * t,
  ];
}

/** `b`, then `a`. */
export function multiply(a: Mat3, b: Mat3): Mat3 {
  return [0, 3, 6].flatMap((c) => turn(a, [b[c], b[c + 1], b[c + 2]]));
}

export function turn(m: Mat3, [x, y, z]: Vec3): Vec3 {
  return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
}

/** The other way: a rotation's inverse is its transpose. */
export function unturn(m: Mat3, [x, y, z]: Vec3): Vec3 {
  return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
}

/** Square again: thousands of small turns multiplied together drift out of true. */
export function tidy(m: Mat3): Mat3 {
  const unit = ([x, y, z]: Vec3): Vec3 => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  };
  const a = unit([m[0], m[1], m[2]]);
  const d = a[0] * m[3] + a[1] * m[4] + a[2] * m[5];
  const b = unit([m[3] - d * a[0], m[4] - d * a[1], m[5] - d * a[2]]);
  return [...a, ...b, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
