/**
 * The Chinese space station Tiangong, put together from measurements. No free model of it is complete and has a clear license.
 *
 * [1] Wang, Zhang, and Wang 2023, Design and Application Prospect of China's Tiangong Space Station, https://doi.org/10.34133/space.0035.
 *     They work for its builder, the China Academy of Space Technology. Figures 2 to 4 show the modules from the side, with lengths.
 * [2] A photo that the crew of Shenzhou-16 took from above on October 30, 2023, 1,920 pixels wide in https://www.space.com/china-tiangong-space-station-shenzhou-16-photos,
 *     with the ground far below. Both labs are 17.9 m long, which makes 20.15 pixels a meter across the direction of flight. The hatch on top of the
 *     node, the platforms, and the wings of Tianhe agree that it was taken from 18.5° behind the vertical, so along the flight it is 19.1.
 *     The wings were turned 9° out of the picture: with 20.0 pixels a meter along them, they have the published span, and those of Tianhe the width of figure 2.
 *
 * In meters. The zero is the middle of the ball in which all modules meet, x points where it flies, y to starboard, and z toward Earth. That the end with
 * the ball leads, and which port faces Earth, follows from the Chinese standard for its axes, GB/T 42042-2022, whose first page is translated in
 * https://www.chinesestandard.net/PDF/English.aspx/GBT42042-2022.
 * Left out is what these pictures do not show from two sides, or what moves: robot arms, antennas, gyroscopes, engines, handrails, and small boxes.
 *
 * Its joints, by `turn`, in degrees. At 0, the cells of all wings look straight away from Earth. `sun` is the direction to the Sun, of length 1.
 *   0  the wings of both labs around the long axis of the labs, from -z toward x: atan2(sun.x, -sun.z)
 *   1  the same wings around their own long axis, all toward y: asin(sun.y)
 *   2  the wings of Tianhe around their long axis, the only one they have: atan2(sun.x, -sun.z)
 *   3  like 0, but of a lab at the port in front, whose long axis is x: from -z toward y: atan2(sun.y, -sun.z)
 *   4  like 1, of the same lab, all toward x: asin(sun.x)
 */
import type { Vec3 } from '../src/ephemeris.ts'
import type { Hinge } from '../src/hull.ts'
import { cross } from '../src/elements.ts'
import { add, dot, scale, sub, unit } from '../src/system.ts'
import type { Material, Part } from './glb.ts'

export interface Made { part: Part; from?: string; until?: string; hinge?: Hinge }

/**
 * Nobody has measured the colors, so there are only grays, in the order of brightness that the photo shows: the white outer shell, the cloth around
 * everything else, metal, the back and the edges of the wings, the seams between the cells, and the cells. None of it shines more
 * than the rest, because that is not known either.
 */
const gray = (name: string, light: number): Material => ({ name, color: [light, light, light], metal: 0, rough: 0.7, deep: 1 })
const [SHELL, CLOTH, METAL, BACK, SEAM, CELLS] = [gray('shell', 0.8), gray('cloth', 0.5), gray('metal', 0.35), gray('back', 0.15), gray('seam', 0.09), gray('cells', 0.03)]

/** Corners around what is round. */
const SIDES = 40
/** From the axes of a module to those of the station. */
type Place = (p: Vec3) => Vec3
/** Collects flat faces, by material. */
class Shape {
  private readonly faces = new Map<Material, { position: number[]; normal: number[] }>()

  /** Corners in a row around it, and which way each of them faces. */
  face(material: Material, corners: Vec3[], facing: Vec3[]) {
    if (!this.faces.has(material)) this.faces.set(material, { position: [], normal: [] })
    const { position, normal } = this.faces.get(material)!
    for (let i = 2; i < corners.length; i++) for (const k of [0, i - 1, i]) position.push(...corners[k]), normal.push(...facing[k])
  }

  flat(material: Material, corners: Vec3[], facing: Vec3) {
    this.face(material, corners, corners.map(() => facing))
  }

