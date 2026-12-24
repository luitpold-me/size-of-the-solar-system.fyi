import { formatKm } from './facts.ts'
import { node } from './ui.ts'

/** A size that many people know, or a place on the way of a light. */
export interface Mark {
  name: string
  km: number
}

/** Height of a name, px. */
const NAME = 20
/** The scale ends a bit above the farthest view, as a power of ten in km. It starts at 100 km, or lower where something tiny is in focus. */
const [LOW, HIGH] = [2, 19]
/** A press that moves less than this many px is a tap. */
const TAP = 4
/** What one press of an arrow key is worth, as a power of ten. */
const STEP = 0.1

/**
 * How much space the screen shows, on a logarithmic scale at its edge. Dragging it zooms. While somebody rides a light
 * it is the way from the Sun instead, and that one is linear.
 */
export class Scale {
  private readonly root: HTMLElement
  private readonly track = node('div', 'track')
  private readonly ticks = node('div', 'ticks')
  private readonly flag = node('div', 'flag')
  private readonly texts = [node('b'), node('span', 'at'), node('span'), node('p')]
  private readonly sizes: readonly Mark[]
  private readonly zoom: (km: number) => void
  /** The first ones get their place first. */
  private marks: (Mark & { el: HTMLElement; y: number; shown: boolean })[] = []
  private low = NaN
  /** Length of the way that it shows, km. Null while it shows sizes. */
  private way: number | null = null
  /** How many km there are now. */
  km = 1
  private least = 1
  private most = 1
  private height = 0
  private flagHeight = 0
  /** Shows only its lines until somebody uses it. */
  quiet = false
  /** Where the hand or the keys want to go, until they rest. The view follows with a delay. */
  private wanted: number | null = null
  private rest = 0
  private held: { id: number; y: number; power: number; tap: boolean } | null = null
  private pointed = false

