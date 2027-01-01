import { icon, node, type IconName } from './ui.ts'
import { formatKm, unitOf } from './units.ts'
import { tr } from './words.ts'

/** A size that many people know, or a place on the way of a light. */
export interface Mark {
  name: string
  /** Where it is. On a way, in the unit of its length. */
  km: number
  /** One of the two ends of a way, which count more than what lies between them. */
  end?: true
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
/** The same on a way, as a share of it, and for the keys that go farther. */
const [PACE, LEAP] = [0.01, 0.1]
/** Width of a power of ten on a ruler that moves, px. */
const DECADE = 44
/** Room between two names, and half the width of an icon that waits at the end, px. */
const [AIR, WAITS] = [6, 22]
/** Room for an arrow at each end of a ruler that moves, px. */
const EDGE = 10
/** So long after the last touch it stays unfolded, ms. */
const REST = 2500
/** At the start, everybody can see for so long what folds up there, ms. */
const FIRST = 4200

/** The least width of the flag, and the longest line on it, px. */
const [FLAG, LINE] = [104, 80]
/** The longest line of 1, 2, or 5 with zeros that fits on the flag, at so many km per pixel. */
export function lineFor(kmPerPx: number) {
  const unit = unitOf(kmPerPx * LINE)
  const most = (kmPerPx * LINE) / unit
  const ten = 10 ** Math.floor(Math.log10(most))
  const km = [5, 2, 1].find((m) => m * ten <= most * (1 + 1e-9))! * ten * unit
  return { text: formatKm(km), px: km / kmPerPx }
}

/**
 * How much space the screen shows from top to bottom, on a logarithmic ruler along its lower edge. Dragging it zooms.
 * On a wide screen a flag moves along the ruler. On a narrow one the ruler moves below the flag, and folds up into it as
 * long as nobody needs it. The first touch unfolds it, and it follows from the first pixel. While somebody rides a
 * light it is the way from the Sun instead, and that one is linear. So is the way of a route, along which somebody can
 * drag themselves.
 */
export class Scale {
  private readonly root: HTMLElement
  private readonly track = node('div', 'track')
  private readonly ticks = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  private readonly flag = node('div', 'flag')
  private readonly plate = node('p')
  /** A length that is easy to read, and a line that is as long on the screen. On the way of a light, how far it has come. */
  private readonly texts = [node('b'), node('i')]
  private readonly stops: readonly Stop[]
  private readonly zoom: (km: number) => void
  /** Told about every power of ten that somebody passes on the ruler. */
  private readonly passed: (power: number) => void
  /** Told when it has folded up or unfolded, because that takes room from the view or gives it back. */
  private readonly turned: () => void
  /** The first ones get their place first. */
  private marks: { mark: Mark; el: HTMLElement; waits: boolean; width: number }[] = []
  private low = NaN
  /** How wide the flag is, px. */
  private wide = FLAG
  /** Length of the way that it shows, km. Null while it shows sizes. */
  private way: number | null = null
  /** Told where on the way somebody wants to be, from 0 to 1. Null where the way goes by itself. */
  private slide: ((share: number) => void) | null = null
  /** The part of the way that is done. */
  private readonly past = node('i', 'past')
  /** Whether the touch that is under way has unfolded it. */
  private woken = false
  /** How many km there are now. */
  km = 1
  private least = 1
  private most = 1
  private width = 0
  /** Whether the ruler moves and the flag stays, or the other way round. */
  private moves = false
  /** Whether somebody has seen it unfolded once. */
  private met = false
  private folding: ReturnType<typeof setTimeout> | undefined
  /** Shows only its lines. */
  quiet = false
  /** Where the hand or the keys want to go, until they rest. The view follows with a delay. */
  private wanted: number | null = null
  private rest = 0
  private held: { id: number; x: number; power: number; tap: boolean } | null = null

