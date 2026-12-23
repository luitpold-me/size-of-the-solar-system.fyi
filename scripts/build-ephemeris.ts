/**
 * Downloads state vectors from JPL Horizons and packs them as adaptive Chebyshev
 * segments. Every segment is split until it matches the samples within `tolKm`.
 */
import { writeFile } from 'node:fs/promises'
import { J2000, type EphemerisManifest, type TrackMeta } from '../src/ephemeris.ts'
import { VECTORS, horizons, parseState, type State } from './horizons.ts'

interface Window {
  from: string
  to: string
  step: string
}

interface Job {
  id: string
  target: string
  center: string
  degree: number
  /** Longest segment, in days. */
  segmentDays: number
  tolKm: number
  coefBytes: 4 | 8
  windows: Window[]
}

const JOBS: Job[] = [
  {
    // Earth-Moon barycenter. Half a year of margin on both sides for the orbit line; the Moon
    // needs the same, because Earth's own position is derived from both.
    id: 'emb', target: '3', center: '500@10', degree: 10, segmentDays: 32, tolKm: 0.5, coefBytes: 8,
    windows: [{ from: '1949-06-01', to: '2100-08-01', step: '1d' }],
  },
  {
    id: 'moon', target: '301', center: '500@399', degree: 10, segmentDays: 8, tolKm: 0.5, coefBytes: 4,
    windows: [
      { from: '1949-06-01', to: '2000-01-01', step: '6h' },
      { from: '2000-01-01', to: '2050-01-01', step: '6h' },
      { from: '2050-01-01', to: '2100-08-01', step: '6h' },
    ],
  },
  {
    // Neptune takes about 165 years per orbit, so its line needs data beyond 1950-2100.
    // Barycenter of the Neptune system (DE441). Triton moves the planet itself by about 75 km.
    // JPL's separate satellite solution (nep098, target 899) drifts from DE441 by up to 2,100 km
    // around 2100. We stay with DE441 so that all planets share one solution.
    id: 'neptune', target: '8', center: '500@10', degree: 10, segmentDays: 512, tolKm: 1, coefBytes: 8,
    windows: [{ from: '1866-01-01', to: '2184-01-01', step: '10d' }],
  },
  {
    // Dense sampling at launch, Jupiter (5 Mar 1979), Saturn and Titan (12 Nov 1980).
    id: 'voyager1', target: '-31', center: '500@10', degree: 10, segmentDays: 512, tolKm: 1, coefBytes: 8,
    windows: [
      { from: '1977-09-05 14:00', to: '1977-09-06', step: '1m' },
      { from: '1977-09-06', to: '1977-09-20', step: '10m' },
      { from: '1977-09-20', to: '1979-02-20', step: '6h' },
      { from: '1979-02-20', to: '1979-03-20', step: '10m' },
      { from: '1979-03-20', to: '1980-11-01', step: '6h' },
      { from: '1980-11-01', to: '1980-11-12', step: '10m' },
      { from: '1980-11-12', to: '1980-11-14', step: '1m' },
      { from: '1980-11-14', to: '1980-12-01', step: '10m' },
      { from: '1980-12-01', to: '1990-01-01', step: '6h' },
      { from: '1990-01-01', to: '2099-12-31', step: '1d' },
    ],
  },
]

async function download(job: Job): Promise<State[]> {
  const all: State[] = []
  for (const w of job.windows) {
    const lines = await horizons({
      ...VECTORS, COMMAND: job.target, CENTER: job.center,
      START_TIME: w.from, STOP_TIME: w.to, STEP_SIZE: w.step,
    })
    for (const line of lines) {
      const s = parseState(line)
      s.jd -= J2000
      if (!all.length || s.jd > all[all.length - 1].jd + 1e-6) all.push(s)
    }
  }
  return all
}

/** Cubic Hermite between two neighboring Horizons samples. */
function sampler(states: State[]) {
  let i = 0
  return (t: number, axis: number) => {
    while (i > 0 && t < states[i].jd) i--
    while (i < states.length - 2 && t > states[i + 1].jd) i++
    const a = states[i]
    const b = states[i + 1]
    const h = b.jd - a.jd
    const s = (t - a.jd) / h
    const s2 = s * s
    const s3 = s2 * s
    return (
      (2 * s3 - 3 * s2 + 1) * a.p[axis] + (s3 - 2 * s2 + s) * h * a.v[axis] +
      (-2 * s3 + 3 * s2) * b.p[axis] + (s3 - s2) * h * b.v[axis]
    )
  }
}

