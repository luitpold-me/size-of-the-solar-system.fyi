import sharp from 'sharp'
import { describe, expect, test } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import { noteOf } from '../src/facts.ts'
import { system } from './data.ts'
import { MAPS } from '../src/maps.ts'
import { physical } from '../src/system.ts'

const ids = Object.keys(MAPS) as BodyId[]

/** Light of the smallest map of a body, as drawn, and its average over the globe. */
async function light(id: BodyId, name: string = id) {
  const { widths: [size], light: full } = MAPS[id]!
  const { data, info: { width, height } } = await sharp(`src/textures/${name}-${size}.webp`).removeAlpha().raw().toBuffer({ resolveWithObject: true })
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
    const { widths, dimmed, unseen } = MAPS[id]!
    const { width, height, mean } = await light(id)
    expect([width, height]).toEqual([widths[0], widths[0] / 2])
    const card = noteOf(id, system).map((n) => n.text).join(' ')
    expect(card.includes('The plain part')).toBe(unseen > 0.001)
    expect(card.includes('It is drawn at')).toBe(dimmed < 0.99)
    // Earth's picture shows it without clouds, its measured brightness includes them.
    if (id === 'earth') return
    // Its color is that of a surface without spots.
    if (id === 'sun') return expect(mean[1]).toBeCloseTo(1, 2)
    const { albedo, color = [albedo!, albedo!, albedo!] } = physical(id)!
    mean.forEach((m, c) => expect(m / (1.5 * color[c] * dimmed), `channel ${c}`).toBeCloseTo(1, 1))
  })

  test.each(ids)('%s: every size shows the same', async (id) => {
    const [small, ...larger] = MAPS[id]!.widths
    const read = (width: number) => sharp(`src/textures/${id}-${width}.webp`).removeAlpha().resize(256, 128).raw().toBuffer()
    const [least, ...others] = await Promise.all([small, ...larger].map(read))
    for (const other of others) expect(other.reduce((sum, v, i) => sum + Math.abs(v - least[i]), 0) / other.length).toBeLessThan(1.5)
  })

  // Places that stand out, at their coordinates in the IAU Gazetteer (https://planetarynames.wr.usgs.gov), degrees east
  // and north. The number is the radius around them, in degrees.
  // The group of sunspots is where NOAA saw it: 19° south, and 34° west of the middle of the disk when May 10, 2024 began.
  const PLACES: [BodyId, string, number, number, number, 'dark' | 'light'][] = [
    ['sun', 'group 13664', 348, -19, 2.5, 'dark'],
    ['earth', 'Greenland', -40, 74, 3, 'light'], ['earth', 'Arabia', 47, 21, 4, 'light'],
    ['moon', 'Mare Crisium', 59.1, 17, 4, 'dark'], ['moon', 'Mare Moscoviense', 147.9, 27.3, 3, 'dark'], ['moon', 'Tycho', -11.4, -43.3, 2, 'light'],
    ['mercury', 'Debussy', 12.5, -34, 1.5, 'light'], ['mercury', 'Rachmaninoff', 57.4, 27.7, 3, 'dark'], ['mercury', 'Hokusai', 16.6, 57.8, 1.5, 'light'],
    ['mars', 'Syrtis Major Planum', 67.1, 9.2, 4, 'dark'], ['mars', 'Acidalia Planitia', 339.3, 49.8, 5, 'dark'], ['mars', 'Planum Boreum', 55, 87.3, 2, 'light'],
    ['io', 'Babbar Patera', 87.8, -39.8, 2, 'dark'], ['io', 'Bosphorus Regio', 240, 0, 5, 'light'],
    ['europa', 'trailing side', 90, 5, 15, 'dark'], ['europa', 'Belus Linea', 128.6, 9.3, 1.5, 'dark'],
    ['ganymede', 'Galileo Regio', 222, 35, 10, 'dark'], ['ganymede', 'Osiris', 194, -38, 3, 'light'], ['ganymede', 'Tros', 333, 11, 1.5, 'light'],
    ['callisto', 'Asgard', 220, 32, 4, 'light'], ['callisto', 'Valhalla', 304, 14.7, 5, 'light'],
    ['iapetus', 'leading side', 270, 0, 25, 'dark'], ['iapetus', 'trailing side', 90, 0, 15, 'light'], ['iapetus', 'Grandoyne', 145.5, 17.7, 3, 'light'],
    ['mimas', 'Accolon', 175.6, -70.6, 3, 'light'], ['mimas', 'Balin', -82.5, 14.7, 3, 'light'],
    ['dione', 'Volcens', 91.5, -13.8, 10, 'dark'], ['dione', 'Creusa', -76.3, 49.2, 3, 'light'],
    ['tethys', 'trailing side', 90, 0, 20, 'dark'], ['tethys', 'Melanthius', 167.4, -58.5, 1.5, 'light'],
    ['rhea', 'Yehl', 37.6, 38, 3, 'dark'], ['rhea', 'Nareau', 118.1, -24.9, 1.5, 'dark'],
    ['phoebe', 'Canthus', 17.8, -69.6, 3, 'dark'], ['phoebe', 'Leto Regio', -20, 60, 3, 'light'],
    ['miranda', 'Syracusa Sulcus', -67, -15, 3, 'dark'], ['miranda', 'Gonzalo', 77, -11.4, 6, 'light'],
    ['ariel', 'Laica', 44.4, -21.3, 3, 'light'], ['titania', 'Jessica', -74.1, -55.3, 3, 'light'],
    ['umbriel', 'Wunda', 273.6, -7.9, 2, 'light'], ['oberon', 'Hamlet', 44.4, -46.1, 1.5, 'dark'],
    ['triton', 'Apep Cavus', -58.5, 20, 3, 'dark'], ['triton', 'Ob Sulci', -32, -6, 6, 'light'],
    ['pluto', 'Sputnik Planitia', 178, 25, 6, 'light'], ['pluto', 'Belton Regio', 95, -3, 8, 'dark'], ['pluto', 'Tartarus Dorsa', -126.9, 8.5, 6, 'light'],
    ['charon', 'Mordor Macula', 0, 80, 5, 'dark'], ['charon', 'Kubrick Mons', 30.8, 3.6, 1.5, 'dark'],
    ['ceres', 'Occator', 239.3, 19.8, 1, 'light'], ['ceres', 'Haulani', 10.8, 5.8, 1, 'light'],
    ['vesta', 'Canuleia', 84.5, -33.6, 3, 'light'], ['vesta', 'Fabia', 55.8, 15.5, 3, 'light'], ['vesta', 'Octavia', 297.2, -3.3, 2, 'dark'],
    ['eros', 'Leander', 149.7, 25.6, 3, 'light'], ['eros', 'Orpheus', 183.3, 25.6, 1.5, 'light'],
    ['bennu', 'Roc Saxum', 25.4, -23.5, 6, 'dark'], ['bennu', 'Boobrie Saxum', 214.3, 48.1, 2.8, 'dark'], ['bennu', 'Ciinkwia Saxum', 249.5, -5, 2, 'dark'], ['bennu', 'Huginn Saxum', 43.3, -29.8, 4.3, 'dark'],
    ['ryugu', 'Cendrillon', 350.5, 31.9, 6, 'dark'], ['ryugu', 'Urashima', 92.9, -8.1, 6, 'dark'], ['ryugu', 'Momotaro', 51.9, -12.5, 6, 'dark'],
  ]
  /** These two are almost equally dark everywhere, so little stands out much. */
  const DARK: Partial<Record<BodyId, number>> = { bennu: 0.92, ryugu: 0.98 }
  const isRight = (id: BodyId, share: number, look: 'dark' | 'light') => (look === 'dark' ? share < (DARK[id] ?? 0.81) : share > 1.2)
  test.each(PLACES)('%s: %s is where it belongs', async (id, _, east, north, radius, look) => {
    const share = (await light(id)).near(east, north, radius)
    expect(isRight(id, share, look), `${share} of the average`).toBe(true)
  })

  // The lamps are from the same maker as the ground, and lie as it does.
  test('Earth’s lights are where people live', async () => {
    const { near } = await light('earth', 'earthlights')
    for (const [place, east, north] of [['Cairo', 31.2, 30.1], ['Chicago', -87.8, 41.9], ['São Paulo', -46.6, -23.6], ['Tokyo', 139.7, 35.7]] as const) expect(near(east, north, 0.7), place).toBeGreaterThan(50)
    for (const [place, east, north] of [['the Sahara', 15, 23], ['the Pacific', -140, 0], ['Antarctica', 0, -80]] as const) expect(near(east, north, 4), place).toBeLessThan(0.3)
  })

  // Phobos and Enceladus have craters and cracks, but no spots that stand out. Named ones were compared by eye. Jupiter's
  // longitudes are only good for its date, and Saturn has none.
  const BY_EYE: BodyId[] = ['phobos', 'enceladus', 'jupiter', 'saturn']
  test.each(ids.filter((id) => !BY_EYE.includes(id)))('%s: a map that is turned the wrong way would be noticed', async (id) => {
    const { near } = await light(id)
    const right = (turn: (east: number, north: number) => [number, number]) => PLACES.filter(([body]) => body === id)
      .every(([, , east, north, radius, look]) => isRight(id, near(...turn(east, north), radius), look))
    expect(right((east, north) => [east, north])).toBe(true)
    expect(right((east, north) => [-east, north]), 'mirrored').toBe(false)
    expect(right((east, north) => [east, -north]), 'upside down').toBe(false)
    expect(right((east, north) => [east + 180, north]), 'half a turn off').toBe(false)
  })
})
