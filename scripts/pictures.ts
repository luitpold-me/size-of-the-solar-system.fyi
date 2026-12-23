/** Where the maps come from, and how to read each of them. */
import sharp from 'sharp'
import type { BodyId } from '../src/bodies.ts'
import { colorOf, type Point } from './color.ts'
import { COLORS } from './colors.ts'
import { download } from './download.ts'
import { pixelsOf, readFits } from './fits.ts'

/** A whole globe, north up and east to the right, starting at longitude `west` in degrees east. */
export interface Picture {
  width: number
  height: number
  channels: number
  west: number
  /** Light at an index, on any even scale. */
  values: (at: number) => number
  /** Whether the pixel that starts at an index holds no picture. */
  empty: (at: number) => boolean
}

interface Source {
  load: () => Promise<Picture>
  /** Latitude counts by where the ground points, not as the angle at the center. */
  geodetic?: boolean
  /** The map already holds true reflectance. */
  keepLight?: boolean
}

sharp.cache(false)
const degamma = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4))
const plain = Float32Array.from({ length: 256 }, (_, i) => i / 255)

interface ImageOptions {
  /** Made for screens. All others count light evenly: read as made for screens, Osiris on Ganymede would reflect 1.5 times all light. */
  gamma?: boolean
  /** Use only this channel, as gray. */
  channel?: 0 | 1 | 2
  /** Black is part of the picture here, not a sign that nothing was seen. */
  black?: boolean
  /** Where the source ends, in degrees north and south. */
  limit?: number
}

/** An ordinary picture file. */
const image = (url: string, west: number, { gamma = false, channel, black = false, limit = 90 }: ImageOptions = {}) => async (): Promise<Picture> => {
  const full = sharp(await download(url), { limitInputPixels: false })
  const { data, info } = await (channel === undefined ? full : full.extractChannel(channel)).raw().toBuffer({ resolveWithObject: true })
  const { width, height, channels } = info
  const light = gamma ? degamma : plain
  const [first, last] = [(90 - limit) / 180, (90 + limit) / 180].map((share) => share * height * width * channels)
  return {
    width, height, channels, west,
    values: (at) => light[data[at]],
    empty: (at) => at < first || at >= last || (!black && data[at] === 0 && (channels < 3 || (data[at + 1] === 0 && data[at + 2] === 0))),
  }
}

const USGS = 'https://planetarymaps.usgs.gov/mosaic'
const NASA = 'https://assets.science.nasa.gov/content/dam/science'
const photojournal = (id: string, type: string) => `${NASA}/psd/photojournal/pia/${id.slice(0, 5).toLowerCase()}/${id.toLowerCase()}/${id}.${type}`

/** The share of each filter in the color of a point. Lighting up one filter at a time shows it. */
const mixOf = (wavelengths: number[]) => wavelengths.map((_, k) => colorOf(wavelengths.map((nm, i) => ({ nm, a: i === k ? 1 : 0 }))))

/**
 * Hubble's yearly maps of the giant planets (OPAL) hold the reflectance in one filter each. `scale` turns their numbers
 * into it, from the readme of each year. The filters together give a color the way a whole spectrum would.
 */
async function opal(year: string, planet: string, filters: { name: string; nm: number; scale: number }[]) {
  const cycle = `cycle${Number(year.slice(0, 4)) - 1993}`
  const layers = []
  for (const { name, scale } of filters) {
    const file = await download(`https://archive.stsci.edu/hlsps/opal/${cycle}/${planet}/hlsp_opal_hst_wfc3-uvis_${planet}-${year}_${name}_v1_globalmap.fits`)
    // Unlike other FITS files, their first row is the north.
    const { width, height, data } = pixelsOf(file, readFits(file)[0])
    layers.push({ width, height, data, scale })
  }
  const mix = mixOf(filters.map(({ nm }) => nm))
  const [{ width, height }] = layers
  const light = new Float32Array(width * height * 3)
  for (let i = 0; i < width * height; i++) {
    if (layers.some((l) => !(l.data[i] > 0))) continue
    for (let c = 0; c < 3; c++) light[i * 3 + c] = layers.reduce((sum, l, k) => sum + l.data[i] * l.scale * mix[k][c], 0)
  }
  return { width, height, light }
}

