/** What stands on each shelf at a moment: in which order, and what beside each name. */
import type { Thing } from './addresses.ts'
import { info, isStar, moonsOf, starOf, type BodyId } from './bodies.ts'
import { BORDERS, borderOf } from './borders.ts'
import { formatFar } from './facts.ts'
import { FIGURES, figureOf, meaning } from './figures.ts'
import { ORBITS, orbitOf, ringOf, spanOf } from './orbits.ts'
import { SHELVES, countOf, shelfOf, type ShelfId } from './shelves.ts'
import { physical, radiusOf, type SolarSystem } from './system.ts'
import { toUnix } from './time.ts'
import { formatKm, sig } from './units.ts'
import { locale, tr } from './words.ts'

/** The date on the clock, and where everything is then. */
export interface Moment {
  t: number
  system: SolarSystem
}

/** One way to look at a shelf, like the moons of Saturn, or the nearest stars. */
export interface Place {
  shelf: ShelfId
  /** The first one, if it is missing. */
  way?: string
}

export interface Row {
  /** Where it leads: to a thing, or to a list. */
  to: Thing['id'] | Place
  name: string
  /** Below its name. */
  about?: string
  /** Beside it. */
  value?: string
  /** Width and height in km, for its disk. */
  size?: [number, number]
}
export interface Section {
  title?: string
  note?: string
  /** How wide the largest disk is, km. All others have the same scale. */
  full?: number
  rows: Row[]
  /** What stands there instead until somebody asks for the rows. */
  fold?: string
}

interface Way {
  id: string
  /** Short, for a button above the list. */
  name: string
  /** What it is called among other things that were found, if it is worth finding, and how many there are. */
  whole?: string
  /** What else leads to it. */
  words?: string[]
  count: number
  /** Whether it changes while time passes. */
  moves?: true
  sections(m: Moment): Section[]
}

const partOf = (shelf: ShelfId, part: string) => shelfOf(shelf).parts.find(({ id }) => id === part)!.all
const allOf = (shelf: ShelfId) => shelfOf(shelf).parts.flatMap(({ all }) => all)
const byName = new Intl.Collator(locale, { numeric: true }).compare
const byNames = (a: Thing, b: Thing) => byName(a.name, b.name)
/** Smallest first. Each value is worked out only once, because there are many stars. */
const rising = (all: Thing[], value: (x: Thing) => number) => all.map((x) => ({ x, v: value(x) })).sort((a, b) => a.v - b.v).map(({ x }) => x)

// ---- sizes ------------------------------------------------------------------------------
/** Length, width, and height, km. Null if nobody has measured it. */
function sidesOf(id: BodyId) {
  const { lengths, radii } = physical(id) ?? {}
  return lengths ?? radii?.map((r) => 2 * r) ?? null
}
/** What the lists show, and so what they go by. */
const lengthOf = ({ id }: Thing) => sidesOf(id as BodyId)?.[0] ?? null
const shrinking = (x: Thing) => -lengthOf(x)!
/** Diameter of a ball that is as large, km. A long one can be smaller than a round one. */
const meanOf = ({ id }: Thing) => {
  const [x, y, z] = sidesOf(id as BodyId)!
  return Math.cbrt(x * y * z)
}
function sizeOf(id: BodyId): Pick<Row, 'value' | 'size'> {
  const sides = sidesOf(id)
  if (!sides) return {}
  const [x, y, z] = sides
  return { value: y < x * 0.99 ? tr`${formatKm(x)} long` : tr`${formatKm(x)} wide`, size: [x, z] }
}
const TO_SCALE = tr('The disks are to scale. What has none would be too small to see.')

const plain = (x: Thing): Row => ({ to: x.id, name: x.name })
const kindly = (x: Thing): Row => ({ ...plain(x), value: tr(x.kind) })
const sized = (x: Thing, about?: string): Row => ({ ...plain(x), about, ...sizeOf(x.id as BodyId) })

