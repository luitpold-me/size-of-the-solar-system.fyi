/**
 * The way from one thing to another in a straight line, as if everything stood still: how long it is, how long that takes,
 * what it comes past, and when it is shortest and longest.
 */
import { BODIES, called, info, isDeep, type BodyId } from './bodies.ts'
import { errorOf, roughly } from './facts.ts'
import { altitude, setsOf } from './orbits.ts'
import { pairOf, partnerOf } from './pairs.ts'
import { add, dot, length, orbitKm, outlineOf, physical, radiusOf, scale, sub, type SolarSystem } from './system.ts'
import { RANGE } from './time.ts'
import { sig } from './units.ts'
import { tr } from './words.ts'

export interface Ends {
  from: BodyId
  to: BodyId
}

/** What circles Earth just above the ground is as far away as it is high, as on its card. */
export const nearGround = ({ from, to }: Ends, system: SolarSystem) => (from === 'earth' && setsOf(to, system) ? to : to === 'earth' && setsOf(from, system) ? from : null)

/** Length of the way, km, from middle to middle like all distances here. */
export function wayKm(ends: Ends, t: number, system: SolarSystem) {
  const low = nearGround(ends, system)
  return low ? altitude(low, t, system) : system.distance(ends.from, ends.to, t)
}

/** How many Earths have room between the two, in a row. Less than one is null. */
export function earthsBetween(ends: Ends, t: number, system: SolarSystem) {
  const free = wayKm(ends, t, system) - (nearGround(ends, system) ? 0 : outlineOf(ends.from) + outlineOf(ends.to))
  const count = free / (2 * radiusOf('earth'))
  // Nobody fits a part of an Earth in, except where there are only a few.
  return count >= 10 ? Math.floor(count) : count >= 1 ? Math.floor(count * 10) / 10 : null
}

/** How many digits of the way are known. The distance of most stars is not known well. */
export function digitsOf(ends: Ends, t: number, system: SolarSystem) {
  const [a, b] = [ends.from, ends.to].map((id) => (isDeep(id) ? { far: system.distance(id, 'sun', t), off: errorOf(id, system) } : { far: 0, off: 0 }))
  // Two that circle each other are as far apart as they look from here, so they share one error.
  const off = familyOf(ends) ? Math.max(a.off, b.off) : Math.hypot(a.far * a.off, b.far * b.off) / system.distance(ends.from, ends.to, t)
  return off ? Math.max(1, Math.min(4, 1 - Math.floor(Math.log10(off)))) : 4
}

/** From so many years on, there is a word for them. One of them has a form of its own in other languages. */
const MILLION = 1e6 * 365.25 * 86400
/** How long the way takes, with so many digits `at most`. Walking to a star takes longer than there has been a universe, and nobody counts those zeros. */
export function formatWay(seconds: number, digits = 3, most = 3) {
  const few = Math.min(most, digits)
  // Nobody plans days of walking to the minute.
  const days = sig(seconds / 86400, few)
  if (seconds >= 86400 && seconds < 9.5 * 86400) return days === '1' ? tr('1 day') : tr`${days} days`
  if (Number((seconds / MILLION).toPrecision(few)) < 1) return roughly(seconds, few)
  const millions = Number((seconds / MILLION).toPrecision(few))
  const count = (size: number) => sig(millions / size, few)
  if (millions < 1e3) return millions === 1 ? tr('1 million years') : tr`${count(1)} million years`
  if (millions < 1e6) return millions === 1e3 ? tr('1 billion years') : tr`${count(1e3)} billion years`
  return millions === 1e6 ? tr('1 trillion years') : tr`${count(1e6)} trillion years`
}
/** A large number with a word for it, like 218,600 or 3.16 million. */
export function formatCount(x: number, digits = 4) {
  const shown = Number(x.toPrecision(digits))
  const count = (size: number) => sig(shown / size, digits)
  return shown < 1e6 ? count(1) : shown < 1e9 ? tr`${count(1e6)} million` : shown < 1e12 ? tr`${count(1e9)} billion` : shown < 1e15 ? tr`${count(1e12)} trillion` : tr`${count(1e15)} quadrillion`
}

