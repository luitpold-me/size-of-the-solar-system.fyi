/**
 * Packs models of spacecraft, most of them by NASA and ESA, for the browser: in one frame, at their true size, and without details
 * that are smaller than a few millimeters. `node scripts/build-craft.ts webb` builds only this one.
 */
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import sharp from 'sharp'
import type { ModelId } from '../src/bodies.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { UV_STEPS, type Hinge, type HullInfo, type HullPart } from '../src/hull.ts'
import { add, dot, length, scale, sub, unit } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { download } from './download.ts'
import { readGlb, type Material, type Part } from './glb.ts'
import { readShape } from './dsk.ts'
import { assemble, type Placed } from './iss.ts'
import { simpler, thinner } from './net.ts'
import { partOf, readStl } from './stl.ts'
import { readTds } from './tds.ts'
import { makeTiangong, type Made } from './tiangong.ts'

type Bounds = { low: Vec3; high: Vec3 }
interface Source {
  /** A complete address, or a file in `craft-src/` that has to be downloaded by hand, see docs/data.md. None if it is put together from `more` alone. */
  url?: string
  /** Changes the parts before anything else happens. They come back with their dates and joints. */
  prepare?: (file: { parts: Part[]; pictures: Buffer[] }) => Promise<{ parts: Placed[]; pictures: Buffer[] }>
  /** What does not belong to the spacecraft, or cannot be seen. */
  without: (p: Part) => boolean
  /** What is there a second time, mirrored along the z axis of the model. */
  twice?: (p: Part) => boolean
  /** From the axes of the model to ours. Its z axis is the one that points somewhere, see AIMS in src/rotation.ts. */
  turn: (p: Vec3) => Vec3
  /** The point that the view turns around, in our axes, and how close to it one can come, both in meters of the model. */
  middle: Vec3
  core: number
  /** How far the view shows it at first, in meters, where wires reach much farther and nobody would see the rest. */
  frame?: number
  /** A length that was published, and the same one measured in the model, both in meters. They bring it to its true size. */
  published: number
  measure: (parts: Part[]) => number
  /** Pieces that were only there for a while. A piece is everything that hangs together. `spot` is the middle of a triangle, where that is too much. */
  dated?: { pick: (path: string[], piece: Bounds, spot: Vec3) => boolean; from?: string; until?: string }[]
  /**
   * Parts from files without colors: for 3D printing, or shape files. `scale` leads to the units of the model, `rows` turn
   * them to its axes, and `at` says where they belong.
   */
  more?: { url: string; scale: number; rows?: Vec3[]; at?: Vec3; pick?: (piece: Bounds) => boolean; color: number[]; from?: string; until?: string; hinge?: Hinge }[]
  /** Parts that are not from a file, but made here from measurements, in the axes of the model and at their true size. */
  made?: () => Made[]
  /** Pieces that were never there. */
  gone?: (piece: Bounds) => boolean
  /** Pieces that are there once more: for a while in another place, or like others that the model lacks. First comes `stretch`, then `rows` turn them, and `at` moves them, in meters. */
  copies?: { pick: (piece: Bounds) => boolean; stretch?: Vec3; rows?: Vec3[]; at?: Vec3; from?: string; until?: string }[]
  /** Colors that went wrong on the way into the file, by the name of the material. */
  paint?: Record<string, number[]>
  /** Moves what is too long or too short to where it belongs, in meters along the axes of the model. */
  mend?: (p: Vec3) => Vec3
  /** Whose picture shows hardly more than plain colors. Each triangle takes the one in its middle, and there is no picture. */
  bake?: (p: Part) => boolean
  /** The axis along which its panels lie, if not y. The first view shows all of what lies along it. */
  along?: 0
  /** The only colors in these pictures, from 0 to 255. Each triangle takes the one that is closest. */
  palette?: Vec3[]
  /** What turns against the rest. The place is in our axes, in meters of the model. */
  hinges?: (Hinge & { pick: (path: string[], piece: Bounds, name: string) => boolean })[]
  /** Rods that are too short: which part, and their published length in meters. */
  rods?: { pick: (p: Part) => boolean; length: number }
  /** The widest a picture may be, in pixels, if one holds everything. */
  widest?: number
  /** About how far the surface may move, in meters, so that fewer triangles are enough. */
  slack?: number
}
/** How wide some parts of a model are along one of its own axes. */
const wide = (axis: number, pick: (p: Part) => boolean) => (parts: Part[]) => {
  const all = parts.filter(pick).flatMap((p) => Array.from(p.position).filter((_, i) => i % 3 === axis))
  return all.reduce((a, b) => Math.max(a, b)) - all.reduce((a, b) => Math.min(a, b))
}
/** Whether it belongs to something with one of these names. In front of some stands the name of the file they came from. */
const inside = (p: Part, ...names: string[]) => p.path.some((n) => names.includes(n.split(':').at(-1)!))
const PAGES = 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09'
const REPO = 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/11ebb4ee043715aefbba6aeec8a61746fad67fa7'
const model = (name: string) => encodeURI(`${REPO}/3D Models/${name}/${name}.glb`)
const print = (folder: string, name: string) => encodeURI(`${REPO}/3D Printing/${folder}/${name}.stl`)
/** Makes what sticks out along an axis end where it should. Up to `from` it stays, and from there on it is stretched to go from `was` to `is`. */
const stretch = (x: number, from: number, was: number, is: number) => ((x - from) * Math.sign(was) <= 0 ? x : from + ((x - from) * (is - from)) / (was - from))
/**
 * Moves marks along an axis to where they belong, on both sides of its zero, and what is between them accordingly. Before the first one nothing
 * moves, and what is beyond the last one moves as far as that.
 */
