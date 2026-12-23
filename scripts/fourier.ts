/** Describes a signal as a sum of A * exp(i * (w * t)), found from several evenly spaced sets of samples. */

export interface Grid {
  t0: number
  step: number
  re: Float64Array
  im: Float64Array
}

export interface Line {
  /** Radians per day. */
  w: number
  re: number
  im: number
}

const TAU = 2 * Math.PI

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1
    for (let k = 0; k < half; k++) {
      const c = Math.cos((-TAU * k) / len)
      const s = Math.sin((-TAU * k) / len)
      for (let i = k; i < n; i += len) {
        const j = i + half
        const xr = re[j] * c - im[j] * s
        const xi = re[j] * s + im[j] * c
        re[j] = re[i] - xr
        im[j] = im[i] - xi
        re[i] += xr
        im[i] += xi
      }
    }
  }
}

/** Visits exp(i * w * t) at every sample of a grid. Restarted often, so that rounding cannot build up. */
function wave(g: Grid, w: number, visit: (i: number, c: number, s: number) => void) {
  const [dc, ds] = [Math.cos(w * g.step), Math.sin(w * g.step)]
  let c = 0
  let s = 0
  for (let i = 0; i < g.re.length; i++) {
    if (i % 256 === 0) {
      const x = w * (g.t0 + i * g.step)
      c = Math.cos(x)
      s = Math.sin(x)
    }
    visit(i, c, s)
    const n = c * dc - s * ds
    s = c * ds + s * dc
    c = n
  }
}

/** Mean of signal * exp(-i w t), weighted with a Hann window if asked, over one grid. */
function project(g: Grid, w: number, hann: Float64Array | null): [number, number] {
  let re = 0
  let im = 0
  wave(g, w, (i, c, s) => {
    const h = hann ? hann[i] : 1
    re += h * (g.re[i] * c + g.im[i] * s)
    im += h * (g.im[i] * c - g.re[i] * s)
  })
  return [re / g.re.length, im / g.re.length]
}

const hannOf = (n: number) => Float64Array.from({ length: n }, (_, i) => 1 - Math.cos((TAU * (i + 0.5)) / n))
const power = ([a, b]: [number, number]) => a * a + b * b

/** Sum over a grid of exp(i * d * t), in closed form. */
function overlap(g: Grid, d: number): [number, number] {
  const n = g.re.length
  const x = (d * g.step) / 2
  const mid = d * (g.t0 + ((n - 1) * g.step) / 2)
  const s = Math.sin(x)
  const size = Math.abs(s) < 1e-12 ? n * Math.cos(n * x) / Math.cos(x) : Math.sin(n * x) / s
  return [size * Math.cos(mid), size * Math.sin(mid)]
}

/** Least squares for all amplitudes at once (Hermitian system, Cholesky). */
function amplitudes(grids: Grid[], ws: number[]): Line[] {
  const n = ws.length
  const total = grids.reduce((s, g) => s + g.re.length, 0)
  const Lr = new Float64Array(n * n)
  const Li = new Float64Array(n * n)
  const br = new Float64Array(n)
  const bi = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    for (const g of grids) {
      const [re, im] = project(g, ws[i], null)
      br[i] += (re * g.re.length) / total
      bi[i] += (im * g.re.length) / total
    }
    for (let j = 0; j <= i; j++) {
      for (const g of grids) {
        const [re, im] = overlap(g, ws[j] - ws[i])
        Lr[i * n + j] += re / total
        Li[i * n + j] += im / total
      }
    }
    Lr[i * n + i] += 1e-11
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let re = Lr[i * n + j]
      let im = Li[i * n + j]
      for (let k = 0; k < j; k++) {
        const [a, b, c, d] = [Lr[i * n + k], Li[i * n + k], Lr[j * n + k], Li[j * n + k]]
        re -= a * c + b * d
        im -= b * c - a * d
      }
      if (i === j) {
        Lr[i * n + i] = Math.sqrt(Math.max(re, 1e-14))
        Li[i * n + i] = 0
      } else {
        Lr[i * n + j] = re / Lr[j * n + j]
        Li[i * n + j] = im / Lr[j * n + j]
      }
    }
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) {
      br[i] -= Lr[i * n + k] * br[k] - Li[i * n + k] * bi[k]
      bi[i] -= Lr[i * n + k] * bi[k] + Li[i * n + k] * br[k]
    }
    br[i] /= Lr[i * n + i]
    bi[i] /= Lr[i * n + i]
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) {
      br[i] -= Lr[k * n + i] * br[k] + Li[k * n + i] * bi[k]
      bi[i] -= Lr[k * n + i] * bi[k] - Li[k * n + i] * br[k]
    }
    br[i] /= Lr[i * n + i]
    bi[i] /= Lr[i * n + i]
  }
  return ws.map((w, i) => ({ w, re: br[i], im: bi[i] }))
}

function without(grids: Grid[], lines: Line[]): Grid[] {
  return grids.map((g) => {
    const re = g.re.slice()
    const im = g.im.slice()
    for (const l of lines) wave(g, l.w, (i, c, s) => {
      re[i] -= l.re * c - l.im * s
      im[i] -= l.re * s + l.im * c
    })
    return { ...g, re, im }
  })
}

