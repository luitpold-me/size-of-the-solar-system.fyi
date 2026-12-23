/**
 * Turns samples into something small: `node scripts/fit.ts <id>` writes .cache/fit/<id>.json and .bin.
 * One process per body, so that the build can use all processor cores.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { frameOf, fromElements, toElements, type Elements } from '../src/elements.ts'
import { chebyshev, type TrackMeta, type Vec3, type WavesMeta } from '../src/ephemeris.ts'
import { analyze, type Grid } from './fourier.ts'
import { CACHE } from './horizons.ts'
import { MOONS, grids } from './moons.ts'
import { STRIDE, reader } from './samples.ts'
import { TRACKS, load } from './tracks.ts'

/** Offsets in the result count from the start of its own binary part. */
export interface Fit {
  meta: TrackMeta | WavesMeta
  data: Uint8Array
}

function pack(parts: ArrayBufferView[]) {
  const offsets: number[] = []
  let size = 0
  for (const p of parts) {
    size = Math.ceil(size / 8) * 8
    offsets.push(size)
    size += p.byteLength
  }
  const data = new Uint8Array(Math.ceil(size / 8) * 8)
  parts.forEach((p, i) => data.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), offsets[i]))
  return { offsets, data }
}

// ---- pieces ---------------------------------------------------------------------------------

type Read = (t: number, axis: number) => number

/** Chebyshev fit of one piece, with coefficients rounded to whole multiples of `quantum`. */
function fitPiece(read: Read, a: number, b: number, n: number, quantum: number) {
  const coef = new Float64Array(3 * n)
  for (let axis = 0; axis < 3; axis++) {
    const y = Array.from({ length: n }, (_, k) => read((a + b) / 2 + ((b - a) / 2) * Math.cos((Math.PI * (k + 0.5)) / n), axis))
    for (let j = 0; j < n; j++) {
      let sum = 0
      for (let k = 0; k < n; k++) sum += y[k] * Math.cos((Math.PI * j * (k + 0.5)) / n)
      coef[axis * n + j] = Math.round((((j === 0 ? 1 : 2) / n) * sum) / quantum)
    }
  }
  return coef
}

function pieceError(read: Read, coef: Float64Array, a: number, b: number, n: number, quantum: number) {
  let worst = 0
  for (let k = 0; k <= 2 * n; k++) {
    const x = -1 + k / n
    let sq = 0
    for (let axis = 0; axis < 3; axis++) {
      sq += (chebyshev([...coef.subarray(axis * n, (axis + 1) * n)], x) * quantum - read((a + b) / 2 + ((b - a) / 2) * x, axis)) ** 2
    }
    worst = Math.max(worst, Math.sqrt(sq))
  }
  return worst
}

/** 1949 to 2101 in days since J2000. */
const SHOWN = [-18628, 36890]

const widthOf = (max: number) => (max < 2 ** 7 ? 1 : max < 2 ** 15 ? 2 : max < 2 ** 31 ? 4 : 8)

function cut(read: Read, start: number, end: number, longest: number, degree: number, tolKm: number) {
  const n = degree + 1
  const quantum = tolKm / 16
  const days = (end - start) / Math.ceil((end - start) / longest)
  const halvings: number[] = []
  const coefs: Float64Array[] = []
  const errors: number[] = []
  const add = (at: number, depth: number) => {
    const length = 2 ** -depth
    const [a, b] = [start + at * days, start + (at + length) * days]
    const coef = fitPiece(read, a, b, n, quantum)
    const error = pieceError(read, coef, a, b, n, quantum)
    // Beyond the years shown, data only serves to draw the rest of an orbit.
    const allowed = b < SHOWN[0] || a > SHOWN[1] ? tolKm * 100 : tolKm
    if (error > allowed && b - a > 2 / 1440) {
      add(at, depth + 1)
      add(at + length / 2, depth + 1)
      return
    }
    halvings.push(depth)
    coefs.push(coef)
    if (allowed === tolKm) errors.push(error)
  }
  for (let i = 0; i < Math.round((end - start) / days); i++) add(i, 0)
  const groups = Array.from({ length: n }, (_, j) => {
    const values = coefs.flatMap((c) => [c[j], c[n + j], c[2 * n + j]])
    const bytes = widthOf(values.reduce((m, v) => Math.max(m, Math.abs(v)), 0)) as 1 | 2 | 4 | 8
    return { bytes, values }
  })
  const size = halvings.length + groups.reduce((s, g) => s + g.bytes * g.values.length, 0)
  return { degree, days, quantum, halvings, groups, errors, size }
}

