/** What stands on each shelf at a moment: in which order, and what beside each name. */
import type { Thing } from './addresses.ts'
import { called, info, isStar, moonsOf, spotOf, starOf, type BodyId } from './bodies.ts'
import { BORDERS, borderOf } from './borders.ts'
import counts from './data/lists-count.json' with { type: 'json' }
import { brightness, digitsOf, formatFar, lightYears } from './facts.ts'
import { FIGURES, figureOf, meaning } from './figures.ts'
import { altitude, setsOf } from './orbits.ts'
import { ringWidth, ringsOf } from './ring-parts.ts'
import { SHELVES, countOf, shelfOf, type ShelfId } from './shelves.ts'
import { FIVES, aboutSpot, fiveOf, pairOfSpot, spotsOf, type Five } from './spots.ts'
import { AU_KM, LY_KM, physical, radiusOf, type SolarSystem } from './system.ts'
import { dateAt } from './time.ts'
import { formatKm, sig } from './units.ts'
import { dateIn, locale, tr } from './words.ts'

/** The date on the clock, and where everything is then. */
export interface Moment {
  t: number
  system: SolarSystem
}

/**
 * A star on a list that scripts/build-lists.ts has made. Of one with a name everything is here anyway. Of the others, the list has the distance
 * in light-years for the year 2000, by how much that grows in a year, and how far off it may be, as a share.
 */
export type Listed = [id: string] | [id: string, name: string, con: string, ly: number, away: number, error: number, planets: number]
export interface StarLists { planets: Listed[]; near: Listed[] }
let made: StarLists | null = null
let lost = false
/** How far a star is on a date, km, where the site knows that better than the list. */
let farther: (id: string, t: number) => number | undefined = () => undefined
/** Null: they could not be loaded. */
export function takeLists(lists: StarLists | null, distance = farther) {
  lost = lists === null
  farther = distance
  made = lists ?? made
}
/** Whether a list still has to be loaded. */
export const isComing = (place: Place) => !made && wayOf(place).comes !== undefined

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
  /** Above the list, if it is not the name of the shelf. */
  title?: string
  /** What it is called among other things that were found, if it is worth finding, and how many there are. */
  whole?: string
  /** What else leads to it. */
  words?: string[]
  count: number
  /** After how many days on the clock its values can look different. Missing: never. */
  moves?: number
  /** It is made in advance, and has to come first, see `takeLists`. */
  comes?: true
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
/** Whether there is anything to show of it at that moment. */
const isThere = (x: Thing, { t, system }: Moment) => !('look' in x) || system.exists(x.id, t)
/** The date on the clock, which is that of the place where the visitor is. */
const dayOf = (t: number) => dateIn(dateAt(t), { timeZone: undefined, year: 'numeric', month: 'short', day: 'numeric' })
const yearOf = (t: number) => dateAt(t).getUTCFullYear()
function craftList({ t, system }: Moment): Section[] {
  const all = allOf('craft')
  // Their paths load last. Until then, nobody can say which of them are there.
  if (all.some(({ id }) => !system.has(id as BodyId))) return [{ note: tr('Their distances are not here yet.'), rows: all.sort(byNames).map(kindly) }]
  const away = (x: Thing) => system.distance(x.id as BodyId, 'sun', t)
  const row = (x: Thing): Row => {
    const planet = system.around(x.id as BodyId, t)
    return { ...plain(x), about: planet && tr`Near ${called(planet)}`, value: formatKm(away(x), 4) }
  }
  const here = (x: Thing) => isThere(x, { t, system })
  /** Around Earth, their height says more than the way to the Sun, which is the same for all of them. */
  const low = (x: Thing) => setsOf(x.id as BodyId, system) !== null
  const flying = rising(all.filter((x) => here(x) && !low(x)), (x) => -away(x))
  // Before their last push by a planet, they were as bound to the Sun as all others.
  const leaving = ({ id }: Thing) => info(id as BodyId).leaving && system.speed(id as BodyId, t)! ** 2 > (2 * physical('sun')!.gm!) / system.distance(id as BodyId, 'sun', t)
  return [
    // On a phone, the lists cover the clock.
    ...(flying.length ? [{ note: tr`How far they are from the Sun on ${dayOf(t)}.`, rows: [] }] : []),
    { title: tr('Leaving the solar system'), rows: flying.filter(leaving).map(row) },
    { title: tr('Among the planets'), rows: flying.filter((x) => !leaving(x)).map(row) },
    { title: tr('Around Earth'), note: tr('How high above the ground they are.'), rows: rising(all.filter((x) => here(x) && low(x)), (x) => altitude(x.id as BodyId, t, system)).map((x) => ({ ...plain(x), value: formatKm(altitude(x.id as BodyId, t, system)) })) },
    {
      // Some of them are there all the same, like one that has just reached its planet.
      title: tr('No data for this date'), note: tr('The years are those with data.'),
      rows: all.filter((x) => !here(x)).sort(byNames).map((x) => {
        const { start, end } = system.span(x.id as BodyId)
        const [from, to] = [yearOf(start), yearOf(end)]
        return { ...plain(x), value: from === to ? String(from) : tr`${from} to ${to}` }
      }),
    },
  ]
}

