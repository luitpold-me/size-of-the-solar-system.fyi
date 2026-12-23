/**
 * Chebyshev tracks, the same representation JPL uses for its own ephemerides.
 * Times are TDB days since J2000 (JD 2451545.0). Positions are km, ecliptic J2000 axes.
 */
export const J2000 = 2451545.0

export type Vec3 = [number, number, number]

export interface TrackMeta {
  id: string
  /** Horizons target and center the samples came from. */
  target: string
  center: string
  degree: number
  segments: number
  /** Byte offsets into the binary file. */
  breaksOffset: number
  coefOffset: number
  coefBytes: 4 | 8
  /** Largest fit error measured against the Horizons samples, km. */
  maxErrorKm: number
}

export interface EphemerisManifest {
  source: string
  retrieved: string
  frame: string
  tracks: TrackMeta[]
}

export class Track {
  readonly meta: TrackMeta
  readonly breaks: Float64Array
  readonly coef: Float32Array | Float64Array
  private last = 0

  constructor(meta: TrackMeta, file: ArrayBuffer) {
    this.meta = meta
    const n = meta.segments * (meta.degree + 1) * 3
    this.breaks = new Float64Array(file, meta.breaksOffset, meta.segments + 1)
    this.coef =
      meta.coefBytes === 8
        ? new Float64Array(file, meta.coefOffset, n)
        : new Float32Array(file, meta.coefOffset, n)
  }

  get start() {
    return this.breaks[0]
  }

  get end() {
    return this.breaks[this.breaks.length - 1]
  }

  covers(t: number) {
    return t >= this.start && t <= this.end
  }

  private segmentAt(t: number) {
    const b = this.breaks
    if (t >= b[this.last] && t <= b[this.last + 1]) return this.last
    let lo = 0
    let hi = b.length - 2
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (b[mid] <= t) lo = mid
      else hi = mid - 1
    }
    return (this.last = lo)
  }

  /** Position in km. Throws outside the covered range: we never extrapolate. */
  position(t: number, out: Vec3 = [0, 0, 0]): Vec3 {
    if (!this.covers(t)) throw new RangeError(`${this.meta.id}: no JPL data at t=${t}`)
    const s = this.segmentAt(t)
    const a = this.breaks[s]
    const b = this.breaks[s + 1]
    const x = (2 * (t - a)) / (b - a) - 1
    const n = this.meta.degree + 1
    for (let axis = 0; axis < 3; axis++) {
      const o = (s * 3 + axis) * n
      let d = 0
      let dd = 0
      for (let i = n - 1; i > 0; i--) {
        const next = 2 * x * d - dd + this.coef[o + i]
        dd = d
        d = next
      }
      out[axis] = x * d - dd + this.coef[o]
    }
    return out
  }
}

export function loadTracks(manifest: EphemerisManifest, file: ArrayBuffer) {
  return new Map(manifest.tracks.map((m) => [m.id, new Track(m, file)]))
}
