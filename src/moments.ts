import { called, type BodyId } from './bodies.ts'
import { borderOf, type BorderId } from './borders.ts'
import type { Vec3 } from './ephemeris.ts'
import type { SourceId } from './facts.ts'
import { bodyAxes } from './rotation.ts'
import { dot, length, physical, scale, sub, type SolarSystem } from './system.ts'
import { fromUnix } from './time.ts'
import { tr } from './words.ts'

interface Entry {
  /** What it comes close to, or itself if it gets a new part. The Sun also stands for places in the solar system where nothing else is shown. */
  near: BodyId | BorderId
  /** UTC. Only a date where no source has more. */
  at: string
  /** Missing: it passes `near`. */
  text?: string
  /** The exact moment is where the probe comes closest, less than an hour from `at`. */
  closest?: true
  /** Where the date is from, if not from the article about the probe. */
  source?: SourceId
}

export interface Moment {
  text: string
  near: BodyId | BorderId
  /** Days since J2000. */
  t: number
  /** So close it comes to the surface or the clouds, km, rounded up. */
  within?: number
  /** Only the day is known. Then `t` is noon. */
  dayOnly?: true
  source?: SourceId
}

const pass = (near: BodyId, at: string, text?: string): Entry => ({ near, at, text, closest: true })
const event = (near: BodyId | BorderId, at: string, text: string, source?: SourceId): Entry => ({ near, at, text, source })

/**
 * What a probe came for: every planet it passes, its arrival, and for each large moon one close pass.
 * Dates of close passes are calculated from JPL's paths, all others are from the articles on Wikipedia, in the time at
 * the probe and not of its signals on Earth. Some paths end before the mission does, and then the text says how long before.
 */
