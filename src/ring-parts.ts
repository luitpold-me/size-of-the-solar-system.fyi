/**
 * The rings of the four large planets one by one, each with a card. Where they are and how dense is in faint-rings.ts and
 * in the measured opacity of Saturn's main rings. Here is what else is known about them.
 */
import { called, info, type BodyId } from './bodies.ts'
import type { Vec3 } from './ephemeris.ts'
import type { Fact, Note, SourceId } from './facts.ts'
import { FAINT_RINGS, ringPlane, turnedBy, type FaintRing } from './faint-rings.ts'
import { add, physical, scale } from './system.ts'
import { formatRange, formatSize, formatSpeed, sig } from './units.ts'
import { tr } from './words.ts'

export type RingId = `ring-${string}`
export type Ringed = 'jupiter' | 'saturn' | 'uranus' | 'neptune'

interface Entry {
  /** In English. Its address is made from this one, so it stays. */
  name: string
  planet: Ringed
  /** What it is called in faint-rings.ts, or else its edges, and the share of light that passes straight through them. */
  faint?: string
  edges?: readonly [inner: number, outer: number, passes: number]
  /** Where somebody who points at it means it, if it is so wide and faint that everything else would be in front of it, km. */
  core?: readonly [from: number, to: number]
  /** Where it is by its source, if it is drawn a little beyond that, or said only as a mean, km. */
  says?: readonly [from: number, to: number]
  /** The same share of light where it differs around the ring. */
  passes?: readonly [least: number, most: number]
  /** Whose name comes before those of small moons. */
  famous?: true
  gap?: true
  /** What else it is called. */
  also?: string
  found: string
  thick?: readonly [label: string, source: SourceId]
  /** Moons that have to do with it, and what. */
  moons?: readonly (readonly [id: BodyId, what: string])[]
  text: readonly Note[]
}

const note = (text: string, ...source: SourceId[]): Note => ({ text, source })
/** The articles that say when each was found, and the page of a card where there is no better one. */
const ARTICLES: Record<Ringed, SourceId> = { jupiter: 'jupiterRingStory', saturn: 'ringThickness', uranus: 'uranusRingStory', neptune: 'neptuneArcPlaces' }
const TABLES: Record<Ringed, SourceId> = { jupiter: 'jupiterRings', saturn: 'saturnRingTable', uranus: 'uranusRings', neptune: 'neptuneRings' }

const [CLEARS, INSIDE, OUTSIDE, WITHIN, FEEDS] = [tr('Keeps it open'), tr('Along its inner side'), tr('Along its outer side'), tr('Within it'), tr('Feeds it')]
const about = (from: number, to = from) => (from === to ? tr`About ${formatSize(from, 2)}` : formatRange(from, to, 2))
const STAR_1977 = tr('1977, James Elliot, Edward Dunham, and Jessica Mink')
const VOYAGER_1986 = tr('1986, Voyager 2')
const VOYAGER_1989 = tr('1989, Voyager 2')
const VOYAGER_1979 = tr('1979, Voyager 1')
const GOSSAMER = tr('1985, in a picture by Voyager 2')
const CASSINI_1675 = tr('1675, Giovanni Domenico Cassini')
const DARK = note(tr('Its particles are as dark as coal. What keeps a ring this narrow together is not well understood.'), 'darkRings', 'uranusRingStory')
const OVAL = note(tr('Its orbit is slightly oval, so its distance and its width change along the way.'), 'uranusRings')
const FAINTEST = note(tr('Even brightened, it is one of the faintest here. It shows best against dark sky.'))
const TILTED = note(tr('Its orbit is tilted by a few hundredths of a degree. That is not shown here.'), 'uranusRings')
const DUSTY = note(tr('It is mostly dust, which is much brighter with the Sun behind it.'), 'dustPhase')

/** Nine tenths of the light of the F ring come from a band of this width, km, and that is how much light passes through it on average (French et al. 2012). */
const F_WIDE = 580
const F_PASSES = Math.exp((-0.9 * 9.99) / F_WIDE)
/** Where the D ring begins, the only one without a measured opacity, km. */
const DUSTY_FROM = 66_900

