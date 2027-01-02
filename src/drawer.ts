/** On a phone, everything but space is in one box at the lower edge. A finger pulls it up or down. */

/** From here on it is a pull, and then far enough to mean it, px. */
const BEGIN = 6
export const ENOUGH = 36
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'
const MS = 380

export interface Pulled {
  /** Whether it can be pulled now, and there, with a finger or with a mouse. Or only down, because a finger that goes up scrolls. */
  can(on: Element, finger: boolean): boolean | 'down'
  /** Upward, or downward. `by` is how far it has moved already, px. */
  up?(by: number): void
  down(by: number): void
  /** How far up there is more to see, px. Beyond that the box stays, or it would hang in the air. */
  room?(): number
  /** Whether it shows more of what it has while it is pulled up. Otherwise it brings its ground along. */
  grows?: boolean
  /** How far it is from its place, for what hangs on its edge. */
  moved?(by: number): void
}

/** Lets a box follow the finger, and says in the end where that wanted it to go. */
export function pulls(box: HTMLElement, on: Pulled) {
  /** `by` is how far the finger has gone, and `at` how far the box has come along. */
  let held: { id: number; y: number; by: number; at: number; pulled: boolean; room: number; high: number; down: boolean } | null = null
  /** The browser still reports a click at the end of a pull. */
  let ends = false
  box.addEventListener('click', (e) => {
    if (ends) e.stopPropagation()
    ends = false
  }, true)
  box.addEventListener('pointerdown', (e) => {
    ends = false
    const can = e.isPrimary && !e.button && on.can(e.target as Element, e.pointerType !== 'mouse')
    if (can) held = { id: e.pointerId, y: e.clientY, by: 0, at: 0, pulled: false, room: 0, high: 0, down: can === 'down' }
  })
  // Without this, the browser would take a pull at the beginning of a list for a scroll.
  box.addEventListener('touchmove', (e) => {
    if (held && e.cancelable && (held.pulled || !held.down || e.touches[0].clientY > held.y)) e.preventDefault()
  }, { passive: false })
  addEventListener('pointermove', (e) => {
    if (held?.id !== e.pointerId) return
    const by = e.clientY - held.y
    if (!held.pulled) {
      if (Math.abs(by) < BEGIN) return
      if (held.down && by < 0) return void (held = null)
      Object.assign(held, { pulled: true, room: on.up ? Math.max(0, on.room?.() ?? 0) : 0, high: box.offsetHeight })
      // From here on, no button below the finger is pressed at the end.
      box.setPointerCapture(e.pointerId)
    }
    held.by = by
    held.at = Math.max(-held.room, by)
    const taller = on.grows && held.at < 0
    box.style.maxHeight = taller ? `${held.high - held.at}px` : ''
    box.style.translate = taller ? '' : `0 ${held.at}px`
    on.moved?.(held.at)
  })
  const drop = (e: PointerEvent) => {
    if (held?.id !== e.pointerId) return
    const { by, at, pulled } = held
    held = null
    if (!pulled) return
    box.style.translate = box.style.maxHeight = ''
    on.moved?.(0)
    if (e.type === 'pointerup' && by > ENOUGH) on.down(by)
    else if (e.type === 'pointerup' && by < -ENOUGH && on.up) on.up(at)
    else sink(box, at)
    // Only now, because what the pull has pressed is meant.
    ends = true
  }
  addEventListener('pointerup', drop)
  addEventListener('pointercancel', drop)
}

/** Lets a box go to its place from so many px below it. */
export function sink(box: HTMLElement, from: number) {
  if (Math.abs(from) < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  box.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], { duration: MS, easing: EASE })
}
