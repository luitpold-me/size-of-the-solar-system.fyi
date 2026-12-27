/** Where the maps come from, and how to read each of them. */
import { inflateRawSync } from 'node:zlib'
import sharp from 'sharp'
import type { NamedId } from '../src/bodies.ts'
import { bodyAxes } from '../src/rotation.ts'
import { C_KM_S, SolarSystem, dot, length, physical, sub, unit } from '../src/system.ts'
import { colorOf, type Point } from './color.ts'
import { COLORS } from './colors.ts'
import { allCurves } from './curves.ts'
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
  /** Empty is marked as such. Otherwise it is black, and so are small shadows. */
  marked?: boolean
}

interface Source {
  load: () => Promise<Picture>
  /** Latitude counts by where the ground points, not as the angle at the center. */
  geodetic?: boolean
  /** The map already holds true reflectance. */
  keepLight?: boolean
  /** With it: the light that the largest value stands for. */
  white?: number
  /** What shines by itself at night. */
  lights?: () => Promise<Picture>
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
  /** Up to this value, large areas are ground that lay in shadow and was not seen. */
  shadow?: number
  /** Damaged columns. */
  torn?: number[]
  /** The light that the values 1 and 254 stand for, if it was stretched to fill the picture. */
  stretch?: [least: number, most: number]
  /** Black never means shadow here, only that there is no picture. */
  marked?: boolean
}

/** Damaged columns repeat the one to their left. */
function mend(data: Buffer, width: number, height: number, channels: number, torn: number[]) {
  for (let y = 0; y < height; y++) for (const x of torn) {
    const from = (y * width + ((x + width - 1) % width)) * channels
    data.copyWithin((y * width + x) * channels, from, from + channels)
  }
}

/** An ordinary picture file. */
const image = (url: string, west: number, { gamma = false, channel, black = false, limit = 90, shadow = 0, torn = [], stretch, marked }: ImageOptions = {}) => async (): Promise<Picture> => {
  const full = sharp(await download(url), { limitInputPixels: false })
  const { data, info } = await (channel === undefined ? full : full.extractChannel(channel)).raw().toBuffer({ resolveWithObject: true })
  const { width, height, channels } = info
  mend(data, width, height, channels, torn)
  const light = stretch ? plain.map((_, i) => stretch[0] + ((i - 1) / 253) * (stretch[1] - stretch[0])) : gamma ? degamma : plain
  const [first, last] = [(90 - limit) / 180, (90 + limit) / 180].map((share) => share * height * width * channels)
  return {
    width, height, channels, west, marked,
    values: (at) => light[data[at]],
    empty: (at) => at < first || at >= last || (!black && data[at] <= shadow && (channels < 3 || (data[at + 1] <= shadow && data[at + 2] <= shadow))),
  }
}

/** A globe in square tiles, twice as many across as down. */
const tiles = (across: number, url: (row: number, column: number) => string, { gamma = false, torn = [] as number[], marked = false } = {}) => async (): Promise<Picture> => {
  let [size, width] = [0, 0]
  let data = Buffer.alloc(0)
  for (let row = 0; row < across / 2; row++) {
    for (let column = 0; column < across; column++) {
      const tile = await sharp(await download(url(row, column))).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      if (!size) {
        size = tile.info.width
        width = size * across
        data = Buffer.alloc((width * width) / 2 * 4)
      }
      if (tile.info.width !== size || tile.info.height !== size) throw new Error(`Not a square of ${size}: ${url(row, column)}`)
      for (let y = 0; y < size; y++) tile.data.copy(data, ((row * size + y) * width + column * size) * 4, y * size * 4, (y + 1) * size * 4)
    }
  }
  const height = width / 2
  mend(data, width, height, 4, torn)
  const light = gamma ? degamma : plain
  return {
    width, height, channels: 4, west: -180, marked,
    values: (at) => light[data[at]],
    empty: (at) => data[at + 3] === 0 || (data[at] === 0 && data[at + 1] === 0 && data[at + 2] === 0),
  }
}

