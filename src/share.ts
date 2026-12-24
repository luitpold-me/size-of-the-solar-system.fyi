import { BODIES, isStar, type BodyId } from './bodies.ts'
import { borderOf, type BorderId } from './borders.ts'
import { MAX_HEIGHT, type Mode } from './camera.ts'
import type { Vec3 } from './ephemeris.ts'
import { figureOf, type FigureId } from './figures.ts'
import { groupOf, type GroupId } from './groups.ts'
import { orbitOf, type OrbitId } from './orbits.ts'
import { STAR_MAP } from './stars.ts'
import { RANGE, fromUnix, toUnix } from './time.ts'

/** Everything a link has to say so that somebody else sees the same. */
export interface View {
  mode: Mode
  /** The body that the camera travels with, and the one whose card is open. */
  at: BodyId
  card: BodyId | GroupId | OrbitId | BorderId | 'stars' | FigureId | null
  /** Shown km on the shorter side of the free part of the screen, or the height for the free view. */
  km: number
  /** Middle of the view relative to the body, km. */
  offset: Vec3
  /** Radians. */
  yaw: number
  pitch: number
  /** Null follows the present. */
  t: number | null
  /** Seconds per second, also while paused. */
  speed: number
  paused: boolean
  /** Light on its way: along one line to a body, or in all directions from one. `after` is in seconds. */
  light: { kind: 'ride' | 'flash'; body: BodyId; after: number; back: boolean } | null
}

const DEG = 180 / Math.PI
const CLOSEST_KM = 1e-4 // no view is closer than a few decimeters
const IDS = new Set<string>(BODIES.map((b) => b.id))
const named = (id: string) => groupOf(id) ?? orbitOf(id) ?? borderOf(id) ?? figureOf(id) ?? (id === STAR_MAP.id ? STAR_MAP : undefined)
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
  if (v.speed !== 1) parts.push(`speed=${v.speed}`)
  if (v.paused) parts.push('paused')
  if (v.light) {
    parts.push(`${v.light.kind}=${v.light.body}`, `after=${round(v.light.after, 1e-3)}`)
    if (!v.light.back) parts.push('ahead')
  }
  return parts.join('&')
}

/** Anybody can write a link, so nothing in it is taken on trust. Null: this is not one of ours. */
export function readView(hash: string): View | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const body = (key: string) => {
    const id = q.get(key)
    return id !== null && IDS.has(id) ? (id as BodyId) : null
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

  const [after] = numbers('after', 1, 1e9) ?? [-1]
  const kind = body('ride') ? 'ride' : 'flash'
  const lit = body(kind)
  const left = t !== null && after >= 0 && t - after / 86400 >= RANGE.start
  // A ride starts at the Sun and needs a goal nearer than another star. Neither works without the moment it left, within our dates.
  const light = lit && left && !isStar(lit) && !(kind === 'ride' && lit === 'sun') ? { kind, body: lit, after, back: !q.has('ahead') } as const : null
  return {
    at, mode: mode as Mode, km, t, light, card: body('card') ?? named(q.get('card') ?? '')?.id ?? null, speed: numbers('speed', 1, 4e7)?.[0] || 1, paused: q.has('paused'),
    offset: (numbers('from', 3, MAX_HEIGHT * 4) ?? [0, 0, 0]) as Vec3, yaw: turn[0] / DEG, pitch: turn[1] / DEG,
  }
}
