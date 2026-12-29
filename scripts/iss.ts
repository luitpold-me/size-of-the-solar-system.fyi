/**
 * Prepares NASA's model of the International Space Station for scripts/build-craft.ts. The file shows the station as it was from June 2023 on, with
 * 2.7 million triangles in 77,000 pieces. Here it loses what is small or hidden, gets one picture instead of 39, and every part gets its joint and its dates.
 */
import sharp from 'sharp'
import { cross } from '../src/elements.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import type { Hinge } from '../src/hull.ts'
import { add, dot, length, scale, sub, unit } from '../src/system.ts'
import type { Material, Part } from './glb.ts'
import { simpler, thinner, type Net } from './net.ts'

type Bounds = { low: Vec3; high: Vec3 }
/** A part with the time in which it is there, and the joint on which it turns. */
export type Placed = Part & { from?: string; until?: string; hinge?: Hinge }

// ---- where everything is ---------------------------------------------------------------
// The station's own axes, in meters from the middle of its truss: x to where it flies, y starboard, z to Earth.

/** The file counts in inches, but shrinks them to this many units. So its true size is known. It is also mirrored: letters on the modules run backward. */
const METERS = 0.0254 / 0.002581682987511158
const toStation = (from: Float32Array, factor: number) => from.map((_, i) => {
  const c = i - (i % 3)
  return (i % 3 === 0 ? -from[c] : i % 3 === 1 ? from[c + 2] : -from[c + 1]) * factor
})

/** Where one thing sits on another, and which way that opens. The places are those of the joints in the file. */
type Port = { at: Vec3; out: Vec3 }
const PORT = {
  unityFront: { at: [-2.16, 0, 4.85], out: [1, 0, 0] }, unityPort: { at: [-4.447, -2.003, 4.85], out: [0, -1, 0] }, unityBelow: { at: [-4.447, 0, 6.853], out: [0, 0, 1] },
  destinyFront: { at: [6.4, 0, 4.85], out: [1, 0, 0] },
  harmonyFront: { at: [13.071, 0, 4.85], out: [1, 0, 0] }, harmonyTop: { at: [10.958, 0, 2.847], out: [0, 0, -1] },
  tranquilityPort: { at: [-4.447, -8.759, 4.85], out: [0, -1, 0] }, tranquilityFront: { at: [-2.444, -6.645, 4.85], out: [1, 0, 0] },
  kiboTop: { at: [10.958, -9.95, 2.85], out: [0, 0, -1] },
} satisfies Record<string, Port>

/** The rows turn, and then all is shifted. */
interface Move { rows: Vec3[]; by: Vec3 }
const PLAIN: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
const turned = (rows: Vec3[], p: Vec3) => rows.map((r) => dot(r, p)) as Vec3
/** Turns something around a place, and puts that place somewhere else. */
const carry = (rows: Vec3[], from: Vec3, to: Vec3): Move => ({ rows, by: sub(to, turned(rows, from)) })
/** From one port to another by the shortest turn. How it was turned around its own length there is not known here. */
function berth(from: Port, to: Port): Move {
  const [a, b] = [from.out, to.out]
  const axis = cross(a, b)
  const cos = dot(a, b)
  // Half a turn, around the direction of flight.
  const rows = cos < -0.99 ? ([[1, 0, 0], [0, -1, 0], [0, 0, -1]] as Vec3[]) : PLAIN.map((e) => add(add(scale(e, cos), cross(e, axis)), scale(axis, dot(axis, e) / (1 + cos))))
  return carry(rows, from.at, to.at)
}

// ---- joints ----------------------------------------------------------------------------

/**
 * The outer ends of the truss turn around it. 0 is where the cells look away from Earth, and more turns them toward where the station flies.
 * With the Sun at (x, y, z), that is atan2(x, -z).
 */
const ALPHA: Hinge = { turn: 0, at: [0, 0, 0], about: 1, by: -1, zero: 0 }
/** Each large array turns around its own length on top of that. More turns the cells to starboard: asin(y). In the file they look along the truss, to its middle. */
const beta = ([y, z]: readonly [number, number]): Hinge => ({ turn: 1, on: ALPHA, at: [0, y, z], about: 0, by: 1, zero: Math.sign(y) * 90 })
/** The two sets of white radiators. 0 is flat, with the ends to the back, and more turns those ends away from Earth. */
const GAMMA: Hinge = { turn: 2, at: [-6.775, 0, 0], about: 1, by: -1, zero: 0 }

/** On top of the station, the truss segment P6 stood upright: its outer end pointed away from Earth, its forward side to starboard, and its lower side forward. */
// Where the two touch, measured in the file.
const P6_FOOT: Vec3 = [-0.36, -35.45, 0]
const Z1_TOP: Vec3 = [-4.5, 0, -0.72]
const UPRIGHT = carry([[0, 0, 1], [1, 0, 0], [0, 1, 0]], P6_FOOT, Z1_TOP)
/** There, its arrays could only turn around one axis. In the file, their cells look to the inner end, which is toward Earth there. */
const upright = ([y, z]: readonly [number, number]): Hinge => ({ turn: 0, at: add(turned(UPRIGHT.rows, [0, y, z]), UPRIGHT.by), about: 1, by: -1, zero: 180 })

// ---- what came when --------------------------------------------------------------------

/** From when until when it is where. Without a move, that is its place in the file. */
interface Stay { from?: string; until?: string; move?: Move; hinge?: Hinge }
interface Element extends Stay {
  of: RegExp
  /** Only some of its pieces. A piece is everything that hangs together. */
  pick?: (piece: Bounds) => boolean
  stays?: Stay[]
  /** Folded in the file, and open here. */
  open?: true
}
/** The cloths with the cells, the masts between them, and their far ends. What stays is the box into which they fold. */
const blanket = ({ low, high }: Bounds) => Math.max(high[0], -low[0]) > 4.4
/** The middle one of three radiators came out first. */
const middleOne = ({ low, high }: Bounds) => Math.abs(Math.abs(low[1] + high[1]) / 2 - 14.68) < 1.8 && low[0] < -1.7
const outerOnes = (b: Bounds) => b.low[0] < -2 && !middleOne(b)

/**
 * The days are those of NASA's list, if nothing else is said: https://www.nasa.gov/international-space-station/international-space-station-assembly-elements/
 * Something without an hour counts from noon. The first line that fits a piece decides.
 */