  constructor(root: HTMLElement, sizes: readonly Mark[], zoom: (km: number) => void) {
    this.root = root
    this.sizes = sizes
    this.zoom = zoom
    const { track, ticks, flag } = this
    const [km, at, where, more] = this.texts
    const middle = node('p')
    middle.append(at, where)
    flag.append(km, middle, more)
    ticks.ariaHidden = flag.ariaHidden = 'true'
    track.tabIndex = 0
    track.ariaOrientation = 'vertical'
    root.append(ticks, track, flag)
    this.follow(null)

    root.addEventListener('pointerdown', (e) => {
      if (this.way || !e.isPrimary || e.button) return
      root.setPointerCapture(e.pointerId)
      this.held = { id: e.pointerId, y: e.clientY, power: Math.log10(this.km), tap: e.target === track }
    })
    root.addEventListener('pointermove', (e) => {
      const { held } = this
      if (held?.id !== e.pointerId) return
      if (Math.abs(e.clientY - held.y) > TAP) held.tap = false
      if (!held.tap) this.ask(held.power + ((held.y - e.clientY) / this.height) * (HIGH - this.low))
    })
    // A second finger changes nothing.
    root.addEventListener('pointerup', (e) => {
      if (this.held?.id !== e.pointerId) return
      if (this.held.tap) this.ask(HIGH - ((e.clientY - track.getBoundingClientRect().top) / this.height) * (HIGH - this.low))
      this.held = this.wanted = null
    })
    root.addEventListener('pointercancel', (e) => { if (this.held?.id === e.pointerId) this.held = this.wanted = null })
    root.addEventListener('pointerover', (e) => (this.pointed = e.pointerType === 'mouse'))
    root.addEventListener('pointerleave', () => (this.pointed = false))
    // With a mouse, the keys stay with the view.
    root.addEventListener('mousedown', (e) => e.preventDefault())
    // Anywhere else, the wheel zooms toward the pointer, and here that would be the edge of the screen.
    root.addEventListener('wheel', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      this.nudge(Math.max(-0.4, Math.min(0.4, px * 0.001)))
    }, { passive: false })
    track.addEventListener('keydown', (e) => {
      if (this.way || e.ctrlKey || e.metaKey || e.altKey) return
      const by = { ArrowUp: STEP, ArrowRight: STEP, ArrowDown: -STEP, ArrowLeft: -STEP, PageUp: 1, PageDown: -1, Home: -Infinity, End: Infinity }[e.key]
      if (!by) return
      e.preventDefault()
      e.stopPropagation()
      this.nudge(by)
    })
  }

  private ask(power: number) {
    this.wanted = Math.max(this.least, Math.min(this.most, 10 ** power))
    this.zoom(this.wanted)
  }

  private nudge(by: number) {
    if (this.way) return
    this.ask(Math.log10(this.wanted ?? this.km) + by)
    clearTimeout(this.rest)
    this.rest = window.setTimeout(() => (this.wanted = null), 400)
  }

  /** Shows places on the way of a light, the last one being its goal, or sizes again. */
  follow(way: Mark[] | null, name = 'Zoom') {
    this.way = way ? way.at(-1)!.km : null
    this.held = this.wanted = null
    this.root.classList.toggle('way', way !== null)
    const { track } = this
    track.role = way ? 'progressbar' : 'slider'
    track.tabIndex = way ? -1 : 0
    track.ariaLabel = name
    for (const m of this.marks) m.el.remove()
    // The two ends of the way come first.
    this.marks = (way ? [way.at(-1)!, ...way.slice(0, -1)] : this.sizes).map((m) => {
      const el = node('p', '', m.name)
      el.ariaHidden = 'true'
      this.root.append(el)
      return { ...m, el, y: 0, shown: false }
    })
    this.low = NaN
    if (way) this.ticks.replaceChildren(...way.map(({ km }) => this.tick(km, true)))
    this.arrange()
  }

  private tick(km: number, long: boolean) {
    const el = node('i', long ? 'long' : '')
    el.style.top = `${((1 - this.share(km)) * 100).toFixed(3)}%`
    return el
  }

  /** From 0 at the lower end to 1. */
  private share(km: number) {
    return Math.max(0, Math.min(1, this.way ? km / this.way : (Math.log10(km) - this.low) / (HIGH - this.low)))
  }

  private arrange() {
    for (const m of this.marks) {
      m.y = (1 - this.share(m.km)) * this.height
      m.el.style.transform = `translateY(${m.y.toFixed(1)}px)`
    }
  }

  /** Reads the sizes, which change with the window and the texts. */
  measure() {
    this.flagHeight = this.flag.offsetHeight
    const height = this.track.offsetHeight
    this.root.classList.toggle('short', height < this.flagHeight)
    if (height === this.height) return
    this.height = height
    this.arrange()
  }

  /** What takes room on the screen. */
  get parts() {
    return [this.flag, ...this.marks.map((m) => m.el)]
  }

  /** Every frame: how many km there are, and how few and how many there can be. */
  update(km: number, least: number, most: number) {
    this.km = km
    this.least = least
    this.most = most
    if (!this.way) {
      const low = Math.min(LOW, Math.floor(Math.log10(least)))
      if (low !== this.low) {
        this.low = low
        this.ticks.replaceChildren(...Array.from({ length: (HIGH - low) * 3 + 1 }, (_, i) => this.tick([1, 2, 5][i % 3] * 10 ** (low + Math.floor(i / 3)), i % 3 === 0)))
        this.arrange()
      }
    }
    const awake = this.held !== null || this.pointed || this.track.matches(':focus-visible')
    this.root.classList.toggle('awake', awake && !this.way)
    this.root.classList.toggle('quiet', this.quiet && !awake)
    const y = (1 - this.share(km)) * this.height
    // Near the lower end the flag stands on its line instead of hanging from it.
    const up = y + this.flagHeight > this.height
    const top = up ? y - this.flagHeight : y
    this.flag.classList.toggle('up', up)
    this.flag.style.transform = `translateY(${top.toFixed(1)}px)`

    /** At rest, only the next larger and the next smaller size have a name. */
    let [larger, smaller] = [Infinity, 0]
    for (const m of this.marks) {
      if (m.km > km) larger = Math.min(larger, m.km)
      else smaller = Math.max(smaller, m.km)
    }
    this.marks.forEach((m, i) => {
      const wanted = awake || this.way !== null || m.km === larger || m.km === smaller
      const clear = m.y + NAME / 2 < top || m.y - NAME / 2 > top + this.flagHeight
      let shown = wanted && clear
      for (let j = 0; shown && j < i; j++) shown = !this.marks[j].shown || Math.abs(this.marks[j].y - m.y) >= NAME
      m.shown = shown
      m.el.hidden = !shown
    })
  }

  /** What the flag says. A small screen has no room for `at`. */
  say(at: string, where: string, more: string) {
    const lines = [formatKm(this.km), at, where, more]
    lines.forEach((text, i) => { if (this.texts[i].textContent !== text) this.texts[i].textContent = text })
    const { track, way } = this
    const [least, now, most] = way ? [0, this.km / way, 1] : [this.least, this.km, this.most].map(Math.log10)
    track.ariaValueMin = least.toFixed(2)
    track.ariaValueMax = most.toFixed(2)
    track.ariaValueNow = now.toFixed(2)
    track.ariaValueText = `${lines[0]} ${at}${where}`
  }
}
