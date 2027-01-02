/** What is known about the Lagrange points, one by one and as the five of a pair. Where they are is in lagrange.ts. */
import { SPOTS, spotOf, type BodyId, type Spot, type SpotId } from './bodies.ts'
import type { Fact, Note, SourceId } from './facts.ts'
import type { PairId } from './lagrange.ts'
import { formatKm } from './units.ts'
import { tr } from './words.ts'

export type FiveId = `points-${PairId}`
/** All five of a pair, with a card of their own. */
export interface Five {
  id: FiveId
  of: PairId
  name: string
  /** The name in English. */
  key: string
  kind: string
  also: string
  rank: number
  /** The larger body, which the view goes along with, and the smaller one. */
  bodies: [BodyId, BodyId]
  /** What the shorter side of the view shows, km. */
  viewKm: number
  /** What the five have in common. */
  text: string
  wikipedia: string
}
const five = (of: PairId, bodies: [BodyId, BodyId], pair: string, rank: number, viewKm: number, text: string): Five => ({
  id: `points-${of}`, of, name: tr('Lagrange points'), key: `Lagrange points of ${pair.replace('The', 'the')}`, kind: pair, also: 'Lagrangian libration Trojan points Empty spots Nothing', rank, bodies, viewKm, text,
  wikipedia: 'https://en.wikipedia.org/wiki/Lagrange_point',
})
export const FIVES: Five[] = [
  five('moon', ['earth', 'moon'], 'Earth and the Moon', 2.44, 1.15e6, tr('Five empty spots where something small goes around Earth just as fast as the Moon does.')),
  five('sun', ['sun', 'earth'], 'The Sun and Earth', 2.45, 4.2e8, tr('Five empty spots where something small goes around the Sun in just one year, like Earth.')),
]
export const fiveOf = (id: string) => FIVES.find((f) => f.id === id)
export const pairOfSpot = ({ of }: Spot) => fiveOf(`points-${of}`)!
export const spotsOf = (of: PairId) => SPOTS.filter((s) => s.of === of)

interface Entry {
  /** Where it is, in the list of all five. */
  row: string
  /** Why something small can go around in step there. */
  why: string
  /** Whether something stays there. */
  holds: Note
  who: Note
}
const note = (text: string, ...source: SourceId[]): Note => ({ text, source })
const NOBODY = note(tr('Nothing that we know of.'), 'lagrangeList')
const WEEKS = note(tr('Nothing stays here by itself. In our calculation, a stone drifts off within weeks.'), 'horizons', 'gm')
const COURSE = note(tr('Nothing stays here by itself. Spacecraft have to correct their course again and again.'), 'lagrange')
const LOOPS = note(tr('Roughly. The Sun pulls things around in wide loops, but in our calculation, they often stay in the area for years.'), 'lagrangeStory', 'horizons', 'gm')
const DUST = note(tr('No spacecraft. Dust may gather here, but so thinly that it is disputed. A Japanese probe flew through in 1991 and 1992 and found no more than elsewhere. Astronomers in Hungary reported traces of it at L5 in 2018.'), 'dustClouds', 'dustSeen')

