import { expect, test } from 'vitest'
import { STARS, info, type BodyId } from '../src/bodies.ts'
import { SOURCES, facts, noteOf } from '../src/facts.ts'
import { OBLIQUITY } from '../src/rotation.ts'
import { PAIRS, partnerOf } from '../src/pairs.ts'
import { length, physical, sub } from '../src/system.ts'
import { RANGE } from '../src/time.ts'
import { system } from './data.ts'

const SUN_KM = 695700
const AU = 149597870.7
const DEG = Math.PI / 180
const sized = STARS.filter((s) => physical(s.id as BodyId)?.radii).map((s) => ({ id: s.id as BodyId, ...physical(s.id as BodyId)! }))
const year = (y: number) => (y - 2000) * 365.25

test('sizes are those on Wikipedia', () => {
  // In radii of the Sun, December 2026. Equator and poles for the two that turn fast.
  const known: Record<string, number[]> = {
    sirius: [1.7144], siriusb: [0.008098], alphacentauria: [1.223], alphacentaurib: [0.864], proximacentauri: [0.162], barnardsstar: [0.1937], epsiloneridani: [0.742], tauceti: [0.801],
    pollux: [8.97], procyon: [2.043], arcturus: [25.4], aldebaran: [45.1], antares: [680], castor: [2.089], fomalhaut: [1.842], '61cygnia': [0.667], '61cygnib': [0.594], vega: [2.726, 2.418], altair: [2.008, 1.565], achernar: [9.16, 6.78],
  }
  for (const [name, [equator, pole = equator]] of Object.entries(known)) {
    const [x, y, z] = physical(`star-${name}` as BodyId)!.radii!
    expect(x, name).toBe(y)
    expect(Math.abs(x / SUN_KM / equator - 1), name).toBeLessThan(0.05)
    expect(Math.abs(z / SUN_KM / pole - 1), name).toBeLessThan(0.05)
  }
})

test('every star with a size has a light that fits its heat', () => {
  expect(sized.length).toBeGreaterThan(100)
  for (const { id, light, from } of sized) {
    const [red, green, blue] = light!.color
    expect(Math.max(red, green, blue), id).toBe(1)
    const [low, high = low] = light!.kelvin
    expect(low, id).toBeGreaterThan(2400)
    expect(high, id).toBeLessThan(32000)
    // The Sun, at 5,772 K, is white here.
    if (high < 5400) expect(red > green && green > blue, id).toBe(true)
    if (low > 6300) expect(red < green && green < blue, id).toBe(true)
    // Toward the edge, red light always fades least. Blue fades most, except in red dwarfs, where molecules take the green light.
    const [r, g, b] = light!.edge
    expect(r > 0 && r <= g && (low < 3500 ? r <= b : g <= b) && b < 1.5, id).toBe(true)
    for (const source of [from.size, from.heat]) expect(source! in SOURCES, id).toBe(true)
  }
})

/** Direction from the Sun in right ascension and declination, and how fast it recedes, km/s. */
function seen(id: BodyId, t: number) {
  const [x, y, z] = system.position(id, t)
  const [up, north] = [y * Math.cos(OBLIQUITY) - z * Math.sin(OBLIQUITY), y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY)]
  return { ra: Math.atan2(up, x), dec: Math.atan2(north, Math.hypot(x, up)), away: (length(system.position(id, t + 5)) - length(system.position(id, t - 5))) / (10 * 86400) }
}
/** Arcseconds between two stars and the direction from the first to the second, degrees from north over east. */
function between(a: BodyId, b: BodyId, t: number) {
  const [p, q] = [seen(a, t), seen(b, t)]
  const [east, north] = [(q.ra - p.ra) * Math.cos(p.dec), q.dec - p.dec].map((x) => (x / DEG) * 3600)
  return { apart: Math.hypot(east, north), toward: (Math.atan2(east, north) / DEG + 360) % 360 }
}

