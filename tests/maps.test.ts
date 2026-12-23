import { existsSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, test } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import { noteOf } from '../src/facts.ts'
import { MAPS } from '../src/maps.ts'
import { physical } from '../src/system.ts'

const ids = Object.keys(MAPS) as BodyId[]

/** Light of the smallest map of a body, as drawn, and its average over the globe. */
async function light(id: BodyId) {
  const { widths: [size], light: full } = MAPS[id]!
  const { data, info: { width, height } } = await sharp(`public/textures/${id}-${size}.webp`).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const at = (i: number, c: number) => decode(data[i * 3 + c] / 255) * full[c]
  const mean = [0, 0, 0]
  let area = 0
  for (let y = 0; y < height; y++) {
    const weight = Math.cos(((y + 0.5) / height - 0.5) * Math.PI)
    area += weight * width
    for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) mean[c] += weight * at(y * width + x, c)
  }
  /** Average of green light within some degrees of a place, compared with the whole globe. */
  const near = (east: number, latitude: number, radius: number) => {
    let [sum, count] = [0, 0]
    for (let y = 0; y < height; y++) {
      const dy = 90 - ((y + 0.5) * 180) / height - latitude
      for (let x = 0; x < width && Math.abs(dy) < radius; x++) {
        const lon = ((x + 0.5) * 360) / width - 180
        const dx = ((((lon - east) % 360) + 540) % 360) - 180
        if (Math.hypot(dx * Math.cos((latitude * Math.PI) / 180), dy) > radius) continue
        sum += at(y * width + x, 1)
        count++
      }
    }
    return sum / count / (mean[1] / area)
  }
  return { width, height, mean: mean.map((m) => m / area), near }
}

describe('maps of surfaces', () => {
  test.each(ids)('%s is as bright as measured and explained on its card', async (id) => {
    const { widths, dimmed } = MAPS[id]!
    for (const w of widths) expect(existsSync(`public/textures/${id}-${w}.webp`), `${w}`).toBe(true)
    const { width, height, mean } = await light(id)
    expect([width, height]).toEqual([widths[0], widths[0] / 2])
    expect(noteOf(id).length).toBeGreaterThan(0)
    // Earth's picture shows it without clouds, its measured brightness includes them.
    if (id === 'earth') return
    const { albedo, color = [albedo!, albedo!, albedo!] } = physical(id)!
    mean.forEach((m, c) => expect(m / (1.5 * color[c] * dimmed), `channel ${c}`).toBeCloseTo(1, 1))
  })

  // Places that stand out, at their coordinates in the IAU Gazetteer (https://planetarynames.wr.usgs.gov), degrees east
  // and north. The last number compares their light with the average. Chosen so that a map that is mirrored, upside down
  // or half a turn off fails.
  const PLACES: [BodyId, string, number, number, number, 'dark' | 'light'][] = [
    ['earth', 'Greenland', -40, 74, 3, 'light'], ['earth', 'Arabia', 47, 21, 4, 'light'],
    ['moon', 'Mare Crisium', 59.1, 17, 4, 'dark'], ['moon', 'Mare Moscoviense', 147.9, 27.3, 3, 'dark'], ['moon', 'Tycho', -11.4, -43.3, 2, 'light'],
    ['io', 'Babbar Patera', 87.8, -39.8, 2, 'dark'], ['io', 'Bosphorus Regio', 240, 0, 5, 'light'],
    ['europa', 'trailing side', 90, 5, 15, 'dark'],
    ['ganymede', 'Galileo Regio', 222, 35, 10, 'dark'], ['ganymede', 'Osiris', 194, -38, 3, 'light'], ['ganymede', 'Tros', 333, 11, 1.5, 'light'],
    ['callisto', 'Asgard', 220, 32, 4, 'light'], ['callisto', 'Valhalla', 304, 14.7, 5, 'light'],
    ['iapetus', 'leading side', 270, 0, 25, 'dark'], ['iapetus', 'trailing side', 90, 0, 15, 'light'],
    ['dione', 'trailing side', 90, 0, 20, 'dark'], ['tethys', 'trailing side', 90, 0, 20, 'dark'],
    ['umbriel', 'Wunda', 273.6, -7.9, 2, 'light'], ['oberon', 'Hamlet', 44.4, -46.1, 1.5, 'dark'],
    ['pluto', 'Sputnik Planitia', 178, 25, 6, 'light'], ['pluto', 'Belton Regio', 95, -3, 8, 'dark'],
    ['charon', 'Mordor Macula', 0, 80, 5, 'dark'],
  ]
  test.each(PLACES)('%s: %s is where it belongs', async (id, _, east, north, radius, look) => {
    const share = (await light(id)).near(east, north, radius)
    if (look === 'dark') expect(share).toBeLessThan(0.8)
    else expect(share).toBeGreaterThan(1.2)
  })
})