const TABLE: Record<string, Entry> = {
  'saturn-d': {
    name: 'D ring', planet: 'saturn', edges: [DUSTY_FROM, 74_490, 0.9995], found: tr('1980, its ringlets, by Voyager 1'),
    text: [note(tr`A veil of dust between the bright rings and the clouds of Saturn, with narrow ringlets in it. In the 25 years after Voyager 1 found them, one of these became wider and moved ${formatSize(200, 1)} closer to Saturn.`, 'ringThickness', 'dRing'), DUSTY],
  },
  'saturn-c': {
    name: 'C ring', planet: 'saturn', edges: [74_490, 91_975, 0.905], also: 'Crepe ring', found: tr('1850, William and George Bond'), thick: [about(0.005), 'ringThickness'],
    text: [note(tr('So thin that Saturn shows through it. Its ice looks darker than that of its bright neighbors, so it is also called the crepe ring.'), 'ringThickness')],
  },
  'saturn-b': {
    name: 'B ring', planet: 'saturn', edges: [91_975, 117_500, 0.117], famous: true, found: CASSINI_1675, thick: [about(0.005, 0.015), 'ringThickness'],
    text: [note(tr`The brightest and heaviest of all, and the widest of the bright rings. In its densest parts, less than 1% of the light gets through. Along its outer edge, ice piles up as high as ${formatSize(2.5, 2)}, which is not shown here.`, 'ringThickness')],
  },
  'saturn-cassini': {
    name: 'Cassini Division', planet: 'saturn', edges: [117_500, 122_050, 0.882], gap: true, found: CASSINI_1675, moons: [['mimas', tr('Keeps its inner edge sharp')]],
    text: [note(tr('From Earth it looks like a gap. Up close, most of it is a thin ring of its own, with narrow gaps and ringlets.'), 'ringThickness'), note(tr('At its inner edge, a piece of ice circles Saturn twice while the moon Mimas does so once. So Mimas pulls at the same places again and again, and that ends the B ring.'), 'ringThickness')],
  },
  'saturn-a': {
    name: 'A ring', planet: 'saturn', edges: [122_050, 136_770, 0.502], found: CASSINI_1675, thick: [about(0.01, 0.03), 'ringThickness'], moons: [['pan', tr('In the Encke Gap')], ['daphnis', tr('In the Keeler Gap')], ['atlas', OUTSIDE]],
    text: [note(tr('The outermost of the bright rings. The pull of moons farther out makes waves in it, like the arms of a galaxy but wound much more tightly. Up close, they show as fine lines.'), 'ringThickness', 'ringOpacity')],
  },
  'saturn-encke': {
    name: 'Encke Gap', planet: 'saturn', edges: [133_423, 133_745, 0.996], gap: true, found: tr('1888, James Keeler'), moons: [['pan', CLEARS]],
    text: [note(tr('The moon Pan circles in the middle and keeps it open. Johann Encke, after whom it is named, never saw it himself.'), 'ringThickness')],
  },
  'saturn-keeler': {
    name: 'Keeler Gap', planet: 'saturn', edges: [136_487, 136_522, 0.996], gap: true, found: tr('1980 or 1981, the Voyagers'), moons: [['daphnis', CLEARS]],
    text: [note(tr`The small moon Daphnis circles in it. Its pull makes waves along both edges, up to ${formatSize(1.5, 2)} high, which are not shown here.`, 'ringThickness')],
  },
  'saturn-f': {
    name: 'F ring', planet: 'saturn', faint: 'F', says: [140_223.7 - F_WIDE / 2, 140_223.7 + F_WIDE / 2], passes: [F_PASSES, F_PASSES], found: tr('1979, Pioneer 11'), moons: [['prometheus', INSIDE], ['pandora', OUTSIDE]],
    text: [
      note(tr('Perhaps the liveliest of all rings: it changes within hours. Whenever the moon Prometheus comes closest, it pulls out some of the dust and leaves a dark channel.'), 'ringThickness'),
      note(tr('Its strands and kinks are not shown, only an even band on its oval orbit, as wide and as bright as Cassini saw it on average.'), 'fRingOrbit', 'fRingLight'),
    ],
  },
  'saturn-g': {
    name: 'G ring', planet: 'saturn', faint: 'G', says: [166_000, 173_200], core: [166_000, 173_200], found: tr('1980, Voyager 1'), moons: [['aegaeon', tr('In its brightest part')]],
    text: [note(tr('A faint band of dust far outside of the bright rings. The dust comes from a brighter arc at its inner edge, where the tiny moon Aegaeon circles, and drifts outward from there. The arc is not shown.'), 'ringThickness', 'gRing'), DUSTY],
  },
  'saturn-e': {
    name: 'E ring', planet: 'saturn', faint: 'E', core: [225_000, 255_000], found: tr('Probably 1966, Walter Feibelman. Confirmed in 1980'), moons: [['enceladus', FEEDS]],
    text: [
      note(tr`The moon Enceladus makes it: fountains near its south pole throw out ice as fine as smoke. From one side to the other, Saturn included, it measures about ${formatSize(960_000, 2)}, more than twice the distance from Earth to the Moon.`, 'eRing', 'saturnRingTable'),
      note(tr('It is a thick cloud, flattest at Enceladus. With the Sun behind it, it is much brighter.'), 'eRing'),
    ],
  },
  'jupiter-halo': {
    name: 'Halo ring', planet: 'jupiter', faint: 'Halo', found: VOYAGER_1979,
    text: [note(tr('Here the dust of the main ring spreads out to a thick cloud while it slowly drifts toward Jupiter. The planet’s magnetic field lifts the grains out of their plane.'), 'jupiterRingStory', 'jupiterRings')],
  },
  'jupiter-main': {
    name: 'Main ring', planet: 'jupiter', faint: 'Main', famous: true, found: VOYAGER_1979, moons: [['metis', WITHIN], ['adrastea', tr('At its outer edge')]],
    text: [note(tr('The brightest of Jupiter’s rings, and still so thin that of 200,000 rays of light from above, about one hits a grain. Tiny impacts knock the dust off the small moons Metis and Adrastea.'), 'jupiterRings', 'jupiterRingStory'), DUSTY],
  },
  'jupiter-amalthea': {
    name: 'Amalthea ring', planet: 'jupiter', faint: 'Amalthea', also: 'Gossamer ring', core: [140_000, 181_350], found: GOSSAMER, moons: [['amalthea', FEEDS]],
    text: [note(tr('The inner one of two gossamer rings. Its dust comes from the moon Amalthea, whose orbit is slightly tilted. So the ring is as thick as the moon goes up and down, and brightest at its top and bottom.'), 'jupiterRings')],
  },
  'jupiter-thebe': {
    name: 'Thebe ring', planet: 'jupiter', faint: 'Thebe', also: 'Gossamer ring', core: [185_000, 221_900], found: GOSSAMER, moons: [['thebe', FEEDS]],
    text: [note(tr('The faintest and widest ring of Jupiter. Its dust comes from the moon Thebe, and the ring is as thick as that moon goes up and down on its tilted orbit. An even fainter part farther out is not shown.'), 'jupiterRings', 'jupiterRingTable')],
  },
  'uranus-zeta': {
    name: 'Zeta ring', planet: 'uranus', faint: 'Zeta', found: VOYAGER_1986,
    text: [note(tr`A broad sheet of dust, the closest to Uranus. It has changed: between 1986, when Voyager 2 saw it, and 2007, a lot of dust came in between ${formatRange(38_000, 40_000, 2)} from the center of the planet. It is shown as the Keck telescope saw it.`, 'zetaRing')],
  },
  'uranus-6': { name: 'Ring 6', planet: 'uranus', faint: '6', found: STAR_1977, text: [note(tr('Along with rings 5 and 4, one of the narrowest and dimmest of Uranus.'), 'uranusRingStory'), TILTED, OVAL, DARK] },
  'uranus-5': { name: 'Ring 5', planet: 'uranus', faint: '5', found: STAR_1977, text: [note(tr('Its number is that of a dip in the light of a star that passed behind the rings in 1977.'), 'uranusRingStory'), TILTED, OVAL, DARK] },
  'uranus-4': { name: 'Ring 4', planet: 'uranus', faint: '4', found: STAR_1977, text: [note(tr('Its number is that of a dip in the light of a star that passed behind the rings in 1977.'), 'uranusRingStory'), TILTED, OVAL, DARK] },
  'uranus-alpha': { name: 'Alpha ring', planet: 'uranus', faint: 'Alpha', found: STAR_1977, text: [note(tr('Along with the Beta ring, the brightest after the Epsilon ring. Both are wider in some places than in others.'), 'uranusRingStory'), OVAL, DARK] },
  'uranus-beta': { name: 'Beta ring', planet: 'uranus', faint: 'Beta', found: STAR_1977, text: [note(tr('Along with the Alpha ring, the brightest after the Epsilon ring. Both are wider in some places than in others.'), 'uranusRingStory'), OVAL, DARK] },
  'uranus-eta': { name: 'Eta ring', planet: 'uranus', faint: 'Eta', found: STAR_1977, text: [note(tr`Along its outer side lies a thin band of dust, about ${formatSize(40, 1)} wide. That is not shown here.`, 'uranusRingStory'), DARK] },
  'uranus-gamma': { name: 'Gamma ring', planet: 'uranus', faint: 'Gamma', found: STAR_1977, text: [note(tr('When Earth crossed the plane of the rings in 2007, it vanished from sight. So it must be very flat and free of dust.'), 'uranusRingStory'), DARK] },
  'uranus-delta': { name: 'Delta ring', planet: 'uranus', faint: 'Delta', found: STAR_1977, text: [note(tr`Along its inner side lies a thin band of dust, ${formatRange(10, 12, 2)} wide. That is not shown here.`, 'uranusRingStory'), DARK] },
  'uranus-lambda': {
    name: 'Lambda ring', planet: 'uranus', faint: 'Lambda', found: VOYAGER_1986, moons: [['cordelia', INSIDE]],
    text: [note(tr('Hard to see with the Sun behind the camera. But when Voyager 2 looked back toward the Sun, it was the brightest ring of all, because it is full of fine dust.'), 'uranusRingStory')],
  },
  'uranus-epsilon': {
    name: 'Epsilon ring', planet: 'uranus', faint: 'Epsilon', famous: true, passes: [Math.exp(-2.3), Math.exp(-0.5)], found: STAR_1977, moons: [['cordelia', INSIDE], ['ophelia', OUTSIDE]],
    text: [note(tr('The brightest ring of Uranus: two thirds of the light from all of them comes from this one. Its orbit is oval, and where it is farthest from Uranus, it is also five times as wide as where it is closest.'), 'uranusRingStory', 'uranusRings'), note(tr('The moons Cordelia and Ophelia, one on each side, keep it together.'), 'uranusRingStory')],
  },
  'uranus-nu': {
    name: 'Nu ring', planet: 'uranus', faint: 'Nu', found: tr('2005, Mark Showalter and Jack Lissauer, with Hubble'), moons: [['portia', INSIDE], ['rosalind', OUTSIDE]],
    text: [note(tr('A faint, reddish band of dust between the moons Portia and Rosalind. Nobody has found a moon in it that could feed it.'), 'uranusOuterRings', 'uranusDust', 'uranusRingStory'), DUSTY, FAINTEST],
  },
  'uranus-mu': {
    name: 'Mu ring', planet: 'uranus', faint: 'Mu', found: tr('2005, Mark Showalter and Jack Lissauer, with Hubble'), moons: [['mab', FEEDS]],
    text: [note(tr('The outermost ring of Uranus is bluish, so its grains must be tiny. Most likely they are ice from the small moon Mab, which circles where the ring is densest.'), 'uranusDust', 'uranusRingStory'), DUSTY, FAINTEST],
  },
  'neptune-galle': {
    name: 'Galle ring', planet: 'neptune', faint: 'Galle', found: VOYAGER_1989,
    text: [note(tr('The innermost ring of Neptune is broad and faint. It is named after Johann Galle, who found the planet with a telescope in 1846.'), 'neptuneArcPlaces')],
  },
  'neptune-leverrier': {
    name: 'Le Verrier ring', planet: 'neptune', faint: 'Le Verrier', found: VOYAGER_1989, moons: [['despina', INSIDE]],
    text: [note(tr('It is named after Urbain Le Verrier, who calculated where Neptune had to be before anyone saw it. The moon Despina may help to keep it narrow.'), 'neptuneArcPlaces')],
  },
  'neptune-lassell': {
    name: 'Lassell ring', planet: 'neptune', faint: 'Lassell', found: VOYAGER_1989,
    text: [note(tr('The broadest ring of Neptune is a faint sheet between the Le Verrier and Arago rings. It is named after William Lassell, who discovered the moon Triton.'), 'neptuneArcPlaces')],
  },
  'neptune-arago': {
    name: 'Arago ring', planet: 'neptune', faint: 'Arago', found: VOYAGER_1989,
    text: [note(tr('The brighter outer edge of the Lassell ring, named after the astronomer François Arago. How dense it is has not been published, so it is drawn like the ring it borders.'), 'neptuneArcPlaces', 'neptuneRings')],
  },
  'neptune-adams': {
    name: 'Adams ring', planet: 'neptune', faint: 'Adams', famous: true, also: 'Arcs Fraternité Egalité Liberté Courage Sincérité', found: tr('1984, its arcs, as a star passed behind them'), moons: [['galatea', INSIDE]],
    text: [
      note(tr('The outermost ring of Neptune has denser arcs, in which its dust has gathered. Why they last is still debated, but the moon Galatea just inside of it probably plays a part.'), 'neptuneArcPlaces'),
      note(tr('The arcs come and go. Fraternité and Egalité are shown from 1989 to 2022, while they were watched. Courage and Liberté had faded away by 2009. Sincérité, first seen in 2021, is not shown, because nobody has published how long it is.'), 'neptuneArcs', 'neptuneArcPlaces', 'newArc'),
      note(tr('It is named after John Couch Adams, who also calculated where Neptune had to be.'), 'neptuneArcPlaces'),
    ],
  },
}

