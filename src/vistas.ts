/** Views of everything there is out there: each has a card, and a place that the camera goes to. */
import { TRACES } from './arms.ts'
import type { Vec3 } from './ephemeris.ts'
import { CENTER, GALACTIC } from './galactic.ts'
import { LY_KM, add, scale } from './system.ts'
import { tr } from './words.ts'

export interface Vista {
  id: VistaId
  name: string
  /** The name in English. */
  key: string
  kind: string
  /** Other words for it, for the search. */
  also: string
  rank: number
  /** What the shorter side of the screen shows. */
  viewKm: number
  /** The middle of the view, km from the Sun. */
  middle: Vec3
  /** Where the free view looks. Missing: where it looks already. */
  ahead?: Vec3
}
export type VistaId = 'stars' | 'galaxy'

export const VISTAS: Vista[] = [
  { id: 'stars', name: tr('Stars we can see'), key: 'Stars we can see', kind: 'With the naked eye, from Earth', also: 'Stars', rank: 2.35, viewKm: 2500 * LY_KM, middle: [0, 0, 0] },
  {
    id: 'galaxy', name: tr('Milky Way'), key: 'Milky Way', kind: 'Our galaxy', rank: 2.36,
    also: ['Galaxy', 'Spiral arms', 'Cepheids', 'Open clusters', 'Globular clusters', ...TRACES.map(({ name }) => name)].join(' '),
    viewKm: 110_000 * LY_KM, middle: scale(CENTER, LY_KM),
    // From the north, so that the disc lies level on the screen. The Sun stands to the left of the center and moves away from us.
    ahead: add(scale(GALACTIC[1], Math.cos(0.85)), scale(GALACTIC[2], -Math.sin(0.85))),
  },
]
export const vistaOf = (id: string) => VISTAS.find((v) => v.id === id)
