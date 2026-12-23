/**
 * The orbits of the ISS and of Hubble, as JPL Horizons has them from published tracking data: where the orbit crosses
 * the equator, its tilt and its size, every few days since launch. Writes src/data/orbits.json.
 */
import { writeFile } from 'node:fs/promises'
import { cross } from '../src/elements.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { equatorOf } from '../src/rotation.ts'
import { dot, length, scale } from '../src/system.ts'
import { VECTORS, answer, parseState } from './horizons.ts'
import { LOW } from './tracks.ts'

/** When the data was asked for. To renew it, set today's date and run this script and build-fixtures.ts. */
const LAST = '2026-12-23'
/** Not a whole part of a day, so that the samples meet the object all around its orbit. */
const STEP = '347m'
/** One value for so many days. That evens out the wobble within a single orbit, and single bad samples. */
const DAYS = 5
/** For so long after the last sample the orbit goes on turning as it did in the last 30 days. */
const AFTER = 180
/** Days are left out as long as straight lines between the others stay so close: degrees, degrees, km. */
const CLOSE = [0.1, 0.03, 2]
const DEG = 180 / Math.PI

/** Moment, place of the node in degrees along the equator, tilt in degrees, distance from the center of Earth in km. */
type Knot = [t: number, node: number, tilt: number, km: number]

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]
const between = (a: Knot, b: Knot, t: number) => a.map((x, i) => x + ((b[i] - x) * (t - a[0])) / (b[0] - a[0])) as Knot
const round = (x: number, digits: number) => Number(x.toFixed(digits))

async function read(target: string, spans: string[]): Promise<Knot[]> {
  const samples: Knot[] = []
  for (let i = 1; i < spans.length; i++) {
    const lines = await answer({ ...VECTORS, COMMAND: target, CENTER: '500@399', START_TIME: spans[i - 1], STOP_TIME: spans[i], STEP_SIZE: STEP })
    for (const { jd, p, v } of lines.map(parseState)) {
      const t = jd - 2451545
      if (samples.length && t <= samples.at(-1)![0]) continue
      const [x, y, pole] = equatorOf(t)
      const normal = cross(p, v)
      const up = scale(normal, 1 / length(normal))
      const node = Math.atan2(dot(cross(pole, up), y), dot(cross(pole, up), x)) * DEG
      const before = samples.at(-1)?.[1] ?? node
      samples.push([t, node + 360 * Math.round((before - node) / 360), Math.acos(dot(pole, up)) * DEG, length(p as Vec3)])
    }
  }
  return samples
}

function smooth(samples: Knot[]): Knot[] {
  const knots: Knot[] = []
  for (let from = 0; from < samples.length;) {
    let to = from
    while (to < samples.length && samples[to][0] < samples[from][0] + DAYS) to++
    const some = samples.slice(from, to)
    const km = median(some.map((s) => s[3]))
    const good = some.map((s) => s[3]).filter((r) => Math.abs(r - km) < 40)
    if (some.length > 5) knots.push([median(some.map((s) => s[0])), median(some.map((s) => s[1])), median(some.map((s) => s[2])), good.reduce((a, b) => a + b) / good.length])
    from = to
  }
  return knots
}

function thin(knots: Knot[]): Knot[] {
  const kept = [knots[0]]
  for (let from = 0; from < knots.length - 1;) {
    let to = from + 1
    const fits = (end: number) => knots.slice(from + 1, end).every((k) => between(knots[from], knots[end], k[0]).slice(1).every((x, i) => Math.abs(x - k[i + 1]) < CLOSE[i]))
    while (to + 1 < knots.length && fits(to + 1)) to++
    kept.push(knots[to])
    from = to
  }
  return kept
}

/** The knot `days` after knot `i`, if the orbit goes on turning as in the 30 days before. */
const ahead = (knots: Knot[], i: number, days: number): Knot => {
  const [a, b] = [knots[i - 30 / DAYS], knots[i]]
  return [b[0] + days, b[1] + ((b[1] - a[1]) / (b[0] - a[0])) * days, b[2], b[3]]
}

const orbits = []
for (const { id, target, parts } of LOW) {
  const samples = await read(target, [...parts, LAST])
  const knots = smooth(samples)
  // How far that would have been off at any time since launch.
  const misses = knots.flatMap((_, i) => {
    const later = i < 30 / DAYS ? undefined : knots.find((k) => k[0] >= knots[i][0] + AFTER)
    return later ? [Math.abs(ahead(knots, i, later[0] - knots[i][0])[1] - later[1])] : []
  }).sort((a, b) => a - b)
  const [first, last] = [samples[0][0], samples.at(-1)![0]]
  const middle = knots.length - 1
  const thinned = [between(knots[0], knots[1], first), ...thin(knots), ahead(knots, middle, last - knots[middle][0]), ahead(knots, middle, last - knots[middle][0] + AFTER)]
  orbits.push({
    id, last: round(last, 2), usualMiss: round(median(misses), 1), mostMiss: Math.ceil(misses.at(-1)!),
    knots: thinned.map(([t, node, tilt, km]) => [round(t, 2), round(node, 2), round(tilt, 2), round(km, 1)]),
  })
  console.log(`${id}: ${samples.length} samples, ${knots.length} spans of ${DAYS} days, ${thinned.length} kept. After ${AFTER} days without data the direction is off by ${median(misses).toFixed(2)}° (half of all cases), ${misses.at(-1)!.toFixed(1)}° at most`)
}
await writeFile(new URL('../src/data/orbits.json', import.meta.url), JSON.stringify(orbits))
