/**
 * The form of the files about the stars that only binoculars show, for scripts/build-faint.ts, which writes them, and faint.ts, which
 * reads them. All are in the order of their numbers in Gaia's catalog, which is that of their places in the sky.
 */
import { OBLIQUITY } from './elements.ts'
import { PARSEC_LY } from './star-files.ts'

/** So many stars are in one tile, which are neighbors in the sky. */
export const TILE = 1024
/** So many numbers of a catalog are in one block. */
export const BLOCK = 8192
/** In a block: no star here has this number. */
export const NOBODY = 0xffffff

/** Whole numbers from 0, so many bytes each. `steps` holds how much each differs from the one before, which packs better where neighbors are alike. */
export interface Column { bytes: 1 | 2 | 3 | 4; steps?: true }
/** Where a star is, and how it looks from here. */
export const DOTS = {
  /** Right ascension from 0 to 360° and declination from -90 to 90°, J2000. */
  ra: { bytes: 3, steps: true }, dec: { bytes: 3, steps: true },
  /** See `distanceOf`. */
  far: { bytes: 2 },
  /** In thousandths of a magnitude, from -2. */
  mag: { bytes: 2 },
  /** See `colorOf`. */
  color: { bytes: 1 },
} satisfies Record<string, Column>
/** Everything about a star, in tiles. They repeat the dots, so that nobody has to wait for all of those to see one star. */
export const DETAILS = {
  ...DOTS,
  /** Its number in Gaia's fourth release has 64 bits. */
  high: { bytes: 4, steps: true }, low: { bytes: 4 }, hip: { bytes: 3 }, hd: { bytes: 3 },
  /** Spectral type and constellation: places in lists of the index, 0 for none. */
  type: { bytes: 1 }, con: { bytes: 1 },
  /** Speed on ecliptic axes in fiftieths of a km/s, from -32768. */
  x: { bytes: 2 }, y: { bytes: 2 }, z: { bytes: 2 },
  /** How far off the distance may be, in ten-thousandths of it. */
  error: { bytes: 2 },
  /** Sum of FLAGS. */
  flags: { bytes: 1 },
  /** See `Kind`. The rest is 0 without a size. */
  kind: { bytes: 1 },
  /** Radius, see `radiusOf`, and how far off it may be, in hundredths of it. */
  radius: { bytes: 2 }, off: { bytes: 1 },
  /** Temperature in kelvin, and how far off that may be, in tens of kelvin. */
  kelvin: { bytes: 2 }, kelvinOff: { bytes: 1 },
  /** Places in lists of the index: color and edge, who says how large, or that it is two stars that pass in front of each other, and who says how hot. */
  look: { bytes: 2 }, size: { bytes: 1 }, heat: { bytes: 1 },
  planets: { bytes: 1 },
} satisfies Record<string, Column>
/** What stands on the label of each star, see sorts.ts. */
export const SIGNS = { sign: { bytes: 1 } } satisfies Record<string, Column>
/**
 * For the travel through time, the speed of every star, like in the tiles but also from rougher measurements, and how far off it may be.
 * The better a speed is known, the finer are the steps that it is counted in, see `paceStep`.
 */
export const MOTION = { x: { bytes: 2 }, y: { bytes: 2 }, z: { bytes: 2 }, doubt: { bytes: 1 } } satisfies Record<string, Column>
/** The same for the stars that the eye sees, whose speeds are in another file. */
export const TRUST = { doubt: { bytes: 1 } } satisfies Record<string, Column>
export const FLAGS = {
  /** Nobody has measured how fast it comes closer or moves away. */
  across: 1,
  /** Its light does not move like that of a single star. */
  unclear: 2,
  /** The same, but Gaia knows how a companion pulls at it, and has taken that into account. */
  pulled: 4,
  /** Gaia measured it by a method for the surroundings of bright stars, whose errors are larger than they say. */
  rough: 8,
}
/** An estimated size, and a doubtful one because the star may be two, or pulsate. No size: it is two stars, that even pass in front of each other, the estimates disagree, or any other reason. */
export const KINDS = ['plain', 'doubtful', 'double', 'eclipses', 'disagree', 'none'] as const
export type Kind = (typeof KINDS)[number]

const LEAST_LY = 3
const LEAST_KM = 2000
/** Steps of a constant share, 0.015% and 0.03%, which is less than any of this is known to. */
export const distanceOf = (step: number) => LEAST_LY * Math.exp(step / 6700)
export const stepOfDistance = (ly: number) => Math.round(Math.log(ly / LEAST_LY) * 6700)
export const radiusOf = (step: number) => LEAST_KM * Math.exp(step / 3600)
export const stepOfRadius = (km: number) => Math.round(Math.log(km / LEAST_KM) * 3600)
/** Color index B-V from -0.4 to 3.7. */
export const colorOf = (step: number) => -0.4 + step * 0.016
export const stepOfColor = (color: number) => Math.max(0, Math.min(255, Math.round((color + 0.4) / 0.016)))

