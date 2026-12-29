/**
 * The form of the files with orbits around Earth, for the scripts that write them and for what reads them. It needs nothing else, because
 * one of the scripts runs every day where no packages are installed.
 */

/** One orbit. Angles are in degrees. */
export interface ElementSet {
  /** From when on it counts, and the moment for which it was made, in TDB days since J2000. */
  from: number
  epoch: number
  /** Turns per day. */
  turns: number
  /** Out of round by this much, toward the lowest point: along the direction of the node, and at a right angle to it. */
  ex: number
  ey: number
  tilt: number
  node: number
  /** From the node to where it would be by now if the orbit were round. */
  along: number
  /** How much thin air slows it down. */
  drag: number
}

/** The numbers of a set are kept as whole ones: how many of them make up one unit. */
export const STEPS = { from: 1e5, epoch: 1e5, turns: 1e7, ex: 1e7, ey: 1e7, tilt: 1e5, node: 1e5, along: 1e5, drag: 1e7 } as const
export const KEYS = Object.keys(STEPS) as (keyof typeof STEPS)[]
/** For thousands of dots, 10 m do not matter. */
export const COARSE: Record<keyof typeof STEPS, number> = { ...STEPS, ex: 1e6, ey: 1e6, tilt: 1e4, node: 1e4, along: 1e4, drag: 1e6 }

/**
 * Whole numbers from below 0 to above. Each is stored as the difference from the one before, small negative ones as small positive
 * ones, and first all of the lowest bytes, then all second ones. That packs well.
 */
export function packColumn(values: number[]) {
  const out = new Uint8Array(values.length * 4)
  let before = 0
  values.forEach((value, i) => {
    if (!Number.isSafeInteger(value) || Math.abs(value) >= 2 ** 31) throw new Error(`${value} has no room`)
    const step = (value - before) | 0
    before = value
    const small = (step << 1) ^ (step >> 31)
    for (let b = 0; b < 4; b++) out[b * values.length + i] = small >>> (8 * b)
  })
  return out
}
export function readColumn(bytes: Uint8Array, count: number) {
  const out = new Int32Array(count)
  let value = 0
  for (let i = 0; i < count; i++) {
    let small = 0
    for (let b = 0; b < 4; b++) small |= bytes[b * count + i] << (8 * b)
    out[i] = value = (value + ((small >>> 1) ^ -(small & 1))) | 0
  }
  return out
}

export const packSets = (sets: ElementSet[], steps: Record<keyof typeof STEPS, number> = STEPS) => KEYS.map((key) => packColumn(sets.map((set) => Math.round(set[key] * steps[key]))))
export function readSets(file: ArrayBuffer, { offset, count }: { offset: number; count: number }, steps: Record<keyof typeof STEPS, number> = STEPS): ElementSet[] {
  const columns = KEYS.map((_, k) => readColumn(new Uint8Array(file, offset + k * count * 4, count * 4), count))
  return Array.from({ length: count }, (_, i) => Object.fromEntries(KEYS.map((key, k) => [key, columns[k][i] / steps[key]])) as unknown as ElementSet)
}

/** What comes from CelesTrak every day. The number is part of its address: a page from before a change of the form asks for the old one. */
export const LIVE = { satellites: 'live/satellites-1.bin', near: 'live/near-1.json' }
/** The latest orbits of what has a card, by its id here. */
export interface NearFile {
  /** When it was fetched, in seconds since 1970. */
  made: number
  sets: Record<string, ElementSet[]>
}
/** How often a day all of them are calculated. In between, each follows its ellipse. That Earth is flat at the poles moves it by 100 m until the next time. */
export const STEPS_PER_DAY = 288
/** All other active satellites. */
export interface Swarm {
  made: number
  /** Their numbers in the catalog, in this order. */
  numbers: Int32Array
  /** One line for each: its name, and its launch, like 1998-067A. */
  names: string[]
  launches: string[]
  sets: ElementSet[]
}
/** The moment and their number, then the columns, then the texts. */
export function packSwarm({ made, numbers, names, launches, sets }: Swarm) {
  const texts = new TextEncoder().encode(`${names.join('\n')}\n\n${launches.join('\n')}`)
  const parts = [new Uint8Array(new Float64Array([made, sets.length]).buffer), packColumn([...numbers]), ...packSets(sets, COARSE), texts]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
export function readSwarm(file: ArrayBuffer): Swarm {
  const [made, count] = new Float64Array(file, 0, 2)
  const wide = count * 4
  const numbers = readColumn(new Uint8Array(file, 16, wide), count)
  const sets = readSets(file, { offset: 16 + wide, count }, COARSE)
  const [names, launches] = new TextDecoder().decode(new Uint8Array(file, 16 + wide * (1 + KEYS.length))).split('\n\n').map((t) => t.split('\n'))
  if (names.length !== count || launches.length !== count) throw new Error('A file of another form')
  return { made, numbers, names, launches, sets }
}
