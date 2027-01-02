/**
 * Saturn's rings from two measurements. Cassini watched the star Beta Centauri through the rings, which gives their
 * opacity every 10 km, and every kilometer for the view from close up. Hubble pictures in five colors give the light they send back. Divided by what a layer of that
 * opacity would return if its particles reflected everything alike, this leaves the brightness of the particles.
 */
import { writeFile } from 'node:fs/promises'
import constants from '../src/data/constants.json' with { type: 'json' }
import { J2000, type Vec3 } from '../src/ephemeris.ts'
import { FINE, MEASURED_PHASE, RINGS, returned, toFine } from '../src/rings.ts'
import { bodyAxes } from '../src/rotation.ts'
import { AU_KM, C_KM_S, SolarSystem, add, dot, length, scale, sub, unit } from '../src/system.ts'
import { allCurves } from './curves.ts'
import { colorOf } from './color.ts'
import { download } from './download.ts'
import { pixelsOf, readFits } from './fits.ts'

const RAD = Math.PI / 180
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// Opacity. This is the occultation with the brightest star that crosses all main rings steeply, 67 degrees above them.
const PDS = 'https://pds-rings.seti.org/holdings/volumes/COUVIS_8xxx/COUVIS_8001/data'
const star = (await download(`${PDS}/UVIS_HSP_2008_343_BETCEN_I_TAU10KM.TAB`)).toString('latin1').trim().split('\n')
  .map((l) => l.split(',').map(Number)).filter((r) => r[4] > -0.5)
/** Share of light that passes straight down through the rings, averaged over a stretch of radius. */
function passing(from: number, to: number) {
  let sum = 0
  let n = 0
  for (let i = Math.max(0, Math.floor((from - star[0][0]) / 10) - 2); i < star.length && star[i][0] < to; i++) {
    if (star[i][0] < from) continue
    sum += Math.exp(-Math.max(0, star[i][4]))
    n++
  }
  if (!n) throw new Error(`No opacity between ${from} and ${to} km`)
  return sum / n
}

// Brightness. Saturn on June 6, 2018, from the yearly OPAL program (proposal 15262), three weeks before opposition.
const MAST = 'https://mast.stsci.edu/api/v0.1/Download/file?uri=mast:HST/product'
const FRAMES = [
  { file: 'idg230l6q_drc', width: 8.5 }, { file: 'idg230laq_drz', width: 20.1 }, { file: 'idg230l5q_drc', width: 6.5 },
  { file: 'idg230l4q_drc', width: 5.8 }, { file: 'idg230l9q_drz', width: 70.4 },
]
const sunFile = await download('https://archive.stsci.edu/hlsps/reference-atlases/cdbs/current_calspec/sun_reference_stis_002.fits')
const sunTable = readFits(sunFile)[1]
const sunlight = Array.from({ length: Number(sunTable.header.NAXIS2) }, (_, i) => {
  const at = sunTable.start + i * Number(sunTable.header.NAXIS1)
  return { nm: sunFile.readFloatBE(at) / 10, flux: sunFile.readFloatBE(at + 4) }
})
/** Sunlight at 1 au in the band of a filter, erg/s/cm²/Å. */
function sunIn(nm: number, width: number) {
  const STEPS = 100
  let sum = 0
  for (let i = 0; i <= STEPS; i++) {
    const x = nm + (i / STEPS - 0.5) * width
    const k = sunlight.findIndex((p) => p.nm >= x)
    const [a, b] = [sunlight[k - 1], sunlight[k]]
    sum += a.flux + ((b.flux - a.flux) * (x - a.nm)) / (b.nm - a.nm)
  }
  return sum / (STEPS + 1)
}

const system = new SolarSystem(allCurves())
const [RE, , RP] = constants.bodies.saturn.radii

const STEP = 200 // km, a little finer than a Hubble pixel
const FROM = 62_000 // inside this, the planet's glare
const BINS = Math.ceil((142_000 - FROM) / STEP)

