import { samples } from './samples.ts'

interface Moon {
  id: string
  target: string
  center: string
  days: number
  /** Stop adding waves below this error, km, and at this number of waves per element. */
  noiseKm?: number
  limit?: number
}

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
]

export const SPAN = ['1949-06-01', '2100-08-01'] as const

/** Two grids whose steps share no common rhythm: what one of them mistakes for a slow change, the other exposes. */
export const grids = async (m: { target: string; center: string }) => [
  await samples(m.target, `500@${m.center}`, ...SPAN, '4853m'),
  await samples(m.target, `500@${m.center}`, ...SPAN, '7919m'),
]

if (import.meta.main) {
  for (const m of MOONS) {
    const [a, b] = await grids(m)
    console.log(m.id, a.length / 7, b.length / 7)
  }
}