const DAYS = {
  // NASA's list has the days of Houston. Zvezda docked in the first hours of the next one in UTC. P6 was attached at the beginning of a spacewalk, by the report
  // named below. BEAM came folded on April 16, 2016, and is there from the day on which it was unfolded: https://en.wikipedia.org/wiki/Bigelow_Expandable_Activity_Module.
  // The minute of the first launch is from https://en.wikipedia.org/wiki/Zarya_(ISS_module)
  zarya: '1998-11-20T06:40:00Z',
  unity: '1998-12-06', zvezda: '2000-07-26', z1: '2000-10-14', p6: '2000-12-03T18:34:00Z', destiny: '2001-02-10', esp1: '2001-03-13', canadarm: '2001-04-21', quest: '2001-07-15',
  s0: '2002-04-11', mobile: '2002-06-10', s1: '2002-10-10', p1: '2002-11-26', esp2: '2005-07-30', p3p4: '2006-09-12', p5: '2006-12-11', s3s4: '2007-06-11', s5: '2007-08-14',
  columbus: '2008-02-11', logistics: '2008-03-14', dextre: '2008-03-18', kibo: '2008-06-03', s6: '2009-03-19', facility: '2009-07-18', poisk: '2009-11-12', elc1: '2009-11-18', elc2: '2009-11-21',
  tranquility: '2010-02-12', cupola: '2010-02-15', rassvet: '2010-05-18', elc4: '2011-02-26', leonardo: '2011-03-01', elc3: '2011-05-18', ams: '2011-05-19', beam: '2016-05-28', bishop: '2020-12-19',
  nauka: '2021-07-29', prichal: '2021-11-26',
  // The arrays of Zarya were folded one after the other in the last days of September: https://www.space.com/4420-space-station-primed-unfold-radiators.html
  // and 28 days before October 25 for one of them: https://ntrs.nasa.gov/citations/20150003833
  furled: '2007-09-28',
  // P6 on top of the station: https://ibiblio.org/apollo/Shuttle/Reports/Mission%20Reports/STS-97%20Space%20Shuttle%20Mission%20Report.pdf and .../STS-98%20Space%20Shuttle%20Mission%20Report.pdf
  open2B: '2000-12-04T02:00:00Z', open4B: '2000-12-04T19:00:00Z', aftRadiator: '2000-12-05', sideRadiator: '2001-02-14',
  // Its two early radiators were folded before the spacewalks on these days: https://en.wikipedia.org/wiki/Expedition_14
  sideFolded: '2007-01-31', aftFolded: '2007-02-04',
  // Its arrays were folded one after the other, and came out again once it had moved: https://www.spacefacts.de/mission/english/sts-116.htm,
  // https://en.wikipedia.org/wiki/STS-117 and https://en.wikipedia.org/wiki/STS-120
  fold4B: '2006-12-19T01:00:00Z', fold2B: '2007-06-16T00:40:00Z', offTop: '2007-10-28', atEnd: '2007-10-30', again4B: '2007-11-03T15:23:00Z',
  // Harmony came on October 26, 2007, but was parked at the side of Unity until then: https://en.wikipedia.org/wiki/Expedition_16
  harmony: '2007-11-14',
  // The outer radiators: https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/Esperia/Esperia_Mission and https://www.spacefacts.de/iss/english/exp_16.htm
  s1Rest: '2007-10-30', p1Rest: '2007-11-15',
  // The adapters on which ships dock: https://en.wikipedia.org/wiki/Pressurized_Mating_Adapter, and STS-98 as above
  adapter3: '2000-10-16', adapter2: '2001-02-12', side1: '2001-03-11', below2: '2007-08-30', side2: '2009-08-07', top1: '2010-01-25', end: '2010-02-16', top2: '2017-03-26',
  // Leonardo moved: https://en.wikipedia.org/wiki/Leonardo_Multi-Purpose_Logistics_Module
  leonardoMoved: '2015-05-27',
  // The rings for newer ships: https://en.wikipedia.org/wiki/International_Docking_Adapter
  ring2: '2016-08-19', ring3: '2019-08-21',
  // A second large dish: https://spacefacts.de/mission/english/sts-132.htm
  dish2: '2010-05-17',
  // The roll-out arrays: NASA's list again, but the first one was put in place four days before it could roll out, https://en.wikipedia.org/wiki/Roll_Out_Solar_Array
  roll2B: '2021-06-20', roll4B: '2021-06-25', roll3A: '2022-12-03', roll4A: '2022-12-22', roll1A: '2023-06-09', roll1B: '2023-06-15', roll2A: '2026-10-29', roll3B: '2026-11-05',
} as const

/** The eight large arrays: where their joints are, across and down. */
const WINGS = { '1A': [33.371, -0.661], '3A': [33.371, 0.661], '1B': [48.445, 0.664], '3B': [48.447, -0.657], '2A': [-33.435, -0.66], '4A': [-33.435, 0.661], '2B': [-48.447, 0.655], '4B': [-48.445, -0.664] } as const
type Wing = keyof typeof WINGS
/** What rolls out in front of each. Two of them are newer than the file, so copies of others stand in for those. */
const rolled = (id: Wing, other?: Wing): Element => ({
  of: new RegExp(`BETA_ROT_${id}.*IROSA`),
  stays: [{ from: DAYS[`roll${id}`], hinge: beta(WINGS[id]) }, ...(other ? [{ from: DAYS[`roll${other}`], hinge: beta(WINGS[other]), move: { rows: PLAIN, by: [0, WINGS[other][0] - WINGS[id][0], WINGS[other][1] - WINGS[id][1]] as Vec3 } }] : [])],
})
const wing = (id: Wing, from: string): Element => ({ of: new RegExp(`BETA_ROT_${id}`), from, hinge: beta(WINGS[id]) })
/** Those of P6 were open on top of the station, folded, and open again at its end. */
const moved = (id: '2B' | '4B', again: string): Element[] => [
  { of: new RegExp(`BETA_ROT_${id}`), pick: blanket, stays: [{ from: DAYS[`open${id}`], until: DAYS[`fold${id}`], move: UPRIGHT, hinge: upright(WINGS[id]) }, { from: again, hinge: beta(WINGS[id]) }] },
  { of: new RegExp(`BETA_ROT_${id}`), stays: [{ from: DAYS.p6, until: DAYS.offTop, move: UPRIGHT, hinge: upright(WINGS[id]) }, { from: DAYS.atEnd, hinge: beta(WINGS[id]) }] },
]