/** Measured values, not a picture. */
async function floats(file: Buffer) {
  const { data, info } = await sharp(file, { limitInputPixels: false }).toColourspace('b-w').raw({ depth: 'float' }).toBuffer({ resolveWithObject: true })
  return { width: info.width, height: info.height, data: new Float32Array(data.buffer, data.byteOffset, data.length / 4) }
}

const USGS = 'https://planetarymaps.usgs.gov/mosaic'
/** Pictures of this server end at 4096 pixels, so a globe comes in two halves. */
const halves = (map: string, layer: string) => tiles(2, (_, column) => `https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/${map}.map&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${layer}&STYLES=&SRS=EPSG:4326&BBOX=${column * 180 - 180},-90,${column * 180},90&WIDTH=4096&HEIGHT=4096&FORMAT=image/png`)
const trek = (product: string, level: number, type: string, options?: { gamma?: boolean; torn?: number[]; marked?: boolean }) =>
  tiles(2 << level, (row, column) => `https://trek.nasa.gov/tiles/${product}/1.0.0/default/default028mm/${level}/${row}/${column}.${type}`, options)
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

/** Robinson's table: length of each parallel and its distance from the equator, every 5 degrees. */
const ROBINSON = [
  [1, 0], [0.9986, 0.062], [0.9954, 0.124], [0.99, 0.186], [0.9822, 0.248], [0.973, 0.31], [0.96, 0.372], [0.9427, 0.434], [0.9216, 0.4958], [0.8962, 0.5571],
  [0.8679, 0.6176], [0.835, 0.6769], [0.7986, 0.7346], [0.7597, 0.7903], [0.7186, 0.8435], [0.6732, 0.8936], [0.6213, 0.9394], [0.5722, 0.9761], [0.5322, 1],
]

/**
 * No single map of Mars is right in everything, so three are combined. Viking shows the detail, but its contrast was
 * raised until dark regions turned black and blue. How light each region is comes from Mars Global Surveyor, which
 * measured it, and the tint of each region from Tianwen-1, whose colors were matched to a spectrometer.
 */
