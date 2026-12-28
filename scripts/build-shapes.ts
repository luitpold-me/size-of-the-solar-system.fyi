/**
 * Turns measured surfaces into heights on an even net of longitudes and latitudes. The files hold up to three million
 * triangles, and their makers ask to be named as such only for what they made themselves, so nothing is passed on as it is.
 * `node scripts/build-shapes.ts phobos eros` builds only these.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import sharp from 'sharp'
import { BODIES, type BodyId, type NamedId } from '../src/bodies.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import type { ShapeInfo } from '../src/surface.ts'
import { download } from './download.ts'
import { meshOf, piecesOf, readShape, readTable, type Mesh } from './dsk.ts'

const NAIF = 'https://naif.jpl.nasa.gov/pub/naif'
interface Source {
  /** Below NAIF's folder, a complete address, or a file in `shape-src/` that has to be downloaded by hand, see docs/data.md. */
  file: string
  /** Steps around the globe. More would only repeat what the file does not know. */
  columns: number
  /** Where the heights are measured from, if the center does not see all of the surface. */
  middle?: Vec3
  /**
   * It counts from the other end of the axis. In old files, north is the pole on the north side of the solar system, even
   * on bodies that turn the other way. Longitude 0 stayed where it was, so half a turn around it leads to today's north.
   */
  over?: true
  /**
   * Its zero point means nothing. Pictures and changes of brightness do not say where the middle is, so a shape made from
   * them can stand far beside it, and would swing around while it turns. Its center of volume is moved there.
   */
  adrift?: true
  /** Two bodies that touch. Each gets a net of its own, around its center of volume. */
  two?: true
  /** How many km one unit of the file is, if not one. */
  unit?: number
  /** The smallest hollows that its makers could find, in km, if the triangles do not tell. */
  detail?: number
  /** How many digits of its lengths mean something, if fewer than four. */
  digits?: number
}
const DAMIT = 'https://damit.cuni.cz/projects/damit/stored_files/open'
const MOONS = 'shape-src/saturn_satellite_shape_models/data'
const SOURCES: Partial<Record<NamedId, Source>> = {
  phobos: { file: 'generic_kernels/dsk/satellites/phobos_2014_09_22.bds', columns: 512 },
  deimos: { file: 'MEX/kernels/dsk/DEIMOS_K005_THO_V02.BDS', columns: 144 },
  eros: { file: 'generic_kernels/dsk/asteroids/eros/near-a-msi-5-erosshape-v1_0_512q.bds', columns: 512 },
  itokawa: { file: 'generic_kernels/dsk/asteroids/itokawa/hay_a_amica_5_itokawashape_v1_0_512q.bds', columns: 512, middle: [0.119, 0.001, 0.028] },
  ryugu: { file: 'pds/pds4/hyb2/hyb2_spice/spice_kernels/dsk/ryugu_shape_spc_800k_v20200323.bds', columns: 512 },
  vesta: { file: 'DAWN/kernels/dsk/dawn_vesta_grv_icq0128_v1.bds', columns: 512 },
  lutetia: { file: 'https://spiftp.esac.esa.int/data/SPICE/ROSETTA/kernels/dsk/ROS_LU_K098_OSPCLAM_N_V1.BDS', columns: 512, digits: 3 },
  pallas: { file: `${DAMIT}/51211/shape.txt`, columns: 96, digits: 3 },
  juno: { file: `${DAMIT}/25/shape.txt`, columns: 96, adrift: true, digits: 3 },
  hygiea: { file: `${DAMIT}/50790/shape.txt`, columns: 96, digits: 3 },
  kleopatra: { file: `${DAMIT}/6120/shape.txt`, columns: 192, digits: 3 },
  psyche: { file: 'PSYCHE/kernels/dsk/psyche_shepard2021_k003_v1.bds', columns: 96, digits: 3 },
  ida: { file: 'shape-src/ast-sat.thomas.shape-models_V1_0/data/243ida.tab', columns: 192, over: true, digits: 3 },
  // Its ground is made of waves. The shortest are a ninth of the way around, 6.8 km on the larger piece.
  arrokoth: { file: 'pds/data/nh-j_p_ss-spice-6-v1.0/nhsp_1000/data/dsk/mu69_porter_2024_v01.bds', columns: 96, two: true, detail: 6.8, digits: 3 },
  mimas: { file: 'shape-src/mimas_radius_g.tif', columns: 512 },
  phoebe: { file: 'shape-src/phoebe_radius_g.tif', columns: 512 },
  ...Object.fromEntries(['janus', 'epimetheus', 'prometheus', 'pandora', 'atlas', 'pan', 'telesto', 'calypso', 'helene', 'hyperion'].map((id) => [id, { file: `${MOONS}/${id}_30k_plt.tab`, columns: 192, digits: 3 }])),
  daphnis: { file: `${MOONS}/daphnis_30k_plt.tab`, columns: 192, digits: 2 },
  // The file makes it exactly twice as long as its own description does, and twice as wide as its published volume. Its waves are like those of
  // Arrokoth: a ninth of the way around is 14 km.
  nix: { file: 'https://ndownloader.figshare.com/files/24176543', columns: 96, unit: 0.5, adrift: true, detail: 14, digits: 3 },
  bennu: { file: 'ORX/kernels/dsk/bennu_g_03250mm_alt_obj_0000n00000_v021.bds', columns: 512 },
}
/** Each height is the average of so many by so many rays. */
const RAYS = 4