const then = (first: Move, second: Move): Move => ({ rows: second.rows.map((r) => [0, 1, 2].map((c) => dot(r, first.rows.map((f) => f[c]) as Vec3)) as Vec3), by: add(turned(second.rows, first.by), second.by) })
/** The radiator of P6, and where its foot is. */
const FOOT: Vec3 = [-0.37, -44.54, 1.47]
const radiator6 = ({ low, high }: Bounds) => low[2] > 1.55 && high[2] > 2.2
/** Two more of the same size cooled the first modules: https://www.nasa.gov/wp-content/uploads/2021/02/473486main_iss_atcs_overview.pdf. In the file they are folded, so the first one stands in for them. */
const AFT = then(carry([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], FOOT, [-0.37, -40.34, -1.38]), UPRIGHT)
const SIDE = then(carry([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], FOOT, [0.85, -38.35, -0.02]), UPRIGHT)

/** The solar panels of Zarya, with their frames. */
const furled = ({ low, high }: Bounds) => Math.min(Math.abs(low[1]), Math.abs(high[1])) > 1.4 && low[1] * high[1] > 0 && low[0] > -17.3 && high[0] < -12.9

/** Stands on Destiny as long as there is no Harmony. */
const ONTO_DESTINY: Move = { rows: PLAIN, by: [-3.2, 0, 0] }
const ELEMENTS: Element[] = [
  rolled('1A', '3B'), rolled('3A'), rolled('1B'), rolled('4B', '2A'), rolled('4A'), rolled('2B'),
  wing('2A', DAYS.p3p4), wing('4A', DAYS.p3p4), wing('1A', DAYS.s3s4), wing('3A', DAYS.s3s4), wing('1B', DAYS.s6), wing('3B', DAYS.s6), ...moved('2B', DAYS.atEnd), ...moved('4B', DAYS.again4B),
  { of: /Truss_P6/, pick: radiator6, stays: [{ from: DAYS.open2B, until: DAYS.offTop, move: UPRIGHT }, { from: DAYS.atEnd, hinge: ALPHA }, { from: DAYS.aftRadiator, until: DAYS.aftFolded, move: AFT }, { from: DAYS.sideRadiator, until: DAYS.sideFolded, move: SIDE }] },
  { of: /Truss_P6/, stays: [{ from: DAYS.p6, until: DAYS.offTop, move: UPRIGHT }, { from: DAYS.atEnd, hinge: ALPHA }] },
  { of: /Truss_P4/, from: DAYS.p3p4, hinge: ALPHA },
  { of: /Truss_P5/, from: DAYS.p5, hinge: ALPHA },
  { of: /Truss_S4/, from: DAYS.s3s4, hinge: ALPHA },
  { of: /Truss_S5/, from: DAYS.s5, hinge: ALPHA },
  { of: /Truss_S6/, from: DAYS.s6, hinge: ALPHA },
  { of: /^Zarya_FGB\|/, pick: furled, from: DAYS.furled, open: true },
  { of: /^Zarya_FGB/, from: DAYS.zarya },
  { of: /^(Node1|PMA1)\b/, from: DAYS.unity },
  { of: /^PMA2\/IDA2/, from: DAYS.ring2 },
  { of: /^PMA2/, stays: [{ from: DAYS.unity, until: DAYS.destiny, move: berth(PORT.harmonyFront, PORT.unityFront) }, { from: DAYS.adapter2, until: DAYS.harmony, move: berth(PORT.harmonyFront, PORT.destinyFront) }, { from: DAYS.harmony }] },
  { of: /^PMA3\/IDA3/, from: DAYS.ring3 },
  { of: /^PMA3/, stays: [
    { from: DAYS.adapter3, until: DAYS.side1, move: berth(PORT.harmonyTop, PORT.unityBelow) }, { from: DAYS.side1, until: DAYS.below2, move: berth(PORT.harmonyTop, PORT.unityPort) },
    { from: DAYS.below2, until: DAYS.side2, move: berth(PORT.harmonyTop, PORT.unityBelow) }, { from: DAYS.side2, until: DAYS.top1, move: berth(PORT.harmonyTop, PORT.unityPort) },
    { from: DAYS.top1, until: DAYS.end }, { from: DAYS.end, until: DAYS.top2, move: berth(PORT.harmonyTop, PORT.tranquilityPort) }, { from: DAYS.top2 },
  ] },
  { of: /^Zvezda_SM/, from: DAYS.zvezda },
  { of: /^Z1\b/, pick: ({ low, high }) => low[1] > 0.05 && high[2] < -0.75, from: DAYS.dish2 },
  { of: /^Z1\b/, from: DAYS.z1 },
  { of: /^USLab/, from: DAYS.destiny },
  { of: /^ESP1/, from: DAYS.esp1 },
  { of: /^SSRMS/, stays: [{ from: DAYS.canadarm, until: DAYS.harmony, move: ONTO_DESTINY }, { from: DAYS.harmony }] },
  { of: /^Airlock/, from: DAYS.quest },
  { of: /^Truss_S0/, from: DAYS.s0 },
  { of: /^MT_Location/, from: DAYS.mobile },
  { of: /^Truss_S1\/STBD_TRRJ/, pick: middleOne, from: DAYS.s1, hinge: GAMMA },
  { of: /^Truss_S1\/STBD_TRRJ/, pick: outerOnes, from: DAYS.s1Rest, hinge: GAMMA },
  { of: /^Truss_S1\/STBD_TRRJ/, from: DAYS.s1, hinge: GAMMA },
  { of: /^Truss_S1/, from: DAYS.s1 },
  { of: /^Truss_P1\/PORT_TRRJ/, pick: middleOne, from: DAYS.p1, hinge: GAMMA },
  { of: /^Truss_P1\/PORT_TRRJ/, pick: outerOnes, from: DAYS.p1Rest, hinge: GAMMA },
  { of: /^Truss_P1\/PORT_TRRJ/, from: DAYS.p1, hinge: GAMMA },
  { of: /^Truss_P1/, from: DAYS.p1 },
  { of: /^ESP2/, from: DAYS.esp2 },
  { of: /^Truss_P3/, from: DAYS.p3p4 },
  { of: /^Truss_S3/, from: DAYS.s3s4 },
  { of: /^ESP3/, from: DAYS.s5 },
  { of: /^Node2/, from: DAYS.harmony },
  { of: /^Columbus/, from: DAYS.columbus },
  { of: /^SPDM/, from: DAYS.dextre },
  // Kibo's storage room came first, and waited on top of Harmony: https://en.wikipedia.org/wiki/STS-124
  { of: /^JEM_PS/, stays: [{ from: DAYS.logistics, until: '2008-06-06', move: berth(PORT.kiboTop, PORT.harmonyTop) }, { from: '2008-06-06' }] },
  { of: /^JEM_PM/, from: DAYS.kibo },
  { of: /^JEM_EF/, from: DAYS.facility },
  { of: /^MRM2/, from: DAYS.poisk },
  { of: /^ELC_1/, from: DAYS.elc1 },
  { of: /^ELC_2/, from: DAYS.elc2 },
  { of: /^Node3/, from: DAYS.tranquility },
  { of: /^Cupola/, from: DAYS.cupola },
  { of: /^MRM1/, from: DAYS.rassvet },
  { of: /^ELC_4/, from: DAYS.elc4 },
  { of: /^PMM/, stays: [{ from: DAYS.leonardo, until: DAYS.leonardoMoved, move: berth(PORT.tranquilityFront, PORT.unityBelow) }, { from: DAYS.leonardoMoved }] },
  { of: /^ELC_3/, from: DAYS.elc3 },
  { of: /^AMS/, from: DAYS.ams },
  { of: /^BEAM/, from: DAYS.beam },
  { of: /^Bishop/, from: DAYS.bishop },
  { of: /^MLM/, from: DAYS.nauka },
  { of: /^Russian_RSNode/, from: DAYS.prichal },
]

