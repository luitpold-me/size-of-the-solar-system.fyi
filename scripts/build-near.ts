/**
 * The ways of the ISS, Hubble, and others around Earth, from JPL Horizons, as rows of orbits. Writes src/data/near.bin and near.json.
 * `node scripts/build-near.ts iss` builds only these.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { gzipSync } from 'node:zlib'
import type { SetsMeta, Vec3 } from '../src/ephemeris.ts'
import { STEPS, packSets, type ElementSet } from '../src/set-files.ts'
import { AHEAD, RING, placeAt, recordOf, turnOf } from '../src/sets.ts'
import { temeOf } from '../src/teme.ts'
import { toUnix } from '../src/time.ts'
import { LAST, NEAR, wayOf, type NearId } from './near.ts'
import { STRIDE } from './samples.ts'

/** km^3/s^2, as the model has it. */
const GM = 398600.8
const DEG = Math.PI / 180

/** One moment, on the axes of published orbits, in km and km per second. */
interface Sample { t: number; p: Vec3; v: Vec3 }
const along = (rows: Vec3[], p: number[]) => rows.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]) as Vec3

type Numbers = [turns: number, ex: number, ey: number, tilt: number, node: number, along: number, drag: number]
const setOf = (epoch: number, [turns, ex, ey, tilt, node, along, drag]: Numbers): ElementSet => ({ from: epoch, epoch, turns, ex, ey, tilt, node, along, drag })

/** The ellipse on which something is at a moment: a first guess. */
function ellipse({ p, v }: Sample): Numbers {
  const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const r = Math.hypot(...p)
  const h = cross(p, v)
  const a = 1 / (2 / r - dot(v, v) / GM)
  const tilt = Math.acos(h[2] / Math.hypot(...h))
  const node = Math.atan2(h[0], -h[1])
  const x: Vec3 = [Math.cos(node), Math.sin(node), 0]
  const y = cross(h.map((k) => k / Math.hypot(...h)) as Vec3, x)
  const toward = cross(v, h).map((k, i) => k / GM - p[i] / r) as Vec3
  const [ex, ey] = [dot(toward, x), dot(toward, y)]
  const e = Math.min(0.95, Math.hypot(ex, ey))
  const low = Math.atan2(ey, ex)
  const real = Math.atan2(dot(p, y), dot(p, x)) - low
  const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(real / 2), Math.sqrt(1 + e) * Math.cos(real / 2))
  return [86400 / (2 * Math.PI * Math.sqrt(a ** 3 / GM)), ex, ey, tilt / DEG, node / DEG, (E - e * Math.sin(E) + low) / DEG, r < 8000 ? 1e-4 : 0]
}

/** How far each number is moved to see what it does. */
const NUDGE = [1e-6, 1e-6, 1e-6, 1e-5, 1e-5, 1e-5, 1e-6]

function misses(epoch: number, x: Numbers, some: Sample[]) {
  const record = recordOf(setOf(epoch, x))
  const out = new Float64Array(some.length * 3)
  for (let i = 0; i < some.length; i++) {
    const p = placeAt(record, (some[i].t - epoch) * 1440)
    if (!p) return null
    for (let k = 0; k < 3; k++) out[i * 3 + k] = p[k] - some[i].p[k]
  }
  return out
}
const lengths = (m: Float64Array) => Array.from({ length: m.length / 3 }, (_, i) => Math.hypot(m[i * 3], m[i * 3 + 1], m[i * 3 + 2]))
/**
 * JPL's path is put together from thousands of published orbits, and slides from one to the next within an hour or two. After
 * an engine was on, that can be a detour that nothing real could fly. So a few samples may be farther off than the others.
 */
const STRAY = 0.06
const FAR = 25
const fits = (off: number[], most: number) => {
  const sorted = off.toSorted((a, b) => a - b)
  return sorted[Math.ceil((sorted.length - 1) * (1 - STRAY))] < most && sorted.at(-1)! < most * FAR
}

/** Solves for the changes that lower the squares, with a brake that keeps them small where they say little. */
function solve(a: number[][], b: number[]) {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]])
  for (let i = 0; i < n; i++) {
    let best = i
    for (let j = i + 1; j < n; j++) if (Math.abs(m[j][i]) > Math.abs(m[best][i])) best = j
    ;[m[i], m[best]] = [m[best], m[i]]
    if (!m[i][i]) return null
    for (let j = 0; j < n; j++) {
      if (j === i) continue
      const f = m[j][i] / m[i][i]
      for (let k = i; k <= n; k++) m[j][k] -= f * m[i][k]
    }
  }
  return m.map((row, i) => row[n] / row[i])
}

