import { MOST_YEARS } from './ages.ts'
import { THINGS, thingAt, type Thing } from './addresses.ts'
import { info, isDeep, type BodyId } from './bodies.ts'
import { MAX_HEIGHT, type Mode } from './camera.ts'
import type { Vec3 } from './ephemeris.ts'
import { PACES } from './paces.ts'
import { RANGE, fromUnix, toUnix } from './time.ts'

/** Everything a link has to say so that somebody else sees the same. */
export interface View {
  mode: Mode
  /** The body that the camera travels with, and the one whose card is open. */
  at: BodyId
  card: Thing['id'] | null
  /** Shown km on the shorter side of the free part of the screen, or the height for the free view. */
  km: number
  /** Middle of the view relative to the body, km. */
  offset: Vec3
  /** Radians. */
  yaw: number
  pitch: number
  /** Null follows the present. */
  t: number | null
  /** For the travel through time among the stars: so many years from now. Then `t` is null. */
  years: number | null
  /** Seconds per second, also while paused. */
  speed: number
  paused: boolean
  /** Light on its way: along one line to a body, or in all directions from one. `after` is in seconds. */
  light: { kind: 'ride' | 'flash'; body: BodyId; after: number; back: boolean } | null
  /** The route planner: both ends, how fast, how much of the way is done, 0 to 1, and whether the view is the one that shows the whole way, and not one that somebody has moved. */
  route: { from: BodyId; to: BodyId; pace: string; at: number; whole: boolean } | null
}

const DEG = 180 / Math.PI
const CLOSEST_KM = 1e-4 // no view is closer than a few decimeters
const KNOWN = new Map(THINGS.map(({ id }) => [id as string, id]))
const MODES: Record<Mode, true> = { top: true, iso: true, free: true, row: true }

/** The part of a link after #. Browsers keep it to themselves: no server gets to see it. */
export function writeView(v: View) {
  // A hundred-thousandth of the view is finer than a pixel.
  const step = 10 ** (Math.floor(Math.log10(v.km)) - 5)
  const round = (x: number, unit: number) => String(Number((Math.round(x / unit) * unit).toPrecision(15)))
  const parts = [`at=${v.at}`, `view=${v.mode}`, `km=${round(v.km, step)}`]
  if (v.card) parts.push(`card=${v.card}`)
  if (v.offset.some((x) => Math.abs(x) > step)) parts.push(`from=${v.offset.map((x) => round(x, step)).join(',')}`)
  parts.push(`turn=${round(v.yaw * DEG, 1e-3)},${round(v.pitch * DEG, 1e-3)}`)
  if (v.t !== null) parts.push(`time=${new Date(Math.round(toUnix(v.t) * 1000)).toISOString()}`)
  if (v.years !== null) parts.push(`years=${Math.round(v.years)}`)
  if (v.speed !== 1) parts.push(`speed=${v.speed}`)
  if (v.paused) parts.push('paused')
  if (v.light) {
    parts.push(`${v.light.kind}=${v.light.body}`, `after=${round(v.light.after, 1e-3)}`)
    if (!v.light.back) parts.push('ahead')
  }
  // Each of them stands alone behind its sign, because stars and satellites are looked for like that.
  if (v.route) {
    parts.push(`route=${v.route.from}`, `goal=${v.route.to}`, `pace=${v.route.pace}`)
    if (v.route.at) parts.push(`along=${round(v.route.at, 1e-5)}`)
    if (v.route.whole) parts.push('whole')
  }
  return parts.join('&')
}

/** The stop of the tour that a link leads to, counted from 0, or null. The tour itself is what the address stands for. */
export function stopIn(hash: string) {
  const stop = Number(new URLSearchParams(hash.replace(/^#/, '')).get('stop'))
  return Number.isInteger(stop) && stop > 0 ? stop - 1 : null
}

/** Whether a link asks for a date for which there is no data, or for more years than the stars are calculated for. */
export function outOfRange(hash: string) {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  if (q.has('years')) return Math.abs(Number(q.get('years'))) > MOST_YEARS
  const t = fromUnix(Date.parse(q.get('time') ?? '') / 1000)
  return t < RANGE.start || t > RANGE.end
}

/** Anybody can write a link, so nothing in it is taken on trust. Null: this is not one of ours. */
export function readView(hash: string): View | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  /** By its short name in our own links, or by its address, for those who write one by hand. */
  const named = (key: string) => KNOWN.get(q.get(key) ?? '') ?? thingAt(q.get(key) ?? '')?.id ?? null
  const body = (key: string) => {
    const id = named(key)
    return id !== null && info(id as BodyId) ? (id as BodyId) : null
  }
  const numbers = (key: string, count: number, most: number) => {
    const list = (q.get(key) ?? '').split(',').map((x) => (x.trim() ? Number(x) : NaN))
    return list.length === count && list.every((x) => Math.abs(x) <= most) ? list : null
  }
  const at = body('at')
  const mode = q.get('view') ?? ''
  const km = numbers('km', 1, MAX_HEIGHT * 4)?.[0] ?? 0
  const turn = numbers('turn', 2, 1e4)
  if (!at || !Object.hasOwn(MODES, mode) || !(km >= CLOSEST_KM) || !turn) return null

  const unix = Date.parse(q.get('time') ?? '') / 1000
  const t = Number.isNaN(unix) ? null : fromUnix(unix)
  if (t !== null && !(t >= RANGE.start && t <= RANGE.end)) return null

  const years = numbers('years', 1, MOST_YEARS)?.[0] ?? null
  if (q.has('years') && years === null) return null
  const [after] = numbers('after', 1, 1e9) ?? [-1]
  const kind = body('ride') ? 'ride' : 'flash'
  const lit = body(kind)
  const left = t !== null && after >= 0 && t - after / 86400 >= RANGE.start
  // A ride starts at the Sun and needs a goal nearer than another star. Neither works without the moment it left, within our dates.
  const light = lit && left && !isDeep(lit) && !(kind === 'ride' && lit === 'sun') ? { kind, body: lit, after, back: !q.has('ahead') } as const : null
  const [start, goal] = [body('route'), body('goal')]
  const pace = PACES.find(({ id }) => id === q.get('pace'))?.id
  const route = start && goal && start !== goal && pace && years === null ? { from: start, to: goal, pace, at: Math.max(0, numbers('along', 1, 1)?.[0] ?? 0), whole: q.has('whole') } : null
  return {
    at, mode: mode as Mode, km, t: years === null ? t : null, years, light: years === null && !route ? light : null, route, card: named('card'), speed: numbers('speed', 1, years === null ? 4e7 : 4e12)?.[0] || 1, paused: q.has('paused'),
    offset: (numbers('from', 3, MAX_HEIGHT * 4) ?? [0, 0, 0]) as Vec3, yaw: turn[0] / DEG, pitch: turn[1] / DEG,
  }
}