async function fitTrack(job: (typeof TRACKS)[number]): Promise<Fit> {
  const s = await load(job)
  const tolKm = job.tolKm ?? 1
  const read = reader(s)
  const [start, end] = [s[0], s[s.length - STRIDE]]
  // The best length and degree differ from orbit to orbit, so try a few and keep the smallest.
  let best: ReturnType<typeof cut> | null = null
  for (const degree of [9, 12, 15]) {
    for (const longest of [512, 360]) {
      const c = cut(read, start, end, longest, degree, tolKm)
      if (!best || c.size < best.size) best = c
    }
  }
  const { degree, days, quantum, halvings, groups, errors } = best!
  const arrays = { 1: Int8Array, 2: Int16Array, 4: Int32Array, 8: Float64Array }
  const { offsets, data } = pack([Uint8Array.from(halvings), ...groups.map((g) => arrays[g.bytes].from(g.values))])
  return {
    data,
    meta: {
      kind: 'track', id: job.id, target: job.target, center: job.center, start, end,
      worstKm: Math.max(...errors), typicalKm: Math.sqrt(errors.reduce((q, e) => q + e * e, 0) / errors.length),
      degree, pieces: halvings.length, days, halvings: offsets[0], quantumKm: quantum,
      groups: groups.map((g, i) => ({ offset: offsets[i + 1], bytes: g.bytes })),
    },
  }
}

// ---- waves ----------------------------------------------------------------------------------

/** Planet masses times G, km^3/s^2 (gm_de440). They define what "elements" means and cancel out again. */
const GM: Record<string, number> = { 499: 42828.37, 599: 126686531.9, 699: 37931206.23, 799: 5793951.26, 899: 6835103.15, 999: 975.5 }
const TAU = 2 * Math.PI
const wrap = (x: number) => x - TAU * Math.round(x / TAU)

