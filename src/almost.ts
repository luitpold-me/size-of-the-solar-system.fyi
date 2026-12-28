/** Finds what somebody meant when nothing has the name that they typed. */

/** Letters that have to change, come, go, or trade places with the next one. Stops counting beyond `most`. */
export function apart(a: string, b: string, most: number) {
  if (Math.abs(a.length - b.length) > most) return Infinity
  let [before, last] = [[] as number[], Array.from({ length: b.length + 1 }, (_, j) => j)]
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    if (Math.min(...row) > most) return Infinity
    ;[before, last] = [last, row]
  }
  return last[b.length] > most ? Infinity : last[b.length]
}

/** What a word sounds like in English: only its consonants, with those that sound alike made the same. Beetlejuice is Betelgeuse. */
export const soundOf = (word: string) => word.replace(/ph/g, 'f').replace(/[aeiouyhw]/g, '').replace(/[gj]/g, 'j').replace(/[cszxkq]/g, 's').replace(/[dt]/g, 't').replace(/[bp]/g, 'b').replace(/[fv]/g, 'f').replace(/(.)\1+/g, '$1')

/** Fewer consonants than this fit to too much. */
const HEARD = 5
const begins = (word: string) => word[0].replace(/[kq]/, 'c')
const digits = (word: string) => word.replace(/\D/g, '')

/** The closest ones, best first. `namesOf` gives all names of a thing, in small letters without marks and spaces. */
export function almost<T extends { rank: number }>(typed: string, all: readonly T[], namesOf: (x: T) => string[], count = 5): T[] {
  // A short word turns into another one quickly.
  const most = typed.length < 4 ? 0 : typed.length < 6 ? 1 : typed.length < 9 ? 2 : 3
  if (!most) return []
  const sound = soundOf(typed)
  const near = all.flatMap((x) => {
    // Another number is another thing, and no slip of the finger.
    const names = namesOf(x).filter((name) => name && digits(name) === digits(typed))
    if (!names.length) return []
    const letters = Math.min(...names.map((name) => apart(typed, name, most)))
    if (letters < Infinity) return [{ x, far: letters }]
    return sound.length >= HEARD && names.some((name) => begins(name) === begins(typed) && soundOf(name) === sound) ? [{ x, far: most }] : []
  }).sort((a, b) => a.far - b.far || b.x.rank - a.x.rank)
  return near.filter(({ far }) => far <= near[0].far + 1).slice(0, count).map(({ x }) => x)
}
