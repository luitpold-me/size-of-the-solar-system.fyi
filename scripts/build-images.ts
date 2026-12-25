/**
 * Turns maps of planets and moons into web pictures. The maps say how light and dark places compare; how bright the
 * whole body is comes from its measured albedo and color. Places no camera has seen get the plain average.
 * `node scripts/build-images.ts mars io` builds only these.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import constants from '../src/data/constants.json' with { type: 'json' }
import type { MapInfo } from '../src/maps.ts'
import type { Physical } from '../src/system.ts'
import { BODIES, type BodyId } from '../src/bodies.ts'
import { PICTURES, type Picture } from './pictures.ts'

const encode = (v: number) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055))

/** For each step of the result: which steps of the source it covers, and how much of each. Longitudes wrap around. */
function shares(from: number, to: number, shift: number) {
  const ratio = from / to
  return Array.from({ length: to }, (_, i) => {
    const [a, b] = [i * ratio + shift, (i + 1) * ratio + shift]
    const parts: [number, number][] = []
    for (let k = Math.floor(a); k < b; k++) parts.push([((k % from) + from) % from, Math.min(b, k + 1) - Math.max(a, k)])
    return parts
  })
}

/** Averages the light, not the encoded values, and leaves out what is empty. Longitude 0 ends up in the middle. */
function shrink(source: Picture, width: number) {
  const { channels, values } = source
  const height = width / 2
  const light = new Float32Array(width * height * 3)
  const seen = new Uint8Array(width * height)
  const columns = shares(source.width, width, ((-180 - source.west) / 360) * source.width)
  const rows = shares(source.height, height, 0)
  const sum = new Float32Array(width * 4)
  for (let y = 0; y < height; y++) {
    sum.fill(0)
    for (const [sy, high] of rows[y]) {
      for (let x = 0; x < width; x++) {
        for (const [sx, wide] of columns[x]) {
          const at = (sy * source.width + sx) * channels
          if (source.empty(at)) continue
          const share = high * wide
          for (let c = 0; c < 3; c++) sum[x * 4 + c] += share * values(at + (channels < 3 ? 0 : c))
          sum[x * 4 + 3] += share
        }
      }
    }
    const whole = (source.width / width) * (source.height / height)
    for (let x = 0; x < width; x++) {
      const share = sum[x * 4 + 3]
      if (share < whole / 2) continue
      seen[y * width + x] = 1
      for (let c = 0; c < 3; c++) light[(y * width + x) * 3 + c] = sum[x * 4 + c] / share
    }
  }
  return { light, seen, width, height }
}

/** A few black pixels are shadows. Only larger areas were not seen; their blurred, dark rim goes, too. */
function tidy(seen: Uint8Array, width: number, height: number) {
  const SHADOW = seen.length / 10_000
  const RIM = 2
  const done = Uint8Array.from(seen)
  const large: number[] = []
  for (let start = 0; start < seen.length; start++) {
    if (done[start]) continue
    const area = [start]
    done[start] = 1
    for (const i of area) {
      const x = i % width
      for (const n of [x ? i - 1 : i + width - 1, x < width - 1 ? i + 1 : i - x, i - width, i + width]) {
        if (n < 0 || n >= seen.length || done[n]) continue
        done[n] = 1
        area.push(n)
      }
    }
    if (area.length > SHADOW) for (const i of area) large.push(i)
    else for (const i of area) seen[i] = 1
  }
  for (const i of large) {
    const [x, y] = [i % width, Math.floor(i / width)]
    for (let dy = -RIM; dy <= RIM; dy++) for (let dx = -RIM; dx <= RIM; dx++) {
      if (y + dy >= 0 && y + dy < height) seen[(y + dy) * width + ((x + dx + width) % width)] = 0
    }
  }
}

const bodies = constants.bodies as unknown as Partial<Record<BodyId, Physical>>
const only = process.argv.slice(2)
const file = 'src/data/maps.json'
const made: Partial<Record<BodyId, MapInfo>> = {}
await mkdir('src/textures', { recursive: true })

