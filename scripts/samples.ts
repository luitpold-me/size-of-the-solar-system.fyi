/** State vectors from JPL Horizons, kept in .cache so that a second build does not ask JPL again. */
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { J2000 } from '../src/ephemeris.ts'
import { CACHE, VECTORS, horizons, parseState } from './horizons.ts'

/** Numbers per sample: TDB days since J2000, position in km, velocity in km per day. */
export const STRIDE = 7

export async function samples(target: string, center: string, from: string, to: string, step: string): Promise<Float64Array> {
  const key = createHash('sha1').update([target, center, from, to, step].join('|')).digest('hex').slice(0, 16)
  const path = `${CACHE}horizons/${key}.bin`
  const cached = await readFile(path).catch(() => null)
  if (cached) return new Float64Array(cached.buffer.slice(cached.byteOffset, cached.byteOffset + cached.byteLength))
  const lines = await horizons({ ...VECTORS, COMMAND: target, CENTER: center, START_TIME: from, STOP_TIME: to, STEP_SIZE: step })
  const out = new Float64Array(lines.length * STRIDE)
  lines.forEach((line, i) => {
    const s = parseState(line)
    out.set([s.jd - J2000, ...s.p, ...s.v], i * STRIDE)
  })
  await mkdir(`${CACHE}horizons`, { recursive: true })
  await writeFile(path, out)
  return out
}

/** Position at `t` from the samples `nodes` around it, matching both position and velocity (Hermite, divided differences). */
export function interpolate(s: Float64Array, nodes: number[], t: number, axis: number): number {
  const n = nodes.length * 2
  const x = new Float64Array(n)
  const d = new Float64Array(n)
  nodes.forEach((k, i) => {
    x[2 * i] = x[2 * i + 1] = s[k * STRIDE]
    d[2 * i] = d[2 * i + 1] = s[k * STRIDE + 1 + axis]
  })
  for (let j = 1; j < n; j++) {
    for (let i = n - 1; i >= j; i--) {
      d[i] = j === 1 && i % 2 === 1 ? s[nodes[i >> 1] * STRIDE + 4 + axis] : (d[i] - d[i - 1]) / (x[i] - x[i - j])
    }
  }
  let y = d[n - 1]
  for (let i = n - 2; i >= 0; i--) y = y * (t - x[i]) + d[i]
  return y
}

/**
 * Reads between samples: a curve of degree 7 through the two samples on either side. Where a long step follows a minute, those
 * a minute apart would say more about how places and speeds were rounded than about the way, so the outer one is farther away.
 */
export function reader(s: Float64Array) {
  const count = s.length / STRIDE
  let i = 1
  return (t: number, axis: number) => {
    while (i > 1 && t < s[i * STRIDE]) i--
    while (i < count - 3 && t > s[(i + 1) * STRIDE]) i++
    let [before, after] = [i - 1, i + 2]
    const least = (s[(i + 1) * STRIDE] - s[i * STRIDE]) / 8
    while (before > 0 && s[i * STRIDE] - s[before * STRIDE] < least) before--
    while (after < count - 1 && s[after * STRIDE] - s[(i + 1) * STRIDE] < least) after++
    return interpolate(s, [before, i, i + 1, after], t, axis)
  }
}

export const jd = (t: number) => `JD ${(t + J2000).toFixed(9)}`

/**
 * Samples a whole time span and asks for closer ones wherever the motion turns too sharply to
 * read between them within `tolKm`: at launches, engine burns and flybys.
 */
export async function adaptive(target: string, center: string, from: string, to: string, stepDays: number, tolKm: number) {
  let step = Math.round(stepDays * 1440)
  const span = async (a: number, b: number) => {
    const parts: Float64Array[] = []
    const chunk = (80_000 * step) / 1440 // Horizons answers at most 90,000 lines at once
    for (; a < b; a += chunk) parts.push(await samples(target, center, jd(a), jd(Math.min(b, a + chunk)), `${step}m`))
    return parts
  }
  const dayOf = (date: string) => Date.parse(`${date.includes('T') ? date : `${date}T00:00`}Z`) / 86_400_000 - 10957.5
  const [first, last] = [dayOf(from), dayOf(to)]
  // Whole steps can end before the data does, and that is where a probe hits something. Asked for one step, JPL answers with both ends.
  const reached = first + (Math.floor(((last - first) * 1440) / step + 1e-6) * step) / 1440
  const rest = (last - reached) * 1440 > 1 ? [await samples(target, center, jd(reached), jd(last), '1')] : []
  let all = merge([...await span(first, last), ...rest])
  while (step > 1) {
    const n = all.length / STRIDE
    const spans: [number, number][] = []
    for (let i = 2; i < n - 2; i++) {
      // Leaving a sample out makes the error about 50 times larger than between samples.
      let sq = 0
      for (let axis = 0; axis < 3; axis++) sq += (interpolate(all, [i - 2, i - 1, i + 1, i + 2], all[i * STRIDE], axis) - all[i * STRIDE + 1 + axis]) ** 2
      const wide = (all[(i + 1) * STRIDE] - all[(i - 1) * STRIDE]) * 720 > step * 0.9
      if (Math.sqrt(sq) < tolKm * 10 || !wide) continue
      const [a, b] = [all[(i - 2) * STRIDE], all[(i + 2) * STRIDE]]
      const last = spans.at(-1)
      if (last && a - last[1] < (4 * step) / 1440) last[1] = b
      else spans.push([a, b])
    }
    if (!spans.length) break
    step = Math.max(1, Math.round(step / 8))
    console.log(`  ${target}: ${spans.length} spans at ${step} min`)
    const finer: Float64Array[] = []
    for (const [a, b] of spans) finer.push(...(await span(a, b)))
    all = merge([all, ...finer])
  }
  return all
}

function merge(parts: Float64Array[]) {
  const rows = parts.flatMap((p) => Array.from({ length: p.length / STRIDE }, (_, i) => p.subarray(i * STRIDE, (i + 1) * STRIDE)))
    .sort((a, b) => a[0] - b[0])
  const kept = rows.filter((r, i) => i === 0 || r[0] - rows[i - 1][0] > 1e-5)
  const out = new Float64Array(kept.length * STRIDE)
  kept.forEach((r, i) => out.set(r, i * STRIDE))
  return out
}