  constructor(root: HTMLElement, stops: readonly Stop[], zoom: (km: number) => void, passed: (power: number) => void, turned: () => void) {
    this.root = root
    this.turned = turned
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
    root.append(node('div', 'tape'), this.past, ticks, track, flag)
    // Its stops have the same names as some objects in space.
    root.role = 'group'
    root.ariaLabel = tr('Scale')
    this.follow(null)

    root.addEventListener('pointerdown', (e) => {
      if ((this.way && !this.slide) || !e.isPrimary || e.button) return
      if (this.slide) {
        this.held = { id: e.pointerId, x: e.clientX, power: 0, tap: false }
        root.setPointerCapture(e.pointerId)
        return this.slideTo(e.clientX / this.width)
      }
      // Folded up, the touch is for all of it, and a stop that comes out below the finger is not pressed.
      this.woken = this.small
      this.unfold()
      this.held = { id: e.pointerId, x: e.clientX, power: Math.log10(this.km), tap: true }
    })
    // The hand can leave the ruler before it counts as a drag, so all of these listen everywhere.
    addEventListener('pointermove', (e) => {
      const { held } = this
      if (held?.id !== e.pointerId) return
      if (this.slide) return this.slideTo(e.clientX / this.width)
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
      if (this.held.tap && e.target === track && !this.woken) this.ask(this.powerAt(e.clientX))
      this.held = this.wanted = null
      this.fold()
    })
    addEventListener('pointercancel', (e) => {
      if (this.held?.id !== e.pointerId) return
      this.held = this.wanted = null
      this.fold()
    })
    root.addEventListener('focusin', (e) => { if ((e.target as Element).matches(':focus-visible')) this.unfold() })
    root.addEventListener('focusout', () => this.fold())
    root.addEventListener('click', (e) => {
      if (this.woken && e.detail) e.stopPropagation()
      this.woken = false
    }, true)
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
      if ((this.way && !this.slide) || e.ctrlKey || e.metaKey || e.altKey) return
      if (this.slide) {
        const by = { ArrowUp: PACE, ArrowRight: PACE, ArrowDown: -PACE, ArrowLeft: -PACE, PageUp: LEAP, PageDown: -LEAP, Home: -Infinity, End: Infinity }[e.key]
        if (!by) return
        e.preventDefault()
        e.stopPropagation()
        return this.slideTo(this.km / this.way! + by)
      }
      const by = { ArrowUp: STEP, ArrowRight: STEP, ArrowDown: -STEP, ArrowLeft: -STEP, PageUp: 1, PageDown: -1, Home: -Infinity, End: Infinity }[e.key]
      if (!by) return
      e.preventDefault()
      e.stopPropagation()
      this.nudge(by)
    })
  }

  private get small() {
    return this.root.classList.contains('small')
  }

  /** Whether a ruler that can fold up is unfolded. */
  get open() {
    return this.moves && !this.small
  }

  /** Where there is little room, only its flag is left after so many ms. */
  fold(ms = REST) {
    clearTimeout(this.folding)
    const now = () => {
      if (!this.open || this.held || this.way || this.root.matches(':has(:focus-visible)')) return
      this.root.classList.add('small')
      this.turned()
    }
    // Not a moment later, or the view would move in between.
    if (!ms) return now()
    this.folding = setTimeout(now, ms)
  }

  unfold() {
    clearTimeout(this.folding)
    if (!this.small) return
    this.root.classList.remove('small')
    this.turned()
  }

  private ask(power: number) {
    const before = Math.floor(Math.log10(this.wanted ?? this.km))
    this.wanted = Math.max(this.least, Math.min(this.most, 10 ** power))
    const now = Math.floor(Math.log10(this.wanted))
    if (now !== before) this.passed(now)
    this.zoom(this.wanted)
  }

  private slideTo(share: number) {
    this.slide!(Math.max(0, Math.min(1, share)))
  }

  private nudge(by: number) {
    if (this.way) return
    this.ask(Math.log10(this.wanted ?? this.km) + by)
    clearTimeout(this.rest)
    this.rest = window.setTimeout(() => (this.wanted = null), 400)
  }

  /** Shows places on the way of a light, or sizes again. Its goal comes first, and then whatever gets room first. With `slide`, somebody can go along it. */
  follow(way: Mark[] | null, name = tr('Zoom'), slide: ((share: number) => void) | null = null) {
    this.way = way ? way[0].km : null
    this.slide = slide
    this.held = this.wanted = null
    this.root.classList.toggle('way', way !== null)
    this.root.classList.toggle('slides', slide !== null)
    const { track } = this
    track.role = way && !slide ? 'progressbar' : 'slider'
    track.tabIndex = way && !slide ? -1 : 0
    track.ariaLabel = name
    this.list(way)
  }

  /** The places on a way have moved, or are others now. Whoever drags goes on. */
  move(way: Mark[]) {
    const same = way.length === this.marks.length && way.every(({ name, km }) => this.marks.some(({ mark }) => mark.name === name && Math.abs(mark.km - km) < 1e-3 * this.way!))
    if (!same) this.list(way)
  }

  private list(way: Mark[] | null) {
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
      const el = node('p', mark.end ? 'stop end' : 'stop', mark.name)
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
    if (moves) {
      // Only at the start, or it would unfold again after every ride.
      this.fold(this.met ? 0 : FIRST)
      this.met = true
    } else {
      clearTimeout(this.folding)
      this.root.classList.remove('small')
    }
    if (!Number.isNaN(this.low) || this.way) this.drawTicks()
  }

  /** What takes room on the screen. */
  get parts() {
    return [this.root, this.plate]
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
        this.drawTicks()
      }
    }
    this.root.classList.toggle('quiet', this.quiet)
    this.root.classList.toggle('lowest', km < least * 1.01)
    this.root.classList.toggle('highest', km > most / 1.01)
    const { width, moves } = this
    if (moves) this.ticks.style.transform = `translateX(${Math.round(width / 2 - (Math.log10(km) - this.low) * DECADE)}px)`
    else this.ticks.style.transform = ''
    const x = Math.max(1, Math.min(width - 1, this.at(km)))
    if (this.slide) this.past.style.transform = `scaleX(${(x / width).toFixed(4)})`
    this.flag.style.transform = `translateX(${x.toFixed(1)}px)`
    this.flag.classList.toggle('left', x > width - this.wide / 2)
    this.flag.classList.toggle('right', x < this.wide / 2)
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

  /** What the flag says, and what the ruler says to whoever only listens. Which stop the view is at, if it is at one. On a route, `km` is how long somebody has been on the way. */
  say(at: string, where: string, stop = '', km = formatKm(this.km)) {
    const [length, line] = this.texts
    const { text, px } = this.way ? { text: km, px: 0 } : lineFor(this.km / innerHeight)
    if (length.textContent !== text) {
      length.textContent = text
      // As wide as its words. Folded up, the name beside it gets the rest. Counted, because measuring would cost a layout.
      this.wide = Math.max(FLAG, 7 * text.length + 20)
      document.documentElement.style.setProperty('--flag', `${this.wide}px`)
    }
    line.style.width = `${px.toFixed(1)}px`
    for (const { mark, el } of this.marks) el.ariaCurrent = mark.name === stop ? 'true' : null
    const { track, way } = this
    const [least, now, most] = way ? [0, this.km / way, 1] : [this.least, this.km, this.most].map(Math.log10)
    track.ariaValueMin = least.toFixed(2)
    track.ariaValueMax = most.toFixed(2)
    track.ariaValueNow = now.toFixed(2)
    track.ariaValueText = this.slide ? [km, where].filter(Boolean).join(', ') : `${km} ${at ? `${at}, ` : ''}${where}`
  }
}