test('pairs stand in the sky as satellites have seen them', () => {
  // Hipparcos in 1991, and Gaia in 2017, measured the stars one by one.
  const measured: [star: string, year: number, apart: number, toward: number][] = [
    ['alphacentauria', 1991.25, 19.11, 215.2], ['castor', 1991.25, 3.124, 75.6], ['porrima', 1991.25, 2.701, 284.45], ['kruger60', 1991.25, 3.4, 128.3],
    ['groombridge34', 2017.5, 34.264, 65.64], ['gliese65a', 2017.5, 2.254, 2.39], ['ross614', 2017.5, 0.57, 338.89], ['alulaaustralis', 2017.5, 1.939, 162.64],
    ['struve2398a', 2017.5, 11.46, 180.52], ['61cygnia', 2017.5, 31.677, 152.84], ['kruger60', 2017.5, 1.57, 252.01],
  ]
  for (const [star, when, apart, toward] of measured) {
    const id = `star-${star}` as BodyId
    const now = between(id, partnerOf(id) as BodyId, year(when))
    // Hipparcos was blinded by Alpha Centauri: its two versions disagree more than their errors allow.
    const most = when < 2000 ? 0.1 : 0.05
    expect(Math.abs(now.apart - apart), `${star} ${now.apart}`).toBeLessThan(most)
    expect(Math.abs(now.toward - toward) * DEG * apart, `${star} ${now.toward}`).toBeLessThan(most)
  }
})

test('the star that comes closer in a pair is the one whose light says so', () => {
  // How much faster the fainter star recedes, km/s, from spectra: Kervella 2016, Griffin 1998, and Gaia's list of the nearest stars.
  const measured: [star: string, year: number, faster: number, off: number][] = [
    ['gliese65a', 2016, 39.8 - 37.33, 0.6], ['struve2398a', 2017.5, 0.16 + 1.72, 0.5], ['groombridge34', 2017.5, 10.12 - 10.86, 0.4], ['61cygnia', 2017.5, 66.62 - 65.12, 0.5],
  ]
  for (const [star, when, faster, off] of measured) {
    const id = `star-${star}` as BodyId
    const now = seen(partnerOf(id) as BodyId, year(when)).away - seen(id, year(when)).away
    expect(Math.abs(now - faster), `${star} ${now}`).toBeLessThan(off)
  }
})

test('Ross 614 comes and goes as the Hubble team measured from 1996 to 2009', () => {
  // Benedict 2016, table 2: day and km/s of the brighter star.
  for (const [day, away] of [[50418.425, 14.31], [50872.199, 13.3], [53405.268, 18.16], [53802.188, 17.63], [54482.211, 16.57], [54875.227, 16.59]])
    expect(Math.abs(seen('star-ross614' as BodyId, day - 51544.5).away - away), String(day)).toBeLessThan(0.6)
})

test('pairs circle in the time their masses ask for', () => {
  // Both stars together, in masses of the Sun, from other methods or from Wikipedia: Kepler's third law connects them with the orbit.
  const masses: Record<string, number> = { sirius: 3.08, alphacentauria: 1.988, procyon: 2.07, castor: 4.93, '61cygnia': 1.3, struve2398a: 0.6, groombridge34: 0.55, gliese65a: 0.24, kruger60: 0.45, porrima: 2.8 }
  for (const [star, mass] of Object.entries(masses)) {
    const { close, days } = PAIRS.find((p) => p.ids[0] === `star-${star}`)!
    expect(Math.abs((Math.hypot(...close) / AU) ** 3 / (days / 365.25) ** 2 / mass - 1), star).toBeLessThan(0.12)
  }
})

test('pairs are there on every date, and their cards say so', () => {
  for (const { ids: [a, b], e, close, either } of PAIRS as { ids: BodyId[]; e: number; close: number[]; either?: boolean }[]) {
    const half = Math.hypot(...close)
    for (const t of [RANGE.start, -9000, 0, 9854, RANGE.end]) {
      const km = length(sub(system.position(a, t), system.position(b, t)))
      expect(km >= half * (1 - e) * 0.999 && km <= half * (1 + e) * 1.001, a).toBe(true)
    }
    for (const [id, other] of [[a, b], [b, a]]) {
      const rows = facts(id, 0, system, true)
      expect(rows.find((f) => f.to)!.label, id).toBe(`Its partner ${info(other).name}`)
      expect(rows.some((f) => f.label === 'One orbit'), id).toBe(true)
      const text = noteOf(id, system).map((n) => n.text).join(' ')
      expect(text, id).toContain(`${info(id).name} and ${info(other).name} circle`)
      expect(text.includes('mirror image'), id).toBe(either === true)
    }
  }
})
