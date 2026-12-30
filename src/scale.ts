import { icon, node, type IconName } from './ui.ts'
import { formatKm } from './units.ts'
import { tr } from './words.ts'

/** A size that many people know, or a place on the way of a light. */
export interface Mark {
  name: string
  km: number
}
/** A size on the ruler that leads to where it belongs. The two with an icon can be reached at any time. */
export interface Stop extends Mark {
  icon?: IconName
  key?: string
  go(): void
}

/** The ruler ends a bit above the farthest view, as a power of ten in km. It starts at 100 km, or lower where something tiny is in focus. */
const [LOW, HIGH] = [2, 19]
/** A press that moves less than this many px is a tap. */
const TAP = 4
/** What one press of an arrow key is worth, as a power of ten. */
const STEP = 0.1
/** Width of a power of ten on a ruler that moves, px. */
const DECADE = 44
/** Room between two names, and half the width of an icon that waits at the end, px. */
const [AIR, WAITS] = [6, 22]
/** Room for an arrow at each end of a ruler that moves, px. */
const EDGE = 10
/** So long after a change the flag still says more, ms. */
const REST = 2500

/**
 * How much space the screen shows from top to bottom, on a logarithmic ruler along its lower edge. Dragging it zooms.
 * On a wide screen a flag moves along the ruler, on a narrow one the ruler moves below the flag. While somebody rides a
 * light it is the way from the Sun instead, and that one is linear.
 */
export class Scale {
  private readonly root: HTMLElement
  private readonly track = node('div', 'track')
  private readonly ticks = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  private readonly flag = node('div', 'flag')
  private readonly plate = node('p')
  private readonly texts = [node('b'), node('span')]
  private readonly stops: readonly Stop[]
  private readonly zoom: (km: number) => void
  /** Told about every power of ten that somebody passes on the ruler. */
  private readonly passed: (power: number) => void
  /** The first ones get their place first. */
  private marks: { mark: Mark; el: HTMLElement; waits: boolean; width: number }[] = []
  private low = NaN
  /** Length of the way that it shows, km. Null while it shows sizes. */
  private way: number | null = null
  /** How many km there are now. */
  km = 1
  private least = 1
  private most = 1
  private width = 0
  /** Whether the ruler moves and the flag stays, or the other way round. */
  private moves = false
  /** Shows only its lines. */
  quiet = false
  /** Where the hand or the keys want to go, until they rest. The view follows with a delay. */
  private wanted: number | null = null
  private rest = 0
  private changed = -Infinity
  private held: { id: number; x: number; power: number; tap: boolean } | null = null
  private pointed = false

  constructor(root: HTMLElement, stops: readonly Stop[], zoom: (km: number) => void, passed: (power: number) => void) {
    this.root = root
    this.stops = stops
    this.zoom = zoom
    this.passed = passed
    const { track, ticks, flag, plate } = this
    plate.append(...this.texts)
    flag.append(plate)
    ticks.setAttribute('class', 'ticks')
    ticks.ariaHidden = flag.ariaHidden = 'true'
    track.tabIndex = 0
    track.ariaOrientation = 'horizontal'
    root.append(ticks, track, flag)
    // Its stops have the same names as some objects in space.
    root.role = 'group'
    root.ariaLabel = tr('Scale')
    this.follow(null)

    root.addEventListener('pointerdown', (e) => {
      if (this.way || !e.isPrimary || e.button) return
      this.held = { id: e.pointerId, x: e.clientX, power: Math.log10(this.km), tap: true }
    })
    // The hand can leave the ruler before it counts as a drag, so all of these listen everywhere.
    addEventListener('pointermove', (e) => {
      const { held } = this
      if (held?.id !== e.pointerId) return
      if (held.tap && Math.abs(e.clientX - held.x) > TAP) {
        held.tap = false
        // From here on it is a drag, and a stop below the hand is not pressed at the end.
        root.setPointerCapture(e.pointerId)
      }
      if (!held.tap) this.ask(held.power + (e.clientX - held.x) / (this.moves ? -DECADE : this.width / (HIGH - this.low)))
    })
    // A second finger changes nothing.
    addEventListener('pointerup', (e) => {
      if (this.held?.id !== e.pointerId) return
      if (this.held.tap && e.target === track) this.ask(this.powerAt(e.clientX))
      this.held = this.wanted = null
    })
    addEventListener('pointercancel', (e) => { if (this.held?.id === e.pointerId) this.held = this.wanted = null })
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
    const before = Math.floor(Math.log10(this.wanted ?? this.km))
    this.wanted = Math.max(this.least, Math.min(this.most, 10 ** power))
    const now = Math.floor(Math.log10(this.wanted))
    if (now !== before) this.passed(now)
    this.zoom(this.wanted)
  }