export interface RingPart extends Omit<Entry, 'name' | 'faint' | 'also'> {
  id: RingId
  /** In English. */
  key: string
  name: string
  kind: string
  rank: number
  also: string
  wikipedia: string
  /** From where to where, km from the center of the planet. Of an oval ring, the means. */
  from: number
  to: number
  faint?: FaintRing
}

const KINDS: Record<Ringed, string> = { jupiter: 'Ring of Jupiter', saturn: 'Ring of Saturn', uranus: 'Ring of Uranus', neptune: 'Ring of Neptune' }
const mean = (edge: FaintRing['inner']) => (typeof edge === 'number' ? edge : edge[0])
const closer = (edge: FaintRing['inner']) => (typeof edge === 'number' ? 0 : edge[1])

export const RING_PARTS: RingPart[] = Object.entries(TABLE).map(([id, { name, faint: entry, also = '', ...more }]) => {
  const faint = entry ? FAINT_RINGS[more.planet]!.rings.find((r) => r.name === entry)! : undefined
  return {
    ...more, id: `ring-${id}`, key: name, name: tr(name), faint, also: `${also} ${more.planet} rings`.trim(),
    kind: more.gap ? 'Gap in the rings of Saturn' : KINDS[more.planet], rank: more.famous ? 2.2 : more.gap ? 0.8 : more.edges && more.edges[0] !== DUSTY_FROM ? 0.95 : 0.9, from: more.says?.[0] ?? (faint ? mean(faint.inner) : more.edges![0]), to: more.says?.[1] ?? (faint ? mean(faint.outer) : more.edges![1]),
    wikipedia: `https://en.wikipedia.org/wiki/Rings_of_${more.planet[0].toUpperCase()}${more.planet.slice(1)}`,
  }
})
const BY_ID = new Map(RING_PARTS.map((r) => [r.id as string, r]))
export const ringPartOf = (id: string) => BY_ID.get(id)
export const ringsOf = (planet: BodyId) => RING_PARTS.filter((r) => r.planet === planet)
/** How many rings a planet has. A gap is none. */
export const countRings = (planet: BodyId) => ringsOf(planet).filter((r) => !r.gap).length

