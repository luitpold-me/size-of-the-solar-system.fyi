/**
 * The good launches from Earth to every planet, dwarf planet, and asteroid between 1950 and 2100: one push, then around
 * the Sun without engines. Tries every few days with many flight times, and keeps the best of each launch window. The
 * browser gets only the two dates of each flight and calculates its orbit from them.
 * `node scripts/build-flights.ts lutetia` calculates only these and keeps the others.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { BODIES, type BodyId } from '../src/bodies.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { AU_KM, SolarSystem, length, physical, sub } from '../src/system.ts'
import { RANGE } from '../src/time.ts'
import { flightBetween, isGoal, lambert, velocityOf } from '../src/transfer.ts'
import { allCurves } from './curves.ts'

const DAY = 86400
/** Flight times that are tried, as shares of Hohmann's, the half ellipse from one orbit to the other. To the outer planets, longer ones save next to nothing. */
const [SHORTEST, LONGEST, OUTER, LENGTHS] = [0.15, 2, 1.3, 90]
/** What belongs to one launch window: days before and after its best day, or this share of the time until the planets stand the same way again. */
const [WINDOW, SHARE] = [120, 0.3]
/** A launch that needs so much more speed than the best one within as many rounds of the planets is none to wait for. */
const [POOR, ROUNDS] = [1.5, 1.5]
/** Often a short and a long flight need almost the same speed. Then the short one is better: 17 years to Neptune instead of 40. */
const SPARE = 1.02
/** Slower than this, km/s, a probe would stay near Earth for months, and there the pull of Earth cannot be left out. */
const LEAST = 0.5

const system = new SolarSystem(allCurves())
const [FIRST, LAST] = [Math.ceil(RANGE.start) + 1, Math.floor(RANGE.end) - 1]
const days = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i)
const earth = days.map((t) => ({ from: system.position('earth', t), speed: velocityOf('earth', t, system) }))

function flightsTo(to: BodyId, shortest = SHORTEST): number[][] {
  const [year, round] = [physical('earth')!.orbitDays!, physical(to)!.orbitDays!]
  const again = 1 / Math.abs(1 / year - 1 / round)
  const span = system.span(to)
  // The center of mass of a planet with its moons is close enough to look for a date.
  const goal = days.map((t): Vec3 | null => (t > span.start && t < span.end ? system.curve(to).position(t) : null))
  // Sedna is far closer in these years than on most of its orbit.
  const reach = Math.min(Math.cbrt(round ** 2), Math.cbrt(year ** 2) * (Math.max(...goal.map((p) => (p ? length(p) : 0))) / AU_KM))
  const half = ((Math.cbrt(year ** 2) + reach) / 2) ** 1.5 / 2
  const cost = (i: number, long: number) => {
    const there = goal[i + long]
    return there && earth[i] ? length(sub(lambert(earth[i].from, there, long * DAY)[0], earth[i].speed)) : Infinity
  }

  const step = Math.max(1, Math.min(4, Math.floor(again / 40)))
  const longest = half < 800 ? LONGEST : OUTER
  const lengths = [...new Set(Array.from({ length: LENGTHS + 1 }, (_, j) => Math.round(half * (shortest + ((longest - shortest) * j) / LENGTHS))))]
  const dates = Array.from({ length: Math.floor(days.length / step) }, (_, k) => {
    const costs = lengths.map((long) => cost(k * step, long))
    const least = Math.min(...costs)
    return { i: k * step, costs, least, long: lengths[costs.indexOf(least)] }
  })
  const around = (k: number, reach: number) => dates.slice(Math.max(0, k - Math.floor(reach / step)), k + Math.floor(reach / step) + 1)
  const window = Math.min(WINDOW, again * SHARE)
  const best = dates.filter((d, k) => d.least < Infinity && k > 0 && k < dates.length - 1 && around(k, window).every((o) => o === d || o.least > d.least || (o.least === d.least && o.i > d.i)))
  const possible = best.filter((d) => d.least > LEAST)
  const record = Math.min(...possible.map((d) => d.least))

  const good = possible.filter((d) => {
    // Where the data ends before a longer flight could arrive, only that makes it the best. Then it has to be as good as any other.
    const cut = d.long === lengths.findLast((long) => goal[d.i + long])
    // Always as many on the whole, also near both ends.
    const from = Math.max(0, Math.min(d.i, days.length - ROUNDS * again) - ROUNDS * again)
    const rivals = possible.filter((o) => o.i >= from && o.i <= from + 2 * ROUNDS * again)
    return d.least <= POOR * (cut ? record : Math.min(...rivals.map((o) => o.least)))
  })
  // Even shorter flights may be good, too. Near the end of the data, only those still arrive.
  if (good.some((d) => d.long === lengths[0])) return flightsTo(to, shortest / 2)
  return good.map((d) => {
    const near = around(dates.indexOf(d), window)
    const j = lengths.findIndex((_, n) => near.some((o) => o.costs[n] <= d.least * SPARE))
    const start = near.reduce((a, b) => (b.costs[j] < a.costs[j] ? b : a))
    // The best day within the steps before and after. The flight time stays, or the search would slide back to a long one.
    const close = Array.from({ length: 2 * step + 1 }, (_, n) => start.i - step + n)
    const i = close.reduce((a, b) => (cost(b, lengths[j]) < cost(a, lengths[j]) ? b : a), start.i)
    return [days[i], lengths[j]]
  }).filter(([leave, long]) => flightBetween(to, leave, leave + long, system).away > LEAST)
}

const FILE = 'src/data/flights.json'
const only = process.argv.slice(2)
for (const id of only) if (!isGoal(id as BodyId)) throw new Error(`No flights to ${id}`)
const before = (only.length ? JSON.parse(await readFile(FILE, 'utf8')) : {}) as Partial<Record<BodyId, number[][]>>
const out: typeof before = {}
for (const { id } of BODIES) {
  if (!isGoal(id)) continue
  if (only.length && !only.includes(id)) {
    if (before[id]) out[id] = before[id]
    continue
  }
  const began = performance.now()
  const list = (out[id] = flightsTo(id))
  const speeds = list.map(([leave, long]) => flightBetween(id, leave, leave + long, system).away)
  console.log(id.padEnd(10), String(list.length).padStart(4), `launches, ${Math.min(...speeds).toFixed(2)} to ${Math.max(...speeds).toFixed(2)} km/s, ${Math.min(...list.map((f) => f[1]))} to ${Math.max(...list.map((f) => f[1]))} days, ${((performance.now() - began) / 1000).toFixed(1)} s`)
}
await writeFile(FILE, `{\n${Object.entries(out).map(([id, list]) => `"${id}":${JSON.stringify(list)}`).join(',\n')}\n}\n`)