  private nudge(by: number) {
    if (this.way) return
    this.ask(Math.log10(this.wanted ?? this.km) + by)
    clearTimeout(this.rest)
    this.rest = window.setTimeout(() => (this.wanted = null), 400)
  }

  /** Shows places on the way of a light, or sizes again. Its goal comes first, and then whatever gets room first. */
  follow(way: Mark[] | null, name = tr('Zoom')) {
    this.way = way ? way[0].km : null
    this.held = this.wanted = null
    this.root.classList.toggle('way', way !== null)
    const { track } = this
    track.role = way ? 'progressbar' : 'slider'
    track.tabIndex = way ? -1 : 0
    track.ariaLabel = name
    for (const m of this.marks) m.el.remove()
    const stopOf = (stop: Stop) => {
      const el = node('button', 'stop')
      el.type = 'button'
      el.innerHTML = stop.icon ? icon(stop.icon) : ''
      el.append(node('span', '', stop.name))
      if (stop.key) el.dataset.key = stop.key
      el.addEventListener('click', stop.go)
      return { mark: stop, el, waits: stop.icon !== undefined, width: 0 }
    }
    const markOf = (mark: Mark) => {
      const el = node('p', 'stop', mark.name)
      el.ariaHidden = 'true'
      return { mark, el, waits: false, width: 0 }
    }
    this.marks = way ? way.map(markOf) : this.stops.map(stopOf)
    // On the page they stand from small to large, which is the order for the keyboard.
    this.root.append(...[...this.marks].sort((a, b) => a.mark.km - b.mark.km).map((m) => m.el))
    // Those that can wait at an end get their room first, from the outside in.
    this.marks.sort((a, b) => Number(b.waits) - Number(a.waits) || (a.waits ? b.mark.km - a.mark.km : 0))
    this.low = NaN
    this.width = 0
    this.measure()
  }

  /** Where a size is on the ruler, px. */
  private at(km: number) {
    if (this.way) return Math.min(1, km / this.way) * this.width
    const power = Math.log10(km)
    return this.moves ? this.width / 2 + (power - Math.log10(this.km)) * DECADE : ((power - this.low) / (HIGH - this.low)) * this.width
  }

  private powerAt(x: number) {
    return this.moves ? Math.log10(this.km) + (x - this.width / 2) / DECADE : this.low + (x / this.width) * (HIGH - this.low)
  }

  private drawTicks() {
    const lines = (at: number[], long: number) => at.map((x) => `M${Math.round(x) + 0.5} 0v${long}`).join('')
    const [major, minor]: number[][] = [[], []]
    if (this.way) major.push(...this.marks.map((m) => this.at(m.mark.km)))
    else {
      const px = this.moves ? DECADE : this.width / (HIGH - this.low)
      for (let e = 0; e <= HIGH - this.low; e++) for (let m = 1; m < 10; m++) (m > 1 ? minor : major).push((e + Math.log10(m)) * px)
    }
    this.ticks.innerHTML = `<path d="${lines(major, 12)}"/><path class="minor" d="${lines(minor, 6)}"/>`
  }