// ---- moons ------------------------------------------------------------------------------
/** A designation like S/2004 S 12, which a moon has until it gets a name. */
export const isNameless = ({ name }: Pick<Thing, 'name'>) => /^S\/\d{4} /.test(name)
/** Largest first. Of most of them nobody knows how large they are. */
function moonList(moons: Thing[], whose: boolean): Section[] {
  const known = rising(moons.filter(lengthOf), shrinking)
  const others = moons.filter((x) => !lengthOf(x)).sort(byNames)
  const [named, nameless] = [others.filter((x) => !isNameless(x)), others.filter(isNameless)]
  const planet = (x: Thing) => (whose ? info((x as { parent: BodyId }).parent).name : undefined)
  const row = (x: Thing): Row => ({ ...plain(x), value: planet(x) })
  return [
    { note: TO_SCALE, full: lengthOf(known[0])!, rows: known.map((x) => sized(x, planet(x))) },
    { title: tr('Nobody has measured these'), rows: named.map(row) },
    { fold: tr`${nameless.length} more without a name`, rows: nameless.map(row) },
  ]
}

// ---- spacecraft -------------------------------------------------------------------------
const yearOf = (t: number) => new Date(toUnix(t) * 1000).getUTCFullYear()
function craftList({ t, system }: Moment): Section[] {
  const all = allOf('craft')
  const craft = all.filter((x) => !orbitOf(x.id))
  // Their paths load last. Until then, nobody can say which of them are there.
  if (craft.some(({ id }) => !system.has(id as BodyId))) return [{ note: tr('Their distances are still on their way.'), rows: all.sort(byNames).map(kindly) }]
  const there = (x: Thing) => { const o = orbitOf(x.id); return o ? ringOf(o, t) !== null : system.exists(x.id as BodyId, t) }
  const away = (x: Thing) => system.distance(x.id as BodyId, 'sun', t)
  const row = (x: Thing): Row => {
    const planet = system.around(x.id as BodyId, t)
    return { ...plain(x), about: planet && tr`Near ${info(planet).name}`, value: formatKm(away(x), 4) }
  }
  const flying = rising(craft.filter(there), (x) => -away(x))
  const leaving = (x: Thing) => info(x.id as BodyId).leaving ?? false
  return [
    { title: tr('Leaving the solar system'), note: tr('How far they are from the Sun, on the date shown.'), rows: flying.filter(leaving).map(row) },
    { title: tr('Among the planets'), rows: flying.filter((x) => !leaving(x)).map(row) },
    { title: tr('Around Earth'), rows: ORBITS.filter(there).map(kindly) },
    {
      title: tr('Not there on this date'), note: tr('The years are those that JPL has data for.'),
      rows: all.filter((x) => !there(x)).sort(byNames).map((x) => {
        const { start, end } = orbitOf(x.id) ? spanOf(orbitOf(x.id)!) : system.span(x.id as BodyId)
        return { ...plain(x), value: tr`${yearOf(start)} to ${yearOf(end)}` }
      }),
    },
  ]
}

// ---- stars ------------------------------------------------------------------------------
const magnitude = ({ id }: Thing) => starOf(id as BodyId)!.mag
const skyOf = (x: Thing) => figureOf(`figure-${starOf(x.id as BodyId)!.con.toLowerCase()}`)!
const far = ({ t, system }: Moment) => (x: Thing) => system.distance(x.id as BodyId, 'earth', t)
const brightRow = (x: Thing): Row => ({ ...plain(x), about: skyOf(x).name, value: tr`Magnitude ${sig(magnitude(x), 3)}` })
const starRow = (m: Moment, about = true) => (x: Thing): Row => ({ ...plain(x), about: about ? skyOf(x).name : undefined, value: formatFar(far(m)(x), x.id as BodyId, m.system) })
const suns = ({ id }: Thing) => {
  const { off } = physical(id as BodyId)!.light!
  return sig(radiusOf(id as BodyId) / radiusOf('sun'), Math.max(2, Math.min(3, 1 - Math.floor(Math.log10(off!)))))
}
const starsIn = (con: string) => rising(stars.filter((x) => skyOf(x).id === con), magnitude)

// ---- all shelves ------------------------------------------------------------------------
const [stars, moons] = [allOf('stars'), allOf('moons')]
const large = stars.filter(lengthOf)
const zodiac = [...partOf('figures', 'zodiac')].sort((a, b) => {
  // Along the way of the Sun, beginning with the Ram.
  const from = (x: Thing) => (figureOf(x.id)!.sun![0] - figureOf('figure-ari')!.sun![0] + 360) % 360
  return from(a) - from(b)
})
const figureRow = (x: Thing): Row => ({ ...plain(x), about: meaning(figureOf(x.id)!), value: tr`Stars with a name: ${starsIn(x.id).length}` })
const only = (shelf: ShelfId, sections: Way['sections'], more: Partial<Way> = {}): Way[] => [{ id: 'all', name: shelfOf(shelf).name, count: countOf(shelfOf(shelf)), sections, ...more }]

