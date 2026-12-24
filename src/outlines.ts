import { BORDERS, OORT, placeOf, type Border, type BorderId } from './borders.ts'
import { toView } from './camera.ts'
import type { Vec3 } from './ephemeris.ts'
import type { Placement } from './labels.ts'
import type { Axes } from './rotation.ts'
import { Shell, Veil, type Frame, type SolarScene } from './scene.ts'
import { AU_KM, dot, length, sub, type SolarSystem } from './system.ts'

/** Smallest distance of a border from its center on the screen, px. Below the first it is not drawn, from the second on in full. */
const LARGE = [5, 14]
/** The same as a share of the screen. Beyond, only its inside would be in view, and that is empty. */
const HUGE = [3, 6]
const LIGHT = 0.5
/** From how much light on a border has a name. */
const NAMED = 0.3
/** A name sits where at least this much of an outline is shown, and where the line of sight runs along it: sine of the angle between them. */
const CLEAR = 0.6
const EDGE = 0.25
/** Room for a name between its point and the edge of the free part of the screen, px. */
const MARGIN = 24
/** Directions on the screen in which a name looks for its point, best first. It takes the next one if the last had no room. */
const SIDES = [[1, -1], [-1, -1], [1, 1], [-1, 1]]
/** How much further out, for each px of the way there, a point must be before a name moves to it. Keeps it from jumping. */
const STAY = 0.7
/** Where the Oort cloud has its name, au: no farther out than the first, and closer when that is off the screen. */
const NAME_AU = [30000, 3000]

const between = ([from, to]: number[], x: number) => Math.max(0, Math.min(1, Math.log(x / from) / Math.log(to / from)))

interface Outline {
  of: Border
  /** Made when first seen. */
  shells: Shell[]
  light: number
  /** Which of SIDES its name is on, and the point it leads to, in the border's own axes and units. */
  side: number
  point: Vec3 | null
}

/** What the outlines need to know about the picture. Places on the screen are in px. */
export interface Look {
  frame: Frame
  eye: Vec3
  center: { x: number; y: number }
  /** The part of the screen that no panel covers. */
  area: { left: number; top: number; width: number; height: number }
  pxPerKm: number
  /** Whether something of this size, in km, can be seen at a place in view directions. */
  inView(v: Vec3, reachKm: number): boolean
  /** The share of a change to make in this frame. */
  fade: number
  /** Whether the card of a border is open, or somebody points at it. */
  strong(id: BorderId): boolean
  /** Whether the name of a border found room in the last frame. */
  hasRoom(id: BorderId): boolean
}

/** The borders nobody can see, as faint outlines. */
export class Outlines {
  private readonly all: Outline[] = BORDERS.map((of) => ({ of, shells: [], light: 0, side: 0, point: null }))
  private readonly veil = new Veil(OORT.map((au) => au * AU_KM))
  private readonly scene: SolarScene
  private readonly system: SolarSystem

  constructor(scene: SolarScene, system: SolarSystem) {
    this.scene = scene
    this.system = system
    this.veil.mesh.visible = false
    scene.add(this.veil)
  }

  /** Places everything and returns where the names go. */
  draw(t: number, on: boolean, look: Look): Placement<BorderId>[] {
    const names: Placement<BorderId>[] = []
    const { frame, eye, pxPerKm, fade } = look
    for (const outline of this.all) {
      const { of } = outline
      const chosen = look.strong(of.id)
      const at = this.system.position(of.planet ?? 'sun', t)
      const perUnit = (of.unit * pxPerKm) / (frame.k ? frame.k * length(sub(at, eye)) : 1)
      const goal = on || chosen ? between(LARGE, (of.most ?? of.least) * perUnit) * (1 - between(HUGE, (of.least * perUnit) / innerHeight)) * (chosen ? 1 : LIGHT) : 0
      outline.light += (goal - outline.light) * fade
      if (outline.light < 0.004) outline.light = 0
      if (!of.walls.length) this.veil.mesh.visible = outline.light > 0
      for (const shell of outline.shells) shell.mesh.visible = false
      if (!outline.light) {
        outline.point = null
        continue
      }

      const place = placeOf(of, t, this.system)
      const center = toView(place.center, frame.focus, frame.basis)
      if (!of.walls.length) {
        this.veil.place(center, outline.light * 0.3)
        const spot = outline.light < NAMED ? null : this.beside(center, look)
        if (spot) names.push({ id: of.id, ...spot, radius: 0, visible: true, bare: true })
        continue
      }
      if (!outline.shells.length) {
        outline.shells = of.walls.map((w) => new Shell(of.unit, w.reach, w.sure))
        for (const shell of outline.shells) {
          shell.mesh.visible = false
          this.scene.add(shell)
        }
      }
      if (!look.inView(center, outline.shells[0].reachKm)) {
        outline.point = null
        continue
      }
      const { right, up, forward } = frame.basis
      const axes = place.axes.map((a): Vec3 => [dot(a, right), dot(a, up), dot(a, forward)]) as Axes
      outline.shells.forEach((shell, i) => {
        shell.mesh.visible = true
        shell.place(center, axes, outline.light * of.walls[i].strength)
      })
      const spot = outline.light < NAMED ? null : this.outermost(outline, center, axes, look)
      if (spot) names.push({ id: of.id, ...spot, radius: 0, visible: true, bare: true })
    }
    return names
  }