function along(x: number, ...marks: [was: number, is: number][]) {
  const far = Math.abs(x)
  const next = marks.findIndex(([was]) => far < was)
  if (next === 0) return x
  const [[a, b], [c, d]] = next < 0 ? [marks.at(-1)!, [Infinity, Infinity]] : [marks[next - 1], marks[next]]
  return Math.sign(x) * (b + (far - a) * (next < 0 ? 1 : (d - b) / (c - a)))
}
/** The parts of Galileo's main antenna, on both sides of the day on which it got stuck. The dish below it is a sunshade, and stays. */
const upFront = ({ low, high }: Bounds) => low[2] > 1.24 && Math.max(high[0], high[1], -low[0], -low[1]) < 1.35
const AROUND: Vec3[] = [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]
const [MESH, FOLDED] = [[0.706, 0.4, 0.047], ({ low, high }: Bounds) => high[2] - low[2] > 2]
/** What is known of a file without colors. */
const GRAY = [0.4, 0.4, 0.4]
const bare = (color: number[]): Material => ({ name: '', color, metal: 0, rough: 0.7, deep: 1 })
/** ESA's shape files are in km, each part in a frame of its own. The turns and places are from ESA's kernels in the folders beside them, in meters. */
const esa = (mission: string, file: string, at: Vec3, rows?: Vec3[]) => ({ url: `https://spiftp.esac.esa.int/data/SPICE/${mission}/kernels/dsk/${file}.bds`, scale: 1000, at, rows, color: GRAY })
/** Its models for looking at, each file in a frame of its own, too. `scale` leads to meters, and the turns and places are from its kernels again, in meters. */
const viewed = (mission: string, folder: string, scale: number, files: { file: string; at?: Vec3; rows?: Vec3[]; hinge?: Hinge }[]) => async () => {
  const names: string[] = []
  const numberOf = (name: string) => (names.includes(name) ? names.indexOf(name) : names.push(name) - 1)
  const address = (file: string) => `https://spiftp.esac.esa.int/data/SPICE/${mission}/misc/cosmo/models/${folder}${file}`
  const parts: Placed[] = []
  for (const { file, at = NO_WAY, rows = NO_TURN, hinge } of files) {
    const turned = (from: Float32Array, factor: number, to: Vec3) => from.map((_, i) => rows[i % 3].reduce((sum, r, a) => sum + r * from[i - (i % 3) + a], 0) * factor + to[i % 3])
    for (const p of readTds(await download(address(`${file}.3ds`)), numberOf)) parts.push({ ...p, path: [file], position: turned(p.position, scale, at), normal: turned(p.normal, 1, NO_WAY), hinge })
  }
  const pictures: Buffer[] = []
  for (const name of names) pictures.push(await download(address(name)))
  return { parts, pictures }
}
const juice = (file: string, at: Vec3, rows?: Vec3[]) => esa('JUICE', `juice_sc_${file}`, at, rows)
const bepi = (file: string, at: Vec3, rows?: Vec3[]) => esa('BEPICOLOMBO', `bc_${file}`, at, rows)
/** The width of the core module of Mir in the units of its model, and meters for one of these. */
const MIR_WIDTH = 0.372
const MIR = 4.15 / MIR_WIDTH
/** What of Mir a piece of the model belongs to, by where its middle is, in meters. What was there from the start has no name. */
function mirPart({ low, high }: Bounds) {
  const [x, y, z] = scale(add(low, high), MIR / 2)
  const beside = Math.max(low[0], low[1], -high[0], -high[1]) * MIR
  if (z > 0 && x > 14.6) return 'thrusters'
  // Behind the end of the core.
  if (z > 5.9) {
    if (beside > 2 && Math.abs(y) > 2) return y > 0 ? 'panel' : 'later panel'
    return x < 3 || z > 10.5 ? 'kvant' : z < 8.5 ? 'mast' : 'short mast'
  }
  // Beside the core.
  if (z > -3.5) {
    if (Math.abs(y) > 1 && x > 4) return y > 0 ? 'boom' : 'later boom'
    return z < 0 && Math.abs(y) < 0.1 && Math.abs(x) > 1.2 ? (x > 0 ? 'top' : 'below') : ''
  }
  // Around the node at its front.
  if (beside < 0.7) return ''
  if (Math.abs(x) > 5.5 || Math.abs(x) > Math.abs(y)) return x > 0 ? 'kvant2' : 'spektr'
  return y > 0 ? 'priroda' : y < -13.9 ? 'dock' : 'kristall'
}
const isMir = (...names: string[]) => (piece: Bounds) => names.includes(mirPart(piece))
const SOURCES: Record<ModelId, Source> = {
  voyager: {
    url: `${PAGES}/v/Voyager.glb`,
    // An empty cube.
    without: (p) => p.material.name === 'clear',
    turn: ([x, y, z]) => [z, x, y],
    middle: [0, 0, 0.6], core: 2.4,
    // The antenna: Ludwig and Taylor 2002, Voyager Telecommunications, section 3.4.
    published: 3.66, measure: wide(0, (p) => p.material.name === 'tex_02_AO'),
    // Those that listen to radio waves: https://ntrs.nasa.gov/citations/19830056890. In the model, they are less than half as long.
    rods: { pick: (p) => p.material.name === 'brass', length: 10 },
  },
  cassini: {
    url: `${PAGES}/c/Cassini.glb`,
    without: (p) => p.material.name === 'transparent',
    turn: ([x, y, z]) => [z, x, y],
    middle: [0, 0, 0.2], core: 3.8,
    // The antenna, too.
    published: 4, measure: wide(0, (p) => p.path.at(-1) === 'dish'),
    dated: [
      { pick: (path) => ['foil_gold_h', 'huygens_strip'].includes(path.at(-1)!), until: '2004-12-25T02:00:00Z' },
      // The source gives no hour: https://data.nasa.gov/dataset/cassini-magnetometer-raw-data-v1-0
      { pick: (_, { low, high }) => high[2] < -1.65 && low[1] > 0.85, from: '1999-08-16T12:00:00Z' },
    ],
  },
  pioneer: {
    url: model('Pioneer 10'),
    // Two triangles that should be clear.
    without: (p) => p.material.name === 'norm_trans',
    turn: ([x, y, z]) => [x, -y, -z],
    middle: [0, 0, 0], core: 1.9,
    // The antenna: https://www.nasa.gov/wp-content/uploads/static/history/SP-349/ch3.htm. Along the other axis, its edge has two notches.
    published: 2.74, measure: wide(1, (p) => p.material.name === 'dish_AO'),
  },
  newhorizons: {
    url: `${PAGES}/n/New_Horizons.glb`,
    without: (p) => p.material.name === 'transparent',
    turn: ([x, y, z]) => [z, x, y],
    middle: [0.2, 0, 0.3], core: 1.6,
    // The antenna: https://www.nasa.gov/pdf/139889main_PressKit12_05.pdf
    published: 2.1, measure: wide(0, (p) => p.material.name === 'AO_dish'),
  },
  galileo: {
    url: model('Galileo'),
    // The antenna is there a second time, farther open than engineers have worked out.
    without: (p) => /^IndexedF(4[3-9]|55)$/.test(p.path.at(-1)!),
    turn: (p) => p,
    middle: [0, 0, 8], core: 46,
    // The long boom, from the middle to its tip: https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V17-N04/17-04-Williams.pdf
    published: 10.9, measure: (parts) => parts.flatMap((p) => Array.from(p.position).filter((_, i) => i % 3 === 1)).reduce((a, b) => Math.max(a, b)),
    // Its foil is purple in the file, but called black.
    paint: { 'bus:black': [0.05, 0.05, 0.05] },
    more: [
      // Turned halfway around, because both files have the antenna open away from the boom with the small one, which is on the other side in this one.
      // Folded until April 11, 1991: https://descanso.jpl.nasa.gov/DPSummary/Descanso5--Galileo_new.pdf. The hour is not in there.
      { url: print('Galileo', 'Galileo stowed'), scale: 17.4905, pick: (b) => upFront(b) && FOLDED(b), rows: AROUND, color: MESH, until: '1991-04-11T12:00:00Z' },
      { url: print('Galileo', 'Galileo'), scale: 17.4905, pick: (b) => upFront(b) && FOLDED(b), rows: AROUND, color: MESH, from: '1991-04-11T12:00:00Z' },
      { url: print('Galileo', 'Galileo'), scale: 17.4905, pick: (b) => upFront(b) && !FOLDED(b), rows: AROUND, color: [0.05, 0.05, 0.05] },
      // The probe for the air of Jupiter, https://nssdc.gsfc.nasa.gov/planetary/galileo.html, 1.27 m wide by https://science.nasa.gov/mission/galileo/.
      // Its edge sits on the open end of the body.
      { url: print('Galileo', 'Galileo'), scale: 15, at: [0, 0, -22.8], pick: ({ low, high }) => low[2] < -1.4 && high[2] < -0.5 && high[0] - low[0] > 1.4 && high[1] < 0.73, color: [0.3, 0.3, 0.3], until: '1995-07-13T05:30:00Z' },
    ],
  },
  juno: {
    url: `${PAGES}/j/Juno.glb`,
    // Stickers that are mostly clear in the file: thin black crosses on the cover of the antenna, and one small part.
    without: (p) => ['transparent', 'crosses', 'tex_01_A'].includes(p.material.name),
    turn: ([x, y, z]) => [z, x, y],
    middle: [0, 0, 0], core: 2.7,
    // The antenna: https://descanso.jpl.nasa.gov/DPSummary/Juno_DESCANSO_Post121106H--Compact.pdf
    published: 2.5, measure: wide(0, (p) => p.material.name === 'foil silver antenna'),
  },
  ulysses: {
    url: model('Ulysses'),
    without: () => false,
    turn: ([x, y, z]) => [z, x, y],
    middle: [0, 0, 0], core: 2, frame: 8.5,
    // The antenna: https://sci.esa.int/web/ulysses/31016-engineering. The wires are 72.5 m from tip to tip there, and the boom behind it is 7.5 m long.
    published: 1.65, measure: wide(0, (p) => p.material.name === 'AO_dish'),
    mend: ([x, y, z]) => [stretch(stretch(x, 1.4, 38.49, 36.25), -1.4, -38.45, -36.25), stretch(y, -0.7, -10.04, -7.94), z],
  },
  clipper: {
    url: `${PAGES}/c/clipper_spacecraft.glb`,
    without: () => false,
    // Its own axes, https://naif.jpl.nasa.gov/pub/naif/EUROPACLIPPER/kernels/fk/clipper_v17.tf. The first one points south of Earth's orbit.
    turn: ([x, y, z]) => [-z, x, -y],
    middle: [-1.9, 0, 0], core: 3.2,
    // The panels, from tip to tip: https://www.jpl.nasa.gov/press-kits/europa-clipper/mission/spacecraft/
    published: 30.5, measure: wide(0, (p) => p.material.name === 'clipper_solar_cells_chassis'),
    dated: [
      // https://pmc.ncbi.nlm.nih.gov/articles/PMC12630285/. Its foil hangs together with that of the body.
      { pick: (path, _, [x, y, z]) => path.at(-1) === 'magnetometer' || (path.at(-1) === 'blanket_hideable' && y < -0.65 && z < 0.5 && Math.abs(x - 0.15) < 0.5), from: '2024-11-05T19:23:00Z' },
      // The day on which NASA said that they are out: https://www.jpl.nasa.gov/news/nasas-europa-clipper-millions-of-miles-down-instruments-deploying/
      { pick: (path) => path.at(-1) === 'reason', from: '2024-11-25T12:00:00Z' },
    ],
    hinges: [
      { pick: (_, __, name) => ['clipper_solar_cells', 'clipper_solar_cells_chassis'].includes(name), at: [-1.76, 0, 0], about: 1, by: 1, zero: 90 },
      // The radar antennas turn with the panels. The model has them on the wrong edge: they belong on the one toward the antenna while the cells
      // look out of the other side, https://naif.jpl.nasa.gov/pub/naif/EUROPACLIPPER/kernels/spk/clipper_struct_v03.bsp
      { pick: (_, __, name) => name === 'clipper_reason', at: [-1.76, 0, 0], about: 1, by: 1, zero: -90 },
    ],
    bake: (p) => !/solar_cells$|blanket/.test(p.material.name),
    slack: 0.008,
  },
  parker: {
    url: `${PAGES}/p/s/PSP.glb`,
    without: (p) => p.material.name === '',
    // Its own axes, too: where it flies, south, and to the Sun. https://spdf.gsfc.nasa.gov/pub/data/psp/ephemeris/spice/frame_kernel/spp_v300.tf
    turn: ([x, y, z]) => [y, x, -z],
    middle: [0, 0, -0.1], core: 2,
    // One of the panels: https://www.nasa.gov/wp-content/uploads/2018/02/parkersolarprobe_presskit_august2018_final.pdf
    published: 1.12, measure: (parts) => parts.filter((p) => p.material.name === 'shiny_panel').flatMap((p) => Array.from(p.position).filter((x, i) => i % 3 === 0 && x > 0)).reduce(([low, high], x) => [Math.min(low, x), Math.max(high, x)], [9, 0]).reduce((low, high) => high - low),
    dated: [
      // https://science.nasa.gov/blogs/parker-solar-probe/2018/08/17/parker-solar-probe-marks-first-mission-milestones-on-voyage-to-sun/
      { pick: (path) => path.includes('boom'), from: '2018-08-13T12:00:00Z' },
      // https://science.nasa.gov/blogs/parker-solar-probe/2018/09/05/parker-solar-probe-continues-successful-commissioning-operations/
      { pick: (path) => path.at(-1) === 'electricAntennas', from: '2018-09-02T12:00:00Z' },
    ],
    // From the root of the arm on, on both sides.
    hinges: ([1, -1] as const).map((side) => ({
      pick: (path: string[], { low, high }: Bounds, name: string) => (path.includes('solarArray_arms') || ((name === 'PSP' || name === 'shiny_panel') && low[1] > -0.5 && high[1] < 0.5)) && (side > 0 ? low[0] > 0.5 : high[0] < -0.5),
      at: [0, side * 0.56, -0.04], about: 0, below: 1, by: -side as 1 | -1, zero: 0,
    })),
  },
  messenger: {
    url: model('MErcury Surface, Space ENvironment, GEochemistry, and Ranging (MESSENGER)'),
    without: (p) => p.material.name === '',
    turn: ([x, y, z]) => [y, z, x],
    middle: [0, 0, -0.1], core: 1.7,
    // The panels, from tip to tip: https://www.jhuapl.edu/sites/default/files/2023-03/MESSENGER_Launch_Press_Kit.pdf. The boom is 3.6 m long there.
    published: 6, measure: wide(2, () => true),
    mend: ([x, y, z]) => [stretch(x, -0.95, -3.737, -4.55), y, z],
    // From where the arms leave the body: https://naif.jpl.nasa.gov/pub/naif/pds/data/mess-e_v_h-spice-6-v1.0/messsp_1000/data/fk/msgr_v231.tf
    hinges: [{ pick: (_, { low, high }) => low[2] > 0.94 || high[2] < -0.94, at: [0.013, 0, 0.01], about: 1, by: 1, zero: 0 }],
    // The second hinge opened about an hour and a half after the turn: https://spaceflightnow.com/news/n0503/08messenger/
    dated: [{ pick: (_, { low }) => low[0] < -1.3, from: '2005-03-08T18:15:00Z' }],
  },
  dart: {
    url: print('Double Asteroid Redirection Test (DART)', 'Double Asteroid Redirection Test (DART)'),
    without: () => false,
    // Its own axes with x and y the other way around: https://naif.jpl.nasa.gov/pub/naif/pds/pds4/dart/dart_spice/spice_kernels/fk/dart_010.tf
    turn: ([x, y, z]) => [-y, x, z],
    middle: [-1.73, 0, -0.3], core: 4,
    // The panels are 2.3 m wide: https://ntrs.nasa.gov/citations/20220006875
    published: 2.3, measure: (parts) => {
      const side = parts.flatMap((p) => Array.from({ length: p.position.length / 3 }, (_, i) => p.position.subarray(i * 3, i * 3 + 3))).filter(([x]) => Math.abs(x) > 8).map((p) => p[2])
      return side.reduce((a, b) => Math.max(a, b)) - side.reduce((a, b) => Math.min(a, b))
    },
    // Each panel turns around a motor at an edge of the body.
    hinges: ([[1, -3.25], [-1, -0.22]] as const).map(([side, x]) => ({ pick: (_: string[], { low, high }: Bounds) => (side > 0 ? low[0] > 1.55 : high[0] < -1.55), at: [x, 0, -0.5], about: 1, by: 1, zero: 90 })),
    slack: 0.006,
  },
  juice: {
    without: () => false,
    // Its own axes: https://spiftp.esac.esa.int/data/SPICE/JUICE/kernels/fk/juice_v47.tf
    turn: ([x, y, z]) => [z, y, -x],
    middle: [1.7, 0, 0.3], core: 3.2,
    // The files have their true size.
    published: 1, measure: () => 1,
    more: [
      juice('bus_v07', [0, 0, 0]),
      // Its instruments. The star trackers and the two small cameras are part of the body.
      juice('gala_v02', [0.9906, 0.058, 3.4441], [[1, 0, -0.0009], [0, 1, -0.0002], [0.0009, 0.0002, 1]]),
      juice('janus_v02', [1.0731, 0.5242, 3.502], [[1, 0.0011, -0.0019], [-0.0011, 1, 0.0009], [0.0019, -0.0009, 1]]),
      juice('majis_v02', [1.3987, 0.2343, 3.2223], [[0.9999, -0.0143, -0.0043], [0.0142, 0.9999, -0.0055], [0.0044, 0.0055, 1]]),
      juice('navcam1_v01', [0.9023, -0.4244, 3.3644], [[1, -0.0025, 0.0031], [0.0025, 1, 0.0001], [-0.0031, -0.0001, 1]]),
      juice('navcam2_v01', [1.1059, -0.563, 3.3644], [[1, 0, -0.0029], [0, 1, -0.0082], [0.0029, 0.0082, 1]]),
      juice('pep_jdc_v02', [1.3729, 0.1817, 0.2173], [[0, 0.7071, 0.7071], [1, 0, 0], [0, 0.7071, -0.7071]]),
      juice('pep_jei_v02', [-0.4791, -0.6864, 3.8751]),
      juice('pep_jeni_v02', [0.3, -0.7836, 3.6397], [[1, 0, 0], [0, 0.9848, 0.1736], [0, -0.1736, 0.9848]]),
      juice('pep_jna_v02', [-0.2467, -0.9783, 3.7934]),
      juice('pep_nim_v02', [-0.1156, -0.6441, 3.9112]),
      juice('swi_v03', [1.4242, -0.3792, 3.5578]),
      juice('uvs_v01', [1.43, 1.141, 3.191], [[0.0008, 0.001, 1], [0, -1, 0.001], [1, 0, -0.0008]]),
      // The news: https://www.esa.int/Newsroom/Press_Releases/ESA_s_Juice_lifts_off_on_quest_to_discover_secrets_of_Jupiter_s_icy_moons
      ...([['sapy_v02', 1, [[-0.9395, 0, -0.3424], [0, 1, 0], [0.3424, 0, -0.9395]]], ['samy_v02', -1, [[0.9395, 0, -0.3424], [0, -1, 0], [-0.3424, 0, -0.9395]]]] as [string, number, Vec3[]][]).map(([file, side, rows]) => (
        { ...juice(file, [0.0194, side, 1.6519], rows), from: '2023-04-14T13:33:00Z', hinge: { at: [1.6519, side, -0.0194], about: 1, by: 1, zero: 70 } as Hinge })),
      // The dish hangs 0.85 m beside its mount if it stands where the kernels say. It is moved there.
      juice('mga_apm_v04', [-1.398, -0.8933, 3.4416], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]),
      juice('mga_dish_v04', [-1.4778, -0.894, 3.5416], [[-0.7353, 0, -0.6778], [0, -1, 0], [-0.6778, 0, 0.7353]]),
      // The boom: https://www.esa.int/ESA_Multimedia/Images/2023/04/Juice_s_first_taste_of_science_from_space
      { ...juice('mag_v06', [1.3801, -0.8574, 0.1682], [[0.6293, 0, -0.7771], [0, -1, 0], [-0.7771, 0, -0.6293]]), from: '2023-04-21T14:29:40Z' },
      { ...juice('scm_v03', [6.5791, -0.8574, -6.252], [[-0.5953, 0.4995, -0.6293], [-0.6428, -0.766, 0], [-0.4821, 0.4045, 0.7771]]), from: '2023-04-21T14:29:40Z' },
      // What opened on it later, and the four small booms: the notes in fk/juice_v47.tf and ck/juice_lpbooms_s230504_v01.bc
      { ...juice('rwi_v04', [6.7755, -0.8574, -6.4945], [[0.8928, 0.3337, -0.3027], [0.1696, -0.8714, -0.4603], [-0.4174, 0.3596, -0.8346]]), from: '2023-05-23T11:08:00Z' },
      { ...juice('lpb1_v02', [1.3838, 1.1342, 2.2809], [[0.3747, -0.3747, 0.848], [0.5997, -0.5997, -0.5299], [0.7071, 0.7071, 0]]), from: '2023-05-26T13:01:00Z' },
      { ...juice('lpb2_v02', [1.455, -1.1623, 3.2073], [[0, 0, -1], [-0.7071, 0.7071, 0], [0.7071, 0.7071, 0]]), from: '2023-05-24T16:06:00Z' },
      { ...juice('lpb3_v02', [1.455, -1.1623, 0.2468], [[0, 0, 1], [-0.7071, 0.7071, 0], [-0.7071, -0.7071, 0]]), from: '2023-05-25T11:35:00Z' },
      { ...juice('lpb4_v02', [-1.3785, 1.1434, 2.3357], [[-0.4731, 0.4731, 0.7431], [0.5255, -0.5255, 0.6691], [0.7071, 0.7071, 0]]), from: '2023-05-22T16:06:00Z' },
      // The antenna for its radar, stuck at first: https://esa.int/Science_Exploration/Space_Science/Juice/Juice_s_RIME_antenna_breaks_free
      { ...juice('rimepx_v03', [-0.6465, 0.9105, 3.5444]), from: '2023-05-12T12:00:00Z' },
      { ...juice('rimemx_v03', [0.6135, 0.7998, 3.5444]), from: '2023-05-12T12:00:00Z' },
    ],
    slack: 0.008,
  },
  solarorbiter: {
    without: () => false,
    prepare: viewed('SOLAR-ORBITER', '', 9.967, [{ file: 'solo' }]),
    dated: [
      // The three antennas and the boom, https://eprints.gla.ac.uk/263592/1/263592.pdf.
      { pick: (_, { low, high }) => low[0] > 1.55 && high[0] < 1.72 && low[2] > 1.2, from: '2020-02-11T09:33:00Z' },
      { pick: (_, { low, high }) => low[0] > 1.55 && high[0] < 1.72 && low[1] > 0.85, from: '2020-02-13T00:24:00Z' },
      { pick: (_, { low, high }) => low[0] > 1.55 && high[0] < 1.72 && high[1] < -0.85, from: '2020-02-13T00:49:00Z' },
      { pick: (_, { low }) => low[0] < -0.16 && low[2] > -1, from: '2020-02-12T19:04:00Z' },
      // The dish, https://spiftp.esac.esa.int/data/SPICE/SOLAR-ORBITER/kernels/ck/solo_ANC_soc-hga_20200209T210919_20250101T002601_V01.bc.
      { pick: (_, { low, high }) => low[2] < -1.5 && high[0] < 0.2, from: '2020-02-13T10:42:00Z' },
    ],
    // Its own axes, https://spiftp.esac.esa.int/data/SPICE/SOLAR-ORBITER/kernels/fk/solo_ANC_soc-sc-fk_V10.tf: X, to the Sun, comes last. The panels are on +Y and -Y.
    turn: ([x, y, z]) => [-y, -z, x],
    middle: [0, 0, 1], core: 2.6, along: 0,
    // From tip to tip in the parts that ESA has at their true size, https://spiftp.esac.esa.int/data/SPICE/SOLAR-ORBITER/misc/models/
    published: 17.874, measure: wide(1, () => true),
    hinges: [
      { pick: (_, { low, high }) => low[0] > 0.3 && high[0] < 0.5 && Math.max(low[1], -high[1]) > 0.9, at: [0, 0, 0.411], about: 0, by: 1, zero: 0 },
      // The dish and its arm, on two joints. In the file, it looks away from the Sun.
      { pick: (_, { low, high }) => low[2] < -1.5 && high[0] < 0.2, turn: 1, at: [-0.1459, 1.1193, 0.125], about: 0, by: 1, zero: 90, on: { turn: 2, at: [-0.1459, 1.1193, 0.125], about: 1, by: 1, zero: 0 } },
    ],
  },
  hera: {
    without: () => false,
    // What belongs where, by ESA's own list, https://spiftp.esac.esa.int/data/SPICE/HERA/misc/cosmo/config/spacecraft_hera_arcs.json
    prepare: viewed('HERA', '3ds/', 1000, [
      { file: 'hera_sc_bus_v01' }, { file: 'hera_sc_mli_v01' }, { file: 'hera_sc_me_v01' }, { file: 'hera_sc_thrusters_v01' },
      ...([['sapy_v02', 1], ['samy_v03', -1]] as const).map(([file, side]) => ({
        file: `hera_sc_${file}`, at: [0, side * 0.8144, 0.9722] as Vec3, rows: [[0, 0, 1], [0, side, 0], [-side, 0, 0]] as Vec3[], hinge: { at: [-0.9722, 0, 0], about: 1, by: 1, zero: 0 } as Hinge,
      })),
      { file: 'hera_sc_hga_v01', at: [1.1116, 0, 0.482], rows: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]] },
      { file: 'hera_sc_str_v01', at: [-0.48, -0.1817, 1.7589], rows: [[1, 0, 0], [0, 0.454, -0.891], [0, 0.891, 0.454]] },
      { file: 'hera_sc_str_v01', at: [-0.48, 0.1817, 1.7589], rows: [[-1, 0, 0], [0, -0.454, 0.891], [0, 0.891, 0.454]] },
      { file: 'hera_sc_afc_v01', at: [-0.6895, -0.35, 1.8821], rows: [[1, 0.0021, -0.0023], [-0.0021, 1, -0.0012], [0.0023, 0.0012, 1]] },
      { file: 'hera_sc_afc_v01', at: [-0.6895, 0.35, 1.8821], rows: [[-1, -0.0049, -0.0024], [0.0049, -1, -0.0007], [-0.0024, -0.0007, 1]] },
      { file: 'hera_sc_tiri_v01', at: [-0.6545, 0.0411, 1.8871] },
      { file: 'hera_sc_hsh_v01', at: [-0.276, -0.654, 1.7835], rows: [[1, 0, -0.003], [0, 0.9999, -0.0121], [0.003, 0.0121, 0.9999]] },
      { file: 'hera_sc_palt_v01', at: [0.2401, 0.0063, 1.8026] },
      { file: 'hera_sc_smc_v01', at: [0.6723, 0.5355, 1.7689], rows: [[0.4848, 0.4373, -0.7574], [-0.8746, 0.2424, -0.4199], [0, 0.866, 0.5]] },
    ]),
    // Its own axes, https://spiftp.esac.esa.int/data/SPICE/HERA/kernels/fk/hera_v16.tf: X, where the antenna looks, comes last, and the cameras look along -x.
    turn: ([x, y, z]) => [-z, y, x],
    middle: [-0.95, 0, 0], core: 1.7,
    published: 1, measure: () => 1,
    // Its picture is a palette: black foil, the blue of the cells, white, gray, and khaki.
    bake: () => true, palette: [[26, 26, 26], [2, 1, 61], [249, 249, 249], [133, 131, 136], [172, 167, 136]],
    slack: 0.006,
  },
  bepicolombo: {
    without: () => false,
    // The axes of the orbiter: https://spiftp.esac.esa.int/data/SPICE/BEPICOLOMBO/kernels/fk/bc_mpo_v41.tf
    turn: ([x, y, z]) => [z, x, y],
    middle: [-1, 0, 0], core: 4,
    published: 1, measure: () => 1,
    more: [
      // The orbiter. Some crumbs beside it are left over from a boom.
      { ...bepi('mpo_sc_bus_v03', [0, 0, 0]), pick: ({ low }) => low[0] > -0.0025 },
      bepi('mpo_sc_sa_v02', [0, 1.0202, -1.4072], [[0, 0, 1], [0.4067, 0.9135, 0], [-0.9135, 0.4067, 0]]),
      bepi('mpo_sc_hga_v02', [1.6408, 0.2237, -1.9483], [[-0.8397, 0, 0.5431], [0, 1, 0], [-0.5431, 0, -0.8397]]),
      bepi('mpo_sc_mga_v02', [-0.808, 1.1681, -1.7987], [[-0.0336, 0.9982, -0.0497], [-0.7878, -0.0571, -0.6133], [-0.615, 0.0186, 0.7883]]),
      // https://www.esa.int/ESA_Multimedia/Images/2018/10/BepiColombo_magnetometer_boom_measures_magnetic_field_during_its_deployment
      { ...bepi('mpo_sc_mag_v01', [-1.6431, -1.0156, -1.842], [[-0.9848, 0, -0.1736], [0, 1, 0], [0.1736, 0, -0.9848]]), from: '2018-10-25T12:41:00Z' },
      bepi('mpo_sc_mosif_v02', [0, 0, -1.71]),
      // Mio left on December 9, 2026: https://www.dlr.de/en/latest/news/2026/bepicolombo-two-spacecraft-successfully-separate-at-mercury
      { ...bepi('mmo_sc_bus_v02', [0, 0, -2.085], [[0.866, 0.5, 0], [0.5, -0.866, 0], [0, 0, -1]]), until: '2026-12-09T22:47:00Z' },
      // The transfer module left on September 3: https://observatoiredeparis.psl.eu/bepicolombo-separation-of-the.html
      { ...bepi('mtm_sc_bus_v02', [0, 0, 1.54]), until: '2026-09-03T12:00:00Z' },
      ...([['mtm_sc_sapx_v02', 1], ['mtm_sc_samx_v02', -1]] as [string, number][]).map(([file, side]) => (
        { ...bepi(file, [side * 1.157, 0.195, 1.04]), until: '2026-09-03T12:00:00Z', hinge: { at: [1.04, side * 1.157, 0.195], about: 1, by: 1, zero: -90 } as Hinge })),
    ],
    slack: 0.006,
  },
  iss: {
    url: encodeURI(`${REPO}/3D Models/International Space Station (ISS) (D) (IGOAL)/International Space Station (ISS).glb`),
    prepare: assemble,
    without: () => false,
    // The station's own axes: to where it flies, starboard, and to Earth. The file has its true size.
    turn: (p) => p,
    middle: [-4, 0, 3], core: 12,
    published: 1, measure: () => 1,
    widest: 2048,
  },
  webb: {
    url: 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/11ebb4ee043715aefbba6aeec8a61746fad67fa7/3D%20Models/James%20Webb%20Space%20Telescope%20(A)/James%20Webb%20Space%20Telescope%20(A).glb',
    // The flap at its end has three parts side by side. One of them hangs in space four meters away, turned the wrong way. The gap
    // it has left is just as wide, so the one on the other side stands in for it. Within each is a plate that shows through.
    without: (p) => inside(p, 'aft_flap_assy1', 'flap_hinge6') || (inside(p, 'aft_flap_assy2', 'aft_flap_assy3') && /silver_mli/.test(p.material.name)),
    twice: (p) => inside(p, 'aft_flap_assy3'),
    turn: ([x, y, z]) => [x, -z, y],
    middle: [0, 0, 4.2], core: 8,
    // The sunshield from side to side: https://science.nasa.gov/mission/webb/webbs-sunshield/
    published: 14.162, measure: wide(2, (p) => /shld_silv/.test(p.material.name)),
    slack: 0.004,
  },
  tiangong: {
    without: () => false,
    made: makeTiangong,
    turn: (p) => p,
    // Where the modules meet. The wings reach as far ahead of it as behind.
    middle: [0, 0, 0], core: 4.5,
    published: 1, measure: () => 1,
  },
  hubble: {
    url: `${PAGES}/h/Hubble.glb`,
    // An empty cube, and a sticker whose clear parts are blue and white in the file.
    without: (p) => ['transparent', 'NASA_logo'].includes(p.material.name),
    // Its own axes, fig. 5-2 in https://lhea.gsfc.nasa.gov/archive/sm3b/art/pdf/media-guide/sec5.pdf: V1, where it looks, V2, and V3. The star trackers
    // and the half ring of boxes sit at -V3 there, and the cells look to the other side.
    turn: ([x, y, z]) => [y, x, -z],
    middle: [1, 0, 0], core: 6,
    // The main mirror. The file is in meters.
    published: 2.4, measure: (parts) => parts.filter((p) => p.material.name === 'shiny_panel').flatMap((p) => Array.from(p.position).filter((x, i) => i % 3 === 0 && Math.abs(x) < 2)).reduce((most, x) => Math.max(most, Math.abs(x)), 0) * 2,
    // The tube is 10 feet wide and the end behind it 14, by the same guide, and both are 6% too wide in the file. The mirror inside is not. Its panels
    // are too small: https://science.nasa.gov/mission/hubble/observatory/design/electrical-power/
    mend: ([x, y, z]) => {
      const k = along(Math.hypot(x, z), [1.2, 1.2], [1.61, 1.524], [2.26, 2.134]) / (Math.hypot(x, z) || 1)
      return Math.abs(x) < 3.2 ? [x * k, y, z * k] : [along(x * k, [3.14, 3.14], [5.4, 5.74]), (y * 7.1) / 6.64, z]
    },
    // With their arms. Other things on the tube reach out nearly as far.
    hinges: [{ pick: (_, { low, high }) => Math.max(low[0], -high[0]) > (Math.max(-low[1], high[1], -low[2], high[2]) < 0.2 ? 1.4 : 2.6), at: [0, 0, 0], about: 1, by: 1, zero: 0 }],
  },
  mir: {
    url: 'craft-src/mir.glb',
    // The two ships that are docked. Others came and went, at one end or the other.
    without: (p) => p.path.some((n) => /^(Soyuz|Progress)/.test(n)),
    // Its own axes are X, from the front to Kvant, Y, to Kvant-2, and Z, to Priroda. Here they are -x, -y, and z.
    turn: ([x, y, z]) => [-z, -x, y],
    middle: [0, 0, 0], core: 1.1,
    // The core module: https://ntrs.nasa.gov/citations/19950016829, section 2.9.1.
    published: 4.15, measure: () => MIR_WIDTH,
    // The modules around are up to a fifth too short in the file, the panels up to a half, and the docking module by more than that. These lengths are from
    // there and from https://www.nasa.gov/wp-content/uploads/static/history/SP-4225/documentation/mmc/mirfinal.pdf.
    mend: ([x, y, z]) => {
      // Kvant, 5.8 m long, and its panels. They came from Kristall, where they were 36 m from tip to tip.
      if (z > 5) return [x, along(y, [2.14, 2.14], [13.87, 18]), stretch(z, 6.21, 11.31, 12.01)]
      // The one on top of the core.
      if (z > -3.5 && Math.abs(y) < 0.3) return [along(x, [1.6, 1.6], [7.55, 12.2]), y, z]
      // Kvant-2 and Spektr with their panels. A boom leads from the core to Kvant-2.
      if (Math.abs(x) > 2.5) return [along(x, [2.23, 2.23], x > 0 ? [12.19, 13.73] : [12.99, 14.4]), Math.abs(x) > 5.5 ? along(y, [2.2, 2.2], [9.2, 12]) : y, z]
      // The docking module, and Kristall in front of it.
      if (y < -10.79) return [x * 1.58, along(y, [10.79, 13.74], [12.41, 18.44]), (z + 5.71) * 1.58 - 5.71]
      return [x, y < 0 ? along(y, [2.23, 2.23], [9.5, 12.45]) : y, z]
    },
    // The core had no panel on this side, but two larger ones to the left and right, 29.73 m from tip to tip. Those of Kvant-2 were "of a design similar
    // to those", so they stand in for them: figure 2-16 and sections 2.9.1 and 3.6.2 of the first source.
    gone: isMir('below'),
    copies: [
      ...[1, -1].map((side) => ({ pick: (p: Bounds) => mirPart(p) === 'kvant2' && p.low[0] * MIR > 6 && p.high[0] * MIR < 7.4 && (side > 0 ? p.low[1] : -p.high[1]) * MIR > 1, stretch: [1, 1.32, 1] as Vec3, at: [-7.11, side * -0.97, 3.7] as Vec3 })),
      // Until May 1995, Kristall sat across from Kvant-2, with its panels.
      { pick: isMir('kristall'), rows: [[0, 1, 0], [-1, 0, 0], [0, 0, 1]] as Vec3[], from: '1990-06-11T12:00:00Z', until: '1995-05-26T12:00:00Z' },
      { pick: isMir('panel'), at: [-10.8, 0, -14.3], from: '1990-06-11T12:00:00Z', until: '1995-05-17T12:00:00Z' },
      { pick: isMir('later panel'), at: [-10.8, 0, -14.3], from: '1990-06-11T12:00:00Z', until: '1995-05-22T12:00:00Z' },
    ],
    // When each part was where it is here, by the first source until 1994 and by the second one after that. Neither gives hours.
    dated: ([
      ['kvant', '1987-04-12'], ['top', '1987-06-16'], ['kvant2', '1989-12-08'], ['boom', '1991-01-23'], ['mast', '1991-07-27'], ['thrusters', '1992-09-11'], ['short mast', '1993-09-20'], ['panel', '1995-05-22'], ['kristall', '1995-05-26'],
      ['spektr', '1995-06-02'], ['dock', '1995-11-15'], ['later boom', '1996-03-15'], ['priroda', '1996-04-27'], ['later panel', '1996-05-25'],
    ] as const).map(([name, day]) => ({ pick: (_: string[], piece: Bounds) => mirPart(piece) === name, from: `${day}T12:00:00Z` })),
  },
  goes: {
    url: 'https://assets.science.nasa.gov/content/dam/science/missions/goes/spacecraft/3dmodel/GOES-R.glb',
    without: () => false,
    // Its own axes, by figure 2-1 in https://www.ospo.noaa.gov/resources/documents/GOES-RSeriesDataBook.pdf: the panel is on the side of +Y, the boom on that
    // of +X, and the cameras look along +Z.
    turn: ([x, y, z]) => [-x, z, y],
    middle: [0, 3.3, -0.5], core: 3.2,
    // Each of its five panels is 1.357 by 3.923 m, by section 19 there. That is the short side. The long one is 5% too short in the file.
    published: 1.357, measure: (parts) => parts.filter((p) => p.path.at(-1) === 'arrayPanels' && p.material.name === 'aluminum').flatMap((p) => Array.from(p.position).filter((x, i) => i % 3 === 2 && x < 5.25)).reduce(([low, high], x) => [Math.min(low, x), Math.max(high, x)], [9, 0]).reduce((low, high) => high - low),
    mend: ([x, y, z]) => (z < 3.8 ? [x, y, z] : [(x + 0.074) * 1.057 - 0.074, (y + 0.426) * 1.057 - 0.426, z]),
    hinges: [
      // The platform with the two telescopes for the Sun turns with the panel and also up and down, sections 8 and 15. In the file, all of that is rolled by 11.7°.
      {
        pick: (path, { low, high }) => path.includes('SUVI_EXIS') || (path.at(-1) === 'arrayBrace' && low[2] > 2.9 && high[2] < 3.3),
        turn: 2, at: [0.075, 0, -0.43], about: 1, by: 1, zero: 11.7, on: { turn: 1, at: [0, 3.09, -0.548], about: 0, by: -1, zero: 0, on: { at: [0.075, 0, -0.43], about: 1, by: 1, zero: 0 } },
      },
      { pick: (path) => path.includes('arrayGimble'), at: [0.075, 0, -0.43], about: 1, by: 1, zero: 11.7 },
    ],
  },
  chandra: {
    url: model('Chandra X-ray Observatory'),
    // An empty cube.
    without: (p) => p.material.name === '',
    // Where it looks, along its own X axis, and -Y and -Z: "preferentially oriented with the Sun on the -Z side", https://cxc.harvard.edu/proposer/POG/html/chap3.html.
    turn: ([x, y, z]) => [-x, -z, -y],
    middle: [-3.8, 0, 0], core: 6,
    // The panels, from tip to tip: https://chandra.harvard.edu/about/specs.html
    published: 19.5, measure: wide(2, () => true),
    hinges: [{ pick: (_, { low, high }) => low[2] > 1.82 || high[2] < -1.82, at: [0, 0, 0.25], about: 1, by: 1, zero: -40 }],
  },
}

