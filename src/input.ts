/** What a drag does: turn the view, slide it sideways, or look around in place. */
export type Drag = 'turn' | 'slide' | 'look'

export interface InputHandlers {
  /** A drag, a pinch or a series of wheel steps begins at this point. */
  grab(x: number, y: number): void
  drag(dx: number, dy: number, how: Drag): void
  /** Two fingers turn around their middle. Clockwise is positive. */
  twist(angle: number): void
  zoom(logFactor: number, x: number, y: number): void
  tap(x: number, y: number): void
  /** Mouse moving without a button. Null when it leaves. */
  hover(x: number | null, y: number): void
}

const CLICK_PX = 4
const WHEEL_PAUSE_MS = 250

export function listen(canvas: HTMLCanvasElement, on: InputHandlers) {
  const pointers = new Map<number, { x: number; y: number }>()
  let moved = 0
  let multi = false
  let onName = false
  /** Where a press without a drag ended. */
  let tapped: { x: number; y: number } | null = null

  const middle = () => {
    const [a, b] = [...pointers.values()]
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) }
  }

  // Names lie above the canvas. A drag may start on one, and a second finger may land anywhere.
  addEventListener('pointerdown', (e) => {
    const name = (e.target as Element).closest('.label') !== null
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
      const { x, y } = middle()
      on.grab(x, y)
    }
  })

  addEventListener('pointermove', (e) => {
    // A menu of the system can swallow the release of a button.
    if (e.pointerType === 'mouse' && !e.buttons) pointers.delete(e.pointerId)
    const last = pointers.get(e.pointerId)
    if (!last) {
      if (e.pointerType === 'mouse' && e.target === canvas) on.hover(e.clientX, e.clientY)
      return
    }
    if (pointers.size === 2) {
      const before = middle()
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const after = middle()
      on.drag(after.x - before.x, after.y - before.y, 'slide')
      if (before.d > 0 && after.d > 0) on.zoom(Math.log(before.d / after.d), after.x, after.y)
      on.twist(Math.atan2(Math.sin(after.angle - before.angle), Math.cos(after.angle - before.angle)))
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
      on.grab(last.x, last.y)
    }
    on.drag(dx, dy, e.ctrlKey || e.metaKey ? 'look' : e.shiftKey || e.buttons & 2 ? 'slide' : 'turn')
  })

  const end = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return
    tapped = e.type === 'pointerup' && !pointers.size && !multi && !onName && moved <= CLICK_PX && e.button === 0 ? { x: e.clientX, y: e.clientY } : null
  }
  addEventListener('pointerup', end)
  addEventListener('pointercancel', end)
  // Only now, because the click comes after the release: a panel that opened before would be under the finger and get it.
  canvas.addEventListener('click', () => {
    if (tapped) on.tap(tapped.x, tapped.y)
    tapped = null
  })
  canvas.addEventListener('pointerleave', () => on.hover(null, 0))
  addEventListener('contextmenu', (e) => { if (e.target === canvas || (e.target as Element).closest('.label')) e.preventDefault() })
  // The middle button turns the view too, instead of starting to scroll.
  canvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault() })

  let wheel = { at: -Infinity, x: 0, y: 0 }
  addEventListener('wheel', (e) => {
    // With Ctrl, which is also how a pinch on a trackpad arrives, the browser would enlarge the whole page.
    if (!e.ctrlKey && (e.target as Element).closest('#panel, #found, dialog')) return
    e.preventDefault()
    if ((e.target as Element).closest('dialog')) return
    const elsewhere = Math.hypot(e.clientX - wheel.x, e.clientY - wheel.y) > CLICK_PX
    if (!pointers.size && (elsewhere || e.timeStamp - wheel.at > WHEEL_PAUSE_MS)) on.grab(e.clientX, e.clientY)
    wheel = { at: e.timeStamp, x: e.clientX, y: e.clientY }
    const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
    on.zoom(Math.max(-0.9, Math.min(0.9, px * (e.ctrlKey ? 0.012 : 0.0022))), e.clientX, e.clientY)
  }, { passive: false })

  // Safari has its own events for a pinch. On a Mac they are the only sign of it, on a phone the pointers do the work.
  type Pinch = Event & { scale: number; clientX: number; clientY: number }
  let size = 1
  const pinch = (type: string, act: (e: Pinch) => void) => addEventListener(type, (e) => {
    e.preventDefault()
    if (!pointers.size && !(e.target as Element).closest('dialog')) act(e as Pinch)
  }, { passive: false })
  pinch('gesturestart', (e) => {
    size = 1
    on.grab(e.clientX, e.clientY)
  })
  pinch('gesturechange', (e) => {
    on.zoom(Math.log(size / e.scale), e.clientX, e.clientY)
    size = e.scale
  })
}
