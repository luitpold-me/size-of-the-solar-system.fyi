import type { BodyId } from './bodies.ts'
import type { Box } from './labels.ts'
import { button, node } from './ui.ts'
import { tr } from './words.ts'

/** Bodies beyond the edge of the screen: which way on the screen (y down), and a line for each. */
export interface Way {
  id: BodyId
  x: number
  y: number
  lines: string[]
}

interface Item {
  el: HTMLButtonElement
  arrow: HTMLElement
  text: HTMLElement
  width: number
  height: number
  /** How far from the middle it stands, in pixels. */
  out: number
}

const GAP = 6
/** How far a sign may stand beside its way where the way itself is taken, px. The arrow is right all the same. */
const ASIDE = [0, -20, 20, -40, 40, -60, 60, -80, 80, -100, 100]
/** No closer to the middle than this, px. */
export const NEAR = 36
/** Cosine of 20°. Closer together, two signs would only stand in each other's way. */
const SAME = 0.94

/** Signs at the edge that point to bodies out of view, for when nothing on the screen says where one is. */
export class Signs {
  private readonly items = new Map<BodyId, Item>()

  constructor(root: HTMLElement, ids: BodyId[], onChoose: (id: BodyId, out: number) => void) {
    for (const id of ids) {
      const [arrow, text] = [node('i'), node('span')]
      const el = button('', () => onChoose(id, this.items.get(id)!.out), 'sign')
      el.append(arrow, node('span', 'unseen', tr('Zoom out until in view: ')), text)
      root.append(el)
      this.items.set(id, { el, arrow, text, width: 0, height: 0, out: 0 })
    }
  }

  /** Reads the sizes, which change with the distances. */
  measure() {
    for (const i of this.items.values()) if (i.el.classList.contains('on')) [i.width, i.height] = [i.el.offsetWidth, i.el.offsetHeight]
  }

  /** Each goes from the middle toward its body, as far out as nothing is in its way. Returns everything that names have to keep clear of. */
  update(ways: Way[], middle: { x: number; y: number }, screen: Box, blocked: Box[]) {
    const [first, second] = ways
    if (second && (first.x * second.x + first.y * second.y) > SAME * Math.hypot(first.x, first.y) * Math.hypot(second.x, second.y)) {
      ways = [{ ...first, lines: [...first.lines, ...second.lines] }]
    }
    const taken = [...blocked]
    for (const [id, item] of this.items) {
      const way = ways.find((w) => w.id === id)
      const box = way && item.width ? this.placeFor(way, item, middle, screen, taken) : null
      item.el.classList.toggle('on', way !== undefined)
      item.el.style.visibility = box ? 'visible' : 'hidden'
      const text = way?.lines.join('\n')
      if (text && item.text.textContent !== text) item.text.textContent = text
      if (!way || !box) continue
      item.arrow.style.rotate = `${Math.atan2(way.y, way.x).toFixed(3)}rad`
      item.el.style.transform = `translate(${(box.l + GAP).toFixed(1)}px, ${(box.t + GAP).toFixed(1)}px)`
      taken.push(box)
    }
    return taken
  }

  private placeFor(way: Way, item: Item, middle: { x: number; y: number }, screen: Box, taken: Box[]) {
    const { width, height } = item
    const long = Math.hypot(way.x, way.y) || 1
    const [dx, dy] = [way.x / long, way.y / long]
    // On a small phone, the way can end at once below the box at the lower edge. Then the sign stands on the other side.
    for (const side of [1, -1]) for (const aside of ASIDE) {
      // Closer to the middle it would cover what the view is about.
      for (let out = Math.hypot(screen.r, screen.b); out > NEAR; out -= 3) {
        const [x, y] = [middle.x + side * dx * out - dy * aside, middle.y + side * dy * out + dx * aside]
        const box: Box = { l: x - width / 2 - GAP, r: x + width / 2 + GAP, t: y - height / 2 - GAP, b: y + height / 2 + GAP }
        if (box.l < screen.l || box.r > screen.r || box.t < screen.t || box.b > screen.b) continue
        if (taken.some((o) => box.r >= o.l && box.l <= o.r && box.b >= o.t && box.t <= o.b)) continue
        item.out = side > 0 ? out : NEAR
        return box
      }
    }
    return null
  }
}