/** Splits a part into pieces that hang together, and tells for each triangle which one it belongs to. */
function piecesOf({ position, index }: Part) {
  const [place, up] = [new Map<string, number>(), [] as number[]]
  const spot = Array.from({ length: position.length / 3 }, (_, i) => {
    const key = [0, 1, 2].map((c) => Math.round(position[i * 3 + c] * 2000)).join()
    if (!place.has(key)) up.push(place.size), place.set(key, place.size)
    return place.get(key)!
  })
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])))
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) up[root(spot[index[i]])] = root(spot[index[i + k]])
  const bounds = new Map<number, Bounds>()
  spot.forEach((s, i) => {
    const p = Array.from(position.subarray(i * 3, i * 3 + 3)) as Vec3
    const b = bounds.get(root(s))
    bounds.set(root(s), { low: p.map((x, c) => Math.min(x, b?.low[c] ?? x)) as Vec3, high: p.map((x, c) => Math.max(x, b?.high[c] ?? x)) as Vec3 })
  })
  return Array.from({ length: index.length / 3 }, (_, i) => bounds.get(root(spot[index[i * 3]]))!)
}

/** Makes each rod of a part as long as it should be. It keeps its foot, its direction, and its thickness. */
function lengthen(p: Part, meters: number): Part {
  const position = p.position.slice()
  const bounds = piecesOf(p)
  const ends = (b: Bounds) => {
    const corners = [...new Set(p.index.filter((_, i) => bounds[Math.floor(i / 3)] === b))]
    const at = (c: number) => Array.from(p.position.subarray(c * 3, c * 3 + 3)) as Vec3
    const sorted = corners.toSorted((c, d) => length(at(c)) - length(at(d)))
    const foot = at(sorted[0])
    const way = sub(at(sorted.at(-1)!), foot)
    const more = scale(unit(way), meters / length(way) - 1)
    for (const c of corners) at(c).forEach((x, a) => { position[c * 3 + a] = x + more[a] * dot(sub(at(c), foot), unit(way)) })
  }
  new Set(bounds).forEach(ends)
  return { ...p, position }
}