for (const [name, { load, geodetic = false, keepLight = false, white = 1, lights }] of Object.entries(PICTURES)) {
  const id = name as BodyId
  if (only.length && !only.includes(id)) continue
  const source = await load()
  const widths = [1024, 2048, 4096].filter((w) => w <= source.width * 1.15)
  // Small sources keep every pixel they have.
  if (source.width < 4096 && source.width > widths.at(-1)! * 1.25) widths.push(source.width)
  const { light, seen, width, height } = shrink(source, widths.at(-1)!)
  if (!source.marked) tidy(seen, width, height)

  // Averages over the globe, where rows near the poles count less.
  const mean = [0, 0, 0]
  let [area, all] = [0, 0]
  for (let y = 0; y < height; y++) {
    const weight = Math.cos(((y + 0.5) / height - 0.5) * Math.PI)
    all += weight * width
    for (let i = y * width; i < (y + 1) * width; i++) {
      if (!seen[i]) continue
      area += weight
      for (let c = 0; c < 3; c++) mean[c] += weight * light[i * 3 + c]
    }
  }
  mean.forEach((m, c) => (mean[c] = m / area))

  // A matte ball looks 2/3 as bright as its surface when fully lit, hence 3/2.
  const { albedo, color = [albedo!, albedo!, albedo!] } = bodies[id]!
  const real = keepLight ? [1, 1, 1] : color.map((c, i) => (1.5 * c) / mean[i])
  // The brightest places, except for a few specks, must stay below white or they lose their detail.
  const sample: number[] = []
  for (let i = 0; i < seen.length; i += 5) if (seen[i]) sample.push(Math.max(...real.map((r, c) => r * light[i * 3 + c])))
  const top = sample.sort((a, b) => a - b)[Math.floor(sample.length * 0.995)]
  const dimmed = keepLight ? 1 : Math.min(1, 1 / top)

  // Each picture uses the full range of 8 bits. `full` is the light that its brightest value stands for.
  const peak = [0, 1, 2].map((c) => {
    const s: number[] = []
    for (let i = 0; i < seen.length; i += 5) if (seen[i]) s.push(light[i * 3 + c])
    return keepLight ? 1 : s.sort((a, b) => a - b)[Math.floor(s.length * 0.9995)]
  })
  const pixels = Buffer.alloc(width * height * 3)
  for (let i = 0; i < seen.length; i++) for (let c = 0; c < 3; c++) pixels[i * 3 + c] = encode((seen[i] ? light[i * 3 + c] : mean[c]) / peak[c])
  const write = (called: string, pixels: Buffer) => Promise.all(widths.map(async (w) => {
    const { size } = await sharp(pixels, { raw: { width, height, channels: 3 } }).resize(w, w / 2).webp({ quality: 88 }).toFile(`src/textures/${called}-${w}.webp`)
    return `${w}: ${(size / 1024).toFixed(0)} KB`
  }))
  const sizes = await write(id, pixels)
  if (lights) sizes.push('lights', ...await write(`${id}lights`, Buffer.from(shrink(await lights(), width).light.map(encode))))
  const round = (x: number) => Number(x.toPrecision(4))
  made[id] = { widths, light: real.map((r, c) => round(r * peak[c] * dimmed * white)), geodetic, ...(lights && { lights: true }), unseen: Number((1 - area / all).toFixed(4)), dimmed: round(dimmed) }
  console.log(id.padEnd(10), `${source.width} × ${source.height}`.padEnd(15), JSON.stringify(made[id]), sizes.join(', '))
}
// Read only now: several of these may run side by side, each for other bodies.
const maps = { ...JSON.parse(await readFile(file, 'utf8')), ...made }
await writeFile(file, `{\n${BODIES.filter(({ id }) => id in maps).map(({ id }) => ` "${id}": ${JSON.stringify(maps[id])}`).join(',\n')}\n}\n`)