// ---- what can be seen ------------------------------------------------------------------

/** Many triangles, one after the other: nine numbers each for places and directions, and six for the picture. */
interface Mesh { material: Material; count: number; position: Float32Array; normal: Float32Array; uv?: Float32Array; piece: Int32Array; bounds: Bounds[] }

const loose = ({ position, normal, uv, index, material }: Part): Omit<Mesh, 'piece' | 'bounds'> => {
  // The file turns everything inside out by a scale below 0, and mirroring it back does that again. So triangles run the right way around, but what they face was only turned once.
  const [places, facing] = [toStation(position, METERS), toStation(normal, -1)]
  const spread = (from: Float32Array, width: number) => Float32Array.from({ length: index.length * width }, (_, i) => from[index[Math.floor(i / width)] * width + (i % width)])
  return { material, count: index.length / 3, position: spread(places, 3), normal: spread(facing, 3), ...(uv && { uv: spread(uv, 2) }) }
}

/** Numbers the pieces that hang together. */
function piecesOf(position: Float32Array) {
  const [spots, up]: [Map<string, number>, number[]] = [new Map(), []]
  const spot = Int32Array.from({ length: position.length / 3 }, (_, i) => {
    const key = `${Math.round(position[i * 3] * 1000)},${Math.round(position[i * 3 + 1] * 1000)},${Math.round(position[i * 3 + 2] * 1000)}`
    let at = spots.get(key)
    if (at === undefined) spots.set(key, (at = up.length)), up.push(at)
    return at
  })
  const root = (i: number) => {
    while (up[i] !== i) i = up[i] = up[up[i]]
    return i
  }
  for (let i = 0; i < spot.length; i += 3) for (const k of [1, 2]) up[root(spot[i])] = root(spot[i + k])
  const numbers = new Map<number, number>()
  const bounds: Bounds[] = []
  const piece = Int32Array.from({ length: spot.length / 3 }, (_, i) => {
    const r = root(spot[i * 3])
    if (!numbers.has(r)) numbers.set(r, numbers.size), bounds.push({ low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] })
    const at = numbers.get(r)!
    const { low, high } = bounds[at]
    for (let k = 0; k < 9; k++) low[k % 3] = Math.min(low[k % 3], position[i * 9 + k]), high[k % 3] = Math.max(high[k % 3], position[i * 9 + k])
    return at
  })
  return { piece, bounds }
}

/** From the sides, the edges, and the corners of a cube. */
const VIEWS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => [x, y, z] as Vec3))).filter((v) => length(v) > 0).map(unit)
/** A point of these pictures, in meters. */
const PIXEL = 0.04
/** Looks at everything that belongs together from all sides, as if nothing else were there. Says which triangles can be seen, and how much of each piece at most, in square meters. */
function lookAt(meshes: Mesh[]) {
  const seen = meshes.map((m) => new Uint8Array(m.count))
  const shown = meshes.map((m) => new Float32Array(m.bounds.length))
  const first: number[] = []
  let pieces = 0
  for (const m of meshes) first.push(pieces), pieces += m.bounds.length
  for (const way of VIEWS) {
    const right = unit(cross(way, Math.abs(way[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]))
    const above = cross(right, way)
    let [left, low, far, top] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const { bounds } of meshes) for (const b of bounds) for (let c = 0; c < 8; c++) {
      const corner = [0, 1, 2].map((k) => ((c >> k) & 1 ? b.high : b.low)[k]) as Vec3
      const [u, v] = [dot(corner, right), dot(corner, above)]
      left = Math.min(left, u), far = Math.max(far, u), low = Math.min(low, v), top = Math.max(top, v)
    }
    const [wide, tall] = [Math.ceil((far - left) / PIXEL) + 3, Math.ceil((top - low) / PIXEL) + 3]
    const depth = new Float32Array(wide * tall).fill(-Infinity)
    const owner = new Int32Array(wide * tall).fill(-1)
    const flat = meshes.map(({ position }) => {
      const out = new Float32Array(position.length)
      for (let i = 0; i < out.length; i += 3) {
        const [x, y, z] = [position[i], position[i + 1], position[i + 2]]
        out[i] = (x * right[0] + y * right[1] + z * right[2] - left) / PIXEL + 1
        out[i + 1] = (x * above[0] + y * above[1] + z * above[2] - low) / PIXEL + 1
        out[i + 2] = x * way[0] + y * way[1] + z * way[2]
      }
      return out
    })
    meshes.forEach(({ count, piece }, m) => {
      const p = flat[m]
      for (let t = 0; t < count; t++) {
        const i = t * 9
        const [ax, ay, bx, by, cx, cy] = [p[i], p[i + 1], p[i + 3], p[i + 4], p[i + 6], p[i + 7]]
        const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if (Math.abs(area) < 1e-9) continue
        for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(tall - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(wide - 1, Math.max(ax, bx, cx)); x++) {
          const v = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area
          const w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area
          if (v < 0 || w < 0 || v + w > 1) continue
          const z = p[i + 2] + v * (p[i + 5] - p[i + 2]) + w * (p[i + 8] - p[i + 2])
          const at = y * wide + x
          if (z > depth[at]) depth[at] = z, owner[at] = first[m] + piece[t]
        }
      }
    })
    const covered = new Int32Array(pieces)
    for (const o of owner) if (o >= 0) covered[o]++
    meshes.forEach((m, k) => m.bounds.forEach((_, i) => { shown[k][i] = Math.max(shown[k][i], covered[first[k] + i] * PIXEL * PIXEL) }))
    meshes.forEach(({ count }, m) => {
      const p = flat[m]
      for (let t = 0; t < count; t++) {
        if (seen[m][t]) continue
        const i = t * 9
        // Its middle, and three places close to its corners.
        for (let k = 0; k < 4 && !seen[m][t]; k++) {
          const [a, b, c] = k === 3 ? [1 / 3, 1 / 3, 1 / 3] : [0, 1, 2].map((j) => (j === k ? 0.8 : 0.1))
          const [x, y, z] = [0, 1, 2].map((j) => a * p[i + j] + b * p[i + 3 + j] + c * p[i + 6 + j])
          if (z > depth[Math.round(y) * wide + Math.round(x)] - 0.04) seen[m][t] = 1
        }
      }
    })
  }
  return { seen, shown }
}