const TABLE: Partial<Record<BodyId, Entry[]>> = {
  voyager1: [
    pass('jupiter', '1979-03-05T12:04'),
    pass('io', '1979-03-05T15:13'),
    pass('titan', '1980-11-12T05:40'),
    pass('saturn', '1980-11-12T23:45'),
    event('heliosphere', '2012-08-25', tr('Leaves the heliosphere')),
  ],
  voyager2: [
    pass('jupiter', '1979-07-09T22:29'),
    pass('saturn', '1981-08-26T03:24'),
    pass('miranda', '1986-01-24T17:02'),
    pass('uranus', '1986-01-24T17:58'),
    pass('neptune', '1989-08-25T03:55'),
    pass('triton', '1989-08-25T09:10'),
    event('heliosphere', '2018-11-05', tr('Leaves the heliosphere')),
  ],
  pioneer10: [pass('jupiter', '1973-12-04T02:25')],
  pioneer11: [
    pass('jupiter', '1974-12-03T05:21'),
    pass('saturn', '1979-09-01T16:29'),
  ],
  newhorizons: [
    pass('jupiter', '2007-02-28T05:43'),
    pass('pluto', '2015-07-14T11:48'),
    pass('charon', '2015-07-14T12:02'),
    { ...pass('arrokoth', '2019-01-01T05:33'), source: 'arrokothPlace' },
  ],
  webb: [event('earth', '2022-01-24T19:00', tr('Arrives in its orbit'))],
  parker: [
    pass('venus', '2018-10-03T08:44'),
    pass('venus', '2019-12-26T18:14'),
    pass('venus', '2020-07-11T03:23'),
    pass('venus', '2021-02-20T20:05'),
    pass('venus', '2021-10-16T09:30'),
    pass('venus', '2023-08-21T12:02'),
    pass('venus', '2024-11-06T18:43'),
    pass('sun', '2024-12-24T11:40', tr('Closest to the Sun')),
  ],
  solarorbiter: [
    pass('venus', '2020-12-27T12:39'),
    pass('venus', '2021-08-09T04:41'),
    pass('earth', '2021-11-27T04:30'),
    pass('venus', '2022-09-04T01:26'),
    pass('venus', '2025-02-18T20:48'),
    pass('venus', '2026-12-24T22:57'),
    pass('venus', '2028-03-18T08:16'),
    pass('venus', '2029-06-10T17:41'),
    pass('venus', '2030-09-03T02:57'),
  ],
  bepicolombo: [
    pass('earth', '2020-04-10T04:24'),
    pass('venus', '2020-10-15T03:58'),
    pass('venus', '2021-08-10T13:51'),
    pass('mercury', '2021-10-01T23:34'),
    pass('mercury', '2022-06-23T09:44'),
    pass('mercury', '2023-06-19T19:34'),
    pass('mercury', '2024-09-04T21:48'),
    pass('mercury', '2024-12-01T14:23'),
    pass('mercury', '2025-01-08T05:58'),
    event('mercury', '2026-11-21T18:24', tr('Arrives at Mercury')),
  ],
  messenger: [
    pass('earth', '2005-08-02T19:13'),
    pass('venus', '2006-10-24T08:34'),
    pass('venus', '2007-06-05T23:08'),
    pass('mercury', '2008-01-14T19:04'),
    pass('mercury', '2008-10-06T08:40'),
    pass('mercury', '2009-09-29T21:54'),
    event('mercury', '2011-03-17T19:55', tr('Five hours before its orbit around Mercury')),
  ],
  mariner2: [pass('venus', '1962-12-14T19:54')],
  roadster: [pass('mars', '2020-10-07T06:25')],
  hera: [
    pass('mars', '2025-03-12T12:50'),
    // The article only says November. This is when JPL's path first comes within 50 km.
    event('didymos', '2026-11-01T12:54', tr('Arrives at Didymos')),
  ],
  dart: [event('didymos', '2022-09-26T23:12', tr('Two minutes before it hits Dimorphos'))],
  psychecraft: [pass('mars', '2026-05-15T19:28')],
  lucy: [
    pass('earth', '2022-10-16T11:04'),
    event('sun', '2023-11-01T16:54', tr('Passes the asteroid Dinkinesh')),
    pass('earth', '2024-12-13T04:15'),
    event('sun', '2025-04-20T17:51', tr('Passes the asteroid Donaldjohanson')),
    event('sun', '2027-08-12', tr('Passes the trojan Eurybates')),
    event('sun', '2027-09-15', tr('Passes the trojan Polymele')),
    event('sun', '2028-04-18', tr('Passes the trojan Leucus')),
    event('sun', '2028-11-11', tr('Passes the trojan Orus')),
    pass('earth', '2030-12-26T07:43'),
    event('sun', '2033-03-02', tr('Passes the trojan Patroclus')),
  ],
  galileo: [
    pass('venus', '1990-02-10T05:58'),
    pass('earth', '1990-12-08T20:34'),
    pass('earth', '1992-12-08T15:09'),
    { near: 'ida', at: '1993-08-28T16:52', text: tr('Passes the asteroid Ida') },
    pass('jupiter', '1995-12-07T21:53', tr('Arrives at Jupiter')),
    pass('ganymede', '1996-09-06T18:59', tr('Closest to Ganymede')),
    pass('europa', '1997-12-16T12:03', tr('Closest to Europa')),
    pass('callisto', '2001-05-25T11:23', tr('Closest to Callisto')),
    pass('io', '2002-01-17T14:08', tr('Closest to Io')),
    event('jupiter', '2003-09-21T17:55', tr('An hour before it falls into Jupiter')),
  ],
  junocraft: [
    pass('earth', '2013-10-09T19:21'),
    pass('jupiter', '2016-07-05T02:47', tr('Arrives at Jupiter')),
    pass('ganymede', '2021-06-07T16:56'),
    pass('europa', '2022-09-29T09:36'),
    pass('io', '2023-12-30T08:36'),
    pass('io', '2024-02-03T17:48'),
  ],
  clipper: [
    pass('mars', '2025-03-01T17:56'),
    pass('earth', '2026-12-03T20:14'),
    pass('ganymede', '2030-04-10T17:11'),
    pass('jupiter', '2030-04-11T08:23', tr('Arrives at Jupiter')),
    pass('europa', '2031-03-07T02:39', tr('First close pass of Europa')),
  ],
  juice: [
    pass('moon', '2024-08-19T21:14'),
    pass('earth', '2024-08-20T21:56'),
    pass('venus', '2025-08-31T05:28'),
    pass('earth', '2026-09-28T11:45'),
    pass('earth', '2029-01-17T18:32'),
  ],
  ulysses: [
    pass('jupiter', '1992-02-08T12:01'),
    event('sun', '1994-09-13T02:23', tr('Reaches 80° south over the Sun')),
    event('sun', '1995-07-31T07:11', tr('Reaches 80° north over the Sun')),
  ],
  cassini: [
    pass('venus', '1998-04-26T13:44'),
    pass('venus', '1999-06-24T20:29'),
    pass('earth', '1999-08-18T03:28'),
    pass('jupiter', '2000-12-30T10:04'),
    pass('saturn', '2004-07-01T02:38', tr('Arrives at Saturn')),
    event('titan', '2005-01-14T11:30', tr('Huygens lands on Titan'), 'huygens'),
    pass('titan', '2010-06-21T01:27', tr('Closest to Titan')),
    pass('rhea', '2011-01-11T04:53', tr('Closest to Rhea')),
    pass('dione', '2015-08-17T18:33', tr('Last pass of Dione')),
    pass('enceladus', '2015-10-28T15:22', tr('Through the plume of Enceladus')),
    event('saturn', '2017-09-15T10:28', tr('Falls into Saturn')),
  ],
  iss: [
    event('iss', '1998-12-06', tr('Unity, its first module by NASA'), 'issParts'),
    event('iss', '2000-07-26', tr('Zvezda, where its first crews live'), 'issParts'),
    event('iss', '2000-12-04T19:00', tr('Its first two large panels open'), 'issOpen'),
    event('iss', '2001-02-10', tr('Destiny, the lab by NASA'), 'issParts'),
    event('iss', '2001-07-15', tr('Quest, its door to space'), 'issParts'),
    event('iss', '2006-09-12', tr('Two more large panels, on its long truss'), 'issParts'),
    event('iss', '2007-06-11', tr('Two more large panels, at the other end'), 'issParts'),
    event('iss', '2008-02-11', tr('Columbus, the lab by ESA'), 'issParts'),
    event('iss', '2008-06-03', tr('Kibo, the lab by Japan'), 'issParts'),
    event('iss', '2009-03-19', tr('The last two of eight large panels'), 'issParts'),
    event('iss', '2010-02-15', tr('Cupola, its window to Earth'), 'issParts'),
    event('iss', '2016-05-28', tr('BEAM, a module that unfolds'), 'issParts'),
    event('iss', '2021-07-29', tr('Nauka, the lab by Russia'), 'issParts'),
    event('iss', '2026-11-05', tr('The last of eight new panels'), 'issParts'),
  ],
  mir: [
    event('mir', '1987-04-12', tr('Kvant, with telescopes for X-rays'), 'mirParts'),
    event('mir', '1989-12-08', tr('Kvant-2, with a door to space'), 'mirParts'),
    event('mir', '1990-06-11', tr('Kristall, a lab for materials'), 'mirParts'),
    event('mir', '1995-06-02', tr('Spektr, a lab to watch Earth'), 'mirDays'),
    event('mir', '1995-11-15', tr('A port for the Space Shuttle'), 'mirDays'),
    event('mir', '1996-04-27', tr('Priroda, its last module'), 'mirDays'),
    event('earth', '2001-03-23T04:49', tr('An hour before it burns up'), 'mirEnd'),
  ],
  tiangong: [
    event('tiangong', '2022-07-24T19:13', tr('The lab Wentian docks in front'), 'wentianDocks'),
    event('tiangong', '2022-09-30T04:44', tr('Wentian moves to the side'), 'wentianMoves'),
    event('tiangong', '2022-10-31T20:27', tr('The lab Mengtian docks in front'), 'mengtianDocks'),
    event('tiangong', '2022-11-03T01:32', tr('Mengtian moves to the other side'), 'mengtianMoves'),
  ],
  // When the Space Shuttle, which is not shown, caught it.
  hubble: [
    event('earth', '1993-12-04', tr('Astronauts correct its sight')),
    event('earth', '1997-02-13', tr('Second visit by astronauts')),
    event('earth', '1999-12-22', tr('Third visit by astronauts')),
    event('earth', '2002-03-03', tr('Fourth visit by astronauts, with new panels')),
    event('earth', '2009-05-13', tr('Last visit by astronauts')),
  ],
  goes: [event('earth', '2025-04-07', tr('Becomes GOES East, above the Americas'))],
  chandra: [],
}
/** Where the path begins later than the flight. */
const BEGINS: Partial<Record<BodyId, string>> = { hubble: tr('Leaves the Space Shuttle'), chandra: tr('Arrives in its orbit') }
/** For what gets a new part: a minute in one second. */
const BUILDING = 60

