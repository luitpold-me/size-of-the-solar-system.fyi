/**
 * The way of a satellite as a row of orbits, each of which counts until the next one. Between them, the model of the US Space Force
 * says how Earth's shape, thin air, the Sun, and the Moon change it (SGP4). Published orbits of satellites only make sense with that model.
 */
import { json2satrec, sgp4, type SatRec } from 'satellite.js'
import { Curve, type SetsMeta, type Vec3 } from './ephemeris.ts'
import { readSets, type ElementSet } from './set-files.ts'
import { temeOf } from './teme.ts'
import { toUnix } from './time.ts'

const DEG = Math.PI / 180
const whole = (degrees: number) => ((degrees % 360) + 360) % 360

/** What the model works with. */
export function recordOf({ epoch, turns, ex, ey, tilt, node, along, drag }: ElementSet): SatRec {
  const low = Math.atan2(ey, ex) / DEG
  return json2satrec({
    OBJECT_NAME: '', OBJECT_ID: '', NORAD_CAT_ID: 0, ELEMENT_SET_NO: 0, REV_AT_EPOCH: 0, EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U',
    // It reads no more than a millisecond, which is 8 m on a low orbit. The time since then is counted from the same moment, so nothing is lost.
    EPOCH: new Date(toUnix(epoch) * 1000).toISOString().slice(0, -1),
    MEAN_MOTION: turns, ECCENTRICITY: Math.hypot(ex, ey), INCLINATION: tilt, RA_OF_ASC_NODE: whole(node), ARG_OF_PERICENTER: whole(low), MEAN_ANOMALY: whole(along - low),
    BSTAR: drag, MEAN_MOTION_DOT: 0, MEAN_MOTION_DDOT: 0,
  })
}

/** Place in km around Earth, on the axes of the published orbits. Null if the model has it burn up. */
export const placeAt = (record: SatRec, minutes: number) => stateAt(record, minutes)?.place ?? null
/** The same with its speed, km/s. */
export function stateAt(record: SatRec, minutes: number): { place: Vec3; speed: Vec3 } | null {
  const state = sgp4(record, minutes)
  if (!state?.position) return null
  const { position: { x, y, z }, velocity } = state
  return Number.isFinite(x) ? { place: [x, y, z], speed: [velocity.x, velocity.y, velocity.z] } : null
}

/** They turn so slowly that those of the last few hours will do: within 3 hours, by 0.03 arcseconds. */
const SLOW = 8
let axes = { at: NaN, rows: temeOf(0) }
/** For how many days after it was measured the model has an orbit, up to `most`: the lowest ones burn up. */
export function lastsFor(set: ElementSet, most = AHEAD) {
  const record = recordOf(set)
  // Eight times per turn, because it would come down where it is lowest.
  const step = 1 / (8 * set.turns)
  for (let days = 0; days <= most; days += step) if (!placeAt(record, days * 1440)) return Math.max(0, days - step)
  return most
}
/** Whether an orbit stays above the ground, however damaged the file is that it comes from. */
const isAbove = ({ turns, ex, ey }: ElementSet) => halfOf(turns) * (1 - Math.hypot(ex, ey)) > 6378 + 100

/** From those axes to the ecliptic ones that everything here has. */
export function toEcliptic([x, y, z]: Vec3, t: number): Vec3 {
  const at = Math.round(t * SLOW)
  if (at !== axes.at) axes = { at, rows: temeOf(at / SLOW) }
  const [a, b, c] = axes.rows
  return [x * a[0] + y * b[0] + z * c[0], x * a[1] + y * b[1] + z * c[1], x * a[2] + y * b[2] + z * c[2]]
}

/** For so many days after the last one was measured, a place is still worth showing. Cards say how far off it would have been in the past. */
export const AHEAD = 14
/** After that, at least the orbit is shown, for half a year. */
export const RING = 180
/** And a place for so many days before the first after a gap. */
const BEFORE = 1
/** Of those that were needed last, so many stay prepared: for now, and for a whole line of a slow orbit. */
const PREPARED = 8