/** The limb correction of the source brightens the poles falsely, so they stay empty. */
const JUPITER_LIMIT = 75
async function jupiter(): Promise<Picture> {
  const { width, height, light } = await opal('2025a', 'jupiter', [
    { name: 'f395n', nm: 395, scale: 0.00365 }, { name: 'f467m', nm: 467, scale: 0.00376 },
    { name: 'f502n', nm: 502, scale: 0.00386 }, { name: 'f631n', nm: 631, scale: 0.00383 },
  ])
  return {
    width, height, channels: 3, west: 0,
    values: (at) => light[at],
    empty: (at) => light[at] === 0 || Math.abs(90 - ((Math.floor(at / 3 / width) + 0.5) * 180) / height) > JUPITER_LIMIT,
  }
}

/**
 * Saturn's rings hide a part of every map, so there is none of the whole globe. This is the middle value of each
 * latitude: from 2025, when the rings were seen almost from the side, and from 2024 where they hid the ground even then.
 */
async function saturn(): Promise<Picture> {
  const filters = (scales: number[]) => [['f395n', 395], ['f502n', 502], ['f631n', 631], ['f763m', 763]].map(([name, nm], i) => ({ name: String(name), nm: Number(nm), scale: scales[i] }))
  const bands = async (year: string, scales: number[]) => {
    const { width, height, light } = await opal(year, 'saturn', filters(scales))
    return Array.from({ length: height }, (_, y) => {
      const row = Array.from({ length: width }, (_, x) => (y * width + x) * 3).filter((at) => light[at] > 0)
      if (row.length < 0.95 * width) return null
      return [0, 1, 2].map((c) => row.map((at) => light[at + c]).sort((a, b) => a - b)[row.length >> 1])
    })
  }
  const [last, before] = [await bands('2025a', [0.00231, 0.00285, 0.00362, 0.00376]), await bands('2024a', [0.00236, 0.00291, 0.00371, 0.00385])]
  const height = last.length
  const latitude = (y: number) => 90 - ((y + 0.5) * 180) / height
  /** How much brighter 2025 was than 2024 between two latitudes that both show. */
  const change = (from: number, to: number) => [0, 1, 2].map((c) => {
    const both = last.flatMap((row, y) => (row && before[y] && latitude(y) >= from && latitude(y) <= to ? [row[c] / before[y][c]] : []))
    return both.reduce((a, b) => a + b, 0) / both.length
  })
  const [equator, north] = [change(5.2, 6.2), change(78, 79)]
  const rows = last.map((row, y) => {
    const l = latitude(y)
    if (l > 79) return before[y]?.map((v, c) => v * north[c]) ?? null
    if (l > -0.7 && l < 5.1) return before[y]?.map((v, c) => v * (1 + ((l + 0.7) / 5.8) * (equator[c] - 1))) ?? null
    return row
  })
  const width = 2
  return {
    width: height * 2, height, channels: 3, west: 0,
    values: (at) => rows[Math.floor(at / 3 / (height * width))]![at % 3],
    empty: (at) => !rows[Math.floor(at / 3 / (height * width))],
  }
}

/**
 * Galileo's camera saw Io in near-infrared, green and violet. Each filter is set to the measured average for its
 * wavelength, and the three together give the color to the eye.
 */
