/** Goes to any date. The browser brings the field, so it can be typed, turned, or picked, whatever is usual on the device. */
import { RANGE, dateAt, fromUnix } from './time.ts'
import { node } from './ui.ts'
import { locale, tr } from './words.ts'

/** A moment as such a field wants it, to the minute, in the time of the place where the visitor is. */
export function forField(t: number) {
  const date = dateAt(t)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`
}
/** The other way round. The first and the last minute may lie a bit outside of the data. */
export const fromField = (value: string) => Math.max(RANGE.start, Math.min(RANGE.end, fromUnix(Date.parse(value) / 1000)))
/** Which time the field means. It depends on the date: in summer, or decades ago, it can be another one than today. */
export const zoneOf = (value: string) => new Intl.DateTimeFormat(locale, { timeZoneName: 'short' }).formatToParts(new Date(value)).find(({ type }) => type === 'timeZoneName')!.value

/** Fills the box that opens below the clock. */
export function datePicker(box: HTMLFormElement, now: () => number, go: (t: number) => void) {
  const field = node('input')
  field.type = 'datetime-local'
  field.required = true
  field.id = 'when-field'
  field.min = forField(RANGE.start)
  field.max = forField(RANGE.end)
  // Opening the box puts the keyboard here.
  field.autofocus = true
  const name = node('label', '', tr('Go to a date'))
  name.htmlFor = field.id
  const enter = node('button', 'go', tr('Go'))
  const about = node('p')
  about.id = 'when-about'
  field.setAttribute('aria-describedby', about.id)
  box.append(name, field, enter, about)
  const tell = () => {
    if (field.value) about.textContent = tr`From 1950 to 2099, in your local time (${zoneOf(field.value)}).`
  }
  field.addEventListener('input', tell)
  box.addEventListener('beforetoggle', ({ newState }) => {
    if (newState !== 'open') return
    field.value = forField(now())
    tell()
  })
  box.addEventListener('submit', (e) => {
    e.preventDefault()
    // The clock comes first: what has the focus next reads it out.
    go(fromField(field.value))
    box.hidePopover()
  })
}