// ---- stars ------------------------------------------------------------------------------
const magnitude = ({ id }: Thing) => starOf(id as BodyId)!.mag
const skyOf = (x: Thing) => figureOf(`figure-${starOf(x.id as BodyId)!.con.toLowerCase()}`)!
const far = ({ t, system }: Moment) => (x: Thing) => system.distance(x.id as BodyId, 'earth', t)
const lightOf = ({ id }: Thing) => brightness(starOf(id as BodyId)!)
const starRow = (m: Moment, about: (x: Thing) => string) => (x: Thing): Row => ({ ...plain(x), about: about(x), value: formatFar(far(m)(x), x.id as BodyId, m.system) })
const inSky = (x: Thing) => skyOf(x).name
/** In 150 years, stars come closer or move away by a few hundredths of a light-year. */
const DRIFT = 100
const starsIn = (con: string) => rising(stars.filter((x) => skyOf(x).id === con), magnitude)

/** Far too many for a list. */
const NAMELESS = counts.nameless.toLocaleString(locale)
/** Where a list of stars ends. */
const others = (): Section => ({ note: tr`This map also has ${NAMELESS} stars without a name. Type a number, like HIP 418, to find one.`, rows: [] })
const coming = (): Section[] => [{ note: lost ? tr('This list could not be loaded. Choose it again for another try.') : tr('This list is still on its way.'), rows: [] }]
/** The stars of a list that was made in advance, with their distance on that date. */
const listed = (all: Listed[], { t, system }: Moment) => all.map((x) => {
  const [id, name, con, ly, away, error, planets] = x
  if (name === undefined) {
    const thing = info(id as BodyId)
    return { far: far({ t, system })(thing) / LY_KM, planets: physical(thing.id)?.planets ?? 0, row: starRow({ t, system }, inSky)(thing) }
  }
  const km = farther(id, t)
  const now = km ? km / LY_KM : ly! + (away! * t) / 365.25
  return { far: now, planets: planets!, row: { to: id as Thing['id'], name, about: figureOf(`figure-${con!.toLowerCase()}`)!.name, value: lightYears(now, error!) } satisfies Row }
})
function hostList(m: Moment): Section[] {
  if (!made) return coming()
  const byCount = new Map<number, ReturnType<typeof listed>>()
  for (const x of listed(made.planets, m)) byCount.set(x.planets, [...(byCount.get(x.planets) ?? []), x])
  return [
    { note: tr('As NASA’s archive counts them in December 2026, without those that others doubt. The planets themselves are not on this map.'), rows: [] },
    ...[...byCount].sort(([a], [b]) => b - a).map(([count, some]) => ({
      title: count === 1 ? tr('One planet') : tr`${count} planets`, rows: some.sort((a, b) => a.far - b.far).map(({ row }) => row),
    })),
  ]
}
function nearList(m: Moment): Section[] {
  if (!made) return coming()
  return [{
    note: `${FROM_EARTH} ${tr('Not on this map, although some are as near: brown dwarfs, the faintest stars, and companions too close to their star to be told apart.')}`,
    rows: listed(made.near, m).sort((a, b) => a.far - b.far).slice(0, counts.near).map(({ row }) => row),
  }, others()]
}

// ---- all shelves ------------------------------------------------------------------------
const [stars, moons] = [allOf('stars'), allOf('moons')]
const large = stars.filter(lengthOf)
const isGuess = ({ id }: Thing) => physical(id as BodyId)!.light!.guess !== undefined
const zodiac = [...partOf('figures', 'zodiac')].sort((a, b) => {
  // Along the way of the Sun, beginning with the Ram.
  const from = (x: Thing) => (figureOf(x.id)!.sun![0] - figureOf('figure-ari')!.sun![0] + 360) % 360
  return from(a) - from(b)
})
const figureRow = (x: Thing): Row => ({ ...plain(x), about: meaning(figureOf(x.id)!), value: String(starsIn(x.id).length) })
const COUNTED = tr('The numbers say how many of their stars have a name.')
const FROM_EARTH = tr('How far they are from Earth.')
const ringRows = (planet: BodyId) => ringsOf(planet).map((r): Row => ({ to: r.id, name: r.name, value: ringWidth(r) }))
/** The card of all five, and then one by one. */
const spotRows = (five: Five): Row[] => [{ to: five.id, name: tr('All five at once') }, ...spotsOf(five.of).map((x): Row => ({ ...plain(x), about: aboutSpot(x.id).row }))]
const only = (shelf: ShelfId, sections: Way['sections'], more: Partial<Way> = {}): Way[] => [{ id: 'all', name: shelfOf(shelf).name, count: countOf(shelfOf(shelf)), sections, ...more }]

