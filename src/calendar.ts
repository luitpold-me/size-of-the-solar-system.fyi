/** The small form below the clock, for whoever wants to go to a date of their own. */
import { RANGE, dateAt, fromUnix } from './time.ts'
import { button, node } from './ui.ts'
import { language, locale, tr } from './words.ts'

const digits = (x: number, count = 2) => String(x).padStart(count, '0')

/** A date as the fields of a form want it, by the clock of the place where the visitor is. */
export function fieldsOf(t: number) {
  const d = dateAt(t)
  return { day: `${digits(d.getFullYear(), 4)}-${digits(d.getMonth() + 1)}-${digits(d.getDate())}`, time: `${digits(d.getHours())}:${digits(d.getMinutes())}` }
}

/** The data begins and ends at midnight in Greenwich. Elsewhere, that is some hours into a day, and all of this day can be picked. */
const [FIRST, LAST] = [fieldsOf(RANGE.start).day, fieldsOf(RANGE.end - 1e-3).day]

/** The other way around. Null for whatever is no date, or none with data. */
export function dateFrom(day: string, time: string): number | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !/^\d\d:\d\d/.test(time) || day < FIRST || day > LAST) return null
  const d = new Date(`${day}T${time}`)
  // Browsers do not agree on February 30: for some it is in March, for others it is nothing.
  if (Number.isNaN(d.getTime()) || new Date(`${day}T12:00Z`).toISOString().slice(0, 10) !== day) return null
  return Math.max(RANGE.start, Math.min(RANGE.end, fromUnix(d.getTime() / 1000)))
}

const MONTHS = [/^jan(uary)?$/, /^feb(ruary)?$/, /^mar(ch)?$/, /^apr(il)?$/, /^may$/, /^june?$/, /^july?$/, /^aug(ust)?$/, /^sept?(ember)?$/, /^oct(ober)?$/, /^nov(ember)?$/, /^dec(ember)?$/]
/**
 * What somebody has typed into the search, if that is a year or a date: "1985", "June 12, 1985", "1985-06-12", or "12 tháng 6 năm 1985".
 * A year alone means this day in it. In English, nobody can say which of two numbers is the month, so it has to have a name.
 */
export function dateIn(query: string, today: number): number | null {
  const text = query.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\b(ngay|nam)\b|[.,\s]+/g, ' ').replace(/ +/g, ' ').trim()
  const now = fieldsOf(today)
  const at = (year: string, month: number | string, day: number | string = 1) => dateFrom(`${year}-${digits(Number(month))}-${digits(Number(day))}`, now.time)
  const only = (form: RegExp) => form.exec(text)?.slice(1)
  const year = only(/^(\d{4})$/)
  // On February 29, most years have no such day.
  if (year) return at(year[0], now.day.slice(5, 7), now.day.slice(8)) ?? at(year[0], now.day.slice(5, 7), 28)
  const iso = only(/^(\d{4})-(\d\d?)-(\d\d?)$/)
  if (iso) return at(iso[0], iso[1], iso[2])
  const numbered = only(/^(?:(\d\d?) )?thang (\d\d?) (\d{4})$/) ?? (language === 'vi' ? only(/^(\d\d?)[/ -](\d\d?)[/ -](\d{4})$/) : undefined)
  if (numbered) return at(numbered[2], numbered[1], numbered[0])
  const named = only(/^(?:(\d\d?)(?:st|nd|rd|th)? )?([a-z]+)(?: (\d\d?)(?:st|nd|rd|th)?)? (\d{4})$/)
  if (!named || (named[0] && named[2])) return null
  const month = MONTHS.findIndex((name) => name.test(named[1])) + 1
  return month ? at(named[3], month, named[0] ?? named[2]) : null
}
/** Which time the clock of the visitor means on a date: in summer, or decades ago, it can be another one than today. */
export const zoneOf = (t: number) => new Intl.DateTimeFormat(locale, { timeZoneName: 'short' }).formatToParts(dateAt(t)).find(({ type }) => type === 'timeZoneName')!.value
const plain = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' })
export const dayText = (t: number) => plain.format(dateAt(t))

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
  private readonly note = node('p', 'note')
  private readonly on: Actions
  private seen: { id: string; name: string } | null = null
  private asked: number | null = null

  constructor(root: HTMLElement, on: Actions) {
    this.root = root
    this.on = on
    const { day, time } = this
    Object.assign(day, { type: 'date', required: true, min: FIRST, max: LAST })
    Object.assign(time, { type: 'time', required: true })
    this.note.id = 'when-note'
    for (const field of [day, time]) field.setAttribute('aria-describedby', this.note.id)
    this.sun = button('', () => { if (form.reportValidity()) this.leave(this.seen?.id) }, 'details')
    const go = node('button', 'go', tr('Show it'))
    const form = node('form', '', node('label', '', tr('Date'), day), node('label', '', tr('Time of day'), time), node('div', 'act', go, this.sun), this.note)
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
    root.addEventListener('toggle', (e) => {
      const { activeElement: at } = document
      if ((e as ToggleEvent).newState === 'open') this.enter()
      // Not every browser takes the focus from a field that is gone, and as long as it is there, no shortcut works.
      else if (at instanceof HTMLElement && root.contains(at)) at.blur()
    })
  }

  /** Opens the form, at the date on the screen or at another one. */
  show(asked: number | null = null) {
    this.asked = asked
    this.root.showPopover()
    // The browser only tells about it later, and until then, the next key would be lost.
    this.enter()
  }

  private enter() {
    // With a finger, the keyboard or the wheels of the phone would cover the rest at once.
    if (!this.root.contains(document.activeElement) && !matchMedia('(pointer: coarse)').matches) this.day.focus()
  }

  /** Most people pick the day on which they were born, and what stood behind the Sun by then is what they look for. */
  private look() {
    const t = dateFrom(this.day.value, this.time.value)
    // Whoever compares with a published time has to know which one this is.
    this.note.textContent = tr`From 1950 to 2100, by your clock (${zoneOf(t ?? this.on.now())}). A link to the view leads to the same moment.`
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