async function mars(): Promise<Picture> {
  // Regions of half a degree. Between their centers the values change evenly.
  const [ACROSS, DOWN] = [720, 360]
  const at = (value: number, count: number) => Math.min(count - 1, Math.max(0, Math.floor(value)))
  /** Average of a map in each region. */
  const regions = (width: number, height: number, value: (i: number) => number) => {
    const [sum, count] = [new Float64Array(ACROSS * DOWN), new Uint32Array(ACROSS * DOWN)]
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const region = Math.floor((y * DOWN) / height) * ACROSS + Math.floor((x * ACROSS) / width)
      sum[region] += value(y * width + x)
      count[region]++
    }
    return Float64Array.from(sum, (s, i) => s / count[i])
  }
  const viking = await image(`${USGS}/Mars_Viking_ClrMosaic_global_925m.tif`, -180)()
  const red = (i: number) => viking.values(i * viking.channels)
  const shown = regions(viking.width, viking.height, red)
  const albedo = await floats(await download(`${USGS}/Mars_MGS_TES_Albedo_mosaic_global_7410m.tif`))
  const measured = regions(albedo.width, albedo.height, (i) => albedo.data[i])

  // A figure in Robinson's projection: middle and size of the globe in it, in pixels.
  const figure = await image('https://ars.els-cdn.com/content/image/1-s2.0-S2095927324002949-gr1_lrg.jpg', -180, { gamma: true })()
  const FRAME = { x: 1703.5, y: 885.5, wide: 3317, high: 1682 }
  const tint = Array.from({ length: ACROSS * DOWN }, (_, i) => {
    const up = 90 - (Math.floor(i / ACROSS) + 0.5) / 2
    const east = ((i % ACROSS) + 0.5) / 2 - 180
    const step = Math.min(17, Math.floor(Math.abs(up) / 5))
    const part = Math.abs(up) / 5 - step
    const [long, far] = [0, 1].map((k) => ROBINSON[step][k] * (1 - part) + ROBINSON[step + 1][k] * part)
    // Averaged widely, because the figure was sharpened, and away from the edge, because the paper around it is white.
    const [REACH, EDGE] = [8, 20]
    const inside = (from: number, size: number) => Math.max(-size / 2 + EDGE, Math.min(size / 2 - EDGE, from))
    const x = Math.round(FRAME.x + inside((east / 360) * long * FRAME.wide, long * FRAME.wide))
    const y = Math.round(FRAME.y - inside((Math.sign(up) * far * FRAME.high) / 2, FRAME.high))
    const sum = [0, 0, 0]
    for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) {
      for (let c = 0; c < 3; c++) sum[c] += figure.values(((y + dy) * figure.width + x + dx) * figure.channels + c)
    }
    return sum.map((s) => s / sum[0])
  })

  // The measurement of brightness has no values for ice and ends there. From here on Viking's own contrast has to do.
  const [ICE, FADE] = [65, 5]
  const beyond = [0, 1].map((south) => {
    let [light, seen] = [0, 0]
    for (let row = 0; row < FADE * 2; row++) for (let x = 0; x < ACROSS; x++) {
      const i = (south ? DOWN - 1 - (90 - ICE) * 2 - row : (90 - ICE) * 2 + row) * ACROSS + x
      light += measured[i]
      seen += shown[i]
    }
    return light / seen
  })
  const north = (i: number) => 90 - (Math.floor(i / ACROSS) + 0.5) / 2
  const light = Array.from({ length: ACROSS * DOWN }, (_, i) => {
    const ice = Math.min(1, Math.max(0, (Math.abs(north(i)) - ICE) / FADE))
    return (measured[i] / shown[i]) * (1 - ice) + beyond[north(i) < 0 ? 1 : 0] * ice
  })
  // On average the tints have to give the measured color of the whole disk. The makers set white by ice, so white stays
  // white and only the strength of the color changes.
  const real = colorOf(COLORS.mars!.points as Point[])
  const strength = [0, 1, 2].map((c) => {
    let [low, high] = [0, 3]
    while (high - low > 1e-4) {
      const power = (low + high) / 2
      let [sum, all] = [0, 0]
      for (let i = 0; i < ACROSS * DOWN; i++) {
        const weight = Math.cos((north(i) * Math.PI) / 180) * light[i] * shown[i]
        sum += weight * tint[i][c] ** power
        all += weight
      }
      if (sum / all > real[c] / real[0]) low = power
      else high = power
    }
    return low
  })
  const factors = Float32Array.from({ length: ACROSS * DOWN * 3 }, (_, k) => light[Math.floor(k / 3)] * tint[Math.floor(k / 3)][k % 3] ** strength[k % 3])
  console.log('Mars: strength of green and blue', strength.slice(1).map((s) => s.toFixed(2)).join(', '))
  const { width, height, channels } = viking
  return {
    ...viking,
    values: (index) => {
      const pixel = Math.floor(index / channels)
      const x = (((pixel % width) + 0.5) / width) * ACROSS - 0.5
      const y = ((Math.floor(pixel / width) + 0.5) / height) * DOWN - 0.5
      const [left, top] = [Math.floor(x), Math.floor(y)]
      const c = index % channels
      const factor = (column: number, row: number) => factors[(at(row, DOWN) * ACROSS + ((column + ACROSS) % ACROSS)) * 3 + c]
      const upper = factor(left, top) * (1 - x + left) + factor(left + 1, top) * (x - left)
      const lower = factor(left, top + 1) * (1 - x + left) + factor(left + 1, top + 1) * (x - left)
      return red(pixel) * (upper * (1 - y + top) + lower * (y - top))
    },
  }
}

/** How light the ground is, as measured. */
const albedo = (load: () => Promise<Buffer>, west: number) => async (): Promise<Picture> => {
  const { width, height, data } = await floats(await load())
  return { width, height, channels: 1, west, marked: true, values: (at) => data[at], empty: (at) => !(data[at] > 0) }
}
/** Only one file out of an archive of 2.6 GB: where it lies in there comes from the archive's list of contents. */
const eros = async () => inflateRawSync(await download('https://asc-pds-individual-investigations.s3.us-west-2.amazonaws.com/eros_global-albedo-maps_golish_2023/eros_global-albedo-maps_golish_2023.zip', [351299957, 542717017]))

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
const schenk = (id: string, torn?: number[]): Source => ({ load: image(photojournal(id, 'jpg'), 0, { channel: 1, black: true, torn }), geodetic: true })
/** Voyager 2 passed Uranus when the south of all its moons was in sunlight. The north has never been seen. */
const uranian = (n: number): Source => ({ load: image(`https://space.jpl.nasa.gov/tmaps/pix/ura${n}vuu2.tif`, 180) })