async function load(path: string): Promise<Mesh> {
  if (!path.startsWith('shape-src/')) return readShape(await download(path.startsWith('https:') ? path : `${NAIF}/${path}`))
  const file = await readFile(path)
  if (path.endsWith('.tif')) {
    // Meters from the center, a pixel for each cell, eastward from longitude 0.
    const { data, info } = await sharp(file).toColourspace('b-w').raw({ depth: 'float' }).toBuffer({ resolveWithObject: true })
    const meters = new Float32Array(data.buffer, data.byteOffset, info.width * info.height)
    return meshOf(Float64Array.from(meters, (m) => m / 1000), info.width, 180 / info.width, false)
  }
  return path.includes('_plt') ? readShape(file) : readTable(file)
}

/**
 * How far out the surface lies along each direction of a net, in km. `columns` go around eastward from 180 degrees west,
 * `rows` from the north to the south, and both stand for the middle of a cell. Of several layers the outermost counts.
 */
function outside({ corners, triangles }: Mesh, middle: Vec3, columns: number, rows: number) {
  const far = new Float64Array(columns * rows)
  const layers = new Uint8Array(columns * rows)
  const ways = Array.from({ length: columns }, (_, c) => ((c + 0.5) / columns - 0.5) * 2 * Math.PI).map((lon) => [Math.cos(lon), Math.sin(lon)])
  const corner = [0, 0, 0].map(() => [0, 0, 0])
  for (let t = 0; t < triangles.length; t += 3) {
    let [north, south] = [-Math.PI / 2, Math.PI / 2]
    const lons = [0, 0, 0]
    for (let k = 0; k < 3; k++) {
      const p = corner[k]
      for (let j = 0; j < 3; j++) p[j] = corners[triangles[t + k] * 3 + j] - middle[j]
      const lat = Math.atan2(p[2], Math.hypot(p[0], p[1]))
      lons[k] = Math.atan2(p[1], p[0])
      north = Math.max(north, lat)
      south = Math.min(south, lat)
    }
    const [a, b, c] = corner
    const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
    const sides = [cross(a, b), cross(b, c), cross(c, a)]
    const volume = a[0] * sides[1][0] + a[1] * sides[1][1] + a[2] * sides[1][2]
    const normal = [0, 1, 2].map((j) => sides[0][j] + sides[1][j] + sides[2][j])
    // Longitudes of one triangle lie close together, unless it touches a pole or the seam.
    let [west, east] = [Math.min(...lons), Math.max(...lons)]
    const polar = [1, -1].find((z) => sides.every((s) => s[2] * z * Math.sign(volume) >= 0))
    if (polar) [north, south] = polar > 0 ? [Math.PI / 2, south] : [north, -Math.PI / 2]
    if (polar) [west, east] = [-Math.PI, Math.PI]
    else if (east - west > Math.PI) {
      const turned = lons.map((l) => (l < 0 ? l + 2 * Math.PI : l))
      ;[west, east] = [Math.min(...turned), Math.max(...turned)]
    }
    // Between two corners, the shortest way runs a little closer to the pole.
    const room = polar ? 0 : (east - west) ** 2 / 8 + 1e-9
    const [top, bottom] = [Math.max(0, Math.ceil(((0.5 - (north + room) / Math.PI) * rows) - 0.5)), Math.min(rows - 1, Math.floor((0.5 - (south - room) / Math.PI) * rows - 0.5))]
    const [left, right] = [Math.ceil((west / (2 * Math.PI) + 0.5) * columns - 0.5), Math.min(Math.floor((east / (2 * Math.PI) + 0.5) * columns - 0.5), Math.ceil((west / (2 * Math.PI) + 0.5) * columns - 0.5) + columns - 1)]
    for (let r = top; r <= bottom; r++) {
      const lat = (0.5 - (r + 0.5) / rows) * Math.PI
      const [flat, z] = [Math.cos(lat), Math.sin(lat)]
      for (let c = left; c <= right; c++) {
        const way = ways[((c % columns) + columns) % columns]
        const [x, y] = [flat * way[0], flat * way[1]]
        if (!sides.every((s) => (s[0] * x + s[1] * y + s[2] * z) * volume >= 0)) continue
        const at = r * columns + (((c % columns) + columns) % columns)
        const km = volume / (normal[0] * x + normal[1] * y + normal[2] * z)
        if (km > 0) {
          far[at] = Math.max(far[at], km)
          layers[at]++
        }
      }
    }
  }
  const missed = far.reduce((n, km) => n + (km ? 0 : 1), 0)
  if (missed) throw new Error(`${missed} directions meet no ground`)
  // On an edge, a direction meets two triangles in one place. Where the surface folds over itself, it meets three.
  return { far, folded: layers }
}

