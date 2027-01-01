/** The language of the page. English stands in the code where it is used, and is the key to its translation. */

/** Decided in index.html, before anything is drawn. Outside of a browser it is English. */
const LOCALES = { en: 'en-US', vi: 'vi-VN', de: 'de-DE' }
export type Language = keyof typeof LOCALES
const asked = globalThis.document?.documentElement.lang.slice(0, 2) ?? 'en'
export const language: Language = asked in LOCALES ? asked as Language : 'en'
/** For numbers and dates. */
export const locale = LOCALES[language]
interface Translation {
  default: Record<string, string>
  others: Record<string, string>
  /** Names of moons that are spelled in another way. They are not among the words, because some share theirs with a constellation. */
  moons?: Record<string, string>
  /** What gets an article inside a sentence, although it has none in English. */
  inSentence?: Record<string, string>
  /** A value in the form that its place in a sentence asks for, with the word before it, which can melt into one with the article. */
  inflected?(value: string, form: string, before: string): string
}
const translation: Translation | null = language === 'vi' ? await import('./vi.ts') : language === 'de' ? await import('./de.ts') : null
const words: Record<string, string> | null = translation?.default ?? null
/** What else people call something in the language of the page, for the search. `key` is its English name. */
export const alsoCalled = (key: string) => translation?.others[key] ?? ''
export const moonName = (key: string) => translation?.moons?.[key] ?? key
export const inSentence = (key: string) => translation?.inSentence?.[key]
/** Inside of a sentence. In German, nouns keep their capital letter. */
export const inLowerCase = (text: string) => (language === 'de' ? text : text.toLowerCase())

/**
 * In the language of the page: tr('Planet'), or tr`${far} from Earth`, whose key is '{0} from Earth'. Spaces around a text
 * are not part of its key. What has no translation stays as it is, like the names of most moons. In a translation, a letter
 * after the number asks for a form of the value: {0d}. Which ones there are is in the file of that language.
 */
export function tr(text: string | TemplateStringsArray, ...values: (string | number)[]): string {
  if (!words) return typeof text === 'string' ? text : String.raw({ raw: text }, ...values)
  const all = typeof text === 'string' ? text : text.reduce((before, part, i) => `${before}{${i - 1}}${part}`)
  const key = all.trim()
  const found = all.replace(key, () => words[key] ?? key)
  return typeof text === 'string' ? found : found.replace(/(\p{L}+ )?\{(\d)([a-z]?)\}/gu, (_, before = '', i, form) => (form ? translation!.inflected!(String(values[i]), form, before) : `${before}${values[i]}`))
}

/** A date in the language of the page. */
export const dateIn = (date: Date, options: Intl.DateTimeFormatOptions) =>
  // In Vietnamese, the browser leaves out the word before the year when a day is given, too.
  date.toLocaleDateString(locale, { timeZone: 'UTC', ...options }).replace(/(tháng \d+) (\d{4})$/, '$1 năm $2')