/** Brighter than the average of the Sun are only its grains and the surroundings of its spots. */
const SUN_WHITE = 1.2
/**
 * The visible surface of the Sun: 28 pictures of NASA's SDO, one for each day at noon from May 1, 2024, in the light at
 * 617 nm. It turns once in 27.3 days as seen from Earth, and SDO circles Earth. Each place is taken from the day on which
 * it stood closest to 25 degrees behind the middle of the disk: there, the group 13664 had grown to its full size.
 */
async function sun(): Promise<Picture> {
  const [DAYS, BEHIND, BLEND] = [28, 25, 1]
  const [width, height] = [4096, 2048]
  const RAD = Math.PI / 180
  const system = new SolarSystem(allCurves())
  // As the app darkens the edge, see build-constants.ts.
  const edge = -0.023 + 0.292 / 0.6173
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const median = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]
  const around = Array.from({ length: 720 }, (_, i) => [Math.cos((i / 360) * Math.PI), Math.sin((i / 360) * Math.PI)])
  const days = await Promise.all(Array.from({ length: DAYS }, async (_, day) => {
    const date = new Date(Date.UTC(2024, 4, 1 + day, 12))
    const [y, m, d] = date.toISOString().slice(0, 10).split('-')
    const { data, info } = await sharp(await download(`https://sdo.gsfc.nasa.gov/assets/img/browse/${y}/${m}/${d}/${y}${m}${d}_120000_4096_HMIIC.jpg`)).extractChannel(1).raw().toBuffer({ resolveWithObject: true })
    const middle = (info.width - 1) / 2
    const at = (x: number, y: number) => data[Math.round(y) * info.width + Math.round(x)]
    const radius = median(around.map(([c, s]) => { for (let r = middle; ; r -= 0.5) if (at(middle + c * r, middle + s * r) > 27) return r }))
    return { date, at, middle, radius }
  }))

  // The surface without spots, from its middle to close to its edge. It looks the same on every day.
  const [FIRST, STEP, STEPS] = [0.99, 0.01, 80]
  const mus = Array.from({ length: STEPS }, (_, i) => FIRST - i * STEP)
  const plain = mus.map((mu) => mean(days.map(({ at, middle, radius }) => {
    const r = radius * Math.sqrt(1 - mu * mu)
    return median(around.map(([c, s]) => at(middle + c * r, middle + s * r)))
  })))
  // The colors are painted on. Their green follows the light evenly: how, says the darkening toward the edge.
  const known = mus.map((mu) => mu ** edge)
  const [mg, ml] = [mean(plain), mean(known)]
  const slope = mean(plain.map((g, i) => (g - mg) * (known[i] - ml))) / mean(plain.map((g) => (g - mg) ** 2))
  const start = ml - slope * mg
  console.log(`Sun: light ${start.toFixed(3)} + ${slope.toFixed(5)} × value, at most ${Math.max(...plain.map((g, i) => Math.abs(start + slope * g - known[i]))).toFixed(3)} off`)

  const sum = new Float32Array(width * height)
  const share = new Float32Array(width * height)
  for (const { date, at, middle, radius } of days) {
    // Where Earth stands above the Sun, by the light that arrives.
    const t = date.getTime() / 864e5 - 10957.5
    const way = sub(system.position('earth', t), system.position('sun', t))
    const far = length(way) / physical('sun')!.radii![0]
    const [ax, ay, az] = bodyAxes('sun', t - length(way) / C_KM_S / 86400)
    const e = unit(way)
    const lon0 = Math.atan2(dot(e, ay), dot(e, ax))
    const lat0 = Math.asin(dot(e, az))
    const scale = radius * Math.sqrt(far * far - 1)
    for (let x = 0; x < width; x++) {
      const lon = ((x + 0.5) / width) * 360 - 180
      const off = ((lon - lon0 / RAD - BEHIND + 540) % 360 + 360) % 360 - 180
      // One day is 13.2 degrees. Neighbors fade into each other.
      const weight = Math.min(1, Math.max(0, (360 / 27.27 / 2 + BLEND - Math.abs(off)) / (2 * BLEND)))
      if (!weight) continue
      for (let y = 0; y < height; y++) {
        let [light, seen] = [0, 0]
        // The picture is three times as fine as the map.
        for (let i = 0; i < 9; i++) {
          const a = (lon + (((i % 3) - 1) * 120) / width) * RAD - lon0
          const b = (90 - ((y + 0.5 + (Math.floor(i / 3) - 1) / 3) / height) * 180) * RAD
          const mu = Math.sin(lat0) * Math.sin(b) + Math.cos(lat0) * Math.cos(b) * Math.cos(a)
          const step = Math.max(0, (FIRST - mu) / STEP)
          if (step >= STEPS - 1) continue
          const quiet = plain[Math.floor(step)] + (step % 1) * (plain[Math.floor(step) + 1] - plain[Math.floor(step)])
          const right = Math.cos(b) * Math.sin(a)
          const up = Math.cos(lat0) * Math.sin(b) - Math.sin(lat0) * Math.cos(b) * Math.cos(a)
          light += (start + slope * at(middle + (scale * right) / (far - mu), middle - (scale * up) / (far - mu))) / (start + slope * quiet)
          seen++
        }
        if (seen < 9) continue
        sum[y * width + x] += (weight * light) / 9
        share[y * width + x] += weight
      }
    }
  }
  return { width, height, channels: 1, west: -180, values: (i) => sum[i] / share[i] / SUN_WHITE, empty: (i) => share[i] === 0, marked: true }
}

