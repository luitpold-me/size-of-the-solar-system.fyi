import { MOTIONS, animate, iconOf, lengthOf } from './motion.ts'
import type { Sound, SoundName } from './sound.ts'
import type { IconName } from './ui.ts'

/** Everything that can be pressed. */
const CONTROLS = 'button, summary, a[href], [type=radio]'
/** What would do nothing now does not answer either. */
const OFF = ':disabled, [aria-disabled="true"]'
/** How loud an icon is: quiet below the pointer, and under a press loud enough to be heard beside its answer. */
const [POINTED, PRESSED] = [0.7, 1.5]

/** What a press does, as the page itself says it. Its own listeners have run by now, but a fold is yet to move. */
function answerOf(control: Element): SoundName {
  if (control.role === 'switch') return control.ariaChecked === 'true' ? 'on' : 'off'
  if (control.matches('[type=radio]')) return 'on'
  if (control.matches('summary')) return (control.parentElement as HTMLDetailsElement).open ? 'close' : 'open'
  // The browser opens a list only after this.
  const list = control instanceof HTMLButtonElement && control.popoverTargetElement
  if (list) return list.matches(':popover-open') ? 'close' : 'open'
  if (control.ariaExpanded) return control.ariaExpanded === 'true' ? 'open' : 'close'
  return 'tap'
}

/**
 * Lets every control answer when somebody points at it or presses it: with a sound, and with a motion of its icon that has
 * a sound of its own. One place for all of them, so that new controls need nothing. `press` is the answer to a press, for keys.
 */
export function answers(sound: Sound, calm: () => boolean) {
  const move = (control: Element, loud: number, again: boolean) => {
    const svg = iconOf(control)
    if (!svg?.isConnected || calm() || !animate(svg, again) || !loud) return
    const motion = MOTIONS[svg.dataset.name as IconName]
    sound.move(motion.voice, lengthOf(motion), loud)
  }
  const press = (control: Element | null) => {
    if (control?.matches(OFF)) return
    sound.play(control ? answerOf(control) : 'tap')
    if (control) move(control, PRESSED, true)
  }
  const controlOf = (e: Event) => (e.target instanceof Element ? e.target.closest(CONTROLS) : null)

  /** Where the mouse was last. What comes to a resting pointer by itself, like the name of a planet, was not pointed at. */
  let [x, y] = [NaN, NaN]
  const rests = (e: PointerEvent) => e.clientX === x && e.clientY === y
  addEventListener('pointermove', (e) => { [x, y] = [e.clientX, e.clientY] }, { capture: true, passive: true })
  addEventListener('pointerover', (e) => {
    const control = controlOf(e)
    if (!control || e.pointerType !== 'mouse' || e.buttons || control.matches(OFF) || rests(e)) return
    if (e.relatedTarget instanceof Node && control.contains(e.relatedTarget)) return
    sound.play('hover')
    move(control, POINTED, false)
  }, { passive: true })
  // The keyboard moves the icon, but Tab makes no noise.
  addEventListener('focusin', (e) => {
    const control = controlOf(e)
    if (control?.matches(':focus-visible') && !control.matches(OFF)) move(control, 0, false)
  })
  addEventListener('click', (e) => {
    const control = controlOf(e)
    if (control) press(control)
  })
  return { press, rests }
}
