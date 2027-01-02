/** What a drag does: turn the view, slide it sideways, or look around in place. */
export type Drag = 'turn' | 'slide' | 'look'

export interface InputHandlers {
  /** A drag, a pinch or a series of wheel steps begins at this point. A finger is far less exact than a mouse. */
  grab(x: number, y: number, finger: boolean): void
  drag(dx: number, dy: number, how: Drag): void
  /** Whether two fingers can turn the view now. */
  twists(): boolean
  /** Two fingers turn around their middle. Clockwise is positive. */
  twist(angle: number): void
  zoom(logFactor: number, x: number, y: number): void
  /** May return what has to wait until it is clear that no second tap of a finger follows. */
  tap(x: number, y: number, finger: boolean): (() => void) | undefined
  /** Two quick taps of a finger in the same place. The first one has come as a tap, too. */
  again(x: number, y: number): void
  /** Mouse moving without a button. Null when it leaves. */
  hover(x: number | null, y: number): void
}

export const CLICK_PX = 4
const WHEEL_PAUSE_MS = 250
/** Two taps belong together within this time and distance. */
const [AGAIN_MS, AGAIN_PX] = [320, 30]
/** Two fingers have to move this far, px, and turn this far, radians, before it is clear what they want. */
const [CLEAR_PX, CLEAR_TURN] = [14, 0.2]
/** Fingers that slide and then come this much closer or further apart, px, want to zoom after all. */
const LATE_PX = 40