/** A piece must be this wide on average, in meters, and show this many square meters from one side. What is long is seen from afar, so half the width is enough there. */
const [THIN, SMALL, LONG] = [0.08, 0.06, 5]
const worth = ({ low, high }: Bounds, shown: number) => shown > SMALL && shown / length(sub(high, low)) > (Math.max(...sub(high, low)) > LONG ? THIN / 2 : THIN)
/** Something small that is this far from everything else, in meters, has lost what held it. */
const [ALONE, TINY] = [0.12, 0.5]
/** Which pieces stay. */
function choose(meshes: Mesh[], shown: Float32Array[]) {
  const all = meshes.flatMap((m, k) => m.bounds.map((bounds, p) => ({ k, p, bounds, shown: shown[k][p] }))).filter((x) => worth(x.bounds, x.shown))
  let kept = all
  for (let before = Infinity; kept.length < before;) {
    before = kept.length
    kept = kept.filter((a) => a.shown > TINY || kept.some((b) => b !== a && [0, 1, 2].every((c) => a.bounds.low[c] < b.bounds.high[c] + ALONE && b.bounds.low[c] < a.bounds.high[c] + ALONE)))
  }
  const names = new Set(kept.map(({ k, p }) => `${k},${p}`))
  return meshes.map((m, k) => m.bounds.map((_, p) => names.has(`${k},${p}`)))
}

// ---- colors ----------------------------------------------------------------------------

/** One picture for everything. The materials whose pictures show more than plain colors get a place in it: across, down, and how wide. */
const WIDTH = 2048
const PLACES: Record<string, [x: number, y: number, size: number]> = {
  Truss: [0, 0, 1024], USLab: [1024, 0, 512], 'Node 1': [1536, 0, 512], 'Node 2_3': [1024, 512, 512], Columbus: [1536, 512, 512],
  JEM_PM: [0, 1024, 512], Zarya: [512, 1024, 512], 'Zvezda.SM': [1024, 1024, 512], MLM: [1536, 1024, 512], 'Node.MLM1': [0, 1536, 512], 'Node.MRM1': [0, 1536, 512], 'Node.MRM2': [512, 1536, 256],
  JEM_PS: [768, 1536, 256], AMS: [512, 1792, 256], BishopMaterial: [768, 1792, 256],
  Airlock: [1024, 1536, 256], PMM: [1280, 1536, 256], IROSA: [1536, 1536, 256], 'Node.Cupola': [1792, 1536, 256], BEAM: [1024, 1792, 256], PMA: [1280, 1792, 256], JEM_EF_Diffuse: [1536, 1792, 256],
  'Russian Docking Module': [1792, 1792, 240],
}
/** What has only one color looks here, where the picture is white. */
const WHITE = [2042, 2042]
/** How much of a piece must show, in square meters, and how much of its picture, for it to need one. */
const [LARGE, VARIED] = [0.8, 0.02]
/** How many plain colors there are in the end. Before that, there are this many steps of each. */
const [COLORS, SHADES] = [48, 32]
/** A triangle keeps a color of its own if it is this far off that of its piece. All go from 0 to 1. */
const OFF = 0.12
/** In the file, the shields of most modules are pure metal. Photos show them light gray, because they mirror Earth and clouds. Here is nothing that they could mirror, so they would be nearly black. */
const METAL = 0.25
/** The radiators of the segments P1 and S1 wear the picture of solar cells in the file. They are white, like the others. */
const isRadiator = (path: string[]) => /^[PS]1_Radiator$/.test(path.at(-1)!)
const RADIATOR = [0.925, 0.995]

/** Both sides of the roll-out arrays are in nearly the same place in the file, and would show through each other. Each moves this far to its own side, in meters. */
const isRolled = (name: string) => /IROSA_Deployed_\w+\|IROSA$/.test(name)
const APART = 0.006

const linear = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
const gamma = (x: number) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)
interface Raw { data: Uint8Array; width: number; height: number }
const open = async (file: Buffer): Promise<Raw> => {
  const { data, info } = await sharp(file).ensureAlpha().toColorspace('srgb').raw().toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}
const inside = (x: number) => x - Math.floor(x)
/** Adds up what a triangle shows of a picture, four numbers from 0 to 1. What is clear does not count. */
function average({ data, width, height }: Raw, uv: ArrayLike<number>, at: number) {
  const [a, b, c] = [0, 2, 4].map((k) => [uv[at + k], uv[at + k + 1]])
  const pixels = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) * width * height / 2
  // An odd number along each edge, so that they do not keep step with a pattern.
  const n = 2 * Math.min(6, Math.ceil(Math.sqrt(pixels) / 2)) + 1
  const sum = [0, 0, 0, 0]
  for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const [s, t] = [(j + 0.5) / n, (k + 0.5) / n]
    // The other half of the square belongs to the triangle that mirrors this one.
    const [q, r] = s + t > 1 ? [1 - s, 1 - t] : [s, t]
    const [u, v] = [0, 1].map((d) => a[d] + (b[d] - a[d]) * q + (c[d] - a[d]) * r)
    const spot = (Math.min(height - 1, Math.floor(inside(v) * height)) * width + Math.min(width - 1, Math.floor(inside(u) * width))) * 4
    const alpha = Math.max(1e-3, data[spot + 3] / 255)
    for (let d = 0; d < 3; d++) sum[d] += (data[spot + d] / 255) * alpha
    sum[3] += alpha
  }
  return sum.slice(0, 3).map((x) => x / sum[3])
}