  /** A block between two corners. */
  block(material: Material, low: Vec3, high: Vec3) {
    for (const axis of [0, 1, 2]) for (const side of [low, high]) {
      const [b, c] = [(axis + 1) % 3, (axis + 2) % 3]
      const corner = (p: Vec3, q: Vec3) => { const out: Vec3 = [0, 0, 0]; out[axis] = side[axis], out[b] = p[b], out[c] = q[c]; return out }
      const facing: Vec3 = [0, 0, 0]
      facing[axis] = side === high ? 1 : -1
      this.flat(material, [corner(low, low), corner(high, low), corner(high, high), corner(low, high)], facing)
    }
  }

  /** A plate with this outline, thick downward. */
  plate(material: Material, outline: Vec3[], down: Vec3) {
    const below = outline.map((p) => add(p, down))
    this.flat(material, outline, scale(unit(down), -1))
    this.flat(material, below, unit(down))
    outline.forEach((p, i) => {
      const next = (i + 1) % outline.length
      const out = unit(cross(sub(outline[next], p), down))
      this.flat(material, [p, outline[next], below[next], below[i]], out)
    })
  }

  /**
   * What is round about the first axis: rows of how far along and how far from the axis. `open` leaves a gap on both ends of the third axis, this far to
   * each side, in radians.
   */
  round(material: Material, rows: [along: number, radius: number][], open = 0) {
    const angles = Array.from({ length: SIDES + 1 }, (_, i) => (i * 2 * Math.PI) / SIDES)
    const arcs = open ? [0, Math.PI].map((from) => Array.from({ length: SIDES / 2 + 1 }, (_, i) => from + open + (i * (Math.PI - 2 * open)) / (SIDES / 2))) : [angles]
    /** Which way each stretch faces: along the axis, and away from it. */
    const faces = rows.slice(1).map(([b, q], i) => unit([rows[i][1] - q, b - rows[i][0], 0]))
    /** Stretches that meet at less than 25° look round. */
    const soft = (i: number, k: number) => (faces[k] && dot(faces[i], faces[k]) > 0.906 ? unit(add(faces[i], faces[k])) : faces[i])
    faces.forEach((_, i) => {
      const [from, to] = [rows[i], rows[i + 1]]
      const [first, last] = [soft(i, i - 1), soft(i, i + 1)]
      const at = ([along, radius]: ArrayLike<number> & Iterable<number>, angle: number): Vec3 => [along, radius * Math.sin(angle), radius * Math.cos(angle)]
      for (const arc of arcs) for (let k = 1; k < arc.length; k++) {
        const [s, t] = [arc[k - 1], arc[k]]
        this.face(material, [at(from, s), at(to, s), at(to, t), at(from, t)], [at(first, s), at(last, s), at(last, t), at(first, t)])
      }
    })
  }

  parts(name: string, place: Place): Part[] {
    const zero = place([0, 0, 0])
    const turned = (from: number[], to: Place) => Float32Array.from(from.flatMap((_, i) => (i % 3 ? [] : to(from.slice(i, i + 3) as Vec3))))
    return [...this.faces].map(([material, { position, normal }]) => ({
      path: [name], material, position: turned(position, place), normal: turned(normal, (p) => sub(place(p), zero)), index: Uint32Array.from({ length: position.length / 3 }, (_, i) => i),
    }))
  }
}

/**
 * Pixels of a figure in [1], as large as its picture is in the PDF: how far along, and how far from the axis. The printed length and the hull with its
 * 4.2 m bring them to meters.
 */
const drawn = (front: number, rear: number, long: number, hull: number, zero = front) => (rows: [along: number, across: number][]) => rows.map(([a, r]) => [((a - zero) * long) / (rear - front), (r * 2.1) / hull] as [number, number])
/** Zero is the middle of the ball. */
const tianhe = drawn(9, 2008, 16.6, 247.5, 232)
const wentian = drawn(219, 2310, 17.9, 242.5)
const mengtian = drawn(222, 2327, 17.9, 243)

