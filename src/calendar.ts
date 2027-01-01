/** All about the time on the screen: a line of years, and a form for whoever wants to go to a date of their own. */
import { RANGE, dateAt, fromUnix } from './time.ts'
import { button, closer, mainButton, node } from './ui.ts'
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

/** In English and in German, without marks. */
const MONTHS = [/^jan(uary?|ner)?$/, /^feb(ruary?)?$/, /^ma(r|rch|e?rz)$/, /^apr(il)?$/, /^ma[yi]$/, /^jun[ei]?$/, /^jul[yi]?$/, /^aug(ust)?$/, /^sept?(ember)?$/, /^o[ck]t(ober)?$/, /^nov(ember)?$/, /^de[cz](ember)?$/]
/**
 * What somebody has typed into the search, if that is a year or a date: "1985", "June 12, 1985", "1985-06-12", "12. Juni 1985", or "12 tháng 6 năm 1985".
 * A year alone means this day in it. In English, nobody can say which of two numbers is the month, so it has to have a name.
 */
export function dateIn(query: string, today: number): number | null {
  const text = query.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\b(ngay|nam|am)\b|[.,\s]+/g, ' ').replace(/ +/g, ' ').trim()
  const now = fieldsOf(today)
  const at = (year: string, month: number | string, day: number | string = 1) => dateFrom(`${year}-${digits(Number(month))}-${digits(Number(day))}`, now.time)
  const only = (form: RegExp) => form.exec(text)?.slice(1)
  const year = only(/^(\d{4})$/)
  // On February 29, most years have no such day.
  if (year) return at(year[0], now.day.slice(5, 7), now.day.slice(8)) ?? at(year[0], now.day.slice(5, 7), 28)
  const iso = only(/^(\d{4})-(\d\d?)-(\d\d?)$/)
  if (iso) return at(iso[0], iso[1], iso[2])
  const numbered = only(/^(?:(\d\d?) )?thang (\d\d?) (\d{4})$/) ?? (language !== 'en' ? only(/^(\d\d?)[/ -](\d\d?)[/ -](\d{4})$/) : undefined)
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
  /** The hand is on the line of years. */
  slide(t: number): void
  today(): void
}

/** How fine the line of years is, days. */
const STEP = 1

export class Calendar {
  private readonly root: HTMLElement
  private readonly day = node('input')
  private readonly time = node('input')
  private readonly line = node('input')
  private readonly sun: HTMLButtonElement
  private readonly back: HTMLButtonElement
  private readonly note = node('p', 'note')
  private readonly on: Actions
  private seen: { id: string; name: string } | null = null
  private sliding = false
  /** Somebody looks for a sign. Then the date is a question, and space stays where it is until they follow the answer. */
  private signs = false

  constructor(root: HTMLElement, on: Actions) {
    this.root = root
    this.on = on
    const { day, time, line } = this
    Object.assign(day, { type: 'date', required: true, min: FIRST, max: LAST })
    Object.assign(time, { type: 'time', required: true })
    Object.assign(line, { type: 'range', min: String(Math.ceil(RANGE.start)), max: String(Math.floor(RANGE.end)), step: String(STEP) })
    line.ariaLabel = tr('Year')
    this.note.id = 'when-note'
    for (const field of [day, time]) field.setAttribute('aria-describedby', this.note.id)
    // Only for whoever looks for it. Elsewhere, most people take it for the sign of a horoscope.
    this.sun = button('', () => { if (form.reportValidity()) this.leave(this.seen?.id) }, 'plain')
    const years = node('div', 'years', line, node('p', '', ...['1950', '2000', '2050', '2100'].map((year) => node('span', '', year))))
    const form = node('form', '', node('label', '', tr('Date'), day), node('label', '', tr('Time of day'), time), this.sun, this.note)
    form.addEventListener('submit', (e) => e.preventDefault())
    // Without a button for it, browsers do not take Enter in one of two fields as the end.
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.target === this.sun) return
      e.preventDefault()
      if (form.reportValidity()) this.leave()
    })
    form.addEventListener('input', () => this.look())
    // Whoever types a date sees it behind the form, as soon as it is one.
    form.addEventListener('change', () => { if (!this.signs) this.leave(undefined, false) })
    line.addEventListener('input', () => {
      this.sliding = true
      // Its days are counted at noon, and its ends are those of all dates. The very last moment belongs to the next day.
      on.slide(line.value === line.min ? RANGE.start : line.value === line.max ? RANGE.end - 1e-3 : Number(line.value))
      this.fill()
    })
    // Not every browser says that something has changed if a drag ends where it began.
    for (const type of ['change', 'pointerup', 'touchend', 'blur']) line.addEventListener(type, () => { this.sliding = false })
    this.back = mainButton('now', tr('Today'), () => {
      if (this.back.ariaDisabled === 'true') return
      on.today()
      this.fill()
    })
    root.prepend(node('i', 'grip'), node('header', '', node('h2', '', tr('Time')), closer(() => root.hidePopover())))
    root.append(years, form, this.back)
    root.addEventListener('beforetoggle', (e) => {
      if ((e as ToggleEvent).newState === 'open') return this.fill()
      // Browsers take the focus from a field that is gone only with the next picture, or never. Until then, no shortcut would work.
      const { activeElement: at } = document
      if (at instanceof HTMLElement && root.contains(at)) at.blur()
    })
  }

  get open() {
    return this.root.matches(':popover-open')
  }

  /** Opens it at the date on the screen, or goes to another one first. With what the Sun stands in front of by then, for whoever has asked for that. */
  show(asked: number | null = null, sign = false) {
    this.signs = sign
    this.root.classList.toggle('zodiac', sign)
    if (asked !== null) this.on.go(asked)
    if (this.open) this.fill()
    else this.root.showPopover()
    // With a finger, the keyboard or the wheels of the phone would cover the rest at once.
    if (!matchMedia('(pointer: coarse)').matches) this.day.focus()
  }

  /** Whoever is there already has no way back. It stays in its place, so that the keyboard does not lose it. */
  tellNow(isNow: boolean) {
    this.back.ariaDisabled = String(isNow)
  }

  /** While time runs, all of it goes along, except where somebody types. */
  follow() {
    if (this.open && !this.sliding && !this.signs && !this.root.contains(document.activeElement)) this.fill()
  }

  private fill() {
    const t = this.on.now()
    const { day: today, time: hour } = fieldsOf(t)
    if (!this.sliding) this.line.value = String(t)
    if (this.day.value === today && this.time.value === hour) return
    this.day.value = today
    this.time.value = hour
    this.look()
  }

  /** Most people pick the day on which they were born, and what stood behind the Sun by then is what they look for. */
  private look() {
    const t = dateFrom(this.day.value, this.time.value)
    // Whoever compares with a published time has to know which one this is.
    this.note.textContent = tr`From 1950 to 2100, by your clock (${zoneOf(t ?? this.on.now())}).`
    this.line.ariaValueText = dayText(t ?? this.on.now())
    if (t !== null && !this.sliding) this.line.value = String(t)
    this.seen = t === null ? null : this.on.behind(t)
    this.sun.hidden = !this.seen
    this.sun.textContent = this.seen ? tr`The Sun in ${this.seen.name}` : ''
  }

  private leave(constellation?: string, closes = true) {
    const t = dateFrom(this.day.value, this.time.value)
    if (t === null) return
    if (closes) this.root.hidePopover()
    this.on.go(t, constellation)
  }
}