/** How far its middle is from that of its planet, because its orbit is oval, km from there. An oval this round is a circle beside it. */
export function asideOf({ faint, planet }: RingPart, north: Vec3, t: number): Vec3 {
  const angle = faint && closer(faint.outer) ? turnedBy(faint, t) : null
  if (angle === null) return [0, 0, 0]
  const [zero, quarter] = ringPlane(north, FAINT_RINGS[planet]!.backward)
  const off = -(closer(faint!.inner) + closer(faint!.outer)) / 2
  return add(scale(zero, off * Math.cos(angle)), scale(quarter, off * Math.sin(angle)))
}

const percent = (share: number) => {
  const most = [99.99, 99.9].find((x) => share * 100 > x)
  return most ? tr`More than ${tr`${sig(most, 4)}%`}` : tr`${sig(share * 100, share > 0.99 ? 3 : 2)}%`
}
/** "5 to 7 km", or only one of them where both are the same. */
const range = (from: string, to: string) => (from === to ? to : tr`${sharedUnit(from, to)} to ${to}`)
const spread = (from: string, to: string) => (from === to ? to : tr`${from} to ${to}`)
const sharedUnit = (first: string, second: string) => {
  const unit = second.replace(/^\S+/, '')
  return first.endsWith(unit) ? first.slice(0, -unit.length) : first
}
/** An oval ring is narrowest where it is closest to its planet. */
export function ringWidth({ faint, from, to, says }: RingPart, about = (width: string) => tr`About ${width}`) {
  const less = faint && !says ? closer(faint.outer) - closer(faint.inner) : 0
  const size = (km: number) => formatSize(km, 3)
  return says && faint?.name === 'F' ? about(formatSize(to - from, 2)) : range(size(to - from - less), size(to - from + less))
}