const WAYS: Record<ShelfId, Way[]> = {
  planets: only('planets', () => {
    // The Sun is ten times as wide as Jupiter, so beside it no planet could be seen.
    const full = sidesOf('jupiter')![0]
    return [
      { note: tr('The disks are to scale. Of the Sun, only the edge has room.'), full, rows: partOf('planets', 'planets').map((x) => sized(x)) },
      { title: tr('Dwarf planets'), full, rows: rising(partOf('planets', 'dwarfs'), shrinking).map((x) => sized(x)) },
    ]
  }),
  moons: [
    { id: 'all', name: tr('All'), count: moons.length, sections: () => moonList(moons, true) },
    ...shelfOf('moons').parts.map(({ id, name, all }): Way => ({ id, name: info(id as BodyId).name, whole: name, words: [info(id as BodyId).name, info(id as BodyId).key], count: all.length, sections: () => moonList(all, false) })),
  ],
  craft: only('craft', craftList, { moves: true }),
  small: only('small', () => {
    const single = rising(partOf('small', 'single'), shrinking)
    return [
      { title: tr('Belts and swarms'), rows: partOf('small', 'belts').map((x) => ({ ...kindly(x), about: (x as { where: string }).where })) },
      { title: tr('Asteroids up close'), note: TO_SCALE, full: lengthOf(single[0])!, rows: single.map((x) => sized(x, x.kind === 'Asteroid' ? undefined : tr(x.kind))) },
    ]
  }),
  stars: [
    { id: 'bright', name: tr('Brightest'), whole: tr('Brightest stars'), count: stars.length, sections: () => [{ rows: rising(stars, magnitude).map(brightRow) }] },
    { id: 'near', name: tr('Nearest'), whole: tr('Nearest stars'), count: stars.length, sections: (m) => [{ rows: rising(stars, far(m)).map(starRow(m)) }] },
    {
      id: 'large', name: tr('Largest'), whole: tr('Largest stars'), count: large.length,
      sections: () => {
        const all = rising(large, shrinking)
        return [{
          note: tr`${large.length} stars with a name have a measured size. The disks are to scale.`, full: lengthOf(all[0])!,
          rows: all.map((x) => ({ ...plain(x), about: skyOf(x).name, value: tr`${suns(x)} times ${tr('the Sun')}`, size: sizeOf(x.id as BodyId).size })),
        }]
      },
    },
    { id: 'name', name: tr('A to Z'), count: stars.length, sections: (m) => [{ rows: [...stars].sort(byNames).map(starRow(m)) }] },
  ],
  figures: [
    { id: 'zodiac', name: tr('Zodiac'), whole: tr('Zodiac'), count: zodiac.length, sections: () => [{ note: tr('The Sun passes in front of these 13 within a year.'), rows: zodiac.map(figureRow) }] },
    { id: 'all', name: tr('All'), count: FIGURES.length, sections: () => [{ rows: [...FIGURES].sort(byNames).map(figureRow) }] },
  ],
  galaxy: only('galaxy', () => [
    { rows: partOf('galaxy', 'whole').map(kindly) },
    { title: tr('Spiral arms'), rows: partOf('galaxy', 'arms').map(plain) },
    { title: tr('Around the black hole'), rows: partOf('galaxy', 'center').map(kindly) },
  ]),
  borders: only('borders', () => [{ rows: BORDERS.map((b) => ({ ...kindly(b), about: b.where })) }]),
}

/** The ways to look at a shelf, as buttons above the list. The stars of a constellation are one that is only there when it is asked for. */
export function waysOf({ shelf, way = '' }: Place): Way[] {
  const figure = shelf === 'stars' ? figureOf(way) : undefined
  if (!figure) return WAYS[shelf]
  return [{ id: way, name: figure.name, count: starsIn(way).length, sections: (m) => [{ rows: starsIn(way).map(starRow(m, false)) }] }, ...WAYS[shelf]]
}
export const wayOf = (place: Place) => {
  const all = waysOf(place)
  return all.find(({ id }) => id === place.way) ?? all[0]
}

/** What can be found besides the things themselves: all shelves, and lists like the moons of Saturn. */
export const PLACES: { place: Place; name: string; words: string[]; count: number }[] = SHELVES.flatMap((s) => [
  { place: { shelf: s.id }, name: s.every, words: s.words, count: countOf(s) },
  ...WAYS[s.id].flatMap(({ id, whole, words = [], count }) => (whole && count > 1 ? [{ place: { shelf: s.id, way: id }, name: whole, words: [whole, ...words], count }] : [])),
])