/** km/s, in steps of 13%. The smallest is what Gaia manages for the motion of a close star across the sky. */
export const doubtOf = (step: number) => 0.001 * Math.exp(step / 8)
export const stepOfDoubt = (kms: number) => Math.max(0, Math.min(255, Math.round(Math.log(kms / 0.001) * 8)))

/** km/s for one whole number in MOTION, for a step of doubt. Over millions of years, anything coarser would shift the stars that pass close to the Sun. */
export const paceStep = (doubt: number) => doubtOf(doubt) / 4
/** The middle of what two bytes can say. */
export const MIDDLE = 32768

type Columns = Record<string, Column>
export type Read<C extends Columns> = Record<keyof C, Uint32Array>
export type Values<C extends Columns> = Record<keyof C, ArrayLike<number>>
const names = <C extends Columns>(form: C) => Object.keys(form) as (keyof C)[]
export const widthOf = (form: Columns) => Object.values(form).reduce((sum, { bytes }) => sum + bytes, 0)

/** One column after the other, and of each first all of the highest bytes, because these are much alike. */
export function writeColumns<C extends Columns>(form: C, count: number, values: Record<keyof C, ArrayLike<number>>) {
  const file = new Uint8Array(count * widthOf(form))
  let at = 0
  for (const name of names(form)) {
    const { bytes, steps } = form[name]
    let last = 0
    for (let i = 0; i < count; i++) {
      const value = values[name][i]
      if (!Number.isInteger(value) || value < 0 || value >= 2 ** (8 * bytes)) throw new RangeError(`${String(name)} of ${i} does not fit: ${value}`)
      const kept = steps ? (value - last) >>> 0 : value
      for (let b = 0; b < bytes; b++) file[at + b * count + i] = (kept >>> (8 * (bytes - 1 - b))) & 255
      last = value
    }
    at += bytes * count
  }
  return file
}
export function readColumns<C extends Columns>(form: C, buffer: ArrayBuffer): Read<C> {
  const file = new Uint8Array(buffer)
  const count = file.length / widthOf(form)
  if (!Number.isInteger(count) || !count) throw new Error('A file about the stars is damaged.')
  const read = {} as Read<C>
  let at = 0
  for (const name of names(form)) {
    const { bytes, steps } = form[name]
    const values = read[name] = new Uint32Array(count)
    for (let b = 0; b < bytes; b++, at += count) for (let i = 0; i < count; i++) values[i] = (values[i] << 8) | file[at + i]
    const whole = bytes === 4 ? 0xffffffff : 2 ** (8 * bytes) - 1
    if (steps) for (let i = 1; i < count; i++) values[i] = (values[i - 1] + values[i]) & whole
  }
  return read
}

/** Where stars are in light-years on ecliptic axes, and how bright and in which color, as stars.ts has it. */
export function placesOf({ ra, dec, far, mag, color }: Values<typeof DOTS>) {
  const n = ra.length
  const [place, look, magnitude] = [new Float32Array(n * 3), new Int16Array(n * 2), new Int16Array(n)]
  const [sin, cos] = [Math.sin(OBLIQUITY), Math.cos(OBLIQUITY)]
  for (let i = 0; i < n; i++) {
    const [a, d, ly] = [(ra[i] / 2 ** 24) * 2 * Math.PI, (dec[i] / 2 ** 24 - 0.5) * Math.PI, distanceOf(far[i])]
    const [x, y, z] = [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]
    place[i * 3] = x * ly
    place[i * 3 + 1] = (y * cos + z * sin) * ly
    place[i * 3 + 2] = (z * cos - y * sin) * ly
    magnitude[i] = mag[i] - 2000
    look[i * 2] = Math.round(magnitude[i] - 5000 * Math.log10(ly / PARSEC_LY / 10))
    look[i * 2 + 1] = Math.round(colorOf(color[i]) * 1000)
  }
  return { place, look, magnitude }
}

/** What the browser has to know before it can find a tile. */
export interface Index {
  /** How many stars there are. */
  count: number
  /** Gaia's number of the first star of each tile. */
  first: string[]
  /** Red, green, and blue of the middle, and how each of them fades toward the edge. */
  looks: number[][]
  types: string[]
  cons: string[]
  sources: string[]
  /** What the hosts of planets are called where that is not their first number, and their links, by their place. */
  hosts: Record<string, [name: string, link: string]>
}
