/** The language of the page. English stands in the code where it is used, and is the key to its translation. */

/** Decided in index.html, before anything is drawn. Outside of a browser it is English. */
export const language = globalThis.document?.documentElement.lang.startsWith('vi') ? 'vi' : 'en'
/** For numbers and dates. */
export const locale = { en: 'en-US', vi: 'vi-VN' }[language]
const translation = language === 'vi' ? await import('./vi.ts') : null
const words: Record<string, string> | null = translation?.default ?? null
/** What else people call something in the language of the page, for the search. `key` is its English name. */
export const alsoCalled = (key: string) => (translation?.others as Record<string, string> | undefined)?.[key] ?? ''

/**
 * In the language of the page: tr('Planet'), or tr`${far} from Earth`, whose key is '{0} from Earth'. Spaces around a text
 * are not part of its key. What has no translation stays as it is, like the names of most moons.
 */
export function tr(text: string | TemplateStringsArray, ...values: (string | number)[]): string {
  if (!words) return typeof text === 'string' ? text : String.raw({ raw: text }, ...values)
  const all = typeof text === 'string' ? text : text.reduce((before, part, i) => `${before}{${i - 1}}${part}`)
  const key = all.trim()
  const found = all.replace(key, () => words[key] ?? key)
  return typeof text === 'string' ? found : found.replace(/\{(\d)\}/g, (_, i) => String(values[i]))
}

/** A date in the language of the page. */
export const dateIn = (date: Date, options: Intl.DateTimeFormatOptions) =>
  // In Vietnamese, the browser leaves out the word before the year when a day is given, too.
  date.toLocaleDateString(locale, { timeZone: 'UTC', ...options }).replace(/(tháng \d+) (\d{4})$/, '$1 năm $2')
