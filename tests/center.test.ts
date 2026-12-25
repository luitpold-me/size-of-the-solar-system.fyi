import { describe, expect, test } from 'vitest'
import { info, moonsOf } from '../src/bodies.ts'
import { CLOSE_STARS, HOLE, closeStarOf } from '../src/center.ts'
import { cross } from '../src/elements.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { facts } from '../src/facts.ts'
import { OBLIQUITY } from '../src/rotation.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { AU_KM, C_KM_S, LY_KM, dot, length, scale, sub, unit } from '../src/system.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { formatKm } from '../src/units.ts'
import { system } from './data.ts'

const RAD = Math.PI / 180
const day = (date: string) => fromUnix(Date.parse(`${date}T00:00:00Z`) / 1000)
const place = (id: string, t: number) => system.position(id as 'sgra', t)
/** Directions in the sky at the black hole, on our axes: away from us, east and north. */
const there = unit(HOLE.place as Vec3)
const pole: Vec3 = [0, Math.sin(OBLIQUITY), Math.cos(OBLIQUITY)]
const east = unit(cross(pole, there))
const north = cross(there, east)
/** Thousandths of an arcsecond, as seen from here. */
const across = (km: number) => (km / length(place('sgra', 0)) / RAD) * 3.6e6
/** Speed of S2 around the black hole, km/s. */
const pace = (t: number) => scale(sub(system.curve('sgra-s2').position(t + 0.01), system.curve('sgra-s2').position(t - 0.01)), 1 / (0.02 * 86400))

describe('Sagittarius A*', () => {
  test('is where radio telescopes have it, and moves as they saw it', () => {
    // Right ascension 17h 45m 40.0409s, declination -29° 00' 28.118", Reid & Brunthaler 2020.
    const [ra, dec] = [(17 + 45 / 60 + 40.0409 / 3600) * 15 * RAD, -(29 + 28.118 / 3600) * RAD]
    const sky: Vec3 = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
    const ecliptic: Vec3 = [sky[0], sky[1] * Math.cos(OBLIQUITY) + sky[2] * Math.sin(OBLIQUITY), sky[2] * Math.cos(OBLIQUITY) - sky[1] * Math.sin(OBLIQUITY)]
    expect(Math.acos(dot(ecliptic, there)) / RAD * 3600).toBeLessThan(0.5)
    // The build uses their motion along the galaxy. This is the one they give toward east and north, per year.
    const year = sub(place('sgra', 365.25), place('sgra', 0))
    expect(across(dot(year, east))).toBeCloseTo(-3.156, 2)
    expect(across(dot(year, north))).toBeCloseTo(-5.585, 1)
  })

  test('has the size that its mass asks for, and the ring that telescopes saw', () => {
    // Wikipedia, Schwarzschild radius: 2.95 km for each Sun.
    expect(HOLE.horizonKm / HOLE.suns).toBeCloseTo(2.953, 2)
    expect(across(2 * HOLE.ring.km) * 1000).toBeCloseTo(51.8, 1)
    // By theory, the dark middle is 2 * sqrt(27) * GM / c^2 wide. The ring lies close to its edge.
    expect(HOLE.ring.km / (Math.sqrt(27) * HOLE.gm / C_KM_S ** 2)).toBeCloseTo(1, 1)
  })
})

