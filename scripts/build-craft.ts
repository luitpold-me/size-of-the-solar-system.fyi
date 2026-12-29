/**
 * Packs models of spacecraft by NASA and ESA for the browser: in one frame, at their true size, and without details that are
 * smaller than a few millimeters. `node scripts/build-craft.ts webb` builds only this one.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import sharp from 'sharp'
// @ts-expect-error It comes with three.js, but without types.
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'
import type { ModelId } from '../src/bodies.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { UV_STEPS, type Hinge, type HullInfo, type HullPart } from '../src/hull.ts'
import { cross } from '../src/elements.ts'
import { add, dot, length, scale, sub, unit } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { download } from './download.ts'
import { readGlb, type Material, type Part } from './glb.ts'
import { readShape } from './dsk.ts'
import { partOf, readStl } from './stl.ts'
import { makeTiangong, type Made } from './tiangong.ts'

type Bounds = { low: Vec3; high: Vec3 }
interface Source {
  /** None if it is put together from `more` alone. */
  url?: string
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
  /** Colors that went wrong on the way into the file, by the name of the material. */
  paint?: Record<string, number[]>
  /** Moves what is too long or too short to where it belongs, in meters along the axes of the model. */
  mend?: (p: Vec3) => Vec3
  /** Whose picture shows hardly more than plain colors. Each triangle takes the one in its middle, and there is no picture. */
  bake?: (p: Part) => boolean
  /** What turns against the rest. The place is in our axes, in meters of the model. */
  hinges?: (Hinge & { pick: (path: string[], piece: Bounds, name: string) => boolean })[]
  /** Rods that are too short: which part, and their published length in meters. */
  rods?: { pick: (p: Part) => boolean; length: number }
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
/** The parts of Galileo's main antenna, on both sides of the day on which it got stuck. The dish below it is a sunshade, and stays. */
const upFront = ({ low, high }: Bounds) => low[2] > 1.24 && Math.max(high[0], high[1], -low[0], -low[1]) < 1.35
const AROUND: Vec3[] = [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]
const [MESH, FOLDED] = [[0.706, 0.4, 0.047], ({ low, high }: Bounds) => high[2] - low[2] > 2]
/** What is known of a file without colors. */
const GRAY = [0.4, 0.4, 0.4]
const bare = (color: number[]): Material => ({ name: '', color, metal: 0, rough: 0.7, deep: 1 })
/** ESA's shape files are in km, each part in a frame of its own. The turns and places are from ESA's kernels in the folders beside them, in meters. */
const esa = (mission: string, file: string, at: Vec3, rows?: Vec3[]) => ({ url: `https://spiftp.esac.esa.int/data/SPICE/${mission}/kernels/dsk/${file}.bds`, scale: 1000, at, rows, color: GRAY })
const juice = (file: string, at: Vec3, rows?: Vec3[]) => esa('JUICE', `juice_sc_${file}`, at, rows)
const bepi = (file: string, at: Vec3, rows?: Vec3[]) => esa('BEPICOLOMBO', `bc_${file}`, at, rows)
const SOURCES: Partial<Record<ModelId, Source>> = {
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

/** Faces that meet at a larger angle than this have an edge between them, and look round otherwise. Its cosine. */
const EDGE = Math.cos((35 * Math.PI) / 180)
interface Net { places: number[]; facing: number[]; uv: number[]; look: number[]; index: ArrayLike<number> }
/**
 * Fewer triangles. Most of them stay within `slack` meters of where the surface was, but that is an estimate and no limit. In the file, nearly every triangle
 * has corners of its own, and holes between them would stay. So first only the places count, and then they get new directions.
 */
function simpler({ places, look, index }: Net, slack: number): Net {
  const [spots, at] = [new Map<string, number>(), [] as number[]]
  const [points, looks]: number[][] = [[], []]
  look.forEach((l, i) => {
    const place = places.slice(i * 3, i * 3 + 3)
    // Two colors stay apart.
    const key = [...place.map((x) => Math.round(x * 1e4)), l].join()
    if (!spots.has(key)) spots.set(key, spots.size), points.push(...place), looks.push(l)
    at.push(spots.get(key)!)
  })
  const joined = Uint32Array.from(index, (i) => at[i])
  const kept = MeshoptSimplifier.simplify(joined, Float32Array.from(points), 3, 0, slack, ['ErrorAbsolute'])[0] as Uint32Array
  const faces: Vec3[] = []
  const around = new Map<number, number[]>()
  for (let i = 0; i < kept.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => points.slice(kept[i + k] * 3, kept[i + k] * 3 + 3) as Vec3)
    // As long as the triangle is large, so that large ones count more.
    faces.push(cross(sub(b, a), sub(c, a)))
    for (const k of [0, 1, 2]) around.set(kept[i + k], [...(around.get(kept[i + k]) ?? []), i / 3])
  }
  const out = { places: [] as number[], facing: [] as number[], uv: [] as number[], look: [] as number[], index: [] as number[] }
  const corners = new Map<string, number>()
  kept.forEach((c, i) => {
    const face = faces[Math.floor(i / 3)]
    const sum = around.get(c)!.map((f) => faces[f]).filter((f) => dot(f, face) >= EDGE * length(f) * length(face)).reduce(add, [0, 0, 0])
    const facing = scale(sum, 127 / (length(sum) || 1)).map(Math.round)
    const key = [c, ...facing].join()
    if (!corners.has(key)) corners.set(key, corners.size), out.places.push(...points.slice(c * 3, c * 3 + 3)), out.facing.push(...facing), out.uv.push(0, 0), out.look.push(looks[c])
    out.index.push(corners.get(key)!)
  })
  return out
}

