/** Reads the paths that ESA publishes as SPICE kernels, as far as those of Hera need it: segments of type 19 with places and speeds. */
import { OBLIQUITY } from '../src/elements.ts'
import { STRIDE, interpolate } from './samples.ts'

const DAY = 86400
/** Bytes per record. Places in the file are counted in numbers of eight bytes, from 1. */
const RECORD = 1024

/** The path of `target` around the Sun: a function from days since J2000 (TDB) to places in km along ecliptic J2000 axes, and how far it reaches. */
export function readSpk(file: Buffer, target: number) {
  if (file.toString('latin1', 0, 7) !== 'DAF/SPK' || file.toString('latin1', 88, 96) !== 'LTL-IEEE') throw new Error('Not a kernel with a path')
  const number = (at: number) => file.readDoubleLE((at - 1) * 8)
  const summaries = (file.readInt32LE(76) - 1) * RECORD
  // Two numbers and six integers. More segments, or a next record, would need rules for which one counts.
  if (file.readDoubleLE(summaries) !== 0 || file.readDoubleLE(summaries + 16) !== 1) throw new Error('More than one path in the kernel')
  const [start, end] = [24, 32].map((o) => file.readDoubleLE(summaries + o) / DAY)
  const [body, center, frame, type, , last] = Array.from({ length: 6 }, (_, i) => file.readInt32LE(summaries + 40 + i * 4))
  const first = file.readInt32LE(summaries + 56)
  // Frame 1 is J2000, along Earth's equator.
  if (body !== target || center !== 10 || frame !== 1 || type !== 19) throw new Error(`Another path than expected: ${[body, center, frame, type]}`)

  // At the end: when each part begins, every hundredth of these times once more, where each part begins, and how many there are.
  const count = number(last)
  const starts = last - 1 - (count + 1)
  const times = starts - Math.floor(count / 100) - (count + 1)
  const [cos, sin] = [Math.cos(OBLIQUITY), Math.sin(OBLIQUITY)]
  const turned = ([x, y, z]: number[]) => [x, y * cos + z * sin, z * cos - y * sin]

  /** A part between two engine burns, as samples, and how many of them count at a time. */
  function part(k: number) {
    const [from, to] = [first + number(starts + k) - 1, first + number(starts + k + 1) - 2]
    const [subtype, window, n] = [number(to - 2), number(to - 1), number(to)]
    if (subtype !== 2) throw new Error(`Unknown subtype ${subtype}`)
    const s = new Float64Array(n * STRIDE)
    for (let i = 0; i < n; i++) {
      const state = Array.from({ length: 6 }, (_, j) => number(from + i * 6 + j))
      s.set([number(from + n * 6 + i) / DAY, ...turned(state.slice(0, 3)), ...turned(state.slice(3)).map((v) => v * DAY)], i * STRIDE)
    }
    return { s, n, window }
  }
  let now = { k: -1, ...part(0) }
  const place = (t: number, axis: number) => {
    if (t < start || t > end) throw new RangeError(`The kernel has no place at t=${t}`)
    if (now.k < 0 || t < number(times + now.k) / DAY || t > number(times + now.k + 1) / DAY) {
      let [low, high] = [0, count - 1]
      while (low < high) {
        const middle = (low + high + 1) >> 1
        if (number(times + middle) / DAY <= t) low = middle
        else high = middle - 1
      }
      now = { k: low, ...part(low) }
    }
    const { s, n, window } = now
    let i = 0
    while (i < n - 2 && t > s[(i + 1) * STRIDE]) i++
    const size = Math.min(window, n)
    const from = Math.max(0, Math.min(n - size, i - size / 2 + 1))
    return interpolate(s, Array.from({ length: size }, (_, j) => from + j), t, axis)
  }
  return { start, end, place }
}