/** The way of something around Earth. */
export class Sets extends Curve {
  declare readonly meta: SetsMeta
  private sets: ElementSet[]
  private readonly records = new Map<ElementSet, SatRec>()
  /** Until when somebody has measured where it was. */
  measured: number
  /** The last one that came with the site. */
  private readonly known: number
  /** Times between two of them that are too long to say anything. */
  private readonly holes: [from: number, to: number][]

  constructor(meta: SetsMeta, sets: ElementSet[]) {
    super({ ...meta })
    this.sets = sets
    this.holes = [...(meta.holes ?? [])]
    this.known = this.measured = meta.measured ?? meta.end
  }

  /** Newer ones, from the file that is made every day. What is here already stays. Says whether there were any. */
  extend(newer: ElementSet[]) {
    const last = this.sets.at(-1)!
    const more = newer.filter((set) => set.epoch > last.epoch + 0.01 && set.epoch > this.measured - 0.5 && isAbove(set))
    if (!more.length) return false
    this.sets = this.sets.slice()
    for (const set of more) {
      // Between two of them, each counts for half of the time.
      let from = (this.measured + set.epoch) / 2
      if (set.epoch - this.measured > AHEAD + BEFORE) {
        from = set.epoch - BEFORE
        this.holes.push([this.measured + AHEAD, from])
      }
      this.sets.push({ ...set, from })
      this.measured = set.epoch
    }
    this.meta.end = this.measured + lastsFor(this.sets.at(-1)!)
    return true
  }

  /** Whether the place at a moment rests on the daily file. */
  isNew(t: number) {
    return this.at(t).epoch > this.known
  }

  override covers(t: number) {
    return super.covers(t) && !this.holes.some(([from, to]) => t > from && t < to)
  }

  override stretch(t: number): [number, number] {
    let [from, to] = super.stretch(t)
    for (const [begin, end] of this.holes) {
      if (end <= t) from = Math.max(from, end)
      else to = Math.min(to, begin)
    }
    return [from, to]
  }

  /** The set that counts at a moment. */
  at(t: number) {
    const { sets } = this
    let [low, high] = [0, sets.length - 1]
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (sets[middle].from <= t) low = middle
      else high = middle - 1
    }
    return sets[low]
  }

  /** Farthest from the center of Earth on the orbit of a moment, km, and closest to it. */
  reach(t: number) {
    const { turns, ex, ey } = this.at(t)
    const half = halfOf(turns)
    const e = Math.hypot(ex, ey)
    return { far: half * (1 + e), close: half * (1 - e) }
  }

  private state(t: number) {
    const set = this.at(t)
    let record = this.records.get(set)
    if (!record) {
      if (this.records.size >= PREPARED) this.records.delete(this.records.keys().next().value!)
      this.records.set(set, (record = recordOf(set)))
    }
    const state = stateAt(record, (t - set.epoch) * 1440)
    if (!state) throw new RangeError(`${this.meta.id}: no orbit at t=${t}`)
    return state
  }
  protected read(t: number): Vec3 {
    return toEcliptic(this.state(t).place, t)
  }

  /** Its speed around Earth and where it leads, km/s. From one orbit alone, because the place can jump where the next one begins. */
  flight(t: number): Vec3 {
    if (!this.covers(t)) throw new RangeError(`${this.meta.id}: no data at t=${t}`)
    return toEcliptic(this.state(t).speed, t)
  }
}

/** By how many degrees Earth's shape turns an orbit in a day. */
export const turnOf = (set: ElementSet) => (recordOf(set).nodedot * 1440) / DEG

/** km^3/s^2, as the model has it. */
const GM = 398600.8
/** Half the length of an orbit with so many turns per day, km. */
export const halfOf = (turns: number) => Math.cbrt(GM / ((turns * 2 * Math.PI) / 86400) ** 2)

/** Adds what circles Earth to the ways of everything else. */
export function loadSets(metas: readonly SetsMeta[], file: ArrayBuffer, curves: Map<string, Curve>) {
  for (const meta of metas) curves.set(meta.id, new Sets(meta, readSets(file, meta)))
  return curves
}