describe('the stars around it', () => {
  test('S2 is where the other group saw it, at the Keck telescope', () => {
    // Do et al. 2019, table S5: arcseconds from the black hole, and degrees from north toward east. Their frame may be off by 2 thousandths.
    for (const [date, apart, angle] of [['1995-06-10', 0.17453, 345.553], ['1997-05-14', 0.15244, 337.305], ['1999-07-24', 0.11436, 323.08], ['2000-10-18', 0.08237, 308.291]] as const) {
      const way = sub(place('sgra-s2', day(date)), place('sgra', day(date)))
      const off = [across(dot(way, east)) - apart * 1000 * Math.sin(angle * RAD), across(dot(way, north)) - apart * 1000 * Math.cos(angle * RAD)]
      expect(Math.hypot(...off), date).toBeLessThan(4)
    }
  })

  test('S2 comes and goes as fast as its light says', () => {
    // From the same paper, km/s away from us. Close to the black hole, its gravity adds about 200 to that, so these are from farther out.
    for (const [date, away] of [['2000-06-23', 1199], ['2003-04-10', -1571], ['2017-07-27', 2014], ['2018-03-17', 3798], ['2018-07-31', -1626]] as const) {
      expect(Math.abs(dot(pace(day(date)), there) - away), date).toBeLessThan(120)
    }
  })

  test('S2 passed closest on May 19, 2018, 120 times as far as Earth from the Sun', () => {
    const days = Array.from({ length: 81 }, (_, i) => day('2018-05-09') + i / 4)
    const far = days.map((t) => length(system.curve('sgra-s2').position(t)))
    const least = Math.min(...far)
    expect(Math.abs(days[far.indexOf(least)] - day('2018-05-19'))).toBeLessThan(1)
    expect(least / AU_KM).toBeCloseTo(120, -1)
    // GRAVITY 2018 says 7,650 km/s. They still had 5% less mass, and it was 2% closer.
    expect(length(pace(day('2018-05-19'))) / 7650 / Math.sqrt((4.2996 / 4.1) * (8122 / 8275.9))).toBeCloseTo(1, 2)
  })

  test('the orbit of S2 turns by 12 minutes of arc each round', () => {
    const { days, turn } = closeStarOf('sgra-s2')!
    // GRAVITY 2020 says 12.1.
    expect((turn! * days) / RAD * 60).toBeCloseTo(12.1, 0)
    // The same, from where it is closest in one round and in the next.
    const closest = (from: number) => {
      const times = Array.from({ length: 4001 }, (_, i) => from - 10 + i / 200)
      return times.map((t) => system.curve('sgra-s2').position(t)).reduce((a, b) => (length(b) < length(a) ? b : a))
    }
    const { start } = closeStarOf('sgra-s2')!
    expect(Math.acos(dot(unit(closest(start)), unit(closest(start + days)))) / RAD * 60).toBeCloseTo(12.1, 0)
  })

  test('all of them obey the same mass', () => {
    for (const { name, close, ahead, e, days } of CLOSE_STARS) {
      const half = length(close as Vec3)
      expect(half ** 3 * (2 * Math.PI / (days * 86400)) ** 2 / HOLE.gm, name).toBeCloseTo(1, 4)
      expect(length(ahead as Vec3) / half, name).toBeCloseTo(Math.sqrt(1 - e * e), 6)
      expect(Math.abs(dot(unit(close as Vec3), unit(ahead as Vec3))), name).toBeLessThan(1e-6)
    }
  })

  test('are there on every date, and their cards say so', () => {
    expect(moonsOf('sgra').length).toBe(CLOSE_STARS.length)
    for (const id of ['sgra', ...moonsOf('sgra')] as const) for (const t of [RANGE.start, 0, 9850, RANGE.end]) {
      expect(system.exists(id, t), id).toBe(true)
      expect(length(place(id, t)) / LY_KM / PARSEC_LY).toBeCloseTo(8276, -1)
      expect(facts(id, t, system).every((f) => !/NaN|undefined|Infinity/.test(f.value)), id).toBe(true)
    }
    const row = (label: string, date: string) => facts('sgra-s2', day(date), system).find((f) => f.label === label)!.value
    expect(row('Next time closest', '2018-05-01')).toBe('In 2018')
    expect(row('Next time closest', '2018-06-01')).toBe('In 2034')
    expect(row('Next time closest', '2099-12-01')).toBe('After 2100')
    expect(row('Speed around it', '2018-05-19')).toMatch(/^7,\d\d0 km\/s, 2\.6% of the speed of light$/)
    expect(row('From Sagittarius A*', '2018-05-19')).toBe(formatKm(17.9e9))
    expect(info('sgra-s2').also).toBe('S0-2')
  })
})
