import { samples } from './samples.ts'

interface Moon {
  id: string
  target: string
  center: string
  days: number
  /** Stop adding waves below this error, km, and at this number of waves per element. */
  noiseKm?: number
  limit?: number
  /** Where JPL's data begins or ends inside the usual span. */
  span?: readonly [string, string]
}

/** JPL's solution for the moons beside the main rings (SAT415), and for all inner moons of Uranus (URA184). */
const RING_MOONS = ['1949-12-28', '2050-01-08'] as const
const URANUS = ['1949-06-01', '2100-01-22'] as const

/**
 * Moons that circle too fast to store piece by piece. JPL sidereal periods in days
 * (https://ssd.jpl.nasa.gov/sats/elem/sep.html) only serve to count whole orbits between samples.
 */
export const MOONS: Moon[] = [
  { id: 'io', target: '501', center: '599', days: 1.769 },
  { id: 'mimas', target: '601', center: '699', days: 0.942, limit: 300 },
  { id: 'phobos', target: '401', center: '499', days: 0.3189, noiseKm: 0.1 },
  { id: 'hyperion', target: '607', center: '699', days: 21.277, limit: 400 },
  { id: 'deimos', target: '402', center: '499', days: 1.2624, noiseKm: 0.2 },
  { id: 'europa', target: '502', center: '599', days: 3.551 },
  { id: 'ganymede', target: '503', center: '599', days: 7.155 },
  { id: 'callisto', target: '504', center: '599', days: 16.69 },
  { id: 'enceladus', target: '602', center: '699', days: 1.370 },
  { id: 'tethys', target: '603', center: '699', days: 1.888 },
  { id: 'dione', target: '604', center: '699', days: 2.737 },
  { id: 'rhea', target: '605', center: '699', days: 4.518 },
  { id: 'titan', target: '606', center: '699', days: 15.945 },
  { id: 'iapetus', target: '608', center: '699', days: 79.33, limit: 300 },
  { id: 'miranda', target: '705', center: '799', days: 1.4135 },
  { id: 'ariel', target: '701', center: '799', days: 2.5204 },
  { id: 'umbriel', target: '702', center: '799', days: 4.1442 },
  { id: 'titania', target: '703', center: '799', days: 8.7059 },
  { id: 'oberon', target: '704', center: '799', days: 13.4632 },
  { id: 'triton', target: '801', center: '899', days: 5.8769 },
  { id: 'proteus', target: '808', center: '899', days: 1.1223 },
  { id: 'charon', target: '901', center: '999', days: 6.3872 },
  { id: 'metis', target: '516', center: '599', days: 0.294779 },
  { id: 'adrastea', target: '515', center: '599', days: 0.29826 },
  { id: 'amalthea', target: '505', center: '599', days: 0.499918 },
  { id: 'thebe', target: '514', center: '599', days: 0.676105 },
  // Far out and slow, but too fast for the way the other outer moons are stored.
  { id: 'themisto', target: '518', center: '5', days: 129.9681, limit: 400 },
  { id: 's2009s2', target: '65304', center: '699', days: 0.473026, span: ['1950-01-03', '2049-12-30'] },
  { id: 'pan', target: '618', center: '699', days: 0.575051, span: RING_MOONS },
  // JPL calculated it only for the years that Cassini covers.
  { id: 'daphnis', target: '635', center: '699', days: 0.59408, span: ['1990-06-16', '2018-01-16'], limit: 400 },
  { id: 'atlas', target: '615', center: '699', days: 0.604602, span: RING_MOONS, limit: 260 },
  { id: 'prometheus', target: '616', center: '699', days: 0.615878, span: RING_MOONS, limit: 400 },
  { id: 'pandora', target: '617', center: '699', days: 0.631369, span: RING_MOONS, limit: 400 },
  { id: 'epimetheus', target: '611', center: '699', days: 0.697012, span: RING_MOONS, limit: 800 },
  { id: 'janus', target: '610', center: '699', days: 0.697353, span: RING_MOONS, limit: 800 },
  { id: 'aegaeon', target: '653', center: '699', days: 0.808115, span: RING_MOONS },
  { id: 'methone', target: '632', center: '699', days: 1.009549, limit: 400 },
  { id: 'anthe', target: '649', center: '699', days: 1.038898, span: RING_MOONS, limit: 400 },
  { id: 'pallene', target: '633', center: '699', days: 1.156059, span: RING_MOONS },
  { id: 'telesto', target: '613', center: '699', days: 1.887802 },
  { id: 'calypso', target: '614', center: '699', days: 1.887803 },
  { id: 'helene', target: '612', center: '699', days: 2.736916, limit: 400 },
  { id: 'polydeuces', target: '634', center: '699', days: 2.736916, limit: 400 },
  { id: 's2025u1', target: '75052', center: '799', days: 0.4201, span: URANUS },
  { id: 'cordelia', target: '706', center: '799', days: 0.3347, span: URANUS },
  { id: 'ophelia', target: '707', center: '799', days: 0.3764, span: URANUS },
  { id: 'bianca', target: '708', center: '799', days: 0.4347, span: URANUS },
  { id: 'cressida', target: '709', center: '799', days: 0.4639, span: URANUS },
  { id: 'desdemona', target: '710', center: '799', days: 0.4736, span: URANUS },
  { id: 'juliet', target: '711', center: '799', days: 0.4931, span: URANUS },
  { id: 'portia', target: '712', center: '799', days: 0.5132, span: URANUS },
  { id: 'rosalind', target: '713', center: '799', days: 0.5583, span: URANUS },
  { id: 'cupid', target: '727', center: '799', days: 0.6125, span: URANUS },
  { id: 'belinda', target: '714', center: '799', days: 0.6236, span: URANUS },
  { id: 'perdita', target: '725', center: '799', days: 0.6382, span: URANUS },
  { id: 'puck', target: '715', center: '799', days: 0.7618, span: URANUS },
  { id: 'mab', target: '726', center: '799', days: 0.9229, span: URANUS },
  { id: 'naiad', target: '803', center: '899', days: 0.2951 },
  { id: 'thalassa', target: '804', center: '899', days: 0.3118 },
  { id: 'despina', target: '805', center: '899', days: 0.3347 },
  { id: 'galatea', target: '806', center: '899', days: 0.4292 },
  { id: 'larissa', target: '807', center: '899', days: 0.5549 },
  { id: 'hippocamp', target: '814', center: '899', days: 0.9507 },
  // These circle the point between Pluto and Charon.
  { id: 'styx', target: '905', center: '9', days: 20.16 },
  { id: 'nix', target: '902', center: '9', days: 24.85 },
  { id: 'kerberos', target: '904', center: '9', days: 32.17 },
  { id: 'hydra', target: '903', center: '9', days: 38.2 },
]

export const SPAN = ['1949-06-01', '2100-08-01'] as const

/**
 * Grids whose steps share no common rhythm: what one of them mistakes for a slow change, another exposes.
 * It takes three. To the first two, a wave of 35.42 radians per day looks almost like none at all.
 */
export const grids = async ({ target, center, span = SPAN }: Pick<Moon, 'target' | 'center' | 'span'>) => [
  await samples(target, `500@${center}`, ...span, '4853m'),
  await samples(target, `500@${center}`, ...span, '7919m'),
  await samples(target, `500@${center}`, ...span, '5851m'),
]

if (import.meta.main) {
  for (const m of MOONS) {
    try {
      console.log(m.id, ...(await grids(m)).map((g) => g.length / 7))
    } catch (e) {
      console.log(m.id, 'FAILED', String(e).replace(/\s+/g, ' ').slice(0, 400))
    }
  }
}