/** Spreads the colors at the edges of what is used over the rest, or black would seep in from there once the picture is seen from afar. */
function spreadOut(rgb: Float32Array, weight: Float32Array, size: number) {
  if (size === 1) return
  const half = size / 2
  const [less, sum] = [new Float32Array(half * half * 3), new Float32Array(half * half)]
  const up = (i: number) => (Math.floor(i / size) >> 1) * half + ((i % size) >> 1)
  for (let i = 0; i < size * size; i++) {
    if (!weight[i]) continue
    sum[up(i)]++
    for (let c = 0; c < 3; c++) less[up(i) * 3 + c] += rgb[i * 3 + c]
  }
  for (let i = 0; i < sum.length; i++) if (sum[i]) for (let c = 0; c < 3; c++) less[i * 3 + c] /= sum[i]
  spreadOut(less, sum, half)
  for (let i = 0; i < size * size; i++) if (!weight[i]) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = less[up(i) * 3 + c]
}

/** Puts the parts of the pictures that are used into one. */
async function paint(used: Map<string, number[]>, pictureOf: (material: string) => Raw) {
  const pieces: { input: Buffer; raw: { width: number; height: number; channels: 3 }; left: number; top: number }[] = []
  for (const place of new Set([...used.keys()].map((name) => PLACES[name].join()))) {
    const [left, top, size] = place.split(',').map(Number)
    const group = [...used.keys()].filter((name) => PLACES[name].join() === place)
    const { data, width, height } = pictureOf(group[0])
    // All of these pictures are square, and their sides are powers of two.
    if (width !== height) throw new Error(`The picture of ${group[0]} is not square`)
    const weight = new Float32Array(width * width)
    for (const name of group) {
      const uv = used.get(name)!
      for (let i = 0; i < uv.length; i += 6) {
        const p = uv.slice(i, i + 6).map((x) => x * width)
        const area = (p[2] - p[0]) * (p[5] - p[1]) - (p[4] - p[0]) * (p[3] - p[1])
        const [x0, x1, y0, y1] = [Math.min(p[0], p[2], p[4]), Math.max(p[0], p[2], p[4]), Math.min(p[1], p[3], p[5]), Math.max(p[1], p[3], p[5])]
        for (let y = Math.max(0, Math.floor(y0) - 1); y <= Math.min(width - 1, y1 + 1); y++) for (let x = Math.max(0, Math.floor(x0) - 1); x <= Math.min(width - 1, x1 + 1); x++) {
          const v = ((x + 0.5 - p[0]) * (p[5] - p[1]) - (p[4] - p[0]) * (y + 0.5 - p[1])) / area
          const w = ((p[2] - p[0]) * (y + 0.5 - p[1]) - (x + 0.5 - p[0]) * (p[3] - p[1])) / area
          if (Math.abs(area) < 1 || (v > -0.02 && w > -0.02 && v + w < 1.02)) weight[y * width + x] = 1
        }
      }
    }
    const rgb = Float32Array.from({ length: width * width * 3 }, (_, i) => data[Math.floor(i / 3) * 4 + (i % 3)])
    spreadOut(rgb, weight, width)
    const input = await sharp(Buffer.from(Uint8Array.from(rgb)), { raw: { width, height, channels: 3 } }).resize(size, size, { kernel: 'lanczos3' }).raw().toBuffer()
    pieces.push({ input, raw: { width: size, height: size, channels: 3 }, left, top })
  }
  return sharp({ create: { width: WIDTH, height: WIDTH, channels: 3, background: '#ffffff' } }).composite(pieces).png().toBuffer()
}

// ---- all of it -------------------------------------------------------------------------

/** About how far the surface may move, in meters: of what has plain colors, and of what has a picture. */
const [SLACK, FINE] = [0.03, 0.02]
/** Steps of a place in a picture while corners are left out. */
const STEPS = 4096

