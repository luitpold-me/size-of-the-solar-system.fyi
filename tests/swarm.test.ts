import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import manifest from '../src/data/swarm.json'
import { BODIES } from '../src/bodies.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { GROUPS } from '../src/groups.ts'
import { PARTS } from '../src/parts.ts'
import { EPOCH, advance, drift, stepAt, type Tugs } from '../src/swarm.ts'
import { AU_KM, physical } from '../src/system.ts'
import { RANGE } from '../src/time.ts'
import { system } from './data.ts'

const file = readFileSync('src/data/swarm.bin')
const all = new Float32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))
const head = manifest.steps * (3 + 3 * manifest.gm.length)
const tugs: Tugs = { ...manifest, pulls: Float64Array.from(all.subarray(0, head)) }
const bodies = all.subarray(head)
const stateOf = (index: number) => Float64Array.from(bodies.subarray(index * 6, index * 6 + 6))
const groupOf = (index: number) => {
  let end = 0
  return GROUPS.find((g) => index < (end += g.shown))!
}
/** Answers from JPL Horizons, which also counts the pull of large asteroids and relativity. See scripts/build-swarm.ts. */
const truth = JSON.parse(readFileSync('tests/fixtures/swarm.json', 'utf8')) as { index: number; spk: string; t: number; p: Vec3; /** One standard deviation, km. */ unsure: number }[]

test('the file holds what the list of groups says', () => {
  expect(bodies.length).toBe(6 * GROUPS.reduce((sum, g) => sum + g.shown, 0))
  expect(PARTS.reduce((sum, p) => sum + p.count, 0) * 6).toBe(bodies.length)
  expect(bodies.every(Number.isFinite)).toBe(true)
  // Every moment is within reach of a step.
  expect(stepAt(RANGE.start, manifest.step)).toBeGreaterThanOrEqual(manifest.first)
  expect(stepAt(RANGE.end, manifest.step)).toBeLessThanOrEqual(manifest.first + manifest.steps)
})

test('no dot is one of the asteroids that are shown up close', () => {
  const close = BODIES.filter((b) => physical(b.id)?.sbdb).map((b) => ({ id: b.id, there: system.position(b.id, EPOCH) }))
  expect(close.length).toBeGreaterThan(10)
  for (const { id, there } of close) {
    let least = Infinity
    // Dots count from the common center of the Sun and the three innermost planets, which is less than 1,000 km from the Sun.
    for (let i = 0; i < bodies.length; i += 6) least = Math.min(least, Math.hypot(bodies[i] * AU_KM - there[0], bodies[i + 1] * AU_KM - there[1], bodies[i + 2] * AU_KM - there[2]))
    expect(least, id).toBeGreaterThan(1e5)
  }
})

test('small bodies are where JPL Horizons has them, from 1951 to 2098', () => {
  const misses: Record<string, number[]> = {}
  for (const { index, t, p } of truth) {
    const s = stateOf(index)
    const k = stepAt(t, manifest.step)
    advance(s, 0, k, tugs)
    drift(s, 0, t - EPOCH - k * manifest.step, tugs.sun)
    const miss = Math.hypot(s[0] * AU_KM - p[0], s[1] * AU_KM - p[1], s[2] * AU_KM - p[2])
    ;(misses[groupOf(index).id] ??= []).push(miss)
  }
  for (const g of GROUPS) {
    expect(misses[g.id].length).toBeGreaterThan(40)
    // Centaurs can come close to Jupiter, where steps of 60 days are coarse.
    expect(Math.max(...misses[g.id]), g.id).toBeLessThan({ belt: 1.5e5, trojans: 2e4, kuiper: 3e4, centaurs: 2.5e5 }[g.id])
    expect(misses[g.id].sort((a, b) => a - b)[Math.floor(misses[g.id].length / 2)], g.id).toBeLessThan(2e4)
  }
})

test('JPL itself knows these orbits as well as the cards say', () => {
  const most = Object.fromEntries(GROUPS.map((g) => [g.id, Math.max(...truth.filter((x) => groupOf(x.index) === g).map((x) => x.unsure))]))
  expect(most.belt).toBeLessThan(1e5)
  expect(most.trojans).toBeLessThan(1e5)
  expect(most.kuiper).toBeLessThan(1.5e7)
  expect(most.centaurs).toBeLessThan(1.5e7)
})

test('2017 OF201 and 2010 WD81 are there, although errors that cancel each other make their orbits look uncertain', () => {
  for (const spk of ['54533005', '54689012']) {
    const answers = truth.filter((x) => x.spk === spk)
    expect(answers.length, spk).toBe(6)
    expect(groupOf(answers[0].index).id).toBe('kuiper')
  }
})

test('2015 RQ278 and 2026 DG11 are not there, because their orbits are less certain than they look', () => {
  // Where JPL Horizons has them at the epoch, km. By 1950 or 2100, one standard deviation is 43 and 36 million km.
  for (const there of [[6047765590, 2367793367, 835975130], [-476924683, -54864283, 75591963]]) {
    let least = Infinity
    for (let i = 0; i < bodies.length; i += 6) least = Math.min(least, Math.hypot(bodies[i] * AU_KM - there[0], bodies[i + 1] * AU_KM - there[1], bodies[i + 2] * AU_KM - there[2]))
    expect(least).toBeGreaterThan(1e5)
  }
})

test('running time back leads to where it began', () => {
  const start = Float64Array.from(bodies.subarray(0, 600))
  const s = start.slice()
  advance(s, 0, 400, tugs)
  expect(Math.abs(s[0] - start[0])).toBeGreaterThan(1e-3)
  advance(s, 400, -300, tugs)
  advance(s, -300, 0, tugs)
  for (let i = 0; i < s.length; i++) expect(Math.abs(s[i] - start[i])).toBeLessThan(1e-9)
})
