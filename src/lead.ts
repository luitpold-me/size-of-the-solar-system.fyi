import type { Box } from './labels.ts'
import { C_KM_S } from './system.ts'

/** What the name on the screen belongs to: its middle, and how far it reaches to the sides and up and down, px. */
export interface Spot {
  x: number
  y: number
  w: number
  h: number
}

/** Free between something and its brackets, and between the line and the name, px. */
const [AROUND, GAP] = [10, 22]
/** Length of one arm of a bracket, and side of the point of light, px. */
const [ARM, POINT] = [9, 7]
/** Between one light and the next, px. */
const PAUSE = 60
/** Light that is through in less time than this would only flicker, s. */
const BLINK = 0.15

const svg = <K extends 'svg' | 'path'>(tag: K, className: string) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  el.setAttribute('class', className)
  return el
}

/** The line that leads from the large name to what it names. Light runs along it, as fast as it is at the scale and the time of the view. */
export class Lead {
  private readonly brackets = svg('path', 'brackets')
  private readonly line = svg('path', 'lead')
  private readonly ray = svg('path', 'ray')
  private readonly calm: () => boolean
  /** How far the light has come, px. */
  private gone = 0
  /** What it leads to, and nothing while there is no line. */
  private about = ''
  /** What names have to keep clear of. */
  boxes: Box[] = []

  constructor(root: Element, calm: () => boolean) {
    this.calm = calm
    const sheet = svg('svg', 'leaders')
    sheet.ariaHidden = 'true'
    sheet.append(this.line, this.ray, this.brackets)
    root.append(sheet)
    // For the way in, which goes along the whole line however long it is.
    this.line.setAttribute('pathLength', '1')
  }

  /** `name` is the box of the name. On a narrow screen the line starts above it and not beside it. `rate` is how many seconds pass in one. */
  draw(about: string, spot: Spot | null, name: Box | null, narrow: boolean, kmPerPx: number, rate: number, dt: number) {
    this.brackets.style.display = spot ? '' : 'none'
    this.boxes = []
    if (!spot) return this.hide()
    const { x } = spot
    const [w, h] = [Math.max(spot.w + AROUND, 11), Math.max(spot.h + AROUND, 11)]
    const [l, r, t, b] = [x - w, x + w, spot.y - h, spot.y + h].map(Math.round)
    this.brackets.setAttribute('d', `M${l} ${t + ARM}V${t}H${l + ARM}M${r - ARM} ${t}H${r}V${t + ARM}M${r} ${b - ARM}V${b}H${r - ARM}M${l + ARM} ${b}H${l}V${b - ARM}`)
    this.boxes.push({ l, r, t, b })
    if (!name) return this.hide()

    // From the object to the name: straight down or up, and then to the side.
    const [from, level] = narrow ? [name.l, name.t - 12] : [name.r + GAP, (name.t + name.b) / 2]
    const above = !narrow && x < from + 8
    const goal = above ? name.t - 8 : level
    const edge = goal > spot.y ? b : t
    if (Math.abs(goal - spot.y) < h + 8 || (above && (goal < b || x < name.l))) return this.hide()
    const points: [number, number][] = [[x, edge], [x, goal], ...(above ? [] : [[from, goal] as [number, number]])].map(([a, c]) => [Math.round(a) + 0.5, Math.round(c) + 0.5])
    const d = points.map(([a, c], i) => `${i ? 'L' : 'M'}${a} ${c}`).join('')
    const long = Math.abs(goal - edge) + (above ? 0 : Math.abs(x - from))
    this.line.setAttribute('d', d)
    this.line.style.display = ''
    if (this.about !== about) {
      this.about = about
      this.gone = 0
      if (!this.calm()) this.line.animate([{ strokeDasharray: '1 1', strokeDashoffset: -1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: 700, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
    }
    for (let i = 1; i < points.length; i++) {
      const [[ax, ay], [bx, by]] = [points[i - 1], points[i]]
      this.boxes.push({ l: Math.min(ax, bx) - 2, r: Math.max(ax, bx) + 2, t: Math.min(ay, by) - 2, b: Math.max(ay, by) + 2 })
    }

    const speed = (C_KM_S * rate) / kmPerPx
    const seen = !this.calm() && long / Math.abs(speed || 1e-9) > BLINK
    this.ray.style.display = seen ? '' : 'none'
    if (!seen) return
    const whole = long + PAUSE
    this.gone = (((this.gone + speed * dt) % whole) + whole) % whole
    // As long as the way it makes in one picture, so that it runs and does not jump.
    const trace = Math.max(POINT, Math.abs(speed * dt))
    this.ray.setAttribute('d', d)
    this.ray.style.strokeDasharray = `${trace.toFixed(1)} 99999`
    this.ray.style.strokeDashoffset = (-this.gone).toFixed(1)
  }

  private hide() {
    this.about = ''
    this.line.style.display = this.ray.style.display = 'none'
  }
}