const transfer = (from: Float32Array, { rows, by }: Move, shift: boolean) => {
  const out = new Float32Array(from.length)
  for (let i = 0; i < from.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = rows[k][0] * from[i] + rows[k][1] * from[i + 1] + rows[k][2] * from[i + 2] + (shift ? by[k] : 0)
  return out
}

/** Only some triangles of a mesh. */
function only(m: Mesh, keep: (triangle: number) => boolean): Mesh {
  const kept = Array.from({ length: m.count }, (_, t) => t).filter(keep)
  const some = (from: Float32Array, width: number) => Float32Array.from({ length: kept.length * width }, (_, i) => from[kept[Math.floor(i / width)] * width + (i % width)])
  const [names, piece] = [new Map<number, number>(), new Int32Array(kept.length)]
  kept.forEach((t, i) => {
    if (!names.has(m.piece[t])) names.set(m.piece[t], names.size)
    piece[i] = names.get(m.piece[t])!
  })
  return { material: m.material, count: kept.length, position: some(m.position, 9), normal: some(m.normal, 9), ...(m.uv && { uv: some(m.uv, 6) }), piece, bounds: [...names.keys()].map((n) => m.bounds[n]) }
}
const faceOf = (p: ArrayLike<number>, t: number) => {
  const [a, b, c] = [0, 3, 6].map((k) => [p[t * 9 + k], p[t * 9 + k + 1], p[t * 9 + k + 2]] as Vec3)
  return scale(cross(sub(b, a), sub(c, a)), 0.5)
}

/** The panels of Zarya, unfolded like a map: each plate turns around its fold until it lies in one plane with the others, end to end. */
function unfold(meshes: Mesh[]): Mesh[] {
  const middle = ({ low, high }: Bounds) => scale(add(low, high), 0.5)
  const plates = meshes.flatMap((m) => m.bounds.flatMap((b, piece) => {
    const triangles = Array.from({ length: m.count }, (_, t) => t).filter((t) => m.piece[t] === piece)
    const largest = triangles.map((t) => faceOf(m.position, t)).reduce((a, f) => (length(f) > length(a) ? f : a))
    return m.material.name === 'MLM' ? [{ at: middle(b), face: unit(largest), corners: triangles.flatMap((t) => [0, 3, 6].map((k) => Array.from(m.position.subarray(t * 9 + k, t * 9 + k + 3)) as Vec3)) }] : []
  }))
  const fold = unit(cross(plates[0].face, [0, 1, 0]))
  const wings = [1, -1].map((side) => {
    let from = 0
    return plates.filter(({ at }) => at[1] * side > 0).sort((a, b) => Math.abs(a.at[1]) - Math.abs(b.at[1])).map(({ at, face, corners }) => {
      const across = unit(cross(face, fold))
      const out = scale(across, Math.sign(across[1]) * side)
      const reach = corners.map((c) => dot(sub(c, at), out))
      const [near, far] = [Math.min(...reach), Math.max(...reach)]
      from ||= at[1] * side + near * out[1] * side
      const place = from - near
      from += far - near
      return { at, out, place }
    })
  })
  const hub = middle(meshes.flatMap((m) => m.bounds).reduce((a, b) => (b.high[2] - b.low[2] > a.high[2] - a.low[2] ? b : a)))
  return meshes.map((m) => {
    const [position, normal] = [m.position.slice(), m.normal.slice()]
    for (let i = 0; i < m.count * 3; i++) {
      const { low, high } = m.bounds[m.piece[Math.floor(i / 3)]]
      const y = (low[1] + high[1]) / 2
      const side = Math.sign(y) as 1 | -1
      const plate = wings[side > 0 ? 0 : 1].reduce((a, b) => (Math.abs(b.at[1] - y) < Math.abs(a.at[1] - y) ? b : a))
      const up = cross(fold, plate.out)
      const flat = cross(fold, [0, side, 0])
      const lay = (p: Vec3, shift: number) => add(add(scale(fold, dot(p, fold)), scale(flat, dot(p, up))), [0, side * (dot(p, plate.out) + shift), 0])
      const p = Array.from(position.subarray(i * 3, i * 3 + 3)) as Vec3
      position.set(add([hub[0], 0, hub[2]], lay(sub(p, [hub[0], plate.at[1], hub[2]]), plate.place)), i * 3)
      normal.set(lay(Array.from(normal.subarray(i * 3, i * 3 + 3)) as Vec3, 0), i * 3)
    }
    return { ...m, position, normal, bounds: m.bounds.map((_, k) => boundsOf(position, (t) => m.piece[t] === k)) }
  })
}
function boundsOf(position: Float32Array, of: (triangle: number) => boolean): Bounds {
  const [low, high]: Vec3[] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]]
  position.forEach((x, i) => { if (of(Math.floor(i / 9))) low[i % 3] = Math.min(low[i % 3], x), high[i % 3] = Math.max(high[i % 3], x) })
  return { low, high }
}

/** The pieces of the file by the lines of ELEMENTS. */
function sortOut(parts: Part[]) {
  const groups: Mesh[][] = ELEMENTS.map(() => [])
  for (const part of parts) {
    const name = `${part.path.slice(1).join('/')}|${part.material.name}`
    const all = loose(isRadiator(part.path) && part.uv ? { ...part, uv: part.uv.map((_, i) => RADIATOR[i % 2]) } : part)
    if (isRolled(name)) for (let i = 0; i < all.position.length; i++) all.position[i] += all.normal[i] * APART
    const mesh = { ...all, ...piecesOf(all.position) }
    const to = mesh.bounds.map((b) => ELEMENTS.findIndex(({ of, pick }) => of.test(name) && (!pick || pick(b))))
    if (to.includes(-1)) throw new Error(`Nobody knows when ${name} came`)
    for (const e of new Set(to)) groups[e].push(only(mesh, (t) => to[mesh.piece[t]] === e))
  }
  return groups
}

interface Shade { color: number[]; metal: number; rough: number }
/** What is there at the same time and turns together: triangles with one color each, and those with a picture, by material. */
interface Work { stays: Stay[]; places: number[]; shades: Shade[]; pictured: Map<string, { name: string; shade: Shade; places: number[]; facing: number[]; uv: number[] }> }

/** Leaves out what cannot be seen, and finds out for the rest whether it needs a picture. */
function dress(meshes: Mesh[], stays: Stay[], raw: Map<number, Raw>): Work {
  const { seen, shown } = lookAt(meshes)
  const stay = choose(meshes, shown)
  const work: Work = { stays, places: [], shades: [], pictured: new Map() }
  meshes.forEach(({ material: { name, picture, gloss, metal, rough, color }, count, uv, piece, bounds, position, normal }, k) => {
    const kept = Array.from({ length: count }, (_, t) => t).filter((t) => seen[k][t] && stay[k][piece[t]])
    /** Linear red, green, and blue of each triangle. */
    const lights = kept.map((t) => (picture === undefined ? color : average(raw.get(picture)!, uv!, t * 6).map((x, d) => linear(x) * color[d])))
    // For each piece: the same on average, how metallic it is, and its area. And how much of the picture it uses.
    const mean = bounds.map(() => [0, 0, 0, 0, 0])
    const spans = bounds.map(() => [Infinity, -Infinity, Infinity, -Infinity])
    kept.forEach((t, i) => {
      const [m, s, area] = [mean[piece[t]], spans[piece[t]], length(faceOf(position, t))]
      const shine = gloss === undefined ? metal : metal * average(raw.get(gloss)!, uv!, t * 6)[2]
      ;[...lights[i], shine, 1].forEach((x, d) => { m[d] += x * area })
      if (uv) for (let c = 0; c < 6; c++) s[(c % 2) * 2] = Math.min(s[(c % 2) * 2], uv[t * 6 + c]), s[(c % 2) * 2 + 1] = Math.max(s[(c % 2) * 2 + 1], uv[t * 6 + c])
    })
    const usual = mean.map((m) => m.slice(0, 3).map((x) => gamma(x / m[4])))
    const shiny = mean.map((m) => METAL * Math.round(m[3] / m[4]))
    const varied = spans.map(([u0, u1, v0, v1], p) => name in PLACES && shown[k][p] > LARGE && u1 - u0 > VARIED && v1 - v0 > VARIED)
    kept.forEach((t, i) => {
      const p = piece[t]
      const places = position.subarray(t * 9, t * 9 + 9)
      if (varied[p]) {
        const corners = Array.from(uv!.subarray(t * 6, t * 6 + 6))
        // Pictures repeat, but there is only one of each here.
        const [u, v] = [0, 1].map((d) => Math.floor(Math.min(corners[d], corners[2 + d], corners[4 + d]) + 1e-3))
        const at = corners.map((x, c) => x - (c % 2 ? v : u))
        if (at.every((x) => x > -0.01 && x < 1.01)) {
          const key = `${name} ${shiny[p]}`
          if (!work.pictured.has(key)) work.pictured.set(key, { name, shade: { color: [1, 1, 1], metal: shiny[p], rough }, places: [], facing: [], uv: [] })
          const g = work.pictured.get(key)!
          g.places.push(...places), g.facing.push(...normal.subarray(t * 9, t * 9 + 9)), g.uv.push(...at)
          return
        }
      }
      // What is small has one color.
      const own = lights[i].map(gamma)
      const best = shown[k][p] > LARGE && Math.hypot(...own.map((x, d) => x - usual[p][d])) > OFF ? own : usual[p]
      work.places.push(...places), work.shades.push({ color: best, metal: shiny[p], rough })
    })
  })
  return work
}