const WAYS: Record<ShelfId, Way[]> = {
  planets: only('planets', () => {
    // The Sun is ten times as wide as Jupiter, so beside it no planet could be seen.
    const full = sidesOf('jupiter')![0]
    return [
      { note: tr('The disks are to scale. Of the Sun, only the edge has room.'), full, rows: partOf('planets', 'planets').map((x) => sized(x)) },
      { title: tr('Dwarf planets'), note: tr('What has no disk would be too small to see.'), full, rows: rising(partOf('planets', 'dwarfs'), shrinking).map((x) => sized(x)) },
      { title: tr('Likely dwarf planets'), full, rows: rising(partOf('planets', 'likely'), shrinking).map((x) => sized(x)) },
    ]
  }),
  moons: [
    { id: 'all', name: tr('All'), count: moons.length, sections: () => moonList(moons, true) },
    ...shelfOf('moons').parts.map(({ id, name, all }): Way => ({ id, name: info(id as BodyId).name, whole: name, words: [info(id as BodyId).name, info(id as BodyId).key, `Moons of ${info(id as BodyId).key}`, tr(`Moon of ${info(id as BodyId).key}`)], count: all.length, sections: () => moonList(all, false) })),
  ],
  rings: [
    { id: 'all', name: tr('All'), count: countOf(shelfOf('rings')), sections: () => shelfOf('rings').parts.map(({ id, name }) => ({ title: name, rows: ringRows(id as BodyId) })) },
    ...shelfOf('rings').parts.map(({ id, name, all }): Way => ({ id, name: info(id as BodyId).name, whole: name, title: name, words: [info(id as BodyId).key, `Rings of ${info(id as BodyId).key}`, tr(`Ring of ${info(id as BodyId).key}`)], count: all.length, sections: () => [{ note: tr('How wide they are, from the inside out.'), rows: ringRows(id as BodyId) }] })),
  ],
  craft: only('craft', craftList, { moves: 0 }),
  small: only('small', () => {
    const single = rising(partOf('small', 'single'), shrinking)
    return [
      { title: tr('Belts and swarms'), rows: partOf('small', 'belts').map((x) => ({ ...kindly(x), about: (x as { where: string }).where })) },
      { title: tr('Small bodies up close'), note: TO_SCALE, full: lengthOf(single[0])!, rows: single.map((x) => sized(x, x.kind === 'Asteroid' ? undefined : tr(x.kind))) },
    ]
  }),
  stars: [
    { id: 'bright', name: tr('Brightest'), whole: tr('Brightest stars'), words: ['Brightest stars', ...tr('bright stars').split(', ')], count: stars.length, sections: () => [{ note: `${tr('Seen from Earth. The lower the magnitude, the brighter the star.')} ${tr`This map also has ${NAMELESS} stars without a name. Type a number, like HIP 418, to find one.`}`, rows: rising(stars, magnitude).map((x) => ({ ...plain(x), about: inSky(x), value: lightOf(x) })) }] },
    { id: 'near', name: tr('Nearest'), whole: tr('Nearest stars'), title: tr('Nearest stars'), words: ['Nearest stars', ...tr('near stars, closest stars').split(', ')], count: counts.near, moves: DRIFT, comes: true, sections: nearList },
    { id: 'planets', name: tr('With planets'), whole: tr('Stars with planets'), title: tr('Stars with planets'), words: ['Stars with planets', 'exoplanets', 'extrasolar planets', ...tr('exoplanets, planets of other stars').split(', ')], count: counts.planets, moves: DRIFT, comes: true, sections: hostList },
    {
      id: 'large', name: tr('Largest'), whole: tr('Largest stars'), words: ['Largest stars', ...tr('large stars, biggest stars').split(', ')], count: large.length,
      sections: () => {
        const all = rising(large, shrinking)
        const full = lengthOf(all[0])!
        const row = (x: Thing): Row => ({ ...plain(x), about: inSky(x), value: tr`${sig(radiusOf(x.id as BodyId) / radiusOf('sun'), digitsOf(x.id as BodyId))} Suns wide`, size: sizeOf(x.id as BodyId).size })
        // An estimate can be off by a third, so it does not stand among what was measured.
        return [
          { title: tr('Measured'), note: TO_SCALE, full, rows: all.filter((x) => !isGuess(x)).map(row) },
          { title: tr('Estimated'), note: tr('These follow from their light and their distance.'), full, rows: all.filter(isGuess).map(row) },
          others(),
        ]
      },
    },
    { id: 'name', name: tr('A to Z'), count: stars.length, moves: DRIFT, sections: (m) => [{ note: FROM_EARTH, rows: [...stars].sort(byNames).map(starRow(m, inSky)) }, others()] },
  ],
  figures: [
    { id: 'all', name: tr('All'), count: FIGURES.length, sections: () => [{ note: COUNTED, rows: [...FIGURES].sort(byNames).map(figureRow) }] },
    { id: 'zodiac', name: tr('Zodiac'), whole: tr('Zodiac'), words: ['Zodiac', 'star signs', ...tr('star signs').split(', ')], count: zodiac.length, sections: () => [{ note: `${tr('The Sun passes in front of these 13 within a year.')} ${COUNTED}`, rows: zodiac.map(figureRow) }] },
  ],
  galaxy: only('galaxy', () => [
    { rows: partOf('galaxy', 'whole').map(kindly) },
    { title: tr('Spiral arms'), rows: partOf('galaxy', 'arms').map(plain) },
    { title: tr('Star clusters'), rows: partOf('galaxy', 'clusters').map(plain) },
    { title: tr('Around the black hole'), rows: partOf('galaxy', 'center').map(kindly) },
  ]),
  spots: [
    { id: 'all', name: tr('All'), count: countOf(shelfOf('spots')), sections: () => FIVES.map((five) => ({ title: tr(five.kind), rows: spotRows(five) })) },
    ...FIVES.map((five): Way => ({ id: five.of, name: tr(five.kind), title: five.name, count: spotsOf(five.of).length, sections: () => [{ rows: spotRows(five) }] })),
  ],
  borders: only('borders', () => [{ rows: BORDERS.map((b) => ({ ...kindly(b), about: b.where })) }]),
}