const AGAIN = ['', tr(' again'), tr(' a third time'), tr(' a fourth time'), tr(' a fifth time'), tr(' a sixth time'), tr(' a seventh time'), tr(' an eighth time')]
const HOUR = 1 / 24
/** At launch, Earth and the first hour or two of the way fit into this. */
const LAUNCH_KM = 1e5

/** From the center of a body to its surface, toward a point relative to it. Large planets are visibly flatter at the poles. */
function surfaceKm(id: BodyId, toward: Vec3, t: number) {
  const radii = physical(id)!.radii!
  const axes = bodyAxes(id, t)
  const way = scale(toward, 1 / length(toward))
  return 1 / Math.hypot(...axes.map((axis, i) => dot(way, axis) / (radii[i] ?? radii[0])))
}

/** When two bodies are closest within an hour around a moment, to the second. */
function closestTo(id: BodyId, near: BodyId, around: number, system: SolarSystem) {
  const at = (t: number) => system.distance(id, near, t)
  let [from, to] = [around - HOUR, around + HOUR]
  while (to - from > 1 / 86400) {
    const third = (to - from) / 3
    if (at(from + third) < at(to - third)) to -= third
    else from += third
  }
  return (from + to) / 2
}

/**
 * A distance that holds in any case, in two digits. Close to a planet, our paths miss by up to 15 km, so it never says
 * less than 500 km. And where the clouds of a large planet begin, sources differ by up to 0.4% of its radius.
 */