const TABLE: Record<SpotId, Entry> = {
  'moon-l1': {
    row: tr('Between both'), holds: WEEKS,
    who: note(tr('Nobody right now. NASA’s two ARTEMIS probes were the first at this spot and at L2. Today they circle the Moon itself. They are not shown here.'), 'lagrangeList'),
    why: tr('Earth pulls one way, the Moon the other. What is left is just enough to go around Earth in step with the Moon.'),
  },
  'moon-l2': {
    row: tr('Behind the Moon'), holds: WEEKS,
    why: tr('So far out, something would fall behind the Moon. But here the Moon pulls as well, and both together keep it in step.'),
    who: note(tr('China’s satellite Queqiao was sent here in 2018, to pass on signals from the far side of the Moon. It makes wide loops around the spot, because from the spot itself the Moon hides Earth. JPL has no path of it, so it is not shown.'), 'queqiao'),
  },
  'moon-l3': {
    row: tr('On the other side of Earth'), holds: note(tr('Not forever, but in our calculation, it takes months until that shows.'), 'horizons', 'gm'), who: NOBODY,
    why: tr('Almost as far from Earth as the Moon, but on the other side. The Moon pulls from behind Earth, and adds a little.'),
  },
  'moon-l4': {
    row: tr('A sixth of a turn ahead'), holds: LOOPS, who: DUST,
    why: tr('As far from Earth as from the Moon. With both, it makes a triangle with three equal sides.'),
  },
  'moon-l5': {
    row: tr('A sixth of a turn behind'), holds: LOOPS, who: DUST,
    why: tr('The same as L4, only that it follows the Moon instead of leading it.'),
  },
  'sun-l1': {
    row: tr('Between both, close to Earth'), holds: COURSE,
    why: tr('This close to the Sun, one turn would take less than a year. Earth pulls the other way a little, and that makes it a year.'),
    who: note(tr('Spacecraft that watch the Sun and its wind, such as SOHO and ACE. None sits in the spot, they circle it. They are not shown here yet.'), 'lagrangeList'),
  },
  'sun-l2': {
    row: tr('Beyond Earth, away from the Sun'), holds: COURSE,
    why: tr('This far from the Sun, one turn would take longer than a year. But here Earth pulls as well, and that makes it a year.'),
    who: note(tr('Telescopes such as James Webb, because from here the Sun, Earth, and the Moon are all on the same side. None sits in the spot, they circle it. Of these, only James Webb is shown here.'), 'lagrangeList', 'horizons'),
  },
  'sun-l3': {
    row: tr('On the far side of the Sun'), holds: note(tr('Not forever, but it would take many years until that shows.'), 'lagrange'), who: NOBODY,
    why: tr('Always opposite Earth, so the Sun hides it from us. Stories like to put a second Earth here.'),
  },
  'sun-l4': {
    row: tr('Two months ahead of Earth'), holds: note(tr('Yes, but loosely. What is here swings around the spot in wide loops.'), 'lagrange'),
    why: tr('As far from Earth as from the Sun. Earth gets to this place about two months later.'),
    who: note(tr('Two asteroids are known that stay on this side of Earth’s orbit: Ushas and 2020 XL5. They swing around it so widely that neither is ever really in the spot. They are not shown here.'), 'earthTrojans', 'horizons'),
  },
  'sun-l5': {
    row: tr('Two months behind Earth'), holds: note(tr('Yes, but loosely. What is here swings around the spot in wide loops.'), 'lagrange'),
    who: note(tr('No spacecraft stays here. STEREO B flew past in 2009, and ESA plans a mission called Vigil that will watch the Sun from here.'), 'lagrangeList'),
    why: tr('The same as L4, only that it follows Earth instead of leading it.'),
  },
}
export const aboutSpot = (id: SpotId) => TABLE[id]
export const WHY_FROM: SourceId[] = ['lagrangeStory']

const PLACE = note(tr('The cross marks a place, and not a thing. In space, there is nothing to see. The dotted lines are only drawn to show how it lies with both bodies.'))
const MADE = note(tr('Its place is calculated here from where JPL says both bodies are, and from their masses.'), 'horizons', 'gm')
export const spotNotes = (id: SpotId): Note[] => [
  PLACE, MADE,
  // JPL's 3013 and 33 are the centers of mass.
  spotOf(id)!.number === 3 ? note(tr('JPL has no place for this one to compare it with.'), 'horizons') : note(tr`JPL has a place for it, too, and both are within ${formatKm(3)} of each other.`, 'horizons'),
  note(tr('The arrows show how strongly both bodies pull here. Together, they pull exactly as much as it takes to go around with them.'), 'gm'),
]

export const fiveFacts = ({ of }: Five): Fact[] => spotsOf(of).map(({ id, name }) => ({ label: name, value: TABLE[id].row, source: ['lagrange'], to: id }))
export const fiveNotes = ({ of }: Five): Note[] => [
  note(tr('Wherever two bodies circle each other, there are five such spots. Leonhard Euler found the first three around 1750. Joseph-Louis Lagrange, whose name they have, described all five in 1772.'), 'lagrangeStory'),
  note(tr('L1, L2, and L3 are like a saddle: what is there slides off. L4 and L5 hold what is there, if loosely.'), 'lagrange'),
  ...(of === 'sun' ? [note(tr('L1 and L2 are a hundred times closer to Earth than the Sun is. From afar, they are in the same place as Earth.'), 'horizons', 'gm')] : []),
  PLACE,
  note(tr('Their places are calculated here from where JPL says both bodies are, and from their masses.'), 'horizons', 'gm'),
]

/** What somebody lets go of. */
export type Thrown = 'stone' | 'teapot'
/** What has to be said for as long as it is there. */
export const stoneNotes = (what: Thrown): Note[] => [
  ...(what === 'teapot' ? [note(tr('In 1952, the philosopher Bertrand Russell imagined a china teapot between Earth and Mars, too small for any telescope. Nobody can prove that it is not there, and that is no reason to believe in it. This spot is a good place for it.'), 'teapot')] : []),
  note(tr('The Sun, Earth, and the Moon pull at it, from where they will be on these days. It starts in the spot and moves along with it at first. Our own calculation. All else, such as other planets and the push of sunlight, is left out.'), 'horizons', 'gm'),
]