/** Averages the rays around each point of the net, whose first and last row are the poles. */
function average(far: Float64Array, columns: number) {
  const rows = columns / 2
  const [wide, high] = [columns * RAYS, rows * RAYS]
  const heights = new Float64Array(columns * (rows + 1))
  for (let r = 0; r <= rows; r++) {
    const lines = Array.from({ length: RAYS }, (_, k) => r * RAYS + k - RAYS / 2).filter((y) => y >= 0 && y < high)
    for (let c = 0; c < columns; c++) {
      let sum = 0
      for (const y of lines) for (let k = 0; k < RAYS; k++) sum += far[y * wide + ((c * RAYS + k - RAYS / 2 + wide) % wide)]
      heights[r * columns + c] = sum / lines.length / RAYS
    }
    if (r % rows) continue
    const mean = heights.subarray(r * columns, (r + 1) * columns).reduce((a, b) => a + b) / columns
    heights.fill(mean, r * columns, (r + 1) * columns)
  }
  return heights
}

/**
 * What is left of a height once the ones to the west, to the north, and between them have been seen. Small numbers pack
 * well, and better with all low bytes before all high ones.
 */
function pack(heights: Float64Array, columns: number, least: number, step: number) {
  const steps = Int32Array.from(heights, (km) => Math.round((km - least) / step))
  const at = (r: number, c: number) => (r < 0 || c < 0 ? 0 : steps[r * columns + c])
  const bytes = Buffer.alloc(steps.length * 2)
  for (let i = 0; i < steps.length; i++) {
    const [r, c] = [Math.floor(i / columns), i % columns]
    const left = at(r, c) - at(r, c - 1) - at(r - 1, c) + at(r - 1, c - 1)
    // Signs go last, so that small numbers of both kinds look alike.
    const folded = left < 0 ? -2 * left - 1 : 2 * left
    if (folded > 0xffff) throw new Error('A cliff too high for 16 bits')
    bytes[i] = folded & 0xff
    bytes[steps.length + i] = folded >> 8
  }
  return bytes
}

/** The center of the volume, and the angle around the axis at which the body is longest, both as if it were equally dense everywhere. */
function middleOf({ corners, triangles }: Mesh) {
  const sum = [0, 0, 0]
  const spread = [0, 0, 0]
  let volume = 0
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => corners.subarray(triangles[t + k] * 3, triangles[t + k] * 3 + 3))
    const v = a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])
    volume += v
    const all = [0, 1, 2].map((j) => a[j] + b[j] + c[j])
    all.forEach((s, j) => (sum[j] += (v * s) / 4))
    ;[[0, 0], [1, 1], [0, 1]].forEach(([i, j], k) => (spread[k] += (v * (all[i] * all[j] + a[i] * a[j] + b[i] * b[j] + c[i] * c[j])) / 20))
  }
  const center = sum.map((s) => s / volume)
  const [xx, yy, xy] = [spread[0] / volume - center[0] ** 2, spread[1] / volume - center[1] ** 2, spread[2] / volume - center[0] * center[1]]
  return { center, longest: Math.atan2(2 * xy, xx - yy) / 2 }
}