export const PICTURES: Partial<Record<NamedId, Source>> = {
  sun: { load: sun, keepLight: true, white: SUN_WHITE },
  mercury: { load: trek('Mercury/EQ/Mercury_MESSENGER_MDIS_Basemap_LOI_Mosaic_Global_166m', 4, 'jpg') },
  // Without the painted-in sea floor.
  earth: {
    load: image(`${NASA}/esd/eo/images/bmng/bmng-base/december/world.200412.3x5400x2700.jpg`, -180, { gamma: true, black: true }), geodetic: true, keepLight: true,
    lights: image(`${NASA}/esd/eo/images/imagerecords/144000/144897/BlackMarble_2016_3km_gray_geo.tif`, -180, { gamma: true, black: true }),
  },
  moon: { load: image(`${NASA}/cds/svs/a000000/a004700/a004720/lroc_color_16bit_srgb_4k.tif`, -180, { gamma: true, black: true }) },
  mars: { load: mars },
  phobos: { load: image(`${USGS}/Phobos_ME_SRC_Mosaic_Global_16ppd.tif`, -180, { shadow: 25 }) },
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
  rhea: schenk('PIA18438', [1, 2, 3]),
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
  ceres: { load: halves('asteroid_belt/ceres_simp_cyl', 'Ceres_FC_global') },
  // Read as an even count of light, Vesta would reflect 1.5 times as much as measured.
  vesta: { load: trek('Vesta/EQ/Vesta_Dawn_HAMO_TrueClr_DLR_global_74ppd_IAU', 3, 'png', { gamma: true, torn: [3754, 3755, 3756, 4093, 4094, 4095, 0, 1, 2, 3], marked: true }) },
  eros: { load: albedo(eros, 0) },
  ryugu: { load: albedo(() => download('https://data.darts.isas.jaxa.jp/pub/hayabusa2/map_product/05_ONC_Normal_Albedo_v-band/v-band_Normal_albedo_map.tif'), 0) },
  // The page of this map says 0.002 to 0.007. Its original, with a number for each pixel, has ten times as much.
  bennu: { load: image(`${USGS}/Bennu/Bennu_global_ShapeV20_GndControl_ROLOphase_ALBEDO_8bit_v6.tif`, 0, { channel: 0, stretch: [0.02, 0.07], marked: true }) },
}