// ---- the sentence -----------------------------------------------------------------------
/** What can be picked in the sentence, and the answer. */
export type Slot = 'pace' | 'from' | 'to' | 'takes'
const SLOTS: Slot[] = ['pace', 'from', 'to', 'takes']
/** Around each of them while the sentence is put together. From an area of Unicode that no text uses. */
const [OPEN, SHUT] = [0xe000, '\ue010']
const marked = (slot: Slot, text: string) => `${String.fromCharCode(OPEN + SLOTS.indexOf(slot))}${text}${SHUT}`
/** Only the name can be pressed, and not its article, which can melt into the word before it in German. */
function namedIn(slot: Slot, id: BodyId) {
  const [whole, { name }] = [called(id), info(id)]
  return whole.includes(name) ? whole.replace(name, () => marked(slot, name)) : marked(slot, whole)
}
/** The parts of the sentence in the order of the language: words, and what can be picked. Where lines are short, each `\n` begins a new one. */
export function sentence({ from, to }: Ends, pace: string, takes: string): (string | { slot: Slot; text: string })[] {
  const all = tr`${marked('pace', pace)}\nfrom ${namedIn('from', from)}\nto ${namedIn('to', to)}\ntakes ${marked('takes', takes)}.`
  return all.split(/([\ue000-\ue003][^\ue010]*\ue010)/).filter(Boolean).map((part) => {
    const slot = SLOTS[part.charCodeAt(0) - OPEN]
    return slot ? { slot, text: part.slice(1, -1) } : part
  })
}

// ---- what it comes past -----------------------------------------------------------------
export interface Crossing {
  id: BodyId
  /** Share of the way, 0 to 1. */
  at: number
}
const PLANETS = BODIES.filter((b) => b.kind === 'Planet').map((b) => b.id)
/**
 * Where the line comes as close to the Sun as the orbit of a planet is in that direction. It hardly ever meets the orbit
 * itself, but passes above or below. The planets that it leads to or from are left out, and so is everything near their moons.
 */
export function crossings({ from, to }: Ends, t: number, system: SolarSystem): Crossing[] {
  if (isDeep(from) && isDeep(to)) return []
  const [a, b] = [system.position(from, t), system.position(to, t)]
  const way = sub(b, a)
  const whole = dot(way, way)
  const own = [from, to].flatMap((id) => [id, system.around(id, t), info(id).parent])
  if (!whole || headOf(from, t, system) === headOf(to, t, system)) return []
  /** What is as close to an end as this is a part of it. Between the stars, all planets would be. */
  const edge = isDeep(from) || isDeep(to) ? 0 : 0.001
  const found: Crossing[] = []
  for (const id of PLANETS) {
    if (own.includes(id)) continue
    for (const side of [-1, 1]) {
      let [r, at] = [orbitKm(id), NaN]
      // Each step corrects how far the orbit is from the Sun in the direction found before.
      for (let i = 0; i < 6; i++) {
        const middle = -dot(a, way) / whole
        const half = middle * middle - (dot(a, a) - r * r) / whole
        at = half > 0 ? middle + side * Math.sqrt(half) : NaN
        if (Number.isNaN(at)) break
        r = system.orbitToward(id, add(a, scale(way, at)), t)
      }
      if (at > edge && at < 1 - edge) found.push({ id, at })
    }
  }
  return found.sort((x, y) => x.at - y.at)
}

/** On the way to or from another star, all orbits that it crosses are at one end. How much of it that is, as a share, and which end. Null if there are none. */
export function orbitsAt({ from, to }: Ends, t: number, system: SolarSystem) {
  if (isDeep(from) === isDeep(to)) return null
  const first = isDeep(to)
  // Seen from here, because next to 1 the share would lose its digits.
  const last = crossings(first ? { from, to } : { from: to, to: from }, t, system).at(-1)
  return last ? { first, share: last.at } : null
}
/** What the line leads through: the Sun, or the planet whose moons are at its ends. */
export function inTheWay({ from, to }: Ends, t: number, system: SolarSystem) {
  const heads = [from, to].filter((id) => !isDeep(id)).map((id) => headOf(id, t, system))
  if (!heads.length) return null
  const a = system.position(from, t)
  const way = sub(system.position(to, t), a)
  return (['sun', ...heads] as BodyId[]).find((id) => {
    if (id === from || id === to) return false
    const aside = sub(system.position(id, t), a)
    const at = dot(aside, way) / dot(way, way)
    return at > 0 && at < 1 && length(sub(aside, scale(way, at))) < radiusOf(id)
  }) ?? null
}