const only = process.argv.slice(2)
for (const id of only) if (!(id in SOURCES)) throw new Error(`No shape of ${id}`)
const file = 'src/data/shapes.json'
const made: Partial<Record<BodyId, ShapeInfo>> = {}
for (const [name, { file: path, columns, middle = [0, 0, 0] as Vec3, over, adrift, two, unit = 1, detail, digits = 4 }] of Object.entries(SOURCES)) {
  if (only.length && !only.includes(name)) continue
  const mesh = await load(path)
  if (unit !== 1) mesh.corners.forEach((x, i) => (mesh.corners[i] = x * unit))
  if (over) for (let i = 0; i < mesh.corners.length; i++) if (i % 3) mesh.corners[i] *= -1
  const { center, longest } = middleOf(mesh)
  if (adrift) for (let i = 0; i < mesh.corners.length; i++) mesh.corners[i] -= center[i % 3]
  const round = (km: number, digits = 4) => Number(km.toPrecision(digits))
  const lengths = [[Math.cos(longest), Math.sin(longest), 0], [-Math.sin(longest), Math.cos(longest), 0], [0, 0, 1]].map(([x, y, z]) => {
    let [low, high] = [Infinity, -Infinity]
    for (let i = 0; i < mesh.corners.length; i += 3) {
      const along = mesh.corners[i] * x + mesh.corners[i + 1] * y + mesh.corners[i + 2] * z
      ;[low, high] = [Math.min(low, along), Math.max(high, along)]
    }
    return round(high - low, digits)
  })
  let reach = 0
  for (let i = 0; i < mesh.corners.length; i += 3) reach = Math.max(reach, Math.hypot(mesh.corners[i], mesh.corners[i + 1], mesh.corners[i + 2]))
  // The source has two triangles for each corner.
  const ground = mesh.triangles.length / 3
  let area = 0
  for (let t = 0; t < ground; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((j) => mesh.corners[mesh.triangles[t * 3 + k] * 3 + j]))
    const [u, v] = [b, c].map((p) => p.map((x, j) => x - a[j]))
    area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
  }

  const parts = two ? piecesOf(mesh).map((part) => ({ part, middle: middleOf(part).center.map((x) => round(x)) as Vec3 })) : [{ part: mesh, middle }]
  if (two && parts.length !== 2) throw new Error(`${name} has ${parts.length} pieces`)
  const pieces: ShapeInfo['pieces'] = []
  const files: Buffer[] = []
  const [off, rows] = [[] as number[], columns / 2]
  let [layered, rays, farthest] = [0, 0, 0]
  for (const { part, middle } of parts) {
    const { far, folded } = outside(part, middle, columns * RAYS, rows * RAYS)
    const heights = average(far, columns)
    const [least, most, all] = heights.reduce(([low, high, sum], km) => [Math.min(low, km), Math.max(high, km), sum + km], [Infinity, 0, 0])
    // Fine enough that rounding tilts the ground between two points by a third of a degree at most.
    const step = round((2 * Math.PI * all) / heights.length / columns / 100, 3)
    pieces.push({ middle, least: round(least, 7), step })
    files.push(pack(heights, columns, least, step))
    farthest = Math.max(farthest, most)
    layered += folded.reduce((n, l) => n + (l > 2 ? 1 : 0), 0)
    rays += folded.length
    // How far the net runs beside the real corners, along the line to the middle.
    for (let i = 0; i < part.corners.length; i += 3) {
      const [x, y, z] = middle.map((m, j) => part.corners[i + j] - m)
      const u = (Math.atan2(y, x) / (2 * Math.PI) + 0.5) * columns
      const v = (0.5 - Math.atan2(z, Math.hypot(x, y)) / Math.PI) * rows
      const [c, r] = [Math.floor(u), Math.min(rows - 1, Math.floor(v))]
      const h = (row: number, column: number) => heights[row * columns + (column % columns)]
      const net = (h(r, c) * (1 - u + c) + h(r, c + 1) * (u - c)) * (1 - v + r) + (h(r + 1, c) * (1 - u + c) + h(r + 1, c + 1) * (u - c)) * (v - r)
      off.push(Math.abs(net - Math.hypot(x, y, z)))
    }
  }
  const packed = gzipSync(Buffer.concat(files), { level: 9 })
  await writeFile(`src/data/shape-${name}.bin`, packed)
  // The net is widest where it is farthest out.
  const hollow = Math.max(detail ?? 0, 2 * Math.max((2 * Math.PI * farthest) / columns, Math.sqrt((2 * area) / ground)))
  made[name as BodyId] = { columns, pieces, lengths, longest: Math.round((longest * 180) / Math.PI), reach: round(reach), detail: round(hollow, 2) }

  off.sort((a, b) => a - b)
  const m = (km: number) => `${(km * 1000).toPrecision(3)} m`
  console.log(name.padEnd(8), `${mesh.triangles.length / 3} triangles, ${columns} × ${rows}: ${(packed.length / 1024).toFixed(1)} KB`, lengths.join(' × '), 'km, reach', reach.toFixed(4),
    `folded ${((100 * layered) / rays).toFixed(3)}%`, `off by ${m(off[off.length >> 1])}, 95% ${m(off[Math.floor(off.length * 0.95)])}, most ${m(off.at(-1)!)}`)
}
const shapes = { ...JSON.parse(await readFile(file, 'utf8').catch(() => '{}')), ...made }
await writeFile(file, `{\n${BODIES.filter(({ id }) => id in shapes).map(({ id }) => ` "${id}": ${JSON.stringify(shapes[id])}`).join(',\n')}\n}\n`)