/** The ways to look at a shelf, as buttons above the list. The stars of a constellation are a list of their own, because the others show the stars of all. */
export function waysOf({ shelf, way = '' }: Place): Way[] {
  const figure = shelf === 'stars' ? figureOf(way) : undefined
  if (!figure) return WAYS[shelf]
  return [{ id: way, name: figure.name, title: tr`Stars of ${figure.name}`, count: starsIn(way).length, moves: DRIFT, sections: (m) => [{ note: FROM_EARTH, rows: starsIn(way).map(starRow(m, lightOf)) }] }]
}
export const wayOf = (place: Place) => {
  const all = waysOf(place)
  return all.find(({ id }) => id === place.way) ?? all[0]
}

interface Found {
  place: Place
  name: string
  /** What people call it. The beginning is enough. */
  words: string[]
  /** What is only looked at when somebody types several words, because there are many like it. */
  more?: string[]
  count: number
}
/** What can be found besides the things themselves: all shelves, and lists like the moons of Saturn or the stars of Orion. */
export const PLACES: Found[] = [
  ...SHELVES.flatMap((s): Found[] => [
    { place: { shelf: s.id }, name: s.every, words: s.words, count: countOf(s) },
    ...WAYS[s.id].flatMap(({ id, whole, words = [], count }): Found[] => (whole ? [{ place: { shelf: s.id, way: id }, name: whole, words: [whole, ...words], count }] : [])),
  ]),
  ...FIGURES.map((f): Found => {
    const name = tr`Stars of ${f.name}`
    return { place: { shelf: 'stars', way: f.id }, name, words: [], more: [name, `Stars of ${f.key}`], count: starsIn(f.id).length }
  }),
].filter(({ count }) => count > 1)

/** Somewhere, for who has nothing in mind. Moons without a name would win too often. */
export function anywhere(m: Moment, fits: (id: Thing['id']) => boolean = () => true): Thing['id'] {
  const all = SHELVES.flatMap(({ parts }) => parts.flatMap((part) => part.all)).filter((x) => !isNameless(x) && isThere(x, m) && fits(x.id))
  return all[Math.floor(Math.random() * all.length)].id
}

/** The first of them by some measure. */
const first = (all: Thing[], value: (x: Thing) => number) => (all.length ? all.reduce((a, b) => (value(b) > value(a) ? b : a)) : null)