export const rms = (grids: Grid[]) => {
  let sum = 0
  let n = 0
  for (const g of grids) for (let i = 0; i < g.re.length; i++, n++) sum += g.re[i] ** 2 + g.im[i] ** 2
  return Math.sqrt(sum / n)
}

/**
 * Finds the strongest lines, a few at a time, until what is left is below `noise` or there are
 * `limit` lines. `fastest` bounds the frequencies. A real signal gets its lines in +w and -w pairs.
 */
export function analyze(signal: Grid[], options: { fastest: number; noise: number; limit: number; real: boolean }) {
  const { fastest, noise, limit, real } = options
  const [first] = signal
  const windows = signal.map((g) => hannOf(g.re.length))
  const span = first.re.length * first.step
  const size = 2 ** Math.ceil(Math.log2(first.re.length) + 1)
  let ws: number[] = [0]
  let lines = amplitudes(signal, ws)
  let rest = without(signal, lines)
  const history: [number, number][] = [[1, rms(rest)]]

  const refine = (grids: Grid[], w: number, windows: (Float64Array | null)[]) => {
    // Golden section around the peak of the windowed spectrum.
    const f = (x: number) => grids.reduce((sum, g, k) => sum + power(project(g, x, windows[k])), 0)
    let a = w - TAU / span / 1.5
    let b = w + TAU / span / 1.5
    const r = (Math.sqrt(5) - 1) / 2
    let [x1, x2] = [b - r * (b - a), a + r * (b - a)]
    let [f1, f2] = [f(x1), f(x2)]
    for (let i = 0; i < 18; i++) {
      if (f1 > f2) { b = x2; x2 = x1; f2 = f1; x1 = b - r * (b - a); f1 = f(x1) }
      else { a = x1; x1 = x2; f1 = f2; x2 = a + r * (b - a); f2 = f(x2) }
    }
    return (a + b) / 2
  }

  /** Measures every frequency again with all other lines taken away. */
  const settle = () => {
    for (const [i, line] of lines.entries()) {
      if (real && i > 0 && i % 2 === 0) continue
      const mine = real && i > 0 ? [line, lines[i + 1]] : [line]
      const own = without(rest, mine.map((l) => ({ w: l.w, re: -l.re, im: -l.im })))
      if (i > 0) mine[0].w = refine(own, line.w, windows)
      if (mine[1]) mine[1].w = -mine[0].w
      rest = without(own, mine)
    }
    ws = lines.map((l) => l.w)
    lines = amplitudes(signal, ws)
    rest = without(signal, lines)
  }

  // The window separates neighboring lines well but hardly sees both ends of the time span.
  // Once it finds nothing new even with settled frequencies, go on without it.
  let windowed = true
  let settled = 0
  while (ws.length < limit && history.at(-1)![1] > noise) {
    const shape = windowed ? windows : signal.map(() => null)
    const re = new Float64Array(size)
    const im = new Float64Array(size)
    for (let i = 0; i < first.re.length; i++) {
      re[i] = rest[0].re[i] * (shape[0]?.[i] ?? 1)
      im[i] = rest[0].im[i] * (shape[0]?.[i] ?? 1)
    }
    fft(re, im)
    const spectrum = re.map((x, i) => x * x + im[i] * im[i])
    const peaks = [...spectrum.keys()]
      .filter((i) => spectrum[i] >= spectrum[(i + 1) % size] && spectrum[i] > spectrum[(i + size - 1) % size])
      .sort((x, y) => spectrum[y] - spectrum[x])
    const found: number[] = []
    for (const i of peaks) {
      if (found.length >= (ws.length < 12 ? 3 : 12) || spectrum[i] < spectrum[peaks[0]] * 0.06) break
      const base = (TAU * (i > size / 2 ? i - size : i)) / size / first.step
      // The first grid cannot tell frequencies apart that differ by a whole turn per step. The others can.
      const turn = TAU / first.step
      let best = { w: base, p: -1 }
      for (let m = Math.ceil((-fastest - base) / turn); base + m * turn <= fastest; m++) {
        const w = base + m * turn
        const p = rest.reduce((sum, g, k) => (k ? sum + power(project(g, w, shape[k])) : 0), 0)
        if (p > best.p) best = { w, p }
      }
      if (best.p < 0) continue
      const w = refine(rest, best.w, shape)
      const near = ((windowed ? 0.35 : 0.1) * TAU) / span
      if ([...ws, ...found].some((x) => Math.abs(x - w) < near || (real && Math.abs(x + w) < near))) continue
      found.push(w)
    }
    if (!found.length) {
      if (settled < ws.length) {
        settle()
        settled = ws.length
      } else if (windowed) windowed = false
      else break
      continue
    }
    ws.push(...(real ? found.flatMap((w) => [w, -w]) : found))
    lines = amplitudes(signal, ws)
    rest = without(signal, lines)
    history.push([ws.length, rms(rest)])
  }
  return { lines, rest, history }
}