/** A port: a ring that is open to its hatch, and three petals that lead the other one in. `ring` is where it begins and ends, `tip` where the petals end. */
function port(shape: Shape, [from, to]: [number, number], tip: number, radius: number) {
  const way = Math.sign(to - from)
  // The opening of a port seen from the front, in figure 2: 0.65 m from its middle.
  const inside = 0.65
  shape.round(METAL, ([[from, radius], [to, radius], [to, inside], [from, inside], [from, 0]] as [number, number][]))
  for (const k of [0, 1, 2]) {
    const angle = -Math.PI / 2 + (k * 2 * Math.PI) / 3
    const corner = (along: number, r: number, wide: number): Vec3 => [along, r * Math.sin(angle) + wide * Math.cos(angle), r * Math.cos(angle) - wide * Math.sin(angle)]
    const outline = [corner(to, inside, 0.3), corner(tip, inside - 0.2, 0.12), corner(tip, inside - 0.2, -0.12), corner(to, inside, -0.3)]
    shape.plate(METAL, outline, [-way * 0.04, 0, 0])
  }
}

/** Two sheets with cells beside a mast that pushes them out. Along the wing, everything counts from the axis of the module. */
interface Wing {
  /** Where the frames at both ends begin and end, and where the sheets do, before the outer one. */
  root: number; tip: number; end: number
  /** Where there are cells, and how many panels fold there. */
  cells: [from: number, to: number, panels: number][]
  /** From the mast to the inner and the outer edge of a sheet. */
  sheet: [inner: number, outer: number]
  /** From the middle of the mast to its rods. */
  mast: number
}
/**
 * From the photo [2]. The labs' reach 27.5 m from the axis of the module: "over 55 meters" from tip to tip,
 * https://news.cgtn.com/news/2022-08-17/China-Space-Station-Homegrown-solar-array-powers-nation-s-space-goal-1czLeC36wy4/index.html.
 * Between both frames, the sheets have the 110 square meters that are published there. The strip without cells is about where they
 * stopped until the docking, 6.5 m long: https://paper.people.com.cn/hwbwap/html/2022-09/26/content_25941395.htm.
 */
const LAB_WING: Wing = { root: 4.7, tip: 27.5, end: 26.75, cells: [[5.37, 20.55, 32], [21.5, 26.2, 10]], sheet: [0.57, 3], mast: 0.22 }
/** From the photo, and as wide as folded in figure 2. The published 12.6 m count from the mount beside the hull, 1.5 m from the axis. */
const TIANHE_WING: Wing = { root: 2.75, tip: 14.1, end: 13.65, cells: [[3.35, 13.2, 22]], sheet: [0.5, 2.94], mast: 0.2 }

/** Along the first axis, with the cells toward the third one. */
function wing(shape: Shape, { root, tip, end, cells, sheet: [inner, outer], mast }: Wing, side: 1 | -1) {
  const block = (material: Material, from: number, to: number, a: number, b: number, thick: number) =>
    shape.block(material, [Math.min(side * from, side * to), a, -thick], [Math.max(side * from, side * to), b, thick])
  block(CLOTH, root, root + 0.2, -outer, outer, 0.1)
  block(CLOTH, tip - 0.2, tip, -outer, outer, 0.1)
  const sheet = (material: Material, from: number, to: number, up: 1 | -1) => {
    for (const half of [1, -1]) shape.flat(material, ([[from, inner], [to, inner], [to, outer], [from, outer]] as const).map(([a, b]) => [side * a, half * b, up * 0.01] as Vec3), [0, 0, up])
  }
  sheet(BACK, root + 0.2, end, -1)
  let at = root + 0.2
  for (const [from, to, panels] of cells) {
    sheet(BACK, at, from, 1)
    const long = (to - from) / panels
    for (let i = 0; i < panels; i++) {
      // Between two panels, 0.07 m have no cells.
      sheet(SEAM, from + i * long, from + i * long + 0.07, 1)
      sheet(CELLS, from + i * long + 0.07, from + (i + 1) * long, 1)
    }
    at = to
  }
  sheet(BACK, at, end, 1)
  // The mast is a lattice, of which the photo shows the long rods and a rung for each panel. Here, it has every other one.
  const rod = 0.02
  for (const a of [mast, -mast]) for (const b of [mast, -mast]) shape.block(METAL, [Math.min(side * root, side * tip), a - rod, b - rod], [Math.max(side * root, side * tip), a + rod, b + rod])
  const rungs = Math.round((tip - root) / 0.95)
  for (let i = 1; i < rungs; i++) {
    const x = side * (root + (i * (tip - root)) / rungs)
    for (const b of [mast, -mast]) {
      shape.block(METAL, [x - rod, -mast, b - rod], [x + rod, mast, b + rod])
      shape.block(METAL, [x - rod, b - rod, -mast], [x + rod, b + rod, mast])
    }
  }
}