async function fitWaves(moon: (typeof MOONS)[number]): Promise<Fit> {
  const data = await grids(moon)
  const gm = GM[moon.center] * 86400 ** 2
  const rows = (g: Float64Array) => Array.from({ length: g.length / STRIDE }, (_, i) => g.subarray(i * STRIDE, (i + 1) * STRIDE))
  const normal: Vec3 = [0, 0, 0]
  for (const [, x, y, z, u, v, w] of data.flatMap(rows)) {
    const c = [y * w - z * v, z * u - x * w, x * v - y * u]
    const size = Math.hypot(...c)
    c.forEach((q, k) => (normal[k] += q / size))
  }
  const pole = normal.map((x) => x / Math.hypot(...normal)) as Vec3
  const frame = frameOf(pole)
  const times = data.map((g) => rows(g).map((r) => r[0]))
  const elements = data.map((g) => rows(g).map((r) => toElements([r[1], r[2], r[3]], [r[4], r[5], r[6]], gm, frame)))
  const [start, end] = [times[0][0], times[0].at(-1)!]
  const a = elements[0].reduce((q, e) => q + e.a, 0) / elements[0].length

  // Count whole turns: sharpen the rate with samples ever further apart, then follow it step by step.
  let rate = TAU / moon.days
  const l = elements[0].map((e) => e.l)
  for (let gap = 1; gap < l.length / 2; gap *= 2) {
    let sum = 0
    let count = 0
    for (let i = 0; i + gap < l.length; i += Math.max(1, gap >> 2), count++) sum += wrap(l[i + gap] - l[i] - rate * (times[0][i + gap] - times[0][i]))
    rate += sum / count / (times[0][gap] - times[0][0])
  }
  const turned = elements.map((list, k) => {
    let last = 0
    return list.map((e, i) => (last += wrap(e.l - rate * times[k][i] - last)))
  })
  const offset = TAU * Math.round((turned[0][0] - turned[1][0]) / TAU)
  turned[1] = turned[1].map((x) => x + offset)

  // A slow trend first: tides, and very long rhythms.
  const xOf = (t: number) => (2 * (t - start)) / (end - start) - 1
  const basis = (x: number) => [1, x, 2 * x * x - 1, 4 * x ** 3 - 3 * x]
  const m = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0])
  times.forEach((list, k) => list.forEach((t, i) => {
    const b = basis(xOf(t))
    b.forEach((bi, r) => {
      b.forEach((bj, c) => (m[r][c] += bi * bj))
      m[r][4] += bi * turned[k][i]
    })
  }))
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      if (i === j) continue
      const f = m[j][i] / m[i][i]
      for (let c = 0; c < 5; c++) m[j][c] -= f * m[i][c]
    }
  }
  const trend = m.map((r, i) => r[4] / r[i])

  const signal = (f: (e: Elements, k: number, i: number) => [number, number]): Grid[] => elements.map((list, k) => {
    const v = list.map((e, i) => f(e, k, i))
    return { t0: times[k][0], step: (times[k].at(-1)! - times[k][0]) / (list.length - 1), re: Float64Array.from(v, (x) => x[0]), im: Float64Array.from(v, (x) => x[1]) }
  })
  // The planet sways with its fastest large moon, and all the others feel it.
  const inner = Math.max(...MOONS.filter((x) => x.center === moon.center).map((x) => TAU / x.days))
  const options = { fastest: Math.max(rate * 5, rate * 3 + inner), noise: (moon.noiseKm ?? 1) / a, limit: moon.limit ?? 160 }
  const parts = [
    analyze(signal((e) => [e.a / a - 1, 0]), { ...options, real: true }),
    analyze(signal((_e, k, i) => [turned[k][i] - chebyshev(trend, xOf(times[k][i])), 0]), { ...options, real: true }),
    analyze(signal((e) => [e.k, e.h]), { ...options, real: false }),
    analyze(signal((e) => [e.q, e.p]), { ...options, real: false }),
  ]
  // In a real signal, +w and -w are the same wave.
  const lines = parts.map((p, s) => (s > 1 ? p.lines : p.lines.filter((_x, i) => i === 0 || i % 2 === 1).map((x) => (x.w ? { w: x.w, re: 2 * x.re, im: 2 * x.im } : { ...x, im: 0 }))))

  let worst = 0
  let squares = 0
  elements.forEach((list, k) => list.forEach((e, i) => {
    const left = parts.map((p) => [p.rest[k].re[i], p.rest[k].im[i]])
    const p = fromElements({ a: e.a - left[0][0] * a, l: e.l - left[1][0], k: e.k - left[2][0], h: e.h - left[2][1], q: e.q - left[3][0], p: e.p - left[3][1] }, frame)
    const d = Math.hypot(...p.map((x, axis) => x - data[k][i * STRIDE + 1 + axis]))
    worst = Math.max(worst, d)
    squares += d * d
  }))
  const { offsets, data: bytes } = pack([Float64Array.from(lines.flat().flatMap((x) => [x.w, x.re, x.im]))])
  return {
    data: bytes,
    meta: {
      kind: 'waves', id: moon.id, target: moon.target, center: `500@${moon.center}`, start, end,
      worstKm: worst, typicalKm: Math.sqrt(squares / (elements[0].length + elements[1].length)),
      pole, a, rate, trend, offset: offsets[0], counts: lines.map((x) => x.length) as WavesMeta['counts'],
      days: Math.min(moon.days / 4, TAU / inner),
    },
  }
}

if (import.meta.main) {
  const id = process.argv[2]
  const track = TRACKS.find((t) => t.id === id)
  const moon = MOONS.find((m) => m.id === id)
  const fit = track ? await fitTrack(track) : await fitWaves(moon!)
  await mkdir(`${CACHE}fit`, { recursive: true })
  await writeFile(`${CACHE}fit/${id}.json`, JSON.stringify(fit.meta))
  await writeFile(`${CACHE}fit/${id}.bin`, fit.data)
  const { worstKm, typicalKm } = fit.meta
  console.log(id.padEnd(12), fit.meta.kind, `${(fit.data.byteLength / 1024).toFixed(1)} KB`.padStart(10), ` typical ${typicalKm.toFixed(2)} km, worst ${worstKm.toFixed(2)} km`,
    fit.meta.kind === 'track' ? `degree ${fit.meta.degree}, ${fit.meta.pieces} pieces, bytes ${fit.meta.groups.map((g) => g.bytes).join('')}` : `waves ${fit.meta.counts}`)
}