/** Few plain colors that stand for all. Each place in the list gets one. */
function fewer(shades: Shade[], areas: number[]) {
  const all = new Map<string, { shade: Shade; area: number }>()
  const keys = shades.map((shade, i) => {
    const color = shade.color.map((x) => Math.round(x * SHADES) / SHADES)
    const key = [...color, shade.metal, shade.rough].join()
    if (!all.has(key)) all.set(key, { shade: { ...shade, color }, area: 0 })
    all.get(key)!.area += areas[i]
    return key
  })
  const every = [...all].sort(([, a], [, b]) => b.area - a.area)
  // The most common ones begin, and then each becomes the average of those that are closest to it.
  const palette = every.slice(0, COLORS).map(([, { shade }]) => shade)
  const closest = ({ color, metal, rough }: Shade) => {
    const off = (p: Shade) => Math.hypot(...p.color.map((x, i) => x - color[i]), p.metal - metal, p.rough - rough)
    return palette.reduce((a, p, i) => (off(p) < off(palette[a]) ? i : a), 0)
  }
  for (let round = 0; round < 12; round++) {
    const to = every.map(([, { shade }]) => closest(shade))
    palette.forEach((p, i) => {
      const group = every.filter((_, k) => to[k] === i).map(([, x]) => x)
      const total = group.reduce((sum, { area }) => sum + area, 0)
      if (total) palette[i] = { ...p, color: p.color.map((_, c) => group.reduce((sum, { shade, area }) => sum + shade.color[c] * area, 0) / total) }
    })
  }
  const names = new Map(every.map(([key, { shade }]) => [key, closest(shade)]))
  return { palette, looks: keys.map((key) => names.get(key)!) }
}

/** The parts of the station in its own axes, in meters. All of them share one picture. */
export async function assemble({ parts, pictures }: { parts: Part[]; pictures: Buffer[] }): Promise<{ parts: Placed[]; pictures: Buffer[] }> {
  const raw = new Map<number, Raw>()
  for (const { material: { picture, gloss } } of parts) for (const n of [picture, gloss]) if (n !== undefined && !raw.has(n)) raw.set(n, await open(pictures[n]))
  const works = sortOut(parts).flatMap((meshes, e) => {
    const { stays, open, from } = ELEMENTS[e]
    return [dress(meshes, stays ?? [ELEMENTS[e]], raw), ...(open ? [dress(unfold(meshes), [{ from: DAYS.zarya, until: from }], raw)] : [])]
  })
  const { palette, looks } = fewer(works.flatMap((w) => w.shades), works.flatMap((w) => w.shades.map((_, t) => length(faceOf(w.places, t)))))

  const out: Placed[] = []
  const put = (net: Net, stays: Stay[], { color, metal, rough }: Shade, uv: Float32Array, look?: number) => {
    const all = Uint32Array.from(net.index)
    const index = look === undefined ? all : all.filter((_, i) => net.look[all[i - (i % 3)]] === look)
    const material: Material = { name: '', color: color.map(linear), metal, rough, picture: 0, deep: 1 }
    const [position, normal] = [Float32Array.from(net.places), Float32Array.from(net.facing, (x) => x / 127)]
    for (const { from, until, hinge, move } of stays) out.push({
      path: [], material, position: move ? transfer(position, move, true) : position, normal: move ? transfer(normal, move, false) : normal, uv, index,
      ...(from && { from: noon(from) }), ...(until && { until: noon(until) }), ...(hinge && { hinge }),
    })
  }
  const used = new Map<string, number[]>()
  let first = 0
  for (const { stays, places, shades, pictured } of works) {
    const look = looks.slice(first, (first += shades.length)).flatMap((n) => [n, n, n])
    const net = simpler({ places, facing: [], uv: [], look, index: look.map((_, i) => i) }, SLACK)
    const white = Float32Array.from({ length: net.look.length * 2 }, (_, i) => WHITE[i % 2] / WIDTH)
    for (const n of new Set(net.look)) put(net, stays, palette[n], white, n)
    for (const { name, shade, places, facing, uv } of pictured.values()) {
      const [x, y, size] = PLACES[name]
      const net = thinner(joined({ places, facing: facing.map((n) => Math.round(n * 127)), uv: uv.map((n) => Math.round(n * STEPS)), look: [], index: [] }), FINE, STEPS)
      put(net, stays, shade, Float32Array.from(net.uv, (n, i) => ((i % 2 ? y : x) + 0.5 + Math.max(0, Math.min(1, n / STEPS)) * (size - 1)) / WIDTH))
      used.set(name, [...(used.get(name) ?? []), ...uv])
    }
  }
  return { parts: out, pictures: [await paint(used, (name) => raw.get(parts.find((p) => p.material.name === name)!.material.picture!)!)] }
}

/** A day without an hour begins to count at noon. */
const noon = (day: string) => (day.includes('T') ? day : `${day}T12:00:00Z`)

/** Corners that agree in everything are one. */
function joined({ places, facing, uv }: Net): Net {
  const corners = new Map<string, number>()
  const out: Net = { places: [], facing: [], uv: [], look: [], index: [] }
  const index: number[] = []
  for (let i = 0; i < uv.length / 2; i++) {
    const [p, f, u] = [places.slice(i * 3, i * 3 + 3), facing.slice(i * 3, i * 3 + 3), uv.slice(i * 2, i * 2 + 2)]
    const key = [...p.map((x) => Math.round(x * 1e4)), ...f, ...u].join()
    if (!corners.has(key)) corners.set(key, corners.size), out.places.push(...p), out.facing.push(...f), out.uv.push(...u), out.look.push(0)
    index.push(corners.get(key)!)
  }
  return { ...out, index }
}