/** Somewhere, for who has nothing in mind. Moons without a name would win too often. */
export function anywhere({ t, system }: Moment): Thing['id'] {
  const all = SHELVES.flatMap(({ parts }) => parts.flatMap((part) => part.all)).filter((x) => !isNameless(x) && (!('look' in x) || system.exists(x.id, t)))
  return all[Math.floor(Math.random() * all.length)].id
}

/** The first of them by some measure. */
const first = (all: Thing[], value: (x: Thing) => number) => (all.length ? all.reduce((a, b) => (value(b) > value(a) ? b : a)) : null)

/** Answers to what many people ask. Nobody has picked them: they follow from the data and from the date on the clock. */
export function suggestions({ t, system }: Moment): Row[] {
  const there = (x: Thing) => !orbitOf(x.id) && system.exists(x.id as BodyId, t)
  const from = (center: BodyId) => (x: Thing) => system.distance(x.id as BodyId, center, t)
  const craft = allOf('craft').filter(there)
  const row = (x: Thing | null, about: string, value: (x: Thing) => string): Row[] => (x ? [{ ...plain(x), about, value: value(x) }] : [])
  const wide = (x: Thing) => sizeOf(x.id as BodyId).value!
  const known = (all: Thing[]) => all.filter(lengthOf)
  return [
    ...row(first(craft, from('sun')), tr('Spacecraft farthest from the Sun'), (x) => formatKm(from('sun')(x), 4)),
    ...row(first(craft, (x) => -from('sun')(x)), tr('Spacecraft closest to the Sun'), (x) => formatKm(from('sun')(x), 3)),
    ...row(first(partOf('planets', 'planets').filter((x) => !['sun', 'earth'].includes(x.id)), (x) => -from('earth')(x)), tr('Planet closest to Earth'), (x) => formatKm(from('earth')(x), 3)),
    ...row(first(known(moons), meanOf), tr('Largest moon'), wide),
    ...row(first(stars, (x) => -from('sun')(x)), tr('Star closest to the Sun'), (x) => formatFar(from('sun')(x), x.id as BodyId, system)),
    ...row(first(known(partOf('small', 'single')), (x) => -meanOf(x)), tr('Smallest asteroid here'), wide),
  ]
}

/** How many of them show before the way to all. */
const FEW = 4
/** What belongs to something: its moons and its magnetic field, or the stars of a constellation. Null if nothing does. */
export function around(id: Thing['id'], m: Moment): Section | null {
  const star = isStar(id as BodyId) ? starOf(id as BodyId)! : null
  const figure = star ? figureOf(`figure-${star.con.toLowerCase()}`) : figureOf(id)
  const some = (rows: Row[], place: Place, name: string) => (rows.length && wayOf(place).count > FEW + 1 ? [...rows.slice(0, FEW), { to: place, name, value: tr`List of ${wayOf(place).count}` }] : rows)
  if (figure) return { title: tr`Stars of ${figure.name}`, rows: some(starsIn(figure.id).map(starRow(m, false)), { shelf: 'stars', way: figure.id }, tr('All its stars with a name')) }
  const border = borderOf(id)
  const body = border ? border.planet : (orbitOf(id) ? 'earth' : BODY_IDS.has(id) ? (id as BodyId) : undefined)
  if (!body) return null
  // A moon stands for its planet, whose other moons are the ones next to it.
  const center = info(body).parent ?? body
  const circling = moonsOf(center).map(info)
  const rows = info(center).look === 'hole' ? some(circling.map(plain), { shelf: 'galaxy' }, shelfOf('galaxy').every)
    : some(rising(circling.filter(lengthOf), shrinking).map((x) => sized(x)), { shelf: 'moons', way: center }, tr('All its moons'))
  const more = [...(center === 'earth' ? ORBITS : []), ...BORDERS.filter((b) => b.planet === center)].map(kindly)
  return rows.length + more.length ? { title: tr`Around ${info(center).called ?? info(center).name}`, rows: [...rows, ...more] } : null
}
const BODY_IDS = new Set<string>(SHELVES.flatMap(({ parts }) => parts.flatMap(({ all }) => all.filter((x) => 'look' in x).map(({ id }) => id))))