  /** Reads the sizes, which change with the window and the texts. */
  measure() {
    const width = this.root.offsetWidth
    const moves = !this.way && getComputedStyle(this.root).getPropertyValue('--way') === 'moves'
    for (const m of this.marks) if (!m.el.classList.contains('waits')) m.width = m.el.offsetWidth
    if (width === this.width && moves === this.moves) return
    this.width = width
    this.moves = moves
    this.root.classList.toggle('moves', moves)
    if (!Number.isNaN(this.low) || this.way) this.drawTicks()
  }

  /** What takes room on the screen. */
  get parts() {
    return [this.root, this.plate]
  }

  /** Every frame: how many km there are, and how few and how many there can be. */
  update(km: number, least: number, most: number) {
    if (!this.way && Math.abs(Math.log(km / this.km)) > 1e-3) this.changed = performance.now()
    this.km = km
    this.least = least
    this.most = most
    if (!this.way) {
      const low = Math.min(LOW, Math.floor(Math.log10(least)))
      if (low !== this.low) {
        this.low = low
        this.drawTicks()
      }
    }
    const awake = this.held !== null || this.pointed || performance.now() - this.changed < REST || this.track.matches(':focus-visible')
    this.root.classList.toggle('awake', awake && !this.way)
    this.root.classList.toggle('quiet', this.quiet)
    this.root.classList.toggle('lowest', km < least * 1.01)
    this.root.classList.toggle('highest', km > most / 1.01)
    const { width, moves } = this
    if (moves) this.ticks.style.transform = `translateX(${Math.round(width / 2 - (Math.log10(km) - this.low) * DECADE)}px)`
    else this.ticks.style.transform = ''
    const x = Math.max(1, Math.min(width - 1, this.at(km)))
    this.flag.style.transform = `translateX(${x.toFixed(1)}px)`
    this.flag.classList.toggle('left', !moves && x > width * 0.6)
    // Where the search can cover what it says.
    this.flag.classList.toggle('near', x < 640)

    const taken: [number, number][] = []
    /** How far in the next one can wait on either side, px. Farther out are the arrows. */
    const ends = [EDGE, EDGE]
    for (const m of this.marks) {
      let at = this.at(m.mark.km)
      let half = m.width / 2
      const waits = m.waits && moves && (at < half + ends[0] || at > width - half - ends[1])
      if (waits) {
        const end = at > width / 2 ? 1 : 0
        at = end ? width - ends[1] - WAITS : ends[0] + WAITS
        ends[end] += 2 * WAITS + AIR + 1
        half = WAITS
      } else if (this.way || !moves) at = Math.max(half, Math.min(width - half, at))
      const shown = at - half > -1 && at + half < width + 1 && taken.every(([l, r]) => at + half + AIR < l || at - half - AIR > r)
      if (shown) taken.push([at - half, at + half])
      m.el.classList.toggle('waits', waits)
      m.el.classList.toggle('out', !shown)
      m.el.style.transform = `translateX(${(at - half).toFixed(1)}px)`
    }
  }

  /** What the flag says, and what it adds for whoever uses the ruler. Which stop the view is at, if it is at one. */
  say(at: string, where: string, light: string, stop = '') {
    const km = formatKm(this.km)
    if (this.texts[0].textContent !== km) this.texts[0].textContent = km
    const more = this.texts[1]
    if (more.dataset.of !== at + light) {
      more.dataset.of = at + light
      more.innerHTML = light ? icon('light') : ''
      if (light) more.append(light)
      if (at) more.append(node('small', '', at))
    }
    for (const { mark, el } of this.marks) el.ariaCurrent = mark.name === stop ? 'true' : null
    const { track, way } = this
    const [least, now, most] = way ? [0, this.km / way, 1] : [this.least, this.km, this.most].map(Math.log10)
    track.ariaValueMin = least.toFixed(2)
    track.ariaValueMax = most.toFixed(2)
    track.ariaValueNow = now.toFixed(2)
    track.ariaValueText = `${km} ${at ? `${at}, ` : ''}${where}`
  }
}