// ---- shortest and longest ---------------------------------------------------------------
export interface Extreme {
  t: number
  km: number
}
/**
 * `still`: between the stars, a lifetime changes next to nothing. `fast`: it changes within hours or days, and the same
 * again and again. `gone`: there is no data after this moment.
 */
export type Span = { near: Extreme; far: Extreme; end: number } | 'still' | 'fast' | 'gone'

/** What circles the Sun by itself: the planet of a moon, or the thing itself. */
export function headOf(id: BodyId, t: number, system: SolarSystem): BodyId {
  const up = id === 'sun' || isDeep(id) ? undefined : system.around(id, t) ?? info(id).parent
  return up && up !== 'sun' ? headOf(up, t, system) : id
}
/** What both ends go along with. From beside it, neither of them races away. */
export function baseOf({ from, to }: Ends, t: number, system: SolarSystem): BodyId {
  const [a, b] = [from, to].map((id) => headOf(id, t, system))
  if (a === b) return a
  // Of two stars that circle each other, the brighter one.
  return familyOf({ from, to }) ? pairOf(from)?.ids[0] as BodyId ?? info(from).parent ?? from : 'sun'
}
/** Stars that circle each other, or the same black hole. */
const familyOf = ({ from, to }: Ends) => {
  const top = (id: BodyId) => info(id).parent ?? id
  return isDeep(from) && isDeep(to) && (top(from) === top(to) || partnerOf(from) === to)
}

/** How long something needs around what it circles, days, and how far it swings. Of spacecraft, only the second is known. */
function swingOf(id: BodyId, t: number, system: SolarSystem) {
  const around = system.around(id, t)!
  const km = system.reachKm(id, t)
  const gm = physical(around)?.gm
  return { days: physical(id)?.orbitDays ?? (gm ? (2 * Math.PI * Math.sqrt((km / 2) ** 3 / gm)) / 86400 : 1), km }
}

/** A way that differs by less than this share is as long as another one, as far as somebody reads it here. */
const SAME = 5e-6
/** Two moons of the same planet that would need more looks than this go through all that there is within days. */
const QUICK = 20_000
/** More than so many looks would take a phone too long. */
const MOST = 300_000
/** After so many looks, it asks whether there is time for more. At planets with many moons, this many take a millisecond. */
const PAUSE = 10

/**
 * Looks for both from a moment on, as far as there is data, at the latest until 2100. It gives way after every few
 * hundred looks, so that the picture goes on meanwhile.
 */
