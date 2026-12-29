/**
 * What a star without a name is called on the map. Nobody can do much with its number, so the label says what is there instead.
 * It follows from what the site knows about the star anyway, by the same rules in scripts/build-faint.ts and here.
 */
import { FLAGS, KINDS, placesOf, type DETAILS, type Kind, type Values } from './faint-files.ts'
import { tr } from './words.ts'

/** In the files, each stands for its place in this list. */
export const SORTS = ['Red giant', 'Blue giant', 'Blue star', 'Like the Sun', 'Red dwarf', 'White dwarf', 'Double star'] as const
export type Sort = (typeof SORTS)[number]

export interface Seen {
  /** From 10 parsecs away. */
  magnitude: number
  /** Color index B-V. */
  color: number
  /** Spectral type. */
  type?: string
  /** What is known about its size. */
  kind: Kind | 'measured'
  /** Whether its distance is as good as it says, and so its true brightness. */
  sure: boolean
}

/** Brightness and color of the Sun as a star: Willmer 2018 and Ramírez 2012. */
export const SUN_MAGNITUDE = 4.81
const SUN_COLOR = 0.653
/**
 * Where these are among all stars by color and true brightness is far from all others, so that nothing has to be decided closely. Between them
 * are most of the stars, and these are called nothing. A spectrum can say more, or that the light is only red because of dust.
 */
export function sortOf({ magnitude, color, type = '', kind, sure }: Seen): Sort | null {
  if (!sure || kind === 'disagree') return null
  // The light of two, taken for that of one, would look like another star.
  if (kind === 'double' || kind === 'eclipses') return 'Double star'
  const heat = /[OBAFGKMCSNR]/.exec(type)?.[0] ?? ''
  const size = /^[^IV]*(Ia|Ib|III|II|IV|V|I)/.exec(type)?.[1]
  const giant = size === 'III' || size === 'II'
  if (/^D[A-Z]/.test(type) || (magnitude > 10 && color < 0.9)) return 'White dwarf'
  if (magnitude > 8 && color > 1.4) return 'Red dwarf'
  if (magnitude < 2 && magnitude > -3.5 && color > 1.2) return (size && !giant) || 'OBAF'.includes(heat || 'M') ? null : 'Red giant'
  if (magnitude < 3 && color < -0.05) return !'OB'.includes(heat) ? null : giant ? 'Blue giant' : 'Blue star'
  const alike = Math.abs(magnitude - SUN_MAGNITUDE) < 0.4 && Math.abs(color - SUN_COLOR) < 0.06 && (kind === 'plain' || kind === 'measured')
  // The old spectra are rough, but none of the Sun's kind is far from its type, G2.
  return alike && (!size || size === 'V') && (!heat || /F[89]|G|K0/.test(type)) ? 'Like the Sun' : null
}

/** From here on, a number in the files says how many planets are known. */
const PLANETS = 16
/** What stands on the label, as a number for the files. 0: nothing. Planets are worth more than the rest. */
export const signOf = (seen: Seen, planets: number) => {
  const sort = sortOf(seen)
  return !seen.sure ? 0 : planets ? PLANETS + Math.min(planets, 99) : sort ? SORTS.indexOf(sort) + 1 : 0
}
export const hasPlanets = (sign: number) => sign >= PLANETS
/** The same as text. */
export function textOf(sign: number) {
  if (!hasPlanets(sign)) return tr(SORTS[sign - 1])
  return sign === PLANETS + 1 ? tr('Has 1 planet') : tr`Has ${sign - PLANETS} planets`
}

/** What is known about a star that only binoculars show, in a tile or among all. `look` is its brightness and color as stars.ts has them. */
export const seenIn = (tile: Values<typeof DETAILS>, look: ArrayLike<number>, i: number, types: string[]): Seen => ({
  magnitude: look[i * 2] / 1000, color: look[i * 2 + 1] / 1000, type: types[tile.type[i]], kind: KINDS[tile.kind[i]], sure: !(tile.flags[i] & (FLAGS.unclear | FLAGS.rough)),
})
export function signsOf(stars: Values<typeof DETAILS>, types: string[]) {
  const { look } = placesOf(stars)
  return Array.from(stars.kind, (_, i) => signOf(seenIn(stars, look, i, types), stars.planets[i]))
}

/** On its card, where it stands alone. */
export const kindOf = (sort: Sort | null) => (sort === 'Like the Sun' ? 'Star like the Sun' : sort ?? 'Star')

/** Such a label belongs to a dot that nobody has met yet: its place in the counting of sky.ts, and what stands on it. */
export type StrangerId = `dot-${number}-${number}`
export const strangerId = (at: number, sign: number): StrangerId => `dot-${at}-${sign}`
export function strangerOf(id: string) {
  if (!id.startsWith('dot-')) return null
  const [, at, sign] = id.split('-')
  return { at: +at, sign: +sign }
}