  /**
   * A point on an outline that lies far out on the screen, first of all to the upper right. It moves along with the
   * outline and only leaves for a better one. Null from inside, where no line of sight runs along it.
   */
  private outermost(outline: Outline, middle: Vec3, axes: Axes, { center, area, pxPerKm, fade, frame: { k }, hasRoom }: Look) {
    const { of, shells: [{ corners, normals, sure }] } = outline
    if (outline.point && !hasRoom(of.id)) {
      outline.side = (outline.side + 1) % SIDES.length
      outline.point = null
    }
    const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = axes
    /** Where a corner is on the screen. */
    const project = ([a, b, c]: Vec3) => {
      const w = 1 + (middle[2] + (a * xz + b * yz + c * zz) * of.unit) * k
      return { x: center.x + ((middle[0] + (a * xx + b * yx + c * zx) * of.unit) * pxPerKm) / w, y: center.y - ((middle[1] + (a * xy + b * yy + c * zy) * of.unit) * pxPerKm) / w }
    }
    const last = outline.point && project(outline.point)
    const [toX, toY] = SIDES[outline.side]
    let best = -1
    let most = -Infinity
    for (let i = 0; i < sure.length; i++) {
      if (sure[i] < CLEAR) continue
      const a = corners[i * 3]
      const b = corners[i * 3 + 1]
      const c = corners[i * 3 + 2]
      const w = 1 + (middle[2] + (a * xz + b * yz + c * zz) * of.unit) * k
      if (w < 1e-3) continue
      const x = middle[0] + (a * xx + b * yx + c * zx) * of.unit
      const y = middle[1] + (a * xy + b * yy + c * zy) * of.unit
      const px = center.x + (x * pxPerKm) / w
      const py = center.y - (y * pxPerKm) / w
      if (px < area.left + MARGIN || px > area.left + area.width - MARGIN || py < area.top + MARGIN || py > area.top + area.height - MARGIN) continue
      const out = px * toX + py * toY - (last ? STAY * Math.sqrt((px - last.x) ** 2 + (py - last.y) ** 2) : 0)
      if (out <= most) continue
      const p = normals[i * 3]
      const q = normals[i * 3 + 1]
      const r = normals[i * 3 + 2]
      const sx = (x * k) / w
      const sy = (y * k) / w
      const facing = ((p * xx + q * yx + r * zx) * sx + (p * xy + q * yy + r * zy) * sy + p * xz + q * yz + r * zz) / Math.sqrt(sx * sx + sy * sy + 1)
      if (Math.abs(facing) >= EDGE) continue
      best = i
      most = out
    }
    if (best < 0) return (outline.point = null)
    const from = outline.point ?? [corners[best * 3], corners[best * 3 + 1], corners[best * 3 + 2]]
    outline.point = from.map((x, i) => x + (corners[best * 3 + i] - x) * fade) as Vec3
    return project(outline.point)
  }

  /** A cloud has no outline, so its name goes to a place within it. */
  private beside(middle: Vec3, { center, area, pxPerKm, frame: { k } }: Look) {
    const w = 1 + middle[2] * k
    if (w < 1e-3) return null
    const perAu = (AU_KM * pxPerKm) / w
    const away = Math.min(NAME_AU[0] * perAu, 0.38 * Math.min(area.width, area.height))
    if (away < NAME_AU[1] * perAu) return null
    return { x: center.x + (middle[0] * pxPerKm) / w + away * Math.SQRT1_2, y: center.y - (middle[1] * pxPerKm) / w - away * Math.SQRT1_2 }
  }
}