/** No picture is wider, in pixels. Even up close, none is seen larger. */
const WIDEST = 1024

const spotOf = ({ position, index }: Part, i: number) => [0, 1, 2].map((a) => (position[index[i] * 3 + a] + position[index[i + 1] * 3 + a] + position[index[i + 2] * 3 + a]) / 3) as Vec3

const moment = (date?: string) => date && Number(fromUnix(Date.parse(date) / 1000).toFixed(6))
const lookOf = ({ color }: Material, metal: number, rough: number) => [...color, metal, rough].map((x) => Number(x.toFixed(3)))
/** Metal or not, four steps of how rough, and five of each color: finer ones could hardly be told apart, and each needs corners of its own. */
const STEPS = { metal: 1, rough: 4, color: 5 }
const linear = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)

/** Whether its server only lets people in. */
const byHand = ({ url }: Source) => url !== undefined && !url.startsWith('https:')
const [NO_STRETCH, NO_WAY]: Vec3[] = [[1, 1, 1], [0, 0, 0]]
const NO_TURN: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

async function build(id: ModelId) {
  const source = SOURCES[id]
  const file = source.url ? await (byHand(source) ? readFile(source.url) : download(source.url)) : null
  const read: { parts: Placed[]; pictures: Buffer[] } = !file ? { parts: [], pictures: [] } : source.url!.endsWith('.stl') ? { parts: [readStl(file, bare(GRAY))], pictures: [] } : await readGlb(file)
  const { parts: all, pictures } = source.prepare ? await source.prepare(read) : read
  let parts: Placed[] = all.filter((p) => !source.without(p))
  const mirrored = (values: Float32Array) => values.map((x, i) => (i % 3 === 2 ? -x : x))
  if (source.twice) parts.push(...parts.filter(source.twice).map((p) => ({ ...p, position: mirrored(p.position), normal: mirrored(p.normal) })))
  const size = source.published / source.measure(parts)
  const { rods, mend, more = [], paint: painted = {} } = source
  if (rods) parts = parts.map((p) => (rods.pick(p) ? lengthen(p, rods.length / size) : p))
  if (mend) for (const { position } of parts) for (let i = 0; i < position.length; i += 3) position.set(scale(mend(scale(Array.from(position.subarray(i, i + 3)) as Vec3, size)), 1 / size), i)
  /** When each part is there that has come from somewhere else. */
  const times = new Map<Part, { from?: string; until?: string; hinge?: Hinge }>(source.prepare && !source.dated ? parts.map((p) => [p, p]) : [])
  for (const { url, scale: units, rows, at = [0, 0, 0] as Vec3, pick, color, from, until, hinge } of more) {
    const file = await download(url)
    const part = url.endsWith('.stl') ? readStl(file, bare(color)) : partOf(readShape(file), bare(color))
    const turned = (from: Float32Array, factor: number, to: Vec3) => from.map((_, i) => {
      const [k, c] = [i % 3, i - (i % 3)]
      return (rows ? from[c] * rows[k][0] + from[c + 1] * rows[k][1] + from[c + 2] * rows[k][2] : from[i]) * factor + to[k]
    })
    let { index } = part
    if (pick) {
      const pieces = piecesOf(part)
      index = index.filter((_, i) => pick(pieces[Math.floor(i / 3)]))
      if (!index.length) throw new Error(`Nothing of ${url} was picked`)
    }
    const own = { ...part, index, position: turned(part.position, units, at), normal: turned(part.normal, 1, [0, 0, 0]) }
    parts.push(own)
    times.set(own, { from, until, hinge })
  }
  for (const { part, ...when } of source.made?.() ?? []) parts.push(part), times.set(part, when)
  const { gone, copies = [] } = source
  for (const p of gone || copies.length ? parts.filter((p) => !times.has(p)) : []) {
    const pieces = piecesOf(p)
    const only = (pick: (piece: Bounds) => boolean) => p.index.filter((_, i) => pick(pieces[Math.floor(i / 3)]))
    for (const { pick, stretch = NO_STRETCH, rows = NO_TURN, at = NO_WAY, from, until } of copies) {
      const index = only(pick)
      if (!index.length) continue
      const moved = (values: Float32Array, factor: Vec3, to: Vec3) => values.map((_, i) => rows[i % 3].reduce((sum, r, a) => sum + r * values[i - (i % 3) + a] * factor[a], to[i % 3]))
      // Where a surface is stretched, its directions shrink.
      const normal = moved(p.normal, stretch.map((x) => 1 / x) as Vec3, NO_WAY)
      for (let i = 0; i < normal.length; i += 3) normal.set(unit([normal[i], normal[i + 1], normal[i + 2]]), i)
      const copy = { ...p, index, position: moved(p.position, stretch, scale(at, 1 / size)), normal }
      parts.push(copy)
      times.set(copy, { from, until })
    }
    if (gone) p.index = only((piece) => !gone(piece))
  }
  const files = new Map<string, string>()
  /** Two materials can use the same picture. */
  const picture = async (at: number | undefined, dents: boolean) => {
    if (at === undefined) return undefined
    const key = pictures[at].toString('base64')
    if (!files.has(key)) {
      const name = `craft-${id}-${files.size + 1}`
      files.set(key, name)
      await sharp(pictures[at]).removeAlpha().resize({ width: source.widest ?? WIDEST, height: source.widest ?? WIDEST, fit: 'inside', withoutEnlargement: true }).webp({ quality: dents ? 90 : 84 }).toFile(`src/textures/${name}.webp`)
    }
    return files.get(key)!
  }

  // The solar cells of some repeat their picture more often than there is room for in the finest steps.
  const steps = parts.some((p) => (p.material.picture ?? p.material.dents) !== undefined && !source.bake?.(p) && p.uv?.some((x) => Math.abs(x) >= 32767 / UV_STEPS)) ? UV_STEPS / 4 : UV_STEPS

  // Corners that agree in everything are one. Triangles come together by what is drawn at once.
  const looks: number[][] = []
  // What is drawn at once: everything with the same pictures that is there at the same time.
  const groups = new Map<string, { part: Omit<HullPart, 'triangles' | 'tall' | 'far'>; corners: Map<string, number>; places: number[]; facing: number[]; uv: number[]; look: number[]; index: number[] }>()
  /** With its place around the middle, in km. */
  const placed = ({ turn, on, at, about, below, by, zero }: Hinge): Hinge => ({
    ...(turn && { turn }), ...(on && { on: placed(on) }), at: at.map((x, a) => Number((((x - source.middle[a]) * size) / 1000).toPrecision(5))), about, ...(below !== undefined && { below }), by, zero,
  })
  const known = (look: number[]) => {
    const at = looks.findIndex((l) => l.join() === look.join())
    return at < 0 ? looks.push(look) - 1 : at
  }
  for (const p of parts) {
    const { metal, rough, gloss, name } = p.material
    if (painted[name]) p.material = { ...p.material, color: painted[name] }
    const plain = known(lookOf(p.material, metal, rough))
    const open = (at?: number) => (at === undefined ? null : sharp(pictures[at]).removeAlpha().toColorspace('srgb').raw().toBuffer({ resolveWithObject: true }))
    const baked = source.bake?.(p) ?? false
    const [shine, paint] = [await open(gloss), baked ? await open(p.material.picture) : null]
    /** What the pictures say about the gloss, and the color if that is all there is to see, on average over a triangle. */
    const lookAt = (i: number) => {
      if (!shine && !paint) return plain
      const [a, b, c] = [0, 1, 2].map((k) => Array.from(p.uv!.subarray(p.index[i + k] * 2, p.index[i + k] * 2 + 2)))
      const mean = ({ data, info: { width, height, channels } }: NonNullable<typeof shine>) => {
        // As many samples as it covers pixels, but no more than 300. Their number along an edge is odd, so that they do not keep step with a pattern.
        const pixels = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) * width * height / 2
        const n = 2 * Math.min(8, Math.ceil(Math.sqrt(pixels) / 2)) + 1
        const sum = [0, 0, 0]
        for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
          // The other half of the square belongs to the triangle that mirrors this one.
          const [s, t] = [(j + 0.5) / n, (k + 0.5) / n]
          const [q, r] = s + t > 1 ? [1 - s, 1 - t] : [s, t]
          const [u, v] = [0, 1].map((d) => a[d] + (b[d] - a[d]) * q + (c[d] - a[d]) * r)
          const spot = (Math.min(height - 1, Math.floor((v - Math.floor(v)) * height)) * width + Math.min(width - 1, Math.floor((u - Math.floor(u)) * width))) * channels
          for (let d = 0; d < 3; d++) sum[d] += data[spot + d] / 255 / n / n
        }
        return sum as Vec3
      }
      const [, r, m] = shine ? mean(shine).map((x, d) => [x, Math.round(x * STEPS.rough) / STEPS.rough, Math.round(x * STEPS.metal) / STEPS.metal][d]) : [1, 1, 1]
      const paintOf = (seen: Vec3) => (source.palette ? source.palette.map((c) => scale(c, 1 / 255)).reduce((a, b) => (length(sub(b, seen)) < length(sub(a, seen)) ? b : a)) : seen.map((x) => Math.round(x * STEPS.color) / STEPS.color))
      const color = paint ? paintOf(mean(paint)).map((x, d) => linear(x) * p.material.color[d]) : p.material.color
      return known(lookOf({ ...p.material, color }, metal * m, rough * Math.max(0.25, r)))
    }
    const pieces = (source.dated || source.hinges) && piecesOf(p)
    const [colors, dents] = baked ? [] : [await picture(p.material.picture, false), await picture(p.material.dents, true)]
    for (let i = 0; i < p.index.length; i += 3) {
      const dated = times.get(p) ?? (pieces && source.dated?.find((d) => d.pick(p.path, pieces[i / 3], spotOf(p, i))))
      const hinge = times.get(p)?.hinge ?? (pieces && source.hinges?.find((h) => h.pick(p.path, pieces[i / 3], name)))
      const part = { ...(colors && { picture: colors }), ...(dents && { dents, deep: p.material.deep }), ...(dated?.from && { from: moment(dated.from) as number }), ...(dated?.until && { until: moment(dated.until) as number }), ...(hinge && { hinge: placed(hinge) }) }
      const key = JSON.stringify(part)
      if (!groups.has(key)) groups.set(key, { part, corners: new Map(), places: [], facing: [], uv: [], look: [], index: [] })
      const g = groups.get(key)!
      const at = lookAt(i)
      const corners = [0, 1, 2].map((k) => {
        const c = p.index[i + k]
        const take = (from: Float32Array) => source.turn(Array.from(from.subarray(c * 3, c * 3 + 3)) as Vec3)
        const place = take(p.position).map((x, a) => (x - source.middle[a]) * size)
        const facing = take(p.normal).map((x) => Math.round(x * 127))
        const uv = colors || dents ? Array.from(p.uv!.subarray(c * 2, c * 2 + 2), (x) => Math.round(x * steps)) : [0, 0]
        const name = [...place.map((x) => Math.round(x * 1e4)), ...facing, ...uv, at].join()
        if (!g.corners.has(name)) {
          g.corners.set(name, g.corners.size)
          g.places.push(...place), g.facing.push(...facing), g.uv.push(...uv), g.look.push(at)
        }
        return g.corners.get(name)!
      })
      if (new Set(corners).size === 3) g.index.push(...corners)
    }
  }

  const packed = [...groups.values()].map((g) => ({ part: g.part, ...(!source.slack ? g : g.part.picture || g.part.dents ? thinner(g, source.slack, steps) : simpler(g, source.slack)) }))

  // All corners in the order in which triangles use them for the first time.
  const [places, facing, uv, look, codes]: number[][] = [[], [], [], [], []]
  let next = 0
  const firsts: number[] = []
  for (const g of packed) {
    firsts.push(next)
    const order = new Map<number, number>()
    for (const c of Array.from(g.index)) {
      if (order.has(c)) codes.push(next - order.get(c)!)
      else {
        codes.push(0)
        order.set(c, next++)
        places.push(...g.places.slice(c * 3, c * 3 + 3)), facing.push(...g.facing.slice(c * 3, c * 3 + 3)), uv.push(...g.uv.slice(c * 2, c * 2 + 2)), look.push(g.look[c])
      }
    }
  }
  // A joint can swing something farther out than it is in the file, along the two axes across its own.
  const swung = packed.map(({ part: { hinge } }, g) => {
    let far = 0
    for (let i = firsts[g]; i < (firsts[g + 1] ?? next); i++) {
      const [middle, spare] = [places.slice(i * 3, i * 3 + 3), [0, 0, 0]]
      for (let joint = hinge; joint; joint = joint.on) {
        const across = [(joint.about + 1) % 3, (joint.about + 2) % 3]
        const turning = Math.hypot(...across.map((k) => Math.abs(middle[k] - joint!.at[k] * 1000) + spare[k]))
        for (const k of across) middle[k] = joint.at[k] * 1000, spare[k] = turning
      }
      far = Math.max(far, ...middle.map((x, k) => Math.abs(x) + spare[k]))
    }
    return far
  })
  const far = Math.max(...swung)
  const step = Number((far / 32767 / 1000).toPrecision(6))
  let reach = 0
  for (let i = 0; i < places.length; i += 3) reach = Math.max(reach, Math.hypot(places[i], places[i + 1], places[i + 2]))
  /** Each number as the difference from the one before of its kind. What does not fit begins again from the other side. */
  const rows = (values: number[], width: number, Kind: Int16ArrayConstructor | Int8ArrayConstructor | Uint8ArrayConstructor) =>
    Buffer.from(new Kind(Array.from({ length: values.length }, (_, i) => {
      const [row, c] = [i % next, Math.floor(i / next)]
      return values[row * width + c] - (row ? values[(row - 1) * width + c] : 0)
    })).buffer)
  if (uv.some((x) => Math.abs(x) > 32767)) throw new Error('A picture repeats too often')
  const packedFile = gzipSync(Buffer.concat([
    Buffer.from(Uint32Array.from(codes).buffer), rows(places.map((x) => Math.round(x / 1000 / step)), 3, Int16Array), rows(uv, 2, Int16Array), rows(facing, 3, Int8Array), rows(look, 1, Uint8Array),
  ]), { level: 9 })
  await writeFile(`src/data/craft-${id}.bin`, packedFile)
  const info: HullInfo = {
    corners: next, step, core: Number((source.core * size / 1000).toPrecision(4)), reach: Number((reach / 1000).toPrecision(4)), ...(source.frame && { frame: source.frame / 1000 }), ...(steps !== UV_STEPS && { steps }), looks,
    parts: packed.map((g) => {
      const { along = 1 } = source
      const tall = Array.from(g.index).reduce(([low, high], c) => [Math.min(low, g.places[c * 3 + along]), Math.max(high, g.places[c * 3 + along])], [Infinity, -Infinity])
      const far = Array.from(g.index).reduce((most, c) => Math.max(most, Math.hypot(g.places[c * 3], g.places[c * 3 + 1], g.places[c * 3 + 2])), 0)
      return { triangles: g.index.length / 3, ...g.part, tall: tall.map((x) => Number((x / 1000).toPrecision(3))) as [number, number], far: Number((far / 1000).toPrecision(3)) }
    }),
  }
  console.log(id.padEnd(8), `${codes.length / 3} of ${parts.reduce((n, p) => n + p.index.length / 3, 0)} triangles, ${next} corners, ${packed.length} parts, ${(packedFile.length / 1024).toFixed(0)} KB, ${files.size} pictures, sized by ${size.toFixed(4)}, reaches ${reach.toFixed(1)} m`)
  return info
}

const wanted = process.argv.slice(2) as ModelId[]
const out = 'src/data/craft.json'
const kept = JSON.parse(await readFile(out, 'utf8')) as Record<ModelId, HullInfo>
for (const id of Object.keys(SOURCES) as ModelId[]) {
  if (wanted.length && !wanted.includes(id)) continue
  const source = SOURCES[id]
  if (byHand(source) && !existsSync(source.url!)) {
    const missing = `${source.url} is missing. Its server does not let scripts in, see docs/data.md for where to download it.`
    if (wanted.length || !kept[id]) throw new Error(missing)
    console.log(id.padEnd(8), `stays as it is: ${missing}`)
    continue
  }
  kept[id] = await build(id)
}
// Always in the same order, and with one line for each part and each look, so that a change can be read.
const sorted = Object.fromEntries((Object.keys(SOURCES) as ModelId[]).filter((id) => kept[id]).map((id) => [id, kept[id]]))
await writeFile(out, `${JSON.stringify(sorted, null, 1).replace(/\[[^[\]{}]*\]/g, (list) => list.replace(/\s+/g, ' '))}\n`)