function buildTianhe() {
  const shape = new Shape()
  // The ball, with a port on each side but the one toward space.
  const [ball, ring, tip] = [160 / 247.5 * 2.1, [1.46, 1.68], 1.85] as [number, [number, number], number]
  shape.round(CLOTH, Array.from({ length: 17 }, (_, i) => [ball * Math.cos((i * Math.PI) / 16), ball * Math.sin((i * Math.PI) / 16)] as [number, number]))
  const ports: Place[] = [([a, b, c]) => [a, b, c], ([a, b, c]) => [b, c, a], ([a, b, c]) => [-b, a, c], ([a, b, c]) => [b, -a, c]]
  const passages = ports.flatMap((place) => {
    const passage = new Shape()
    // The passage, 0.69 m from its axis, comes out of the ball.
    passage.round(CLOTH, [[1, 0.69], [ring[0], 0.69], [ring[0], 0.87]])
    port(passage, ring, tip, 0.87)
    return passage.parts('tianhe', place)
  })
  const body = new Shape()
  body.round(CLOTH, tianhe([[320, 127], [362, 127], [385, 159], [415, 159]]))
  body.round(SHELL, tianhe([[415, 159], [415, 167], [1000, 167], [1000, 159]]))
  body.round(CLOTH, tianhe([[1000, 159], [1088, 247.5], [1120, 247.5]]))
  body.round(SHELL, tianhe([[1120, 247.5], [1120, 257], [1605, 257], [1605, 247.5]]))
  // At its end, the plate that the photo in figure 5 shows, and a passage to the port.
  body.round(CLOTH, tianhe([[1605, 247.5], [1890, 247.5], [1890, 120], [1902, 120], [1940, 81], [1957, 81], [1957, 103]]))
  port(body, tianhe([[1957, 0], [1980, 0]]).map(([a]) => a) as [number, number], tianhe([[2008, 0]])[0][0], 0.87)
  // The arms of its wings leave the hull here, in figure 2.
  const [[root]] = tianhe([[925.5, 0]])
  body.block(CLOTH, [root - 0.24, -1.7, -0.24], [root + 0.24, 1.7, 0.24])
  const wings = new Shape()
  for (const side of [1, -1] as const) {
    wing(wings, TIANHE_WING, side)
    wings.block(CLOTH, [Math.min(side * 1.7, side * TIANHE_WING.root), -0.24, -0.24], [Math.max(side * 1.7, side * TIANHE_WING.root), 0.24, 0.24])
  }
  return {
    fixed: [...shape.parts('tianhe', ([a, b, c]) => [a, b, c]), ...passages, ...body.parts('tianhe', ([a, b, c]) => [-a, b, c])],
    wings: wings.parts('tianhe wings', ([a, b, c]) => [b - root, a, -c]),
    root,
  }
}

/** Both labs have "basically the same" end, says [1]. In the photo, the wings turn around a line 17 m from the front. */
const LAB_AXIS = 17
/** From the middle of the ball to the front of a lab: the rings of figures 2 to 4 lie on each other there, and in the photo it is the same to 0.1 m. */
const LAB_FROM = 1.47

