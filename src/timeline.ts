import { MOST_YEARS } from './ages.ts'
import { node } from './ui.ts'
import { locale, tr } from './words.ts'

/** Something that happens at a time, years from now. */
export interface Mark {
  years: number
  /** What it is about: that a star passes the Sun, or that it is the brightest one of the sky. */
  kind: 'pass' | 'peak'
  /** One sentence about it. */
  says: string
}

const plain = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 })
/** A number of years as people say it: 36,000, or 1.28 million. */
const manyYears = (years: number) => (years < 999_500 ? plain.format(years) : tr`${plain.format(years / 1e6)} million`)
/** Closer than this is today, years. The view says of everything farther away that it is calculated. */
export const SOON = 10
/** When that is, for somebody who lives today. */
export function whenIs(years: number) {
  if (Math.abs(years) < SOON) return tr('Today')
  return years < 0 ? tr`${manyYears(-years)} years ago` : tr`${manyYears(years)} years from now`
}

/** Years with a number below the line. The first ones get their place first. */
const NUMBERS = [0, 1e6, -1e6, 1e5, -1e5, MOST_YEARS, -MOST_YEARS, 3e6, -3e6, 2e6, -2e6, 4e6, -4e6, 5e5, -5e5, 3e5, -3e5, 1e4, -1e4]
/** Half of the line where it runs below the flag, px. On a narrow screen, nobody could hit one of the moments otherwise. */
const HALF = 640
/** A press that moves less than this many px is a tap. */
const TAP = 4
/** A hand that drags stops at a moment within so many px, and a tap needs to be only this close. */
const [CATCH, HIT] = [5, 14]
/** What one press of an arrow key is worth, as a share of half of the line. */
const STEP = 0.01
/** So far below the upper edge of the line, a tap means a number, px. */
const BELOW = 15
/** Room between two numbers, px. */
const AIR = 10

/** Where a year is on the line, from -1 to 1. Close to today there is more room, because there the constellations fall apart within a few steps. */
export const placeOf = (years: number) => Math.sign(years) * Math.sqrt(Math.abs(years) / MOST_YEARS)
export const yearsAt = (place: number) => Math.sign(place) * place * place * MOST_YEARS

/**
 * Five million years into the past and into the future, in the place of the ruler. On a wide screen a flag moves along the line, on a
 * narrow one the line moves below the flag.
 */
export class Timeline<M extends Mark> {
  private readonly root: HTMLElement
  private readonly track = node('div', 'track')
  /** Everything on the line. It begins in the middle, at today. */
  private readonly line = node('div', 'line')
  private readonly ticks = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  private readonly flag = node('div', 'flag')
  private readonly plate = node('p')
  private readonly texts = [node('b'), node('small')]
  private readonly go: (years: number, mark?: M) => void
  private readonly passed: () => void
  private marks: { mark: M; el: HTMLElement }[] = []
  /** Those that have room, and from where to where, px from today. */
  private numbers: { years: number; from: number; to: number }[] = []
  private years = 0
  /** Where the years are going by themselves. Whoever wants the next moment means the one after that. */
  goal: number | null = null
  private width = 0
  private half = HALF
  private moves = false
  private held: { id: number; x: number; place: number; tap: boolean } | null = null
  /** The moment that the hand is at. */
  private caught: M | undefined

