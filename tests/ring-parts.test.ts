import { expect, test } from 'vitest'
import { THINGS, addressOf } from '../src/addresses.ts'
import { info, type BodyId } from '../src/bodies.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { SOURCES } from '../src/facts.ts'
import { FAINT_RINGS } from '../src/faint-rings.ts'
import { RingMarks } from '../src/ring-marks.ts'
import { RING_PARTS, countRings, ringFacts, ringMoons, ringNotes, ringsOf, type RingId } from '../src/ring-parts.ts'
import { FINE, RINGS, ringLevels } from '../src/rings.ts'
import { axesOf } from '../src/rotation.ts'
import type { SolarScene } from '../src/scene.ts'
import { add, length, scale, sub, unit } from '../src/system.ts'
import { readFileSync } from 'node:fs'
import { system } from './data.ts'

const bytes = (path: string) => { const b = readFileSync(path); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
const [coarse] = ringLevels(bytes('src/data/rings.bin'))
const fine = Float64Array.from(new Uint8Array(bytes('src/data/rings-fine.bin')), (x) => Math.cos(((x / 255) * Math.PI) / 2) ** 2)
const mean = (values: number[]) => values.reduce((sum, x) => sum + x, 0) / values.length
/** Share of light that passes between two distances, from every kilometer, and from every 15. */
const finely = (from: number, to: number) => mean(Array.from(fine.subarray(Math.round(from - FINE.from), Math.round(to - FINE.from))))
const step = (RINGS.to - RINGS.from) / RINGS.steps
const coarsely = (from: number, to: number) => {
  const [first, last] = [from, to].map((km) => Math.round((km - RINGS.from) / step))
  return mean(Array.from({ length: last - first }, (_, i) => coarse[(first + i) * 4 + 3]))
}

test('every ring that is drawn has a card, and the other way around', () => {
  expect(new Set(RING_PARTS.map(({ id }) => id)).size).toBe(RING_PARTS.length)
  for (const planet of ['jupiter', 'uranus', 'neptune'] as const) {
    const drawn = FAINT_RINGS[planet]!.rings.filter(({ arc }) => !arc)
    expect(ringsOf(planet).map(({ faint }) => faint)).toEqual(expect.arrayContaining(drawn))
    expect(countRings(planet)).toBe(drawn.length)
  }
  // The D ring has one card for all its parts.
  expect(ringsOf('saturn').filter(({ faint }) => faint).map(({ faint }) => faint!.name)).toEqual(['F', 'G', 'E'])
  expect(countRings('saturn')).toBe(7)
  const addresses = THINGS.map(({ id }) => addressOf(id))
  for (const { id } of RING_PARTS) expect(addresses.filter((x) => x === addressOf(id)), id).toHaveLength(1)
})

test('rings are listed from the inside out, and each says where it is, when it was found, and what is special', () => {
  for (const planet of ['saturn', 'jupiter', 'uranus', 'neptune'] as const) {
    const places = ringsOf(planet).filter(({ gap }) => !gap).map(({ to }) => to)
    expect(places, planet).toEqual([...places].sort((a, b) => a - b))
  }
  for (const part of RING_PARTS) {
    expect(part.to, part.id).toBeGreaterThan(part.from)
    const all = [...ringFacts(part), ...ringMoons(part)]
    for (const { value, source } of [...all, ...ringNotes(part).map(({ text, source }) => ({ value: text, source }))]) {
      expect(value, part.id).not.toMatch(/NaN|undefined|Infinity/)
      for (const s of [source].flat()) if (s) expect(SOURCES, `${part.id}: ${s}`).toHaveProperty([s as string])
    }
    expect(ringNotes(part).length, part.id).toBeGreaterThan(0)
    for (const [moon] of part.moons ?? []) expect(info(moon).parent, `${part.id}, ${moon}`).toBe(part.planet)
  }
})

/** How far a moon is from its planet on average. */
const away = (moon: BodyId, planet: BodyId) => mean(Array.from({ length: 200 }, (_, i) => length(sub(system.position(moon, 3000 + i * 0.37), system.position(planet, 3000 + i * 0.37)))))
test('moons are where the cards say that they are', () => {
  const words: Record<string, (km: number, from: number, to: number) => boolean> = {
    // The edges of Uranus' outer rings were published in steps of 100 km.
    'Along its inner side': (km, from) => km < from + 50,
    'Along its outer side': (km, _, to) => km > to - 50,
    'Within it': (km, from, to) => km > from && km < to,
    'Keeps it open': (km, from, to) => km > from && km < to,
  }
  for (const part of RING_PARTS) for (const [moon, what] of part.moons ?? []) {
    // The F ring fades out past its moons. Its bright core does not.
    const [from, to] = part.faint?.name === 'F' ? [140_200, 140_250] : [part.from, part.to]
    if (words[what]) expect(words[what](away(moon, part.planet), from, to), `${part.id}, ${moon}`).toBe(true)
  }
})

test('what passes through the rings of Saturn is what the data says', () => {
  for (const { id, edges } of RING_PARTS) if (edges && edges[0] >= RINGS.inner) {
    // The Keeler Gap is hardly wider than two steps of the coarse data.
    if (edges[1] - edges[0] > 100) expect(Math.abs(coarsely(edges[0], edges[1]) - edges[2]), id).toBeLessThan(0.01)
    expect(Math.abs(finely(edges[0], edges[1]) - edges[2]), id).toBeLessThan(0.01)
  }
})

test('from close up, rings let as much light pass as from afar, and have sharper edges', () => {
  for (let km = 74_600; km < 136_600; km += 500) expect(Math.abs(finely(km, km + 500) - coarsely(km, km + 500)), `${km} km`).toBeLessThan(0.025)
  // The inner edge of the Encke Gap, from nearly solid to empty within a few km.
  const edge = Array.from({ length: 60 }, (_, i) => finely(133_390 + i, 133_391 + i))
  expect(Math.max(...edge.slice(3).map((x, i) => x - edge[i]))).toBeGreaterThan(0.3)
})

// Waves that moons make in the rings, at their resonances with Janus 2:1, in the B ring, and 4:3, in the A ring.
test('waves of a few km are not taken for noise', () => {
  for (const [from, to] of [[96_400, 96_460], [96_480, 96_540], [125_420, 125_480], [125_500, 125_560]]) {
    const all = Array.from({ length: to - from }, (_, i) => finely(from + i, from + i + 1))
    const middle = mean(all)
    expect(Math.sqrt(mean(all.map((x) => (x - middle) ** 2))), `${from} km`).toBeGreaterThan(0.035)
  }
})

test('a line of sight finds the ring that it meets', () => {
  const marks = new RingMarks({ add() {} } as unknown as SolarScene, system)
  /** From above a planet, looking at a place in the plane of its rings, with this many km per px. */
  const at = (planet: BodyId, km: number, perPx: number, reach: number, front?: BodyId, turned = 0.7): RingId | undefined => {
    const t = 9000
    const [x, y, north] = axesOf(planet, t, system)
    const spot: Vec3 = add(scale(x, km * Math.cos(turned)), scale(y, km * Math.sin(turned)))
    const eye = add(system.position(planet, t), scale(unit(add(scale(north, 1.2), x)), 3e6))
    const to = sub(add(system.position(planet, t), spot), eye)
    const [right, down] = [y, x]
    return marks.at(t, eye, (dx, dy) => unit(add(to, add(scale(right, dx * perPx), scale(down, dy * perPx)))), reach, front)
  }
  expect(at('saturn', 100_000, 500, 5)).toBe('ring-saturn-b')
  expect(at('saturn', 119_000, 500, 5)).toBe('ring-saturn-cassini')
  expect(at('saturn', 130_000, 500, 5)).toBe('ring-saturn-a')
  expect(at('saturn', 133_600, 20, 5)).toBe('ring-saturn-encke')
  // Wide, faint rings only count where they are brightest.
  expect(at('saturn', 240_000, 1000, 5)).toBe('ring-saturn-e')
  expect(at('saturn', 400_000, 1000, 5)).toBeUndefined()
  // A narrow one counts as far as a finger misses, and no farther.
  expect(at('uranus', 51_149 + 400, 100, 12)).toBe('ring-uranus-epsilon')
  expect(at('uranus', 51_149 + 2400, 100, 12)).toBeUndefined()
  expect(at('neptune', 62_933, 100, 5)).toBe('ring-neptune-adams')
  expect(at('jupiter', 126_000, 500, 5)).toBe('ring-jupiter-main')
  // With its planet or a moon close by, only a dense ring counts, and only right there.
  expect(at('saturn', 100_000, 500, 5, 'saturn')).toBe('ring-saturn-b')
  expect(at('saturn', 138_000, 500, 5, 'saturn')).toBeUndefined()
  expect(at('uranus', 39_600, 100, 5, 'uranus')).toBeUndefined()
  // A gap narrower than a pixel does not take the place of its ring.
  expect(at('saturn', 133_600, 1000, 12)).toBe('ring-saturn-a')
  // Just outside of a bright ring, that one is meant, and not the faint one that is there.
  expect(at('saturn', 138_500, 300, 12)).toBe('ring-saturn-a')
  // Too small to mean a single one.
  expect(at('saturn', 100_000, 10_000, 5)).toBeUndefined()
})

test('from inside of a faint ring, no direction in the sky means that ring', () => {
  const marks = new RingMarks({ add() {} } as unknown as SolarScene, system)
  const t = 9000
  const [x, y, north] = axesOf('saturn', t, system)
  const from = system.position('enceladus', t)
  const middle = system.position('saturn', t)
  // A little above the plane. Its bright part is then narrow on the other side of Saturn.
  const eye = add(middle, add(scale(unit(sub(from, middle)), length(sub(from, middle))), scale(north, 800)))
  const found = new Set<RingId | undefined>()
  for (let turn = 0; turn < 360; turn += 5) for (let down = 0.02; down < 20; down *= 1.5) {
    const [a, b] = [(turn * Math.PI) / 180, (down * Math.PI) / 180]
    const level = add(scale(x, Math.cos(a)), scale(y, Math.sin(a)))
    const way = unit(add(scale(level, Math.cos(b)), scale(north, -Math.sin(b))))
    const right = add(scale(x, -Math.sin(a)), scale(y, Math.cos(a)))
    found.add(marks.at(t, eye, (dx, dy) => unit(add(way, add(scale(right, dx * 1e-3), scale(north, -dy * 1e-3)))), 5))
  }
  expect([...found]).not.toContain('ring-saturn-e')
})