/** Its axes: from the front to the end, across, and away from Earth. */
function buildLab(id: 'wentian' | 'mengtian') {
  const body = new Shape()
  // From the end of the working cabin on, both drawings agree to 0.05 m.
  const end: [number, number][] = [[12.95, 1.38], [15.63, 0.91], [16.03, 0.77], [16.03, 0.81], [16.28, 0.81], [16.28, 0]]
  if (id === 'wentian') {
    const [[ring], [neck]] = wentian([[245, 0], [275, 0]])
    port(body, [neck, ring], 0, 0.81)
    body.round(CLOTH, wentian([[275, 90], [303, 90], [303, 95], [357, 163], [357, 242.5], [445, 242.5]]))
    body.round(SHELL, wentian([[445, 242.5], [445, 256.5], [1245, 256.5], [1245, 247]]))
    body.round(CLOTH, wentian([[1245, 247], [1275, 244], [1300, 232], [1315, 216], [1330, 200], [1340, 177], [1350, 167], [1372, 164], [1372, 0]]))
    // The airlock is a box, with places for experiments on it. They are on more of its sides, but only these are in the drawing and in the photo.
    const [[from, half], [to, out]] = wentian([[1372, 157], [1620, 175]])
    body.block(CLOTH, [from, -half, -half], [to, half, half])
    for (const [along] of wentian([[1407, 0], [1495, 0], [1583, 0]])) for (const across of [-0.82, 0, 0.82]) body.block(METAL, [along - 0.19, across - 0.19, half], [along + 0.19, across + 0.19, out])
    body.round(CLOTH, [...wentian([[1620, 0], [1620, 156]]), ...end])
  } else {
    const [[ring], [neck]] = mengtian([[247, 0], [270, 0]])
    port(body, [neck, ring], 0, 0.79)
    body.round(CLOTH, mengtian([[270, 85], [305, 85], [305, 88], [368, 180], [368, 243], [400, 243]]))
    body.round(SHELL, mengtian([[400, 243], [400, 257], [1170, 257], [1170, 243]]))
    // A door toward space and one toward Earth opened in orbit, with places for experiments on them and behind them: https://china.huanqiu.com/article/4AHTYhpRqGv
    const [[from, half], [to]] = mengtian([[1297, 122.5], [1592, 0]])
    body.round(CLOTH, mengtian([[1170, 243]]).concat([[from, 2.1]]))
    body.round(CLOTH, [[from, 2.1], [to, 2.1]], Math.asin(half / 2.1))
    // In the photo, what is behind the door lies about 0.5 m deep.
    const [edge, floor] = [Math.sqrt(2.1 ** 2 - half ** 2), 1.3]
    for (const up of [1, -1]) {
      body.flat(METAL, [[from, -half, up * floor], [to, -half, up * floor], [to, half, up * floor], [from, half, up * floor]], [0, 0, up])
      for (const side of [1, -1]) body.flat(CLOTH, [[from, side * half, up * floor], [to, side * half, up * floor], [to, side * half, up * edge], [from, side * half, up * edge]], [0, -side, 0])
      const arch = Array.from({ length: 9 }, (_, i) => (i / 4 - 1) * Math.asin(half / 2.1)).map((angle) => [2.1 * Math.sin(angle), up * 2.1 * Math.cos(angle)])
      for (const [along, facing] of [[from, 1], [to, -1]]) body.flat(CLOTH, [[along, -half, up * floor], ...arch.map(([b, c]) => [along, b, c] as Vec3), [along, half, up * floor]], [facing, 0, 0])
    }
    body.round(CLOTH, [[to, 2.1], ...mengtian([[1645, 243], [1738, 160]]), ...end])
  }
  const doors = new Shape()
  if (id === 'mengtian') {
    // As long and wide as the closed door in figure 4, with its corners cut off. In the photo it lies flat, with its hinge on the side where the station flies.
    const [[from, half], [to], [cut, off]] = mengtian([[1297, 122.5], [1592, 0], [1297 + 28, 40]])
    const [near, far, slant] = [half, half + 2 * half, cut - from]
    for (const up of [1, -1]) doors.plate(METAL, ([[from, near], [from, far - off], [from + slant, far], [to - slant, far], [to, far - off], [to, near]] as const).map(([a, b]) => [a, b, up * 1.81] as Vec3), [0, 0, -up * 0.08])
  }
  // What turns with the wings: two boxes at the end. Their height is not known, and they are as high here as they are wide.
  const joint = new Shape()
  joint.block(CLOTH, [16.28, -0.53, -0.53], [17.3, 0.53, 0.53])
  joint.block(CLOTH, [17.3, -0.31, -0.31], [17.9, 0.31, 0.31])
  const wings = new Shape()
  for (const side of [1, -1] as const) {
    wing(wings, LAB_WING, side)
    wings.round(CLOTH, ([[0.53, 0], [0.53, 0.25], [1.25, 0.25], [1.25, 0.11], [2.83, 0.11], [2.83, 0.26], [LAB_WING.root, 0.26], [LAB_WING.root, 0]] as [number, number][]).map(([a, r]) => [side * a, r]))
  }
  return { body, doors, joint, wings }
}