export function* extremes(ends: Ends, start: number, system: SolarSystem): Generator<void, Span> {
  const { from, to } = ends
  const family = familyOf(ends)
  if (!family && (isDeep(from) || isDeep(to))) return 'still'
  const end = Math.min(...[from, to].map((id) => system.span(id).end), RANGE.end - 1)
  // Where satellites are is only known for some days.
  if ([from, to].some((id) => setsOf(id, system)) || !(end - start > 1) || ![from, to].every((id) => system.exists(id, start))) return 'gone'
  const km = (t: number) => system.distance(from, to, t)
  const heads = family ? [from, to] : [from, to].map((id) => headOf(id, start, system))
  /** Spacecraft can turn around something within hours. Most of them have data for a few years only, so there is time for more steps. */
  const daysOf = (id: BodyId) => physical(id)?.orbitDays ?? (id === 'sun' ? Infinity : Math.max(5, Math.min(90, (end - start) / 160)))
  let [looks, next] = [0, PAUSE]

  /** Lowest and highest of `of` in steps of so many days, each with the exact moment between the steps. */
  function* sweep(of: (t: number) => number, a: number, b: number, step: number) {
    const count = Math.max(2, Math.ceil((b - a) / step))
    const at = (i: number) => a + ((b - a) * i) / count
    let [near, far]: Extreme[] = [{ t: a, km: Infinity }, { t: a, km: -Infinity }]
    let [before, here] = [NaN, of(a)]
    for (let i = 0; i <= count; i++) {
      const after = i < count ? of(at(i + 1)) : NaN
      looks++
      for (const sign of [1, -1]) {
        const best = sign > 0 ? near : far
        // Only what comes close to the best can become it between two steps.
        if (sign * (before - here) < 0 || sign * (after - here) < 0) continue
        // The parabola through the three of them says how much better it can get, and a tenth of its bend how far off that is.
        const bend = Math.abs(before - 2 * here + after)
        if (sign * (here - best.km) > (bend ? (after - before) ** 2 / (8 * bend) : 0) + 0.1 * bend) continue
        const found = yield* closeIn(of, at(Math.max(0, i - 1)), at(Math.min(count, i + 1)), sign)
        looks += 25
        if (sign * (found.km - best.km) < 0) sign > 0 ? (near = found) : (far = found)
      }
      ;[before, here] = [here, after]
      if (looks > next) {
        next = looks + PAUSE
        yield
      }
    }
    return { near, far }
  }

  const told = ({ near, far }: { near: Extreme; far: Extreme }): Span => (far.km - near.km < 1e-3 * near.km ? 'still' : { near, far, end })
  const step = Math.min(10, Math.min(...heads.map(daysOf)) / 48)
  /** Moons and spacecraft swing around what circles the Sun with them. */
  const swings = family ? [] : [from, to].filter((id) => system.around(id, start)).map((id) => swingOf(id, start, system))
  const sway = swings.reduce((sum, s) => sum + s.km, 0) + (family ? 0 : system.swayKm(heads[0]) + system.swayKm(heads[1]))
  const quick = Math.min(step, Math.min(...swings.map((s) => s.days)) / 16)
  if (!family && heads[0] === heads[1]) {
    if ((end - start) / quick > QUICK) return 'fast'
    return told(yield* sweep(km, start, end, quick))
  }
  const middle = (t: number) => (family ? km(t) : length(sub(system.middleOf(heads[0], t), system.middleOf(heads[1], t))))
  const rough = yield* sweep(middle, start, end, step)
  let [near, far]: Extreme[] = [rough.near, rough.far].map(({ t }) => ({ t, km: km(t) }))
  if (sway < SAME * rough.near.km) return told({ near, far })
  // The planets alone say when it can be shortest or longest, and only around then their moons decide.
  for (const sign of [1, -1]) {
    const when: Extreme[] = []
    const first = sign > 0 ? rough.near.km : rough.far.km
    for (let t = start; t < end; t += step) {
      // Within a step, the planets go on, too, and between these three moments by no more than half of how much their way bends.
      const [a, b, c] = [-0.5, 0, 0.5].map((part) => sign * middle(Math.max(start, Math.min(end, t + part * step))))
      const d = sign * (Math.min(a, b, c) - Math.abs(a - 2 * b + c) / 2)
      if (sign * (d - first) < 2 * sway) when.push({ t, km: d })
      if ((looks += 3) > next) {
        next = looks + PAUSE
        yield
      }
    }
    when.sort((a, b) => sign * (a.km - b.km))
    for (const { t, km: d } of when) {
      const best = sign > 0 ? near : far
      // From here on, not even both moons on the right side would make up for the way between their planets.
      if (sign * (d - best.km) > sway) break
      if (looks > MOST) return 'fast'
      const found = (yield* sweep(km, Math.max(start, t - step / 2), Math.min(end, t + step / 2), quick))[sign > 0 ? 'near' : 'far']
      if (sign * (found.km - best.km) < 0) sign > 0 ? (near = found) : (far = found)
    }
  }
  return told({ near, far })
}

/** The lowest point between two moments for `sign` 1, or the highest for -1, by the golden section. */
function* closeIn(of: (t: number) => number, a: number, b: number, sign: number): Generator<void, Extreme> {
  const golden = (Math.sqrt(5) - 1) / 2
  let [low, high] = [a, b]
  let [c, d] = [b - golden * (b - a), a + golden * (b - a)]
  let [fc, fd] = [sign * of(c), sign * of(d)]
  // To about a minute, for steps of days.
  for (let i = 0; i < 20; i++) {
    if (i % PAUSE === PAUSE - 1) yield
    if (fc < fd) {
      ;[high, d, fd] = [d, c, fc]
      c = high - golden * (high - low)
      fc = sign * of(c)
    } else {
      ;[low, c, fc] = [c, d, fd]
      d = low + golden * (high - low)
      fd = sign * of(d)
    }
  }
  // At the first and the last moment, it can go on beyond them.
  return [a, b, (low + high) / 2].map((t) => ({ t, km: of(t) })).reduce((x, y) => (sign * y.km < sign * x.km ? y : x))
}
