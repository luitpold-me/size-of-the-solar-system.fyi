/** On a phone, everything but space is in one box at the lower edge. A finger pulls it up or down. */

/** From here on it is a pull, and then far enough to mean it, px. */
const [BEGIN, ENOUGH] = [6, 36]
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'
const MS = 380

export interface Pulled {
  /** Whether it can be pulled now, and there, with a finger or with a mouse. */
  can(on: Element, finger: boolean): boolean
  /** Upward, or downward. `by` is how far the finger has moved it already, px. */
  up?(by: number): void
  down(by: number): void
  /** How far it is from its place, for what hangs on its edge. */
  moved?(by: number): void
}

/** Lets a box follow the finger, and says in the end where that wanted it to go. */
export function pulls(box: HTMLElement, on: Pulled) {
  let held: { id: number; y: number; by: number; pulled: boolean } | null = null
  /** The browser still reports a click at the end of a pull. */
  let ends = false
  box.addEventListener('click', (e) => {
    if (ends) e.stopPropagation()
    ends = false
  }, true)
  box.addEventListener('pointerdown', (e) => {
    ends = false
    if (e.isPrimary && !e.button && on.can(e.target as Element, e.pointerType !== 'mouse')) held = { id: e.pointerId, y: e.clientY, by: 0, pulled: false }
  })
  addEventListener('pointermove', (e) => {
    if (held?.id !== e.pointerId) return
    const by = e.clientY - held.y
    if (!held.pulled) {
      if (Math.abs(by) < BEGIN) return
      held.pulled = true
      // From here on, no button below the finger is pressed at the end.
      box.setPointerCapture(e.pointerId)
    }
    // There is nothing above the highest place, so it gives way only a little.
    held.by = on.up || by > 0 ? by : by / 6
    box.style.translate = `0 ${held.by}px`
    on.moved?.(held.by)
  })
  const drop = (e: PointerEvent) => {
    if (held?.id !== e.pointerId) return
    const { by, pulled } = held
    held = null
    if (!pulled) return
    box.style.translate = ''
    on.moved?.(0)
    if (e.type === 'pointerup' && by > ENOUGH) on.down(by)
    else if (e.type === 'pointerup' && by < -ENOUGH && on.up) on.up(by)
    else sink(box, by)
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