/** A few samples say too little by themselves. Their speed says where it was a moment before and will be after. */
function denser(some: Sample[]): Sample[] {
  const DT = 20
  return some.flatMap(({ t, p, v }) => {
    const pull = -GM / Math.hypot(...p) ** 3
    return [-DT, 0, DT].map((s) => ({ t: t + s / 86400, p: p.map((x, i) => x + v[i] * s + (pull * x * s * s) / 2) as Vec3, v }))
  })
}

/** The set that comes closest to all samples, beginning from a guess (Levenberg and Marquardt). */
function fit(epoch: number, guess: Numbers, some: Sample[], most: number, rounds = 12): { x: Numbers; off: number[] } | null {
  let x = guess
  let m = misses(epoch, x, some)
  if (!m) return null
  // What is far off counts less.
  const weigh = (off: Float64Array) => lengths(off).map((d) => 1 / (1 + (d / most) ** 2))
  let weights = Array<number>(some.length).fill(1)
  const sum = (a: Float64Array, b: Float64Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i] * weights[(i / 3) | 0]; return s }
  let square = sum(m, m)
  let brake = 1e-3
  // A short stretch says nothing about the air, and far out there is none.
  const free = some.at(-1)!.t - some[0].t > 0.4 && x[0] > 6 ? 7 : 6
  for (let round = 0; round < rounds; round++) {
    const slopes: Float64Array[] = []
    for (let j = 0; j < free; j++) {
      const y = [...x] as Numbers
      y[j] += NUDGE[j]
      const n = misses(epoch, y, some)
      if (!n) return null
      slopes.push(n.map((d, i) => (d - m![i]) / NUDGE[j]))
    }
    const normal = slopes.map((a) => slopes.map((b) => sum(a, b)))
    const right = slopes.map((a) => -sum(a, m!))
    let better = false
    for (let tries = 0; tries < 8 && !better; tries++) {
      const step = solve(normal.map((row, i) => row.map((v, j) => (i === j ? v * (1 + brake) : v))), right)
      if (!step) break
      const y = x.map((v, j) => v + (step[j] ?? 0)) as Numbers
      const e = Math.hypot(y[1], y[2])
      const n = e < 0.97 && y[0] > 0 ? misses(epoch, y, some) : null
      const s = n ? sum(n, n) : Infinity
      if (s < square) {
        better = true
        const gain = (square - s) / square
        ;[x, m, square, brake] = [y, n!, s, brake / 5]
        if (gain < 1e-4) round = rounds
      } else brake *= 6
    }
    if (!better) break
    if (round > 2 && some.length > 15) {
      weights = weigh(m)
      square = sum(m, m)
    }
  }
  return { x, off: lengths(m) }
}

/**
 * Sets that reach as far as they can without missing JPL by more than `most` km anywhere. Where the engines fired, JPL's
 * path jumps, and a new one begins.
 */
function row(all: Sample[], most: number, longest: number): { sets: ElementSet[]; off: number[] } {
  const [sets, off]: [ElementSet[], number[]] = [[], []]
  let from = 0
  let usual = 40
  while (from < all.length) {
    // As it will be stored: a second is 8 km on a low orbit.
    const epoch = Math.round(all[from].t * STEPS.epoch) / STEPS.epoch
    let guess = ellipse(all[from])
    let good: { x: Numbers; off: number[]; count: number } | null = null
    const attempt = (count: number) => {
      const some = all.slice(from, from + count)
      const found = fit(epoch, good?.x ?? guess, count < 6 ? denser(some) : some, most)
      return found && fits(found.off, most) ? { ...found, count } : null
    }
    const left = all.length - from
    let end = from + 1
    while (end < all.length && all[end].t - epoch < longest) end++
    const limit = Math.min(left, end - from)
    // From a few samples to more and more, because from far away the first guess would lead nowhere.
    let [low, high] = [0, limit + 1]
    for (let count = Math.min(limit, 5); ;) {
      const next = attempt(count)
      if (next) {
        good = next
        low = count
        if (count === limit) break
        count = Math.min(limit, high <= limit ? (low + high) >> 1 : count < usual / 2 ? Math.max(count * 2, count + 1) : count + Math.max(2, usual >> 3))
        if (count >= high) count = high - 1
      } else {
        high = count
        count = (low + high) >> 1
      }
      if (count <= low) break
    }
    // Between two jumps there can be too few samples for an orbit. Then the plain ellipse of the first has to do.
    // Nothing fits even two samples, so there is something wrong with them.
    if (!good) {
      off.push(NaN)
      from++
      continue
    }
    // What has been left out in between belongs half to the one before.
    sets.push({ ...setOf(epoch, good.x), from: from ? (all[from - 1].t + epoch) / 2 : epoch })
    off.push(...(good.count < 6 ? good.off.filter((_, i) => i % 3 === 1) : good.off))
    usual = Math.max(10, good.count)
    from += good.count
  }
  return { sets, off }
}