function roundUp(km: number, radius: number) {
  const most = km + 15 + radius * 0.004
  const unit = 10 ** (Math.floor(Math.log10(most)) - 1)
  return Math.max(500, Math.ceil(most / unit) * unit)
}

/** What happens on the way of a probe, in order. Empty for everything else. */
export function momentsOf(id: BodyId, system: SolarSystem): Moment[] {
  const entries = TABLE[id]
  if (!entries) return []
  const seen: Partial<Record<string, number>> = {}
  const list = entries.map(({ near, at, text, closest, source }): Moment => {
    const dayOnly = !at.includes('T')
    const t = fromUnix(Date.parse(dayOnly ? `${at}T12:00Z` : `${at}Z`) / 1000)
    if (!closest) return { text: text!, near, t, source, ...(dayOnly && { dayOnly }) }
    const body = near as BodyId
    const best = closestTo(id, body, t, system)
    const way = sub(system.position(id, best), system.position(body, best))
    const surface = surfaceKm(body, way, best)
    const times = (seen[near] = (seen[near] ?? 0) + 1)
    return { text: text ?? tr`Passes ${called(body)}${AGAIN[times - 1]}`, near, t: best, within: roundUp(length(way) - surface, surface), source }
  })
  return [{ text: BEGINS[id] ?? tr('Leaves Earth'), near: 'earth', t: system.span(id).start }, ...list]
}

/** How to watch a moment: around what, how many km the view shows, and how many seconds should pass in one. */
export function stagingOf(id: BodyId, { near, t }: Moment, system: SolarSystem, least: (id: BodyId, t: number) => number) {
  if (near === id) return { center: id, km: least(id, t), pace: BUILDING }
  const border = borderOf(near)
  const center = border ? 'sun' : (near as BodyId)
  const { start, end } = system.span(id)
  const way = (at: number) => sub(system.position(id, at), system.position(center, at))
  if (t === start) return { center, km: Math.max(LAUNCH_KM, length(way(t)) * 3), pace: 600 }
  const before = Math.min(t, end) - 60 / 86400
  const speed = length(sub(way(before + 60 / 86400), way(before))) / 60
  const km = border ? border.unit * border.view : Math.max(length(way(t)) * 3, least(center, t))
  return { center, km, pace: Math.min(86400, km / 9 / speed) }
}