export function ringFacts(part: RingPart): Fact[] {
  const { planet, faint, edges, from, to, thick, found, gap, passes } = part
  const is = (...names: string[]) => faint !== undefined && names.includes(faint.name)
  const outer = planet === 'uranus' && is('Nu', 'Mu')
  const places: SourceId = outer ? 'uranusOuterRings' : is('F') ? 'fRingOrbit' : is('Zeta', 'Lambda') ? 'uranusRingTable' : TABLES[planet]
  const gm = physical(planet)!.gm!
  const hours = (km: number) => tr`${sig((2 * Math.PI * Math.sqrt(km ** 3 / gm)) / 3600, 2)} hours`
  const speed = (km: number) => formatSpeed(Math.sqrt(gm / km), 2)
  const whole = (km: number) => formatSize(km, String(Math.round(km)).length)
  const light: SourceId = edges ? (edges[0] === DUSTY_FROM ? 'saturnRingTable' : 'ringOpacity') : outer ? 'uranusDust' : is('F') ? 'fRingLight' : planet === 'uranus' ? 'uranusRingTable' : TABLES[planet]
  // From its closest to its farthest point. The F ring fades to both sides, so there it is that of its middle.
  const [first, last] = is('F') ? [faint!.peak!, faint!.peak!] : [from, to]
  const [near, far] = faint ? [first - closer(faint.inner), last + closer(faint.outer)] : [first, last]
  return [
    { label: tr`From the center of ${called(planet)}`, value: range(whole(near), whole(far)), source: [places], main: true },
    { label: tr('Width'), value: ringWidth(part), source: [is('F') ? 'fRingLight' : places], main: true },
    ...(thick ? [{ label: tr('Thickness'), value: thick[0], source: [thick[1]] }] : faint?.thick ? [{ label: tr('Thickness'), value: tr`About ${formatSize(faint.thick, 2)}`, source: [TABLES[planet]] }] : []),
    { label: tr('Light that passes straight through'), value: passes ? spread(percent(passes[0]), percent(passes[1])) : percent(edges ? edges[2] : Math.exp(-faint!.depth)), source: [light] },
    ...(gap ? [] : [
      { label: tr('One orbit takes'), value: range(hours(first), hours(last)), source: [places, 'gm'] as SourceId[] },
      { label: tr`Speed around ${called(planet)}`, value: range(speed(last), speed(first)), source: [places, 'gm'] as SourceId[] },
    ]),
    { label: tr('Discovered'), value: found, source: [outer ? 'uranusOuterRings' : ARTICLES[planet]] },
  ]
}

/** What its moons do there. */
export const ringMoons = ({ moons = [], text }: RingPart): Fact[] =>
  moons.map(([to, what]) => ({ label: info(to).name, value: what, source: text[0].source.slice(0, 1), to }))

export const ringNotes = ({ text, faint, edges }: RingPart): Note[] =>
  faint || edges![0] === DUSTY_FROM ? [...text, note(tr('It is brightened here, unless the settings turn that off. Otherwise hardly anybody could see it.'))] : [...text]
