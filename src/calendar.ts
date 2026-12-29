/** The small form below the clock, for whoever wants to go to a date of their own. */
import { RANGE, fromUnix, toUnix } from './time.ts'
import { button, node } from './ui.ts'
import { locale, tr } from './words.ts'

const digits = (x: number, count = 2) => String(x).padStart(count, '0')

/** A date as the fields of a form want it, by the clock of the place where the visitor is. */
export function fieldsOf(t: number) {
  // Rounded, or midnight could end up a millisecond earlier, on the day before.
  const d = new Date(Math.round(toUnix(t) * 1000))
  return { day: `${digits(d.getFullYear(), 4)}-${digits(d.getMonth() + 1)}-${digits(d.getDate())}`, time: `${digits(d.getHours())}:${digits(d.getMinutes())}` }
}

/** The other way around. Null for whatever is no date, or none with data. */
export function dateFrom(day: string, time: string): number | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !/^\d\d:\d\d/.test(time)) return null
  const t = fromUnix(new Date(`${day}T${time}`).getTime() / 1000)
  // The data begins and ends at midnight in Greenwich. Elsewhere, that is some hours into a day, and all of this day can be picked.
  return t > RANGE.start - 1 && t < RANGE.end + 1 ? Math.max(RANGE.start, Math.min(RANGE.end, t)) : null
}

/** What somebody has typed into the search, if that is a year or a date: "1985", "June 12 1985", or "1985-06-12". A year alone means this day in it. */
export function dateIn(query: string, today: number): number | null {
  const text = query.trim()
  const { day, time } = fieldsOf(today)
  if (/^\d{4}$/.test(text)) return dateFrom(`${text}${day.slice(4)}`, time)
  if (/^\d{4}-\d\d-\d\d$/.test(text)) return dateFrom(text, time)
  // Nobody can say which of two numbers is the month, so it has to have a name.
  if (!/^(\d{1,2}(st|nd|rd|th)?,? )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,? (\d{1,2}(st|nd|rd|th)?,? )?\d{4}$/i.test(text)) return null
  const said = Date.parse(text.replace(/(\d)(st|nd|rd|th)\b/i, '$1'))
  return Number.isNaN(said) ? null : dateFrom(fieldsOf(fromUnix(said / 1000)).day, time)
}
const plain = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' })
export const dayText = (t: number) => plain.format(new Date(toUnix(t) * 1000))

interface Actions {
  /** The date on the screen. */
  now(): number
  /** What the Sun is in front of by then, as seen from Earth. */
  behind(t: number): { id: string; name: string } | null
  /** Where somebody wants to go, and whether they want to see that constellation. */
  go(t: number, constellation?: string): void
}

export class Calendar {
  private readonly root: HTMLElement
  private readonly day = node('input')
  private readonly time = node('input')
  private readonly sun: HTMLButtonElement
  private readonly on: Actions
  private seen: { id: string; name: string } | null = null
  private asked: number | null = null

  constructor(root: HTMLElement, on: Actions) {
    this.root = root
    this.on = on
    const { day, time } = this
    Object.assign(day, { type: 'date', required: true, min: fieldsOf(RANGE.start).day, max: fieldsOf(RANGE.end).day })
    Object.assign(time, { type: 'time', required: true })
    this.sun = button('', () => { if (form.reportValidity()) this.leave(this.seen?.id) }, 'details')
    const go = node('button', 'go', tr('Show it'))
    const form = node('form', '', node('label', '', tr('Date'), day), node('label', '', tr('Time of day'), time), node('div', 'act', go, this.sun), node('p', 'note', tr('From 1950 to 2100, by your clock. A link to the view leads to the same moment.')))
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      this.leave()
    })
    form.addEventListener('input', () => this.look())
    root.append(node('h2', '', tr('Go to a date')), form)
    root.addEventListener('beforetoggle', (e) => {
      if ((e as ToggleEvent).newState !== 'open') return
      const { day: today, time: hour } = fieldsOf(this.asked ?? on.now())
      this.asked = null
      day.value = today
      time.value = hour
      this.look()
    })
    // With a finger, the keyboard or the wheels of the phone would cover the rest at once.
    root.addEventListener('toggle', (e) => { if ((e as ToggleEvent).newState === 'open' && !matchMedia('(pointer: coarse)').matches) day.focus() })
  }

  /** Opens the form, at the date on the screen or at another one. */
  show(asked: number | null = null) {
    this.asked = asked
    this.root.showPopover()
  }

  /** Most people pick the day on which they were born, and what stood behind the Sun by then is what they look for. */
  private look() {
    const t = dateFrom(this.day.value, this.time.value)
    this.seen = t === null ? null : this.on.behind(t)
    this.sun.hidden = !this.seen
    this.sun.textContent = this.seen ? tr`The Sun in ${this.seen.name}` : ''
  }

  private leave(constellation?: string) {
    const t = dateFrom(this.day.value, this.time.value)
    if (t === null) return
    this.root.hidePopover()
    this.on.go(t, constellation)
  }
}