/** Whatever people have sent farther out than this, km from the Sun, is here. Closer in, much is missing. */
const PAST_JUPITER = 6 * AU_KM

/** Answers to what many people ask. Nobody has picked them: they follow from the data and from the date on the clock. Each has to be true of everything there is, and not only of what is here. */
export function suggestions({ t, system }: Moment): Row[] {
  const from = (center: BodyId) => (x: Thing) => system.distance(x.id as BodyId, center, t)
  const row = (x: Thing | null, about: string, value: (x: Thing) => string): Row[] => (x ? [{ ...plain(x), about, value: value(x) }] : [])
  const wide = (x: Thing) => sizeOf(x.id as BodyId).value!
  const known = moons.filter(lengthOf)
  const outside = allOf('craft').filter((x) => isThere(x, { t, system }) && from('sun')(x) > PAST_JUPITER)
  return [
    ...row(first(outside, from('sun')), tr('Spacecraft farthest from the Sun'), (x) => formatKm(from('sun')(x), 4)),
    ...row(first(partOf('planets', 'planets').filter((x) => !['sun', 'earth'].includes(x.id)), (x) => -from('earth')(x)), tr('Planet closest to Earth'), (x) => formatKm(from('earth')(x), 3)),
    ...row(first(stars, (x) => -from('sun')(x)), tr('Star closest to the Sun'), (x) => formatFar(from('sun')(x), x.id as BodyId, system)),
    ...row(first(stars, (x) => -magnitude(x)), tr('Brightest star at night'), lightOf),
    ...row(first(known, (x) => lengthOf(x)!), tr('Largest moon'), wide),
    ...row(first(known, shrinking), tr('Smallest moon with a measured size'), wide),
  ]
}

/** How many of them show before the way to all. */
const FEW = 4
/** What belongs to something: its moons and its magnetic field, or the stars of a constellation. Null if nothing does. */
export function around(id: Thing['id'], m: Moment): Section | null {
  const star = isStar(id as BodyId) ? starOf(id as BodyId)! : null
  const figure = star ? figureOf(`figure-${star.con.toLowerCase()}`) : figureOf(id)
  const some = (rows: Row[], place: Place, name: string) => (rows.length && wayOf(place).count > FEW + 1 ? [...rows.slice(0, FEW), { to: place, name, value: tr`List of ${wayOf(place).count}` }] : rows)
  if (figure) return { title: tr`Stars of ${figure.name}`, rows: some(starsIn(figure.id).map(starRow(m, lightOf)), { shelf: 'stars', way: figure.id }, tr('All its stars with a name')) }
  const five = fiveOf(id) ?? (spotOf(id) && pairOfSpot(spotOf(id)!))
  if (five) return { title: `${five.name}: ${tr(five.kind)}`, rows: spotRows(five) }
  const border = borderOf(id)
  const body = border ? border.planet : BODY_IDS.has(id) ? (id as BodyId) : undefined
  if (!body) return null
  // A moon stands for its planet, whose other moons are the ones next to it.
  const center = info(body).parent ?? (m.system.has(body) && setsOf(body, m.system) ? 'earth' : body)
  const circling = moonsOf(center).map(info)
  const hole = info(center).look === 'hole'
  const measured = hole ? [] : rising(circling.filter(lengthOf), shrinking)
  // A single disk, like that of the Moon, has nothing to be compared with.
  const disks = measured.length > 1 ? { note: tr('The disks are to scale.'), full: lengthOf(measured[0])! } : {}
  const rows = hole ? some(circling.map(plain), { shelf: 'galaxy' }, shelfOf('galaxy').every)
    : some(measured.map((x) => sized(x)), { shelf: 'moons', way: center }, tr('All its moons'))
  const rings: Row[] = shelfOf('rings').parts.filter((part) => part.id === center).map(({ name, all }) => ({ to: { shelf: 'rings', way: center }, name, value: tr`List of ${all.length}` }))
  const spots: Row[] = center === 'earth' ? [{ to: { shelf: 'spots' }, name: shelfOf('spots').name, value: tr`List of ${countOf(shelfOf('spots'))}` }] : []
  const more = [...(center === 'earth' ? allOf('craft').filter((x) => isThere(x, m) && setsOf(x.id as BodyId, m.system)) : []), ...BORDERS.filter((b) => b.planet === center)].map(kindly)
  return rows.length + more.length ? { title: tr`Around ${info(center).called ?? info(center).name}`, ...disks, rows: [...rows, ...rings, ...spots, ...more] } : null
}
const BODY_IDS = new Set<string>(SHELVES.flatMap(({ parts }) => parts.flatMap(({ all }) => all.filter((x) => 'look' in x).map(({ id }) => id))))
