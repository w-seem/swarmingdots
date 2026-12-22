import assert from 'node:assert/strict'
import { test } from 'node:test'
import { IDENTITY, multiply, rotation, tidy, turn, unturn, type Vec3 } from '../src/donut/rotate.ts'

const near = (a: number[], b: number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`))

test('a quarter turn about each axis', () => {
  near(turn(rotation([0, 0, 1], Math.PI / 2), [1, 0, 0]), [0, 1, 0])
  near(turn(rotation([1, 0, 0], Math.PI / 2), [0, 1, 0]), [0, 0, 1])
  near(turn(rotation([0, 1, 0], Math.PI / 2), [0, 0, 1]), [1, 0, 0])
})

test('multiply applies the second first, and unturn undoes a turn', () => {
  const a = rotation([0, 0, 1], 0.7)
  const b = rotation([1, 0, 0], -1.2)
  const p: Vec3 = [0.3, -0.5, 0.9]
  near(turn(multiply(a, b), p), turn(a, turn(b, p)))
  near(unturn(a, turn(a, p)), p)
})

test('a full turn made of small drags comes back round, still square', () => {
  let m = IDENTITY
  for (let i = 0; i < 3600; i++) m = tidy(multiply(rotation([0.6, 0.8, 0], (Math.PI * 2) / 3600), m))
  near(m, IDENTITY)
})