  /** `go` is told where somebody wants to be, and at which moment if at one. `passed`, that the hand has come to one, and `over`, which one a mouse points at. */
  constructor(root: HTMLElement, go: (years: number, mark?: M) => void, passed: () => void, over: (el: HTMLElement | null) => void) {
    this.root = root
    this.go = go
    this.passed = passed
    const { track, ticks, flag, plate, line } = this
    plate.append(...this.texts)
    flag.append(plate)
    ticks.setAttribute('class', 'ticks')
    ticks.ariaHidden = flag.ariaHidden = line.ariaHidden = 'true'
    track.tabIndex = 0
    track.role = 'slider'
    track.ariaOrientation = 'horizontal'
    track.ariaLabel = tr('Time among the stars')
    track.ariaValueMin = String(-MOST_YEARS)
    track.ariaValueMax = String(MOST_YEARS)
    line.append(ticks)
    root.append(track, line, flag)

    root.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button) return
      this.held = { id: e.pointerId, x: e.clientX, place: placeOf(this.years), tap: true }
    })
    root.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons) return
      const at = e.target === track ? this.under(e) : null
      const mark = at && 'kind' in at ? at : undefined
      root.style.cursor = at ? 'pointer' : ''
      over(this.marks.find((m) => m.mark === mark)?.el ?? null)
    })
    // The hand can leave the line before it counts as a drag, so all of these listen everywhere.
    addEventListener('pointermove', (e) => {
      const { held } = this
      if (held?.id !== e.pointerId) return
      if (held.tap && Math.abs(e.clientX - held.x) > TAP) {
        held.tap = false
        root.setPointerCapture(e.pointerId)
      }
      if (!held.tap) this.ask(held.place + (e.clientX - held.x) / (this.moves ? -this.half : this.half), CATCH)
    })
    addEventListener('pointerup', (e) => {
      if (this.held?.id !== e.pointerId) return
      const { tap } = this.held
      this.held = null
      // The flag only says where one is.
      if (!tap || e.target !== track) return
      const at = this.under(e)
      if (at) this.lead(at.years, 'kind' in at ? at : undefined)
      else this.ask((e.clientX - this.middle()) / this.half, HIT)
    })
    addEventListener('pointercancel', (e) => { if (this.held?.id === e.pointerId) this.held = null })
    // With a mouse, the keys stay with the view.
    root.addEventListener('mousedown', (e) => e.preventDefault())
    root.addEventListener('wheel', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const px = e.deltaMode === 1 ? (e.deltaY + e.deltaX) * 16 : e.deltaY + e.deltaX
      this.ask(placeOf(this.years) + Math.max(-60, Math.min(60, px * 0.3)) / this.half, 0)
    }, { passive: false })
    track.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const by = { ArrowUp: STEP, ArrowRight: STEP, ArrowDown: -STEP, ArrowLeft: -STEP, Home: -Infinity, End: Infinity }[e.key]
      const next = { PageUp: 1, PageDown: -1 }[e.key]
      if (!by && !next) return
      e.preventDefault()
      e.stopPropagation()
      if (by) return this.ask(placeOf(this.years) + by, 0)
      const mark = this.next(next as 1 | -1)
      if (mark) this.lead(mark.years, mark)
    })
  }

  /** The moments, from the first to the last. */
  mark(marks: M[]) {
    for (const { el } of this.marks) el.remove()
    this.marks = marks.map((mark) => {
      const el = node('i', `moment ${mark.kind}`)
      el.ariaLabel = mark.says
      return { mark, el }
    })
    this.line.append(...this.marks.map(({ el }) => el))
    this.draw()
  }

  /** The next moment after the one on the screen, or the one before it. */
  next(by: 1 | -1) {
    const here = placeOf(this.goal ?? this.years)
    // Whoever stands at one of them wants another one.
    const apart = 1e-4
    const all = this.marks.map(({ mark }) => mark)
    return by > 0 ? all.find((m) => placeOf(m.years) > here + apart) : all.findLast((m) => placeOf(m.years) < here - apart)
  }

  /** The number or the moment at the pointer. The numbers stand below the line, and the moments on it. */
  private under({ clientX, clientY }: PointerEvent): M | { years: number } | undefined {
    const x = clientX - this.middle()
    const number = clientY - this.root.getBoundingClientRect().top > BELOW ? this.numbers.find(({ from, to }) => x > from && x < to) : undefined
    return number ?? this.nearest(x / this.half, HIT)
  }

  private nearest(place: number, px: number) {
    let best: M | undefined
    let least = px / this.half
    for (const { mark } of this.marks) {
      const away = Math.abs(placeOf(mark.years) - place)
      if (away < least) [best, least] = [mark, away]
    }
    return best
  }

  private ask(place: number, px: number) {
    const wanted = Math.max(-1, Math.min(1, place))
    const near = px ? this.nearest(wanted, px) : undefined
    const today = px > 0 && Math.abs(wanted) < px / this.half
    if (near && near !== this.caught) this.passed()
    this.caught = near
    this.lead(near ? near.years : today ? 0 : yearsAt(wanted))
  }

  private lead(years: number, mark?: M) {
    this.go(years, mark)
    // Keys and the wheel can ask again before the next picture, and count from here. On a way that takes time, that is its goal.
    if (this.goal === null) this.years = years
  }

  /** Where today is on the screen, px. */
  private middle() {
    return this.width / 2 - (this.moves ? placeOf(this.years) * this.half : 0)
  }

  private draw() {
    const { half, line } = this
    const lines = (years: number[], long: number) => years.flatMap((y) => (y ? [y, -y] : [y])).map((y) => `M${Math.round(placeOf(y) * half) + 0.5} 0v${long}`).join('')
    const steps = (step: number, to: number) => Array.from({ length: 9 }, (_, i) => (i + 1) * step).filter((y) => y <= to)
    this.ticks.innerHTML = `<path d="${lines([0, 1e4, 1e5, 1e6, MOST_YEARS], 12)}"/><path class="minor" d="${lines([...steps(1e4, 9e4), ...steps(1e5, 9e5), ...Array.from({ length: 16 }, (_, i) => 1.25e6 + i * 2.5e5)], 6)}"/>`
    for (const { mark, el } of this.marks) el.style.marginLeft = `${(placeOf(mark.years) * half).toFixed(1)}px`
    for (const el of line.querySelectorAll('.stop')) el.remove()
    this.numbers = []
    for (const years of NUMBERS) {
      const el = node('p', 'stop', years ? `${years < 0 ? '−' : '+'}${manyYears(Math.abs(years))}` : tr('Today'))
      line.append(el)
      const own = el.offsetWidth
      // At both ends, the number stands inside.
      const x = this.moves ? placeOf(years) * half : Math.max(own / 2 - half, Math.min(half - own / 2, placeOf(years) * half))
      const [from, to] = [x - own / 2, x + own / 2]
      if (this.numbers.some((n) => to + AIR > n.from && from - AIR < n.to)) el.remove()
      else {
        this.numbers.push({ years, from, to })
        el.style.transform = `translateX(${from.toFixed(1)}px)`
      }
    }
  }

  /** Reads the sizes, which change with the window. */
  measure() {
    const width = this.root.offsetWidth
    // Like the ruler, which is in the same place.
    const moves = getComputedStyle(this.root).getPropertyValue('--way') === 'moves'
    if (!width || (width === this.width && moves === this.moves)) return
    this.width = width
    this.moves = moves
    this.half = moves ? HALF : width / 2 - 1
    this.root.classList.toggle('moves', this.moves)
    this.draw()
  }

  /** What takes room on the screen. */
  get parts() {
    return [this.root, this.plate]
  }

  /** Whatever a hand still holds, it holds no longer. */
  rest() {
    this.held = null
    this.caught = undefined
  }

  /** Every frame: how many years from now it is. */
  update(years: number) {
    this.years = years
    if (!this.width) return
    const x = placeOf(years) * this.half
    this.line.style.transform = `translateX(${(this.moves ? -x : 0).toFixed(1)}px)`
    this.flag.style.transform = `translateX(${(this.width / 2 + (this.moves ? 0 : x)).toFixed(1)}px)`
    this.flag.classList.toggle('left', !this.moves && x > this.width * 0.1)
    this.flag.classList.toggle('near', this.width / 2 + x < 640)
  }

  /** What the flag says. Together with the title, or both would have different numbers while time runs. */
  say() {
    const { years, texts: [when, how] } = this
    const says = whenIs(years)
    if (when.textContent !== says) when.textContent = says
    // For as long as it is not today, and wherever else somebody looks.
    const more = Math.abs(years) < SOON ? '' : tr('calculated')
    if (how.textContent !== more) how.textContent = more
    how.hidden = !more
    this.track.ariaValueNow = String(Math.round(years))
    this.track.ariaValueText = more ? `${says}, ${more}` : says
  }
}