function fit(f: (t: number, axis: number) => number, a: number, b: number, degree: number) {
  const n = degree + 1
  const coef: number[] = []
  for (let axis = 0; axis < 3; axis++) {
    const y = Array.from({ length: n }, (_, k) =>
      f((a + b) / 2 + ((b - a) / 2) * Math.cos((Math.PI * (k + 0.5)) / n), axis))
    for (let j = 0; j < n; j++) {
      let sum = 0
      for (let k = 0; k < n; k++) sum += y[k] * Math.cos((Math.PI * j * (k + 0.5)) / n)
      coef.push(((j === 0 ? 1 : 2) / n) * sum)
    }
  }
  return coef
}

function fitError(f: (t: number, axis: number) => number, coef: number[], a: number, b: number, degree: number) {
  let worst = 0
  const n = degree + 1
  for (let k = 0; k <= 4 * n; k++) {
    const x = -1 + (2 * k) / (4 * n)
    const t = (a + b) / 2 + ((b - a) / 2) * x
    let sq = 0
    for (let axis = 0; axis < 3; axis++) {
      let y = 0
      for (let j = 0; j < n; j++) y += coef[axis * n + j] * Math.cos(j * Math.acos(Math.max(-1, Math.min(1, x))))
      sq += (y - f(t, axis)) ** 2
    }
    worst = Math.max(worst, Math.sqrt(sq))
  }
  return worst
}

const chunks: Uint8Array[] = []
let bytes = 0
function append(data: Float32Array | Float64Array) {
  const pad = (8 - (bytes % 8)) % 8
  if (pad) chunks.push(new Uint8Array(pad))
  const offset = bytes + pad
  chunks.push(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
  bytes = offset + data.byteLength
  return offset
}

const tracks: TrackMeta[] = []
for (const job of JOBS) {
  const states = await download(job)
  const f = sampler(states)
  const breaks = [states[0].jd]
  const coefs: number[] = []
  let worst = 0
  const minDays = 2 / 1440
  const add = (a: number, b: number) => {
    const c = fit(f, a, b, job.degree)
    const e = fitError(f, c, a, b, job.degree)
    if (e > job.tolKm && b - a > minDays) {
      const m = (a + b) / 2
      add(a, m)
      add(m, b)
      return
    }
    worst = Math.max(worst, e)
    breaks.push(b)
    coefs.push(...c)
  }
  const start = states[0].jd
  const end = states[states.length - 1].jd
  const count = Math.ceil((end - start) / job.segmentDays)
  for (let i = 0; i < count; i++) {
    add(i === 0 ? start : breaks[breaks.length - 1], i === count - 1 ? end : start + (i + 1) * job.segmentDays)
  }
  tracks.push({
    id: job.id, target: job.target, center: job.center, degree: job.degree,
    segments: breaks.length - 1,
    breaksOffset: append(Float64Array.from(breaks)),
    coefOffset: append(job.coefBytes === 8 ? Float64Array.from(coefs) : Float32Array.from(coefs)),
    coefBytes: job.coefBytes,
    maxErrorKm: Number(worst.toPrecision(3)),
  })
  console.log(job.id, `${states.length} samples`, `${breaks.length - 1} segments`, `max error ${worst.toFixed(3)} km`)
}

const file = new Uint8Array(bytes)
let at = 0
for (const c of chunks) {
  file.set(c, at)
  at += c.length
}
const manifest: EphemerisManifest = {
  source: 'https://ssd.jpl.nasa.gov/horizons/',
  retrieved: new Date().toISOString().slice(0, 10),
  frame: 'ICRF, ecliptic J2000 axes, geometric, TDB',
  tracks,
}
await writeFile('public/data/ephemeris.bin', file)
await writeFile('src/data/ephemeris.json', JSON.stringify(manifest, null, 2) + '\n')
console.log(`${(bytes / 1024).toFixed(0)} KB`)