async function measure({ file, width }: (typeof FRAMES)[number]) {
  const image = await download(`${MAST}/${file}.fits`)
  const [{ header: main }, science] = readFits(image)
  const { header } = science
  const value = (key: string) => Number(main[key] ?? header[key])
  const t = Date.parse(`${main['DATE-OBS']}T${main['TIME-OBS']}Z`) / 86_400_000 + 2440587.5 - J2000 + 69.184 / 86400

  const earth = system.position('earth', t)
  let seen: Vec3 = [0, 0, 0]
  let delay = 0
  for (let i = 0; i < 3; i++) {
    seen = sub(system.position('saturn', t - delay), earth)
    delay = length(seen) / C_KM_S / 86400
  }
  const sight = unit(seen)
  const saturn = system.position('saturn', t - delay)
  const toSun = unit(scale(saturn, -1))
  const pole = bodyAxes('saturn', t - delay)[2]
  // Celestial north and east at Saturn, because the picture is laid out along them.
  const east = unit(cross(bodyAxes('earth', 0)[2], sight))
  const north = cross(sight, east)
  const km = ['CD1_1', 'CD1_2', 'CD2_1', 'CD2_2'].map((k) => value(k) * RAD * length(seen))
  const pixelKm = Math.sqrt(Math.abs(km[0] * km[3] - km[1] * km[2]))
  const { width: columns, height: rows, data } = pixelsOf(image, science)

  /** Point of the ring plane behind a pixel, from Saturn's center. */
  const onRings = (dx: number, dy: number) => {
    const p = add(scale(east, km[0] * dx + km[1] * dy), scale(north, km[2] * dx + km[3] * dy))
    return add(p, scale(sight, -dot(p, pole) / dot(sight, pole)))
  }
  /** Whether the globe, with some margin, touches a line. For sunlight only what lies ahead counts. */
  const stretch = (v: Vec3) => add(v, scale(pole, dot(v, pole) * (RE / RP - 1)))
  const blocked = (from: Vec3, along: Vec3, ahead: boolean) => {
    const [a, b] = [stretch(from), stretch(along)]
    const [ab, bb] = [dot(a, b), dot(b, b)]
    const h = ab * ab - bb * (dot(a, a) - (RE * 1.04) ** 2)
    return h >= 0 && (!ahead || Math.sqrt(h) > ab)
  }
  const side = unit(cross(pole, sight))
  function profile(cx: number, cy: number, every: number) {
    const [sum, squares, count] = [new Float64Array(BINS), new Float64Array(BINS), new Float64Array(BINS)]
    const reach = 142_000 / pixelKm
    for (let y = Math.max(0, Math.floor(cy - reach)); y < Math.min(rows, cy + reach); y += every) {
      for (let x = Math.max(0, Math.floor(cx - reach)); x < Math.min(columns, cx + reach); x += every) {
        const v = data[y * columns + x]
        const p = onRings(x - cx, y - cy)
        const r = length(p)
        const i = Math.floor((r - FROM) / STEP)
        // Only the two ends of the ellipse, where the radius is resolved best.
        if (Number.isNaN(v) || i < 0 || i >= BINS || Math.abs(dot(p, side)) < 0.75 * r) continue
        if (blocked(p, sight, false) || blocked(p, toSun, true)) continue
        sum[i] += v
        squares[i] += v * v
        count[i]++
      }
    }
    return { sum, squares, count }
  }

  // Saturn's center is where every radius has the same brightness all around.
  const spread = (cx: number, cy: number) => {
    const { sum, squares, count } = profile(cx, cy, 2)
    let left = 0
    let n = 0
    for (let i = 0; i < BINS; i++) {
      if (count[i] < 4) continue
      left += squares[i] - sum[i] ** 2 / count[i]
      n += count[i]
    }
    return left / n
  }
  const level = Float32Array.from(data.filter((v) => !Number.isNaN(v))).sort().at(-Math.ceil(data.length * 0.015))! * 0.4
  let [cx, cy, n] = [0, 0, 0]
  data.forEach((v, i) => {
    if (!(v > level)) return
    cx += i % columns
    cy += Math.floor(i / columns)
    n++
  })
  cx /= n
  cy /= n
  let best = spread(cx, cy)
  for (let step = 8; step > 0.03; step /= 2) {
    for (let moved = true; moved; ) {
      moved = false
      for (const [ox, oy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const s = spread(cx + ox, cy + oy)
        if (s >= best) continue
        ;[best, cx, cy, moved] = [s, cx + ox, cy + oy, true]
      }
    }
  }

  // Counts to brightness, where 1 is a white, matte surface facing the Sun.
  const nm = value('PHOTPLAM') / 10
  const pixel = (pixelKm / length(seen)) ** 2
  const white = (sunIn(nm, width) * (AU_KM / length(saturn)) ** 2 * pixel) / Math.PI
  const { sum, count } = profile(cx, cy, 1)
  const brightness = Array.from(sum, (s, i) => ((s / count[i]) * value('PHOTFLAM')) / white)
  // Glare in the empty gap between the C ring and the planet, and outside of the rings.
  const mean = (a: number, b: number) => {
    const part = brightness.slice((a - FROM) / STEP, (b - FROM) / STEP).filter((v) => !Number.isNaN(v))
    return part.reduce((x, y) => x + y, 0) / part.length
  }
  const [inside, outside] = [mean(66_000, 70_000), mean(140_800, 142_000)]
  const clean = brightness.map((v, i) => v - inside - ((outside - inside) * (i * STEP + FROM - 68_000)) / (141_400 - 68_000))
  const view = { mu: Math.abs(dot(sight, pole)), mu0: Math.abs(dot(toSun, pole)), phase: Math.acos(-dot(sight, toSun)) }
  console.log(main.FILTER, `${nm.toFixed(1)} nm, center ${cx.toFixed(2)} ${cy.toFixed(2)}, glare ${inside.toFixed(4)} ${outside.toFixed(4)}, phase ${(view.phase / RAD).toFixed(2)}°`)
  return { nm, clean, view }
}
const frames = []
for (const f of FRAMES) frames.push(await measure(f))
const { view } = frames[0]
if (Math.abs(view.phase - MEASURED_PHASE) > 1e-3) throw new Error(`Set MEASURED_PHASE to ${view.phase}`)

// What the same light would look like if the particles were white, as blurred as Hubble sees it.
const BLUR = 300 // km, one sigma: 0.07 arcseconds at half the peak, plus the size of a pixel
const ideal = Array.from({ length: BINS }, (_, i) => {
  const [a, b] = [FROM + i * STEP, FROM + (i + 1) * STEP]
  return a < RINGS.from || b > star.at(-1)![0] ? 0 : returned(-Math.log(passing(a, b)), view.mu, view.mu0)
})
const smooth = (values: number[], km: number) => values.map((_, i) => {
  let [sum, weight] = [0, 0]
  for (let j = Math.max(0, i - 15); j <= Math.min(BINS - 1, i + 15); j++) {
    if (Number.isNaN(values[j])) continue
    const w = Math.exp(-0.5 * (((j - i) * STEP) / km) ** 2)
    sum += w * values[j]
    weight += w
  }
  return sum / weight
})
// Averaging both over 1,000 km keeps gaps from dividing by nothing. Hubble sees no color details finer than that.
const SOFT = 1000
const below = smooth(ideal, Math.hypot(SOFT, BLUR))
const spectra = frames.map(({ nm, clean }) => {
  const above = smooth(clean, SOFT)
  return { nm, a: above.map((v, i) => v / below[i]) }
})
const particles = Array.from({ length: BINS }, (_, i) => {
  return colorOf(spectra.map(({ nm, a }) => ({ nm, a: a[i] })))
})

// Four 16-bit numbers for each step in radius: red, green and blue of the particles, and what passes straight down.
const out = new Uint16Array(RINGS.steps * 4)
const width = (RINGS.to - RINGS.from) / RINGS.steps
for (let i = 0; i < RINGS.steps; i++) {
  const r = RINGS.from + (i + 0.5) * width
  const x = Math.min(BINS - 1.001, (r - FROM) / STEP - 0.5)
  const [k, f] = [Math.floor(x), x % 1]
  for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(65535 * Math.min(1, particles[k][c] * (1 - f) + particles[k + 1][c] * f))
  const p = r > RINGS.inner && r < RINGS.outer ? passing(r - width / 2, r + width / 2) : 1
  out[i * 4 + 3] = Math.round(65535 * p)
}
await writeFile('src/data/rings.bin', out)

// From close up, every kilometer counts. At that size, how many photons happened to arrive matters, and which clumps of
// ice the star shone through. So a detail stays only if it stands out from what both can do.
const sharp = new Float64Array(FINE.steps)
/** Spread that photons alone would leave. */
const photons = new Float64Array(FINE.steps)
for (const line of (await download(`${PDS}/UVIS_HSP_2008_343_BETCEN_I_TAU01KM.TAB`)).toString('latin1').trim().split('\n')) {
  const [r, , , counted, depth, , , , star, , samples] = line.split(',').map(Number)
  const i = Math.floor(r - FINE.from)
  if (i < 0 || i >= FINE.steps) continue
  sharp[i] = Math.exp(-Math.max(0, depth))
  photons[i] = Math.sqrt(Math.max(0.2, counted) / samples) / star
}
await writeFile('src/data/rings-fine.bin', Uint8Array.from(quieted(sharp, photons), (p) => Math.round(255 * toFine(p))))

/** Averages neighbors, pairs of them, and so on, as far as their difference can be chance. */
function quieted(values: Float64Array, photons: Float64Array) {
  /** What is left of a spread of 1 in the details of each size. */
  const LEFT = [0.7235, 0.2855, 0.1774, 0.1222, 0.0858]
  const AROUND = 200 // km, where chance is as large as here
  const CLEAR = 3.5 // times the spread
  const at = (x: Float64Array, i: number) => x[Math.min(x.length - 1, Math.max(0, i))]
  const middle = (x: Iterable<number>, share = 0.5) => { const sorted = Float64Array.from(x).sort(); return sorted[Math.floor((sorted.length - 1) * share)] }
  /** A hat over five values spreads over twice the distance at each level. What it takes away is the detail. */
  const split = (from: Float64Array) => {
    const details: Float64Array[] = []
    let rest = from
    for (let gap = 1; details.length < LEFT.length; gap *= 2) {
      const wider = rest.map((v, i) => (6 * v + 4 * (at(rest, i - gap) + at(rest, i + gap)) + at(rest, i - 2 * gap) + at(rest, i + 2 * gap)) / 16)
      details.push(rest.map((v, i) => v - wider[i]))
      rest = wider
    }
    return { details, rest }
  }
  // Clumps change the density, so they show neither in a gap nor where hardly any light gets through.
  const clumped = values.map((_, i) => { const passes = middle([-2, -1, 0, 1, 2].map((k) => at(values, i + k))); return passes * Math.sqrt(-Math.log(Math.max(1e-4, passes))) })
  const [first] = split(values).details
  const parts = Array.from({ length: Math.ceil(values.length / AROUND) }, (_, k) => {
    const of = (x: Float64Array) => x.subarray(k * AROUND, (k + 1) * AROUND)
    const shown = middle(of(clumped).map((x) => x * x))
    const spread = middle(of(first).map(Math.abs)) / 0.6745 / LEFT[0]
    return shown < 1e-4 ? null : Math.max(0, spread * spread - middle(of(photons).map((x) => x * x))) / shown
  })
  // The waves that moons make in the rings are details, too. So how much the clumps do comes from the calm places around.
  const clumps = parts.map((_, k) => { const near = parts.slice(Math.max(0, k - 8), k + 9).filter((x) => x !== null); return near.length ? middle(near, 0.25) : 0 })
  const spread = photons.map((x, i) => Math.sqrt(x * x + clumps[Math.floor(i / AROUND)] * clumped[i] ** 2))
  const out = new Float64Array(values.length)
  // A sharp edge is spread over all levels, and some of it would be lost. So what is left is looked through again.
  for (let round = 0; round < 8; round++) {
    const { details, rest } = split(values.map((v, i) => v - out[i]))
    for (let i = 0; i < out.length; i++) {
      out[i] += rest[i]
      details.forEach((detail, level) => { if (Math.abs(detail[i]) > CLEAR * LEFT[level] * spread[i]) out[i] += detail[i] })
    }
  }
  return out.map((v) => Math.min(1, Math.max(0, v)))
}

// Check: the finished rings, seen as Hubble saw them in green light, against its picture at every step.
const drawn = smooth(ideal, BLUR)
for (const [name, from, to] of [['C ring', 74_600, 91_900], ['B ring', 92_100, 117_400], ['Cassini Division', 117_600, 122_000], ['A ring', 122_200, 136_600]] as const) {
  const off: number[] = []
  let [seen, shown] = [0, 0]
  for (let r = from; r <= to; r += STEP) {
    const i = Math.round((r - FROM) / STEP)
    const [a, b] = [frames[2].clean[i], drawn[i] * spectra[2].a[i]]
    off.push(Math.abs(b / a - 1))
    seen += a
    shown += b
  }
  off.sort((a, b) => a - b)
  const percent = (x: number) => `${(x * 100).toFixed(1)}%`
  console.log(name.padEnd(17), 'light drawn', percent(shown / seen), '| off by', percent(off[off.length >> 1]), 'in the middle,', percent(off[Math.floor(off.length * 0.95)]), 'for 95%,', percent(off.at(-1)!), 'at most')
}