export function listen(canvas: HTMLCanvasElement, on: InputHandlers) {
  const pointers = new Map<number, { x: number; y: number }>()
  let moved = 0
  let multi = false
  let onName = false
  /** Where a press without a drag ended. */
  let tapped: { x: number; y: number; finger: boolean } | null = null
  let lastTap = { at: -Infinity, x: 0, y: 0 }
  /** The timer of what a tap still has to do. */
  let waits: ReturnType<typeof setTimeout> | undefined
  /** What two fingers do: one thing at a time until one of them is lifted. All at once, nobody could zoom without turning and moving the view as well. */
  let both: { from: ReturnType<typeof middle>; does: 'zoom' | 'twist' | 'slide' | null; moved: Set<number> } | null = null

  const middle = () => {
    const [a, b] = [...pointers.values()]
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) }
  }

  /** Two fingers begin something, also once a third one has gone away. */
  function pair(finger: boolean) {
    const from = middle()
    both = pointers.size === 2 ? { from, does: null, moved: new Set() } : null
    on.grab(from.x, from.y, finger)
  }

  // Names and messages lie above the canvas. A drag may start on one, and a second finger may land anywhere.
  addEventListener('pointerdown', (e) => {
    clearTimeout(waits)
    const name = (e.target as Element).closest('.label, #hint, #status') !== null
    if (e.target !== canvas && !name && !pointers.size) return
    if (!pointers.size) {
      moved = 0
      multi = false
      onName = name
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (e.target === canvas) canvas.setPointerCapture(e.pointerId)
    if (pointers.size > 1) {
      multi = true
      pair(e.pointerType !== 'mouse')
    }
  })
  const angleFrom = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
  /** What the fingers have done most since they came down, px. Against each other they move twice as far as their middle. */
  function meant(from: ReturnType<typeof middle>, now: ReturnType<typeof middle>) {
    const angle = Math.abs(angleFrom(from.angle, now.angle))
    const [apart, around, along] = [Math.abs(now.d - from.d), angle * from.d, Math.hypot(now.x - from.x, now.y - from.y)]
    if (Math.max(apart, around, along) < CLEAR_PX) return null
    if (on.twists() && around > apart && around > along) return angle > CLEAR_TURN ? 'twist' : null
    return apart > along ? 'zoom' : 'slide'
  }
  /** One finger is told after the other. In between, two that slide seem to come apart, so this is only for whole steps. */
  function decide(now: ReturnType<typeof middle>, finger: boolean) {
    both!.moved.clear()
    if (!both!.does) both!.does = meant(both!.from, now)
    else if (both!.does === 'slide' && Math.abs(now.d - both!.from.d) > LATE_PX) {
      both!.does = 'zoom'
      on.grab(now.x, now.y, finger)
    }
  }

  addEventListener('pointermove', (e) => {
    // A menu of the system can swallow the release of a button.
    if (e.pointerType === 'mouse' && !e.buttons) pointers.delete(e.pointerId)
    const last = pointers.get(e.pointerId)
    if (!last) {
      if (e.pointerType === 'mouse' && e.target === canvas) on.hover(e.clientX, e.clientY)
      return
    }
    if (pointers.size === 2 && both) {
      const before = middle()
      const finger = e.pointerType !== 'mouse'
      if (both.moved.has(e.pointerId)) decide(before, finger)
      both.moved.add(e.pointerId)
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const after = middle()
      if (both.moved.size > 1) decide(after, finger)
      if (both.does === 'slide') on.drag(after.x - before.x, after.y - before.y, 'slide')
      else if (both.does === 'twist') on.twist(angleFrom(before.angle, after.angle))
      else if (both.does === 'zoom' && before.d > 0 && after.d > 0) on.zoom(Math.log(before.d / after.d), after.x, after.y)
      return
    }
    const [dx, dy] = [e.clientX - last.x, e.clientY - last.y]
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const still = moved <= CLICK_PX
    moved += Math.abs(dx) + Math.abs(dy)
    if (moved <= CLICK_PX || multi) return
    if (still) {
      // From here on it is a drag. Taking the pointer keeps a name from being clicked at the end.
      if (onName) canvas.setPointerCapture(e.pointerId)
      on.grab(last.x, last.y, e.pointerType !== 'mouse')
    }
    on.drag(dx, dy, e.ctrlKey || e.metaKey ? 'look' : e.shiftKey || e.buttons & 2 ? 'slide' : 'turn')
  })

  const end = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return
    both = null
    if (pointers.size === 2) pair(e.pointerType !== 'mouse')
    tapped = e.type === 'pointerup' && !pointers.size && !multi && !onName && moved <= CLICK_PX && e.button === 0 ? { x: e.clientX, y: e.clientY, finger: e.pointerType !== 'mouse' } : null
  }
  addEventListener('pointerup', end)
  addEventListener('pointercancel', end)
  // Only now, because the click comes after the release: a panel that opened before would be under the finger and get it.
  canvas.addEventListener('click', ({ timeStamp: at, detail }) => {
    if (!tapped) return
    const { x, y, finger } = tapped
    tapped = null
    const twice = finger && at - lastTap.at < AGAIN_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < AGAIN_PX
    lastTap = { at: twice ? -Infinity : at, x, y }
    if (twice) return on.again(x, y)
    // The second click of a mouse would take back the first.
    if (!finger && detail > 1) return
    const then = on.tap(x, y, finger)
    if (finger) waits = then && setTimeout(then, AGAIN_MS)
    else then?.()
  })
  canvas.addEventListener('pointerleave', () => on.hover(null, 0))
  addEventListener('contextmenu', (e) => { if (e.target === canvas || (e.target as Element).closest('.label')) e.preventDefault() })
  // The middle button turns the view too, instead of starting to scroll.
  canvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault() })

  let wheel = { at: -Infinity, x: 0, y: 0 }
  addEventListener('wheel', (e) => {
    // With Ctrl, which is also how a pinch on a trackpad arrives, the browser would enlarge the whole page.
    if (!e.ctrlKey && (e.target as Element).closest('#panel, #search, #when, dialog')) return
    e.preventDefault()
    if ((e.target as Element).closest('#when, dialog')) return
    const elsewhere = Math.hypot(e.clientX - wheel.x, e.clientY - wheel.y) > CLICK_PX
    if (!pointers.size && (elsewhere || e.timeStamp - wheel.at > WHEEL_PAUSE_MS)) on.grab(e.clientX, e.clientY, false)
    wheel = { at: e.timeStamp, x: e.clientX, y: e.clientY }
    const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
    on.zoom(Math.max(-0.9, Math.min(0.9, px * (e.ctrlKey ? 0.012 : 0.0022))), e.clientX, e.clientY)
  }, { passive: false })

  // Safari has its own events for a pinch. On a Mac they are the only sign of it, on a phone the pointers do the work.
  type Pinch = Event & { scale: number; clientX: number; clientY: number }
  let size = 1
  const pinch = (type: string, act: (e: Pinch) => void) => addEventListener(type, (e) => {
    e.preventDefault()
    if (!pointers.size && !(e.target as Element).closest('#when, dialog')) act(e as Pinch)
  }, { passive: false })
  pinch('gesturestart', (e) => {
    size = 1
    on.grab(e.clientX, e.clientY, false)
  })
  pinch('gesturechange', (e) => {
    on.zoom(Math.log(size / e.scale), e.clientX, e.clientY)
    size = e.scale
  })
}
