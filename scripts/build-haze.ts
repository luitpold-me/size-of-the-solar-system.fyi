/**
 * The light in the haze of Titan and Pluto, the clouds of Venus and the dust of Mars: how much of it is where, worked out
 * ahead from what probes measured. One number for each color is not taken from there but fitted: how much the haze absorbs, or how
 * light the ground below is, so that the disk is as bright, and has the color, that was measured. For another one, see
 * `AHEAD` in scatter.ts. `node scripts/build-haze.ts mars` builds only this one.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { DataUtils } from 'three'
import type { BodyId } from '../src/bodies.ts'
import { CURVE, LIT, type HazeInfo } from '../src/haze.ts'
import { physical } from '../src/system.ts'
import { AIRS, COLORS, sizeOf } from './hazes.ts'
import { AHEAD, finer, scatter, seen, whole, type Haze, type Scattered } from './scatter.ts'

const DEG = Math.PI / 180
/** Fewer than in the file, because the work grows with the square of it. */
const COLUMNS = 40
/** What is printed, to compare with measurements. */
const ANGLES = [0, 15, 30, 60, 90, 120, 140, 150, 160, 165]

/** Finds where a rising function has a value, by regula falsi with Illinois's correction. */
function find(f: (x: number) => number, [a, b]: [number, number], value: number) {
  let [fa, fb] = [f(a) - value, f(b) - value]
  if (fa > 0 || fb < 0) throw new Error(`Out of reach: ${fa + value} to ${fb + value} instead of ${value}`)
  for (let i = 0; i < 30; i++) {
    const x = b - (fb * (b - a)) / (fb - fa)
    const fx = f(x) - value
    if (Math.abs(fx) < 2e-4) return x
    if (fx > 0) { [b, fb] = [x, fx]; fa /= 2 } else { [a, fa] = [x, fx]; fb /= 2 }
  }
  throw new Error('Not found')
}

/** What passes of a ray whose lowest point is at this distance from the center. */
function passes({ loss, top }: Haze, low: number) {
  const half = Math.sqrt(top ** 2 - low ** 2)
  let taken = 0
  for (let i = 0; i < 400; i++) taken += (loss(Math.hypot(low, ((i + 0.5) / 400) * half)) * 2 * half) / 400
  return Math.exp(-taken)
}
/** The height at which that share of it passes. */
const heightOf = (haze: Haze, radius: number, share: number) => find((h) => passes(haze, radius + h), [haze.floor - radius, haze.top - radius - 1], share)

/** One color of one body: what is fitted, and the parts of the tables. */
function colorOf(id: BodyId, c: number) {
  const air = AIRS[id]!
  const [um, radius] = [COLORS[c], sizeOf(id)]
  const bright = (haze: Haze, light: Scattered, angle: number) => whole(haze, light, COLUMNS, angle * DEG, radius, 24)
  const fit = find((x) => {
    const haze = air.of(um, radius, x)
    return bright(haze, scatter(haze, LIT.rows, COLUMNS), air.angle)
  }, air.range, physical(id)!.color![c])
  const haze = air.of(um, radius, fit)
  const light = scatter(haze, LIT.rows, COLUMNS)
  const { floor, top, g } = haze
  const [curve, lit]: [number[], number[]] = [[], []]
  // The light scattered once, without the even part of it, which has a table of its own.
  for (let i = 0; i < CURVE.width; i++) curve.push(haze.phase(Math.cos((i / (CURVE.width - 1)) * Math.PI)) - (1 - g))
  for (let i = 0; i < CURVE.width; i++) curve.push(light.thin(floor + (i / (CURVE.width - 1)) * (top - floor)) * (top - floor))
  for (let i = 0; i < LIT.rows; i++) {
    const r = Math.min(floor + (i / (LIT.rows - 1)) * (top - floor), top - 1e-6)
    const row = (table: Float64Array) => finer(table.subarray(i * COLUMNS, (i + 1) * COLUMNS), LIT.columns)
    for (const x of row(light.once)) lit.push((x * haze.loss(r) * haze.albedo(r)) / light.thin(r) / 4)
    lit.push(...row(light.first), ...row(light.often))
  }
  const ground = finer(light.ground, LIT.columns)
  lit.push(...ground, ...ground, ...ground)
  const kept = 1 - haze.albedo(top) * g
  // What share of the light from the middle of the disk comes straight from the ground there.
  const bare = { ...light, ground: light.ground.map(() => 0) }
  const contrast = 1 - seen(haze, bare, COLUMNS, 0, 0, 0) / seen(haze, light, COLUMNS, 0, 0, 0)
  const edge = passes(haze, haze.floor) < 0.5 ? heightOf(haze, radius, 0.5) : 0
  return {
    curve, lit, fit, contrast, slim: (1 - haze.albedo(top) * AHEAD) / kept, full: 1 / kept, floor: floor - radius, top: top - radius,
    // Up to there, nothing can be seen through it. And where half of the light passes.
    opaque: air.clear ? 0 : heightOf(haze, radius, 0.005), edge,
    text: `${id} at ${um} µm: fitted ${fit.toFixed(4)}, scatters ${haze.albedo(top).toFixed(4)}, mean cosine ${g.toFixed(3)}, half passes at ${edge.toFixed(0)} km, contrast ${contrast.toFixed(3)}\n  brightness by phase angle: ${ANGLES.map((a) => `${a}° ${bright(haze, light, a).toFixed(4)}`).join(', ')}`,
  }
}

if (isMainThread) {
  // Each color takes a while, so they are worked out side by side.
  const infos: Partial<Record<BodyId, HazeInfo>> = {}
  const only = process.argv.slice(2)
  if (only.length) Object.assign(infos, JSON.parse(await readFile('src/data/haze.json', 'utf8')))
  await Promise.all((Object.keys(AIRS) as BodyId[]).filter((id) => !only.length || only.includes(id)).map(async (id) => {
    const colors = await Promise.all(COLORS.map((_, c) => new Promise<ReturnType<typeof colorOf>>((done, failed) => {
      new Worker(new URL(import.meta.url), { workerData: { id, c } }).on('message', done).on('error', failed)
    })))
    const digits = (x: number, n: number) => Number(x.toFixed(n))
    infos[id] = {
      floor: digits(colors[0].floor, 1), top: digits(colors[0].top, 1),
      opaque: Math.floor(Math.min(...colors.map((x) => x.opaque))), edge: Math.round(colors[1].edge), thins: AIRS[id]!.thins,
      // Where no ground shows, there is none to compare.
      contrast: colors.map((x) => (AIRS[id]!.clear ? digits(x.contrast, 4) : 1)),
      slim: colors.map((x) => digits(x.slim, 4)), full: colors.map((x) => digits(x.full, 4)), fit: colors.map((x) => digits(x.fit, 5)),
    }
    // Red, green and blue of each value side by side.
    const mix = (part: 'curve' | 'lit') => colors[0][part].flatMap((_, i) => colors.map((x) => x[part][i]))
    const file = Uint16Array.from([...mix('curve'), ...mix('lit')], DataUtils.toHalfFloat)
    await writeFile(`src/data/haze-${id}.bin`, file)
    console.log([...colors.map((x) => x.text), JSON.stringify(infos[id]), `${(file.byteLength / 1024).toFixed(1)} KB`].join('\n'))
  }))
  await writeFile('src/data/haze.json', JSON.stringify(Object.fromEntries(Object.entries(infos).sort()), null, 1) + '\n')
} else parentPort!.postMessage(colorOf(workerData.id, workerData.c))
