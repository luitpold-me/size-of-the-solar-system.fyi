import type { Box } from './labels.ts'

/** What the name on the screen belongs to: its middle, and how far it reaches to the sides and up and down, px. */
export interface Spot {
  x: number
  y: number
  w: number
  h: number
}

/** Free between something and its brackets, and the length of one arm of them, px. */
const [AROUND, ARM] = [10, 9]

/** Four corners around what the large name is about, or around both ends of a route. */
export class Brackets {
  private readonly path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  /** What names have to keep clear of, and what a hand can take hold of. */
  boxes: Box[] = []

  constructor(root: Element) {
    const sheet = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    sheet.setAttribute('class', 'leaders')
    sheet.ariaHidden = 'true'
    this.path.setAttribute('class', 'brackets')
    sheet.append(this.path)
    root.append(sheet)
  }

  draw(...spots: Spot[]) {
    this.path.style.display = spots.length ? '' : 'none'
    this.boxes = spots.map((spot) => {
      const [w, h] = [Math.max(spot.w + AROUND, 11), Math.max(spot.h + AROUND, 11)]
      const [l, r, t, b] = [spot.x - w, spot.x + w, spot.y - h, spot.y + h].map(Math.round)
      return { l, r, t, b }
    })
    const d = this.boxes.map(({ l, r, t, b }) => `M${l} ${t + ARM}V${t}H${l + ARM}M${r - ARM} ${t}H${r}V${t + ARM}M${r} ${b - ARM}V${b}H${r - ARM}M${l + ARM} ${b}H${l}V${b - ARM}`).join('')
    if (d) this.path.setAttribute('d', d)
  }
}