/**
 * The same for what has pictures. They stay in place, because corners are only left out and never moved or joined. How the
 * light falls and what the pictures show count like lengths: a picture that slips by a hundredth of its width is as bad as `slack`.
 */
function thinner(net: Net, slack: number, steps: number): Net {
  const count = net.look.length
  const extra = Float32Array.from({ length: count * 5 }, (_, i) => {
    const [c, k] = [Math.floor(i / 5), i % 5]
    return k < 3 ? net.facing[c * 3 + k] / 127 : net.uv[c * 2 + k - 3] / steps
  })
  const extent = MeshoptSimplifier.getScale(Float32Array.from(net.places), 3) as number
  const [bend, slip] = [slack / 0.5 / extent, slack / 0.01 / extent]
  const index = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(net.index), Float32Array.from(net.places), 3, extra, 5, [bend, bend, bend, slip, slip], null, 0, slack / extent, [])[0] as Uint32Array
  return { ...net, index }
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

async function build(id: ModelId) {
  const source = SOURCES[id]!
  const { parts: all, pictures } = !source.url ? { parts: [], pictures: [] } : source.url.endsWith('.stl') ? { parts: [readStl(await download(source.url), bare(GRAY))], pictures: [] } : await readGlb(await download(source.url))
  let parts = all.filter((p) => !source.without(p))
  const mirrored = (values: Float32Array) => values.map((x, i) => (i % 3 === 2 ? -x : x))
  if (source.twice) parts.push(...parts.filter(source.twice).map((p) => ({ ...p, position: mirrored(p.position), normal: mirrored(p.normal) })))
  const size = source.published / source.measure(parts)
  const { rods, mend, more = [], paint: painted = {} } = source
  if (rods) parts = parts.map((p) => (rods.pick(p) ? lengthen(p, rods.length / size) : p))
  if (mend) for (const { position } of parts) for (let i = 0; i < position.length; i += 3) position.set(scale(mend(scale(Array.from(position.subarray(i, i + 3)) as Vec3, size)), 1 / size), i)
  /** When each part is there that has come from somewhere else. */
  const times = new Map<Part, { from?: string; until?: string; hinge?: Hinge }>()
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
  const files = new Map<string, string>()
  /** Two materials can use the same picture. */
  const picture = async (at: number | undefined, dents: boolean) => {
    if (at === undefined) return undefined
    const key = pictures[at].toString('base64')
    if (!files.has(key)) {
      const name = `craft-${id}-${files.size + 1}`
      files.set(key, name)
      await sharp(pictures[at]).removeAlpha().resize({ width: WIDEST, height: WIDEST, fit: 'inside', withoutEnlargement: true }).webp({ quality: dents ? 90 : 84 }).toFile(`src/textures/${name}.webp`)
    }
    return files.get(key)!
  }

  // The solar cells of some repeat their picture more often than there is room for in the finest steps.
  const steps = parts.some((p) => (p.material.picture ?? p.material.dents) !== undefined && !source.bake?.(p) && p.uv?.some((x) => Math.abs(x) >= 32767 / UV_STEPS)) ? UV_STEPS / 4 : UV_STEPS

  // Corners that agree in everything are one. Triangles come together by what is drawn at once.
  const looks: number[][] = []
  // What is drawn at once: everything with the same pictures that is there at the same time.
  const groups = new Map<string, { part: Omit<HullPart, 'triangles' | 'tall'>; corners: Map<string, number>; places: number[]; facing: number[]; uv: number[]; look: number[]; index: number[] }>()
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
      const read = ({ data, info: { width, height, channels } }: NonNullable<typeof shine>, steps: number[]) => {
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
        return steps.map((n, d) => Math.round(sum[d] * n) / n)
      }
      const [, r, m] = shine ? read(shine, [1, STEPS.rough, STEPS.metal]) : [1, 1, 1]
      const color = paint ? read(paint, [STEPS.color, STEPS.color, STEPS.color]).map((x, d) => linear(x) * p.material.color[d]) : p.material.color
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
  for (const g of packed) {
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
  const far = places.reduce((most, x) => Math.max(most, Math.abs(x)), 0)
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
  const file = gzipSync(Buffer.concat([
    Buffer.from(Uint32Array.from(codes).buffer), rows(places.map((x) => Math.round(x / 1000 / step)), 3, Int16Array), rows(uv, 2, Int16Array), rows(facing, 3, Int8Array), rows(look, 1, Uint8Array),
  ]), { level: 9 })
  await writeFile(`src/data/craft-${id}.bin`, file)
  const info: HullInfo = {
    corners: next, step, core: Number((source.core * size / 1000).toPrecision(4)), reach: Number((reach / 1000).toPrecision(4)), ...(source.frame && { frame: source.frame / 1000 }), ...(steps !== UV_STEPS && { steps }), looks,
    parts: packed.map((g) => {
      const tall = Array.from(g.index).reduce(([low, high], c) => [Math.min(low, g.places[c * 3 + 1]), Math.max(high, g.places[c * 3 + 1])], [Infinity, -Infinity])
      return { triangles: g.index.length / 3, ...g.part, tall: tall.map((x) => Number((x / 1000).toPrecision(3))) as [number, number] }
    }),
  }
  console.log(id.padEnd(8), `${codes.length / 3} of ${parts.reduce((n, p) => n + p.index.length / 3, 0)} triangles, ${next} corners, ${packed.length} parts, ${(file.length / 1024).toFixed(0)} KB, ${files.size} pictures, sized by ${size.toFixed(4)}, reaches ${reach.toFixed(1)} m`)
  return info
}

await MeshoptSimplifier.ready
const wanted = process.argv.slice(2) as ModelId[]
const out = 'src/data/craft.json'
const kept = wanted.length ? JSON.parse(await readFile(out, 'utf8')) as Record<ModelId, HullInfo> : {} as Record<ModelId, HullInfo>
for (const id of Object.keys(SOURCES) as ModelId[]) if (!wanted.length || wanted.includes(id)) kept[id] = await build(id)
// Always in the same order, and with one line for each part and each look, so that a change can be read.
const sorted = Object.fromEntries((Object.keys(SOURCES) as ModelId[]).filter((id) => kept[id]).map((id) => [id, kept[id]]))
await writeFile(out, `${JSON.stringify(sorted, null, 1).replace(/\[[^[\]{}]*\]/g, (list) => list.replace(/\s+/g, ' '))}\n`)