async function io(): Promise<Picture> {
  // The source fills both poles with invented colors.
  const map = await image(`${USGS}/Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif`, -180, { limit: 85 })()
  const { width, height, channels, values, empty } = map
  const filters = [756, 559, 413]
  const points = COLORS.io!.points as Point[]
  const mix = mixOf(filters.toReversed()).toReversed()
  const scale = filters.map((nm, k) => {
    let [sum, area] = [0, 0]
    for (let y = 0; y < height; y += 10) {
      const weight = Math.cos(((y + 0.5) / height - 0.5) * Math.PI)
      for (let at = y * width * channels; at < (y + 1) * width * channels; at += 10 * channels) {
        if (empty(at)) continue
        sum += weight * values(at + k)
        area += weight
      }
    }
    const after = Math.max(1, points.findIndex((p) => p.nm > nm))
    const [p, q] = nm > points.at(-1)!.nm ? [points.at(-1)!, points.at(-1)!] : [points[after - 1], points[after]]
    const albedo = p === q || nm < p.nm ? p.a : p.a + ((q.a - p.a) * (nm - p.nm)) / (q.nm - p.nm)
    return (albedo * area) / sum
  })
  return {
    ...map,
    values: (at) => {
      const c = at % channels
      return Math.max(0, filters.reduce((sum, _, k) => sum + values(at - c + k) * scale[k] * mix[k][c], 0))
    },
  }
}

/**
 * Paul Schenk's color maps of Saturn's moons, from Cassini. Their colors reach from ultraviolet to infrared, so only
 * green is used. Other maps of these moons even out large bright and dark areas. Compared with those, the latitudes
 * here turn out to count by where the ground points.
 */
const schenk = (id: string): Source => ({ load: image(photojournal(id, 'jpg'), 0, { channel: 1, black: true }), geodetic: true })
/** Voyager 2 passed Uranus when the south of all its moons was in sunlight. The north has never been seen. */
const uranian = (n: number): Source => ({ load: image(`https://space.jpl.nasa.gov/tmaps/pix/ura${n}vuu2.tif`, 180) })

export const PICTURES: Partial<Record<BodyId, Source>> = {
  // Without the painted-in sea floor.
  earth: { load: image(`${NASA}/esd/eo/images/bmng/bmng-base/december/world.200412.3x5400x2700.jpg`, -180, { gamma: true, black: true }), geodetic: true, keepLight: true },
  moon: { load: image(`${NASA}/cds/svs/a000000/a004700/a004720/lroc_color_16bit_srgb_4k.tif`, -180, { gamma: true, black: true }) },
  jupiter: { load: jupiter, geodetic: true },
  io: { load: io },
  europa: { load: image(`${USGS}/Europa_Voyager_GalileoSSI_global_mosaic_500m.tif`, 0) },
  ganymede: { load: image(`${USGS}/Ganymede_Voyager_GalileoSSI_global_mosaic_1km.tif`, 0) },
  callisto: { load: image(`${USGS}/Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif`, 0) },
  saturn: { load: saturn, geodetic: true },
  mimas: { load: image(photojournal('PIA17214', 'tif'), -180, { black: true }) },
  enceladus: { load: image('https://asc-astropedia.s3.us-west-2.amazonaws.com/Enceladus/Cassini/Enceladus_Cassini_mosaic_global_100m_schenk2024.jpg', 0, { black: true }) },
  tethys: schenk('PIA18439'),
  dione: schenk('PIA18434'),
  rhea: schenk('PIA18438'),
  iapetus: schenk('PIA18436'),
  // An even band without a picture covers the south pole.
  phoebe: { load: image('https://planetarymaps.usgs.gov/cgi-bin/mapserv?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&STYLES=&SRS=EPSG:4326&FORMAT=image/png&WIDTH=2880&HEIGHT=1440&map=/maps/saturn/phoebe_simp_cyl.map&LAYERS=CASSINI&BBOX=-180,-90,180,90', -180, { limit: 81 }) },
  miranda: uranian(5),
  ariel: uranian(1),
  umbriel: uranian(2),
  titania: uranian(3),
  oberon: uranian(4),
  triton: { load: image(`${USGS}/Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif`, -180) },
  pluto: { load: image(`${USGS}/Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif`, 0) },
  charon: { load: image(`${USGS}/Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif`, -180) },
}
