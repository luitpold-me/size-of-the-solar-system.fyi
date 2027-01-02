import { LY_KM } from './system.ts'
import { locale, tr } from './words.ts'

/** Numbers with their units, metric or as in the US. All values are kept in km, kg, and kelvins, and only converted here. */

/** Decided in index.html, like the language. */
export const us = globalThis.document?.documentElement.dataset?.units === 'us'
/** All three are exact by definition. */
const [MILE_KM, FOOT_KM, POUND_KG] = [1.609344, 0.0003048, 0.45359237]
const unitsOf = (km: number) => (us ? km / MILE_KM : km)

/** For sentences without a number. */
export const KM = us ? tr('miles') : 'km'

export const n0 = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
/** Making one takes far longer than using it, and a list has hundreds of numbers. */
const formats: Intl.NumberFormat[] = []
export const sig = (x: number, digits = 4) => (formats[digits] ??= new Intl.NumberFormat(locale, { maximumSignificantDigits: digits })).format(x)
const miles = (text: string) => (text === '1' ? tr`${text} mile` : tr`${text} miles`)

export function trillions(km: number, digits = 4) {
  const x = sig(unitsOf(km) / 1e12, digits)
  return us ? tr`${x} trillion miles` : tr`${x} trillion km`
}

/** `digits` is how many the source is good for. They count in the unit that is shown, or converting would make up more. */
export function formatKm(km: number, digits = 15) {
  const few = Math.min(digits, 4)
  if (km >= LY_KM) {
    const years = sig(km / LY_KM, few)
    return years === '1' ? tr`${years} light-year` : tr`${years} light-years`
  }
  const x = Number(unitsOf(km).toPrecision(digits))
  // As the reader sees it, or there would be 1,000 million of something.
  const shown = Number(x.toPrecision(few))
  if (shown >= 1e12) return trillions(km, few)
  if (shown >= 1e9) return us ? tr`${sig(x / 1e9)} billion miles` : tr`${sig(x / 1e9)} billion km`
  if (x >= 1e6) return us ? tr`${sig(x / 1e6)} million miles` : tr`${sig(x / 1e6)} million km`
  if (x >= 1) return formatSize(km, x >= 100 ? Math.min(digits, Math.floor(Math.log10(x)) + 1) : Math.min(digits, 3))
  return formatSize(km, Math.min(digits, 3))
}

/** In which unit a length is said, km. Numbers that are easy to read are round in this one. */
export const unitOf = (km: number) => (km >= LY_KM ? LY_KM : !us ? 1 : km >= MILE_KM ? MILE_KM : FOOT_KM)

/** The same without words for millions, for sizes. Below one mile or kilometer, no source has more than three digits. */
export function formatSize(km: number, digits: number) {
  if (unitsOf(km) >= 1) return us ? miles(sig(unitsOf(km), digits)) : `${sig(km, digits)} km`
  return us ? `${sig(km / FOOT_KM, Math.min(digits, 3))} ft` : `${sig(km * 1000, Math.min(digits, 3))} m`
}

/** Length, width, and height, all in the unit that fits the longest. */
export function formatSides(sides: number[], digits = 4) {
  const [unit, km] = us ? (sides[0] < MILE_KM ? ['ft', FOOT_KM] as const : [KM, MILE_KM] as const) : sides[0] < 1 ? ['m', 0.001] as const : ['km', 1] as const
  return `${sides.map((side) => sig(side / km, digits)).join(' × ')} ${unit}`
}

/** From one length to another, as rough as the source gives them. */
export function formatRange(from: number, to: number, digits: number) {
  const [unit, km] = us ? (unitsOf(to) < 1 ? ['ft', FOOT_KM] as const : [KM, MILE_KM] as const) : to < 1 ? ['m', 0.001] as const : ['km', 1] as const
  return tr`${sig(from / km, digits)} to ${sig(to / km, digits)} ${unit}`
}

export const formatSpeed = (kmS: number, digits = 4) => `${sig(unitsOf(kmS), digits)} ${us ? 'mi/s' : 'km/s'}`
export const formatPush = (from: number, to: number, digits: number) => tr`from ${sig(unitsOf(from), digits)} to ${formatSpeed(to, digits)}`
/** Weak pulls, in thousandths of a meter per second in each second. */
export const formatPull = (kmS2: number) => (us ? `${sig((kmS2 / FOOT_KM) * 12, 3)} in/s²` : `${sig(kmS2 * 1e6, 3)} mm/s²`)
/** Speeds that people know from the road. */
export const formatHourly = (kmH: number) => (us ? tr`${n0.format(unitsOf(kmH))} mph` : `${n0.format(kmH)} km/h`)

const superscript = (x: number) => String(x).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])
export function formatMass(kg: number) {
  const x = us ? kg / POUND_KG : kg
  const e = Math.floor(Math.log10(x))
  return `${sig(x / 10 ** e)} × 10${superscript(e)} ${us ? 'lb' : 'kg'}`
}

/** Of surfaces, to the nearest ten degrees. */
export function formatHeat(kelvin: number) {
  const celsius = kelvin - 273.15
  return `${n0.format(Math.round((us ? celsius * 1.8 + 32 : celsius) / 10) * 10)} ${us ? '°F' : '°C'}`
}