/** Where the pull of Earth, which is a little wide around the middle, leads from a sample within so many seconds. */
function led({ p, v }: Sample, seconds: number): number[] {
  const [J2, RE] = [1.08263e-3, 6378.137]
  const change = (s: number[]) => {
    const r2 = s[0] ** 2 + s[1] ** 2 + s[2] ** 2
    const pull = -GM / r2 ** 1.5
    const wide = (1.5 * J2 * RE ** 2) / r2
    const up = (5 * s[2] ** 2) / r2
    return [s[3], s[4], s[5], pull * s[0] * (1 + wide * (1 - up)), pull * s[1] * (1 + wide * (1 - up)), pull * s[2] * (1 + wide * (3 - up))]
  }
  const steps = Math.ceil(seconds / 90)
  const h = seconds / steps
  let s = [...p, ...v]
  for (let i = 0; i < steps; i++) {
    const a = change(s)
    const b = change(s.map((x, k) => x + (a[k] * h) / 2))
    const c = change(s.map((x, k) => x + (b[k] * h) / 2))
    const d = change(s.map((x, k) => x + c[k] * h))
    s = s.map((x, k) => x + ((a[k] + 2 * b[k] + 2 * c[k] + d[k]) * h) / 6)
  }
  return s
}
/**
 * JPL's path is put together from thousands of published orbits. Where an engine was on, the end of one and the begin of
 * the next can be thousands of km apart, and JPL slides from one to the other within hours, on a way that nothing real could
 * fly. Such samples lead to a place where the next one is not, on both sides, and are left out.
 */
function sane(all: Sample[], apart: number) {
  const leads = all.map((s, i) => {
    const next = all[i + 1]
    if (!next) return false
    const there = led(s, (next.t - s.t) * 86400)
    return Math.hypot(...next.p.map((x, k) => x - there[k])) < apart
  })
  return all.filter((_, i) => leads[i] || leads[i - 1])
}

/** How close to JPL each stays, in km, how many days a set may count, and how far from one sample to the next its path may be from one that Earth's pull leads on. */
const LIMITS: Record<NearId, [most: number, longest: number, apart: number]> = {
  iss: [2, 8, 4], hubble: [1, 20, 4], tiangong: [2, 8, 4], mir: [2, 8, 4], goes: [10, 12, 10], chandra: [40, 14, 20],
}

if (!isMainThread) {
  const { id, all } = workerData as { id: string; all: Float64Array }
  const some: Sample[] = []
  for (let i = 0; i < all.length; i += STRIDE) {
    const rows = temeOf(all[i])
    some.push({ t: all[i], p: along(rows, [all[i + 1], all[i + 2], all[i + 3]]), v: along(rows, [all[i + 4] / 86400, all[i + 5] / 86400, all[i + 6] / 86400]) })
  }
  const [most, longest, apart] = LIMITS[id as NearId]
  const good = sane(some, apart)
  parentPort!.postMessage({ ...row(good, most, longest), left: some.length - good.length, times: good.map(({ t }) => t) })
}

/** Fits a stretch in a thread of its own. */
type Fitted = ReturnType<typeof row> & { left: number; times: number[] }
const fitted = (id: string, all: Float64Array) => new Promise<Fitted>((done, fail) => {
  const worker = new Worker(new URL(import.meta.url), { workerData: { id, all } })
  worker.once('message', done)
  worker.once('error', fail)
})

/** What is still up there. */
const UPKEEP: Partial<Record<NearId, true>> = { iss: true, hubble: true, tiangong: true, goes: true }
/** How far off predictions would have been, had the data ended on any day in the past. */
function predicted(sets: ElementSet[], all: Float64Array) {
  const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]
  const [week, weeks, turned]: [number[], number[], number[]] = [[], [], []]
  const every = 3
  const setAt = (t: number) => sets.findLastIndex(({ from }) => from <= t)
  let row = 0
  for (let t = sets[0].from + every; t < sets.at(-1)!.from; t += every) {
    // In the second half of the time for which a set was made, it is about as good as one that was made at its end.
    const i = setAt(t)
    const set = sets[i]
    if (i + 1 < sets.length && t < (set.from + sets[i + 1].from) / 2) continue
    const record = recordOf(set)
    while (all[row] < t) row += STRIDE
    for (const [days, list] of [[7, week], [14, weeks]] as const) {
      let at = row
      while (at < all.length && all[at] < t + days) at += STRIDE
      if (at >= all.length) continue
      const p = placeAt(record, (all[at] - set.epoch) * 1440)
      const real = along(temeOf(all[at]), [all[at + 1], all[at + 2], all[at + 3]])
      if (p) list.push(Math.hypot(...p.map((x, k) => x - real[k])))
    }
    const later = setAt(t + RING)
    if (t + RING > sets.at(-1)!.from) continue
    const off = set.node + turnOf(set) * (sets[later].epoch - set.epoch) - sets[later].node
    turned.push(Math.abs(off - 360 * Math.round(off / 360)))
  }
  const digits = (x: number) => Number(x.toPrecision(2))
  return { week: digits(middle(week)), weeks: digits(middle(weeks)), half: digits(middle(turned)), most: Math.ceil(Math.max(...turned)) }
}