/** The hours are those of the news, which give Beijing time, 8 hours ahead. */
const DATES = {
  // 3:13 on July 25: https://news.cgtn.com/news/2022-07-25/China-s-Wentian-lab-module-docks-with-Tianhe-core-module-combination-1bWGmlXesTu/index.html
  // 12:44 on September 30: https://www.thepaper.cn/newsDetail_forward_20144331
  wentian: { from: '2022-07-24T19:13:00Z', moved: '2022-09-30T04:44:00Z' },
  // 4:27 on November 1: https://en.people.cn/n3/2022/1101/c90000-10165603.html
  // 9:32 on November 3: https://cn.chinadaily.com.cn/a/202211/03/WS63632247a310817f312f441b.html
  mengtian: { from: '2022-10-31T20:27:00Z', moved: '2022-11-03T01:32:00Z' },
}

export function makeTiangong(): Made[] {
  const core = buildTianhe()
  const out: Made[] = [
    ...core.fixed.map((part) => ({ part })),
    ...core.wings.map((part) => ({ part, hinge: { turn: 2, at: [-core.root, 0, 0], about: 1, by: -1, zero: 0 } as Hinge })),
  ]
  for (const id of ['wentian', 'mengtian'] as const) {
    const { body, doors, joint, wings } = buildLab(id)
    const { from, moved } = DATES[id]
    /** Wentian went to starboard, Mengtian to port: "the berthing hatch in Quadrant IV" and "II" in [1], where I points to Earth. */
    const side = id === 'wentian' ? 1 : -1
    // First at the port in front, and then turned to the side in the plane of the station, so what looks away from Earth keeps doing so.
    const [ahead, beside]: Place[] = [([a, b, c]) => [LAB_FROM + a, -side * b, -c], ([a, b, c]) => [b, side * (LAB_FROM + a), -c]]
    const line = LAB_FROM + LAB_AXIS
    const early: Hinge = { turn: 3, at: [0, 0, 0], about: 0, by: 1, zero: 0 }
    const late: Hinge = { at: [0, 0, 0], about: 1, by: -1, zero: 0 }
    /** Its wings, from their own axes to those of the lab: they lie across it. */
    const across: Place = ([a, b, c]) => [LAB_AXIS + b, a, c]
    const all = (when: Pick<Made, 'from' | 'until'>, place: Place, outer: Hinge, inner: Hinge, open: boolean) => {
      for (const part of [...body.parts(id, place), ...(open ? doors.parts(id, place) : [])]) out.push({ part, ...when })
      for (const part of joint.parts(`${id} joint`, place)) out.push({ part, ...when, hinge: outer })
      for (const part of wings.parts(`${id} wings`, (p) => place(across(p)))) out.push({ part, ...when, hinge: inner })
    }
    all({ from, until: moved }, ahead, early, { turn: 4, on: early, at: [line, 0, 0], about: 1, by: -1, zero: 0 }, false)
    // The day on which its doors opened was not found. They are open from here on.
    all({ from: moved }, beside, late, { turn: 1, on: late, at: [0, side * line, 0], about: 0, by: 1, zero: 0 }, true)
  }
  return out
}
