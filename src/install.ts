/** What Chrome, Edge, and Samsung Internet hand over when the site can become an app. Safari and Firefox do not know it. */
interface Prompt extends Event { prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }> }
/** A script in index.html keeps it there, because it can come before this file has arrived. */
const held = globalThis as { installPrompt?: Prompt | null }

/** How this browser puts the site among the apps: with a button, or with steps that only somebody else can take. Null if it does not. */
export type Way = 'button' | 'iphone' | 'android' | 'mac'

interface Browser { userAgent: string; maxTouchPoints: number }

export function wayFor({ userAgent: name, maxTouchPoints }: Browser, asked: boolean): Way | null {
  if (asked) return 'button'
  // An iPad says that it is a Mac, but no Mac has a touchscreen.
  const mac = /Macintosh/.test(name) && maxTouchPoints < 2
  // The browsers within other apps leave out this word, and cannot do it.
  if (/iPhone|iPad|iPod/.test(name) || (/Macintosh/.test(name) && !mac)) return /Safari\//.test(name) ? 'iphone' : null
  if (/Android/.test(name)) return /; wv\)/.test(name) ? null : 'android'
  // Safari can since version 17. Others on a Mac name themselves, too.
  if (mac && !/Chrome|Firefox/.test(name) && Number(/Version\/(\d+).*Safari/.exec(name)?.[1]) >= 17) return 'mac'
  return null
}

let installed = false
if (typeof addEventListener === 'function') addEventListener('appinstalled', () => { installed = true })

/** Null as well for whoever has it there already and looks at it now. */
export function wayToInstall(): Way | null {
  const isApp = ['standalone', 'fullscreen', 'minimal-ui'].some((mode) => matchMedia(`(display-mode: ${mode})`).matches) || (navigator as { standalone?: boolean }).standalone
  return isApp || installed ? null : wayFor(navigator, !!held.installPrompt)
}

/** Lets the browser ask. Each of its offers is good for one question, and after a no it makes a new one when it likes. */
export async function install() {
  const offer = held.installPrompt
  held.installPrompt = null
  // A browser may refuse to ask. Then it is as after a no.
  const answer = await offer?.prompt().catch(() => null)
  if (answer?.outcome === 'accepted') installed = true
}