/** Days without a single position that can be true, after which there is a hole. */
const HOLE = 3
/** How far the place jumps at most from one orbit to the next, km, but for the holes. */
function jumped(sets: ElementSet[], holes: [number, number][]) {
  let most = 0
  for (let i = 1; i < sets.length; i++) {
    const t = sets[i].from
    if (holes.some(([from, until]) => t >= from && t <= until)) continue
    const [p, q] = [sets[i - 1], sets[i]].map((set) => placeAt(recordOf(set), (t - set.epoch) * 1440))
    if (p && q) most = Math.max(most, Math.hypot(...p.map((x, k) => x - q[k])))
  }
  return most
}

/** Samples in one go. Where two stretches meet, a new set begins, which does no harm once in years. */
const STRETCH = 12_000

if (isMainThread) {
  const wanted = process.argv.slice(2)
  const [jobs, results] = [[] as { id: string; part: number; all: Float64Array }[], new Map<string, Fitted[]>()]
  for (const x of NEAR) {
    if (wanted.length && !wanted.includes(x.id)) continue
    const all = await wayOf(x)
    results.set(x.id, [])
    for (let part = 0; part * STRETCH * STRIDE < all.length; part++) jobs.push({ id: x.id, part, all: all.slice(part * STRETCH * STRIDE, (part + 1) * STRETCH * STRIDE) })
  }
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) results.get(job.id)![job.part] = await fitted(job.id, job.all)
  }))
  const kept = new URL('../.cache/near/', import.meta.url)
  await mkdir(kept, { recursive: true })
  for (const [id, parts] of results) {
    const sets = parts.flatMap((p) => p.sets)
    const all = parts.flatMap((p) => p.off)
    const off = Float64Array.from(all.filter((d) => !Number.isNaN(d))).sort()
    const share = (s: number) => off[Math.floor((off.length - 1) * s)]
    // Without anything to go by for so long, the orbits before and after say little about the time between.
    const times = parts.flatMap((p) => p.times)
    const holes = times.flatMap((t, i) => (i && t - times[i - 1] > HOLE ? [[Number(times[i - 1].toFixed(5)), Number(t.toFixed(5))]] : []))
    await writeFile(new URL(`${id}.json`, kept), JSON.stringify({ sets, holes, typical: share(0.5), worst: share(1) }))
    for (const [from, until] of holes) console.log(`${id}: nothing from ${new Date(toUnix(from) * 1000).toISOString()} for ${(until - from).toFixed(1)} days`)
    console.log(`${id}: ${sets.length} sets. Off by ${[0.5, 0.95, 0.99, 0.999, 1].map((s) => share(s).toFixed(2)).join(', ')} km in 50, 95, 99, 99.9, 100% of all samples. Left out: ${parts.reduce((n, p) => n + p.left, 0)}, and ${all.length - off.length} fit nothing`)
  }
  const files: Buffer[] = []
  const curves: SetsMeta[] = []
  let offset = 0
  for (const x of NEAR) {
    const { id, target, from, to } = x
    const { sets, holes, typical, worst } = JSON.parse(await readFile(new URL(`${id}.json`, kept), 'utf8')) as { sets: ElementSet[]; holes: [number, number][]; typical: number; worst: number }
    const file = Buffer.concat(packSets(sets))
    curves.push({ kind: 'sets', id: `${id}@earth`, target, center: '500@399', start: Number(from.toFixed(5)), end: Number((to === LAST ? to + AHEAD : to).toFixed(5)), ...(to === LAST && { measured: Number(to.toFixed(5)) }), worstKm: Number(worst.toPrecision(3)), typicalKm: Number(typical.toPrecision(3)), offset, count: sets.length, days: Number(Math.max(...sets.map((s) => 1 / s.turns)).toPrecision(4)), jumpKm: Math.ceil(jumped(sets, holes)), ...(holes.length && { holes }), ...(id in UPKEEP && { ahead: predicted(sets, await wayOf(x)) }) })
    files.push(file)
    offset += file.length
  }
  const file = gzipSync(Buffer.concat(files), { level: 9 })
  await writeFile(new URL('../src/data/near.bin', import.meta.url), file)
  await writeFile(new URL('../src/data/near.json', import.meta.url), `${JSON.stringify(curves, null, 1)}\n`)
  console.log(`${curves.length} ways, ${offset} bytes, packed ${(file.length / 1024).toFixed(0)} KB`)
}
