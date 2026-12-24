import sharp from 'sharp'
import { expect, test } from 'vitest'
import type { Vec3 } from '../src/ephemeris.ts'
import { GALACTIC } from '../src/galactic.ts'
import { OBLIQUITY } from '../src/rotation.ts'
import { dot } from '../src/system.ts'

const DEG = Math.PI / 180
/** From right ascension and declination to ecliptic axes. */
function toward(ra: number, dec: number): Vec3 {
  const [x, y, z] = [Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG)]
  return [x, y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY), z * Math.cos(OBLIQUITY) - y * Math.sin(OBLIQUITY)]
}
const galactic = (v: Vec3) => {
  const [x, y, z] = GALACTIC.map((axis) => dot(axis, v))
  return [(Math.atan2(y, x) / DEG + 360) % 360, Math.asin(z) / DEG]
}

test('directions in the galaxy are those that SIMBAD gives', () => {
  const known: [name: string, ra: number, dec: number, l: number, b: number][] = [
    ['Sagittarius A*', 266.416837, -29.00781, 359.9442, -0.0462], ['Vega', 279.234735, 38.783689, 67.4482, 19.2373], ['Large Magellanic Cloud', 80.894167, -69.756111, 280.4652, -32.8884],
  ]
  for (const [name, ra, dec, l, b] of known) {
    const [longitude, latitude] = galactic(toward(ra, dec))
    expect(Math.abs(longitude - l), name).toBeLessThan(0.001)
    expect(Math.abs(latitude - b), name).toBeLessThan(0.001)
  }
})

test('the picture of the band has bright places where they are in the sky', async () => {
  for (const size of [2048, 4096]) {
    const { data, info } = await sharp(`src/textures/milkyway-${size}.webp`).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true })
    expect([info.width, info.height]).toEqual([size, size / 2])
    /** Average around a place, one degree in all directions. */
    const light = (l: number, b: number) => {
      const [x, y, r] = [((540 - l) / 360) % 1 * size, ((90 - b) / 180) * (size / 2), Math.round(size / 360)]
      let sum = 0
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) sum += (data[(Math.round(y) + i) * size + ((Math.round(x) + j + size) % size)] / 255) ** 2.2
      return sum / (2 * r + 1) ** 2
    }
    // Both Magellanic Clouds, against the same latitude 12 degrees to either side.
    for (const [l, b] of [[280.4652, -32.8884], [302.8084, -44.3277]]) expect(light(l, b)).toBeGreaterThan(1.5 * Math.max(light(l - 12, b), light(l + 12, b)))
    // Clouds of stars toward the center, and the empty sky at the poles.
    expect(light(1, -4)).toBeGreaterThan(4 * Math.max(light(0, 80), light(0, -80)))
    // The Coalsack is a dark cloud beside the Southern Cross.
    expect(light(302, 0)).toBeLessThan(0.75 * light(306, 1))
  }
})
