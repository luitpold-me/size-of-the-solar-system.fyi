import type { BodyId } from '../../src/bodies.ts'

/** Still pictures: real places at real dates, only the point of view is chosen. All angles in degrees. */
export interface Picture {
  utc: string
  of: BodyId
  /** From its center. */
  km?: number
  /** How far the eye goes around it, 0 with the Sun behind and 180 against the light, and how high above the plane of the orbits. */
  from?: [around: number, up: number]
  /** Counts these angles from the line to another one behind it, and not from the sunlight. */
  toward?: BodyId
  /** The eye is where this one is. */
  seenFrom?: BodyId
  /** Without names, nobody would find anything in it. */
  empty?: true
  /** The only lines, in the picture without names too: the orbits of ISS and Hubble, or of the moons in view. */
  orbits?: 'spacecraft' | 'moons'
  /** Words on it, for a thumbnail. Without any names, then. */
  title?: string
  /** Names in the picture that has none otherwise. */
  keeps?: string[]
  /** The only names in the other one. */
  only?: string[]
  /** Where it is in the picture, from -1 to 1. The middle, if not given. */
  put?: [x: number, y: number]
  /** From top to bottom of the picture. */
  angle?: number
  /** For a screen that stands upright. A phone shows the time at the top, so the subject stands below the middle. */
  tall?: Partial<Picture>
}

const LY = 9.4607304725808e12

export const PICTURES: Record<string, Picture> = {
  // The day Voyager 2 came by. The rings stand like a target, because the axis points nearly at the Sun.
  'uranus': { utc: '1986-01-24T17:59:00Z', of: 'uranus', km: 200e3, from: [-6, 11], put: [0.3, 0], tall: { km: 300e3, put: [0, -0.12] } },
  'uranus-tilted': { utc: '1986-01-24T17:59:00Z', of: 'uranus', km: 215e3, from: [40, 30], put: [-0.2, 0] },
  'neptune': { utc: '1989-08-25T00:00:00Z', of: 'neptune', km: 170e3, from: [-32, 24], put: [0.25, 0.05], tall: { km: 240e3, put: [0, -0.12] } },
  'neptune-against-the-light': { utc: '1989-08-26T00:00:00Z', of: 'neptune', km: 170e3, from: [128, 30], put: [-0.25, 0] },
  'saturn': { utc: '2017-11-01T00:00:00Z', of: 'saturn', km: 380e3, from: [-40, 30], put: [0.25, -0.02], tall: { km: 640e3, put: [0, -0.12] } },
  // From far away through a long lens, like the tilted view of the app. In 2026 the Sun shines on the rings from below.
  'saturn-tilted': { utc: '2026-12-26T12:55:00Z', of: 'saturn', km: 1.75e6, from: [-22, 21], angle: 8, put: [0.1, 0], orbits: 'moons', tall: { km: 3.2e6, put: [0, -0.12] } },
  'saturn-tilted-bright': { utc: '2017-11-01T00:00:00Z', of: 'saturn', km: 1.75e6, from: [62, 16], angle: 8, put: [0.1, 0], orbits: 'moons', tall: { km: 3.2e6, put: [0, -0.12] } },
  'mimas': { utc: '2017-11-01T22:06:00Z', of: 'mimas', km: 1700, toward: 'saturn', from: [-17, 9], put: [0.2, -0.1], tall: { put: [0.2, -0.2], km: 1900 } },
  'io': { utc: '2019-08-02T06:51:00Z', of: 'io', km: 9500, toward: 'jupiter', from: [14, -3], put: [0.1, 0], tall: { km: 17000, from: [8, -8], put: [-0.25, -0.3] } },
  'earth-evening': { utc: '2026-12-25T16:33:10Z', of: 'earth', km: 17e3, from: [100, 14], put: [0.35, -0.25], tall: { km: 31e3, put: [0, -0.25] } },
  'earth-evening-orbits': { utc: '2026-12-25T16:33:10Z', of: 'earth', km: 23e3, from: [118, 10], put: [0.3, 0], orbits: 'spacecraft', only: ['ISS orbit', 'Hubble orbit'], tall: { km: 33e3, put: [0, -0.15] } },
  'earth-and-moon': { empty: true, utc: '2026-12-31T00:00:00Z', of: 'earth', km: 560e3, toward: 'moon', from: [-88, 5], put: [0.5, -0.1] },
  'pluto': { utc: '2015-07-14T11:50:00Z', of: 'pluto', km: 5200, from: [-18, 4], put: [0.35, 0] },
  'black-hole': { utc: '2026-12-25T16:33:10Z', of: 'sgra', km: 1.6e8, from: [118, 10], put: [0.25, 0], tall: { km: 2.8e8, put: [0, -0.1] } },
  'milky-way': { utc: '2026-12-25T16:33:10Z', of: 'sgra', km: 1.1e5 * LY, from: [150, 38], put: [0.2, 0], tall: { km: 1.7e5 * LY, put: [0, -0.1] } },
  // The Sun and the center of the galaxy stand where the golden section divides the picture, 38.2 % from two edges each.
  // The numbers are solved for that, with the app's own middle of the view, which leaves room for its title.
  'milky-way-golden': { utc: '2026-12-25T16:33:10Z', of: 'sgra', km: 66005 * LY, from: [101.50, 71], put: [0.1813, -0.2382], keeps: ['Sun'] },
  'thumbnail': { title: 'The solar\nsystem at\ntrue scale', utc: '2017-11-01T00:00:00Z', of: 'saturn', km: 490e3, from: [-40, 30], put: [0.47, 0] },
  // Where and when it took the picture of a pale blue dot.
  'from-voyager-1': { empty: true, utc: '1990-02-14T04:48:00Z', of: 'sun', seenFrom: 'voyager1', angle: 45 },
}
