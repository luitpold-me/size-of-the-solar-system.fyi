/**
 * The shape of the heliosphere, as the IBEX satellite sounded it from 2009 to 2019 in 56 directions: Reisenfeld et al.
 * 2021, https://doi.org/10.3847/1538-4365/abf658, supplemental table. Writes src/data/borders.json.
 */
import { gunzipSync, inflateRawSync } from 'node:zlib'
import { writeFile } from 'node:fs/promises'
import { bond, toward } from '../src/sphere.ts'
import { download } from './download.ts'
import { solve } from './solve.ts'

const TABLE = 'https://content.cld.iop.org/journals/0067-0049/254/2/40/1/apjsabf658.tar.gz'
/**
 * The paper gives the distances for three shapes of the inner border, which IBEX could not measure. This one comes from
 * a simulation by Zirnstein and Heerikhuisen. The authors prefer it, and it comes closest to what the Voyagers met.
 */
const COLUMNS = { J3: 'Zirnstein - Heerikhuisen TS', J4: 'dts', L4: 'dhp', N3: 'Category', B4: 'Longitude', C4: 'Latitude' }
/** How much of the outer border to show for each category of the paper: well measured twice, only a least distance, and set by hand. */
const SURE = [1, 1, 0, 0.35]

/** A file out of a tar archive. */
function fromTar(tar: Buffer, end: string) {
  for (let at = 0; at < tar.length;) {
    const name = tar.toString('utf8', at, at + 100).replace(/\0.*$/s, '')
    const size = parseInt(tar.toString('latin1', at + 124, at + 136), 8) || 0
    if (name.endsWith(end) && !name.split('/').at(-1)!.startsWith('._')) return tar.subarray(at + 512, at + 512 + size)
    at += 512 + Math.ceil(size / 512) * 512
  }
  throw new Error(`No ${end} in the archive`)
}

/** A file out of a zip archive, found by the list at its end. */
function fromZip(zip: Buffer, name: string) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
  for (let i = 0, at = zip.readUInt32LE(end + 16); i < zip.readUInt16LE(end + 10); i++) {
    const [packed, long, extra, note, from] = [zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)]
    if (zip.toString('utf8', at + 46, at + 46 + long) === name) {
      const start = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28)
      const data = zip.subarray(start, start + packed)
      return (zip.readUInt16LE(at + 10) ? inflateRawSync(data) : data).toString()
    }
    at += 46 + long + extra + note
  }
  throw new Error(`No ${name} in the archive`)
}

const book = fromTar(gunzipSync(await download(TABLE)), '.xlsx')
const words = [...fromZip(book, 'xl/sharedStrings.xml').matchAll(/<si>(.*?)<\/si>/gs)].map(([, si]) => si.replace(/<[^>]+>/g, ''))
const cells = new Map([...fromZip(book, 'xl/worksheets/sheet1.xml').matchAll(/<c r="([A-Z]+\d+)"([^>]*)><v>(.*?)<\/v>|<c r="([A-Z]+\d+)"([^>]*)><f>.*?<\/f><v>(.*?)<\/v>/gs)]
  .map((m) => { const [at, how, value] = m[1] ? m.slice(1, 4) : m.slice(4, 7); return [at, how.includes('t="s"') ? words[Number(value)] : value] }))
for (const [at, name] of Object.entries(COLUMNS)) if (cells.get(at) !== name) throw new Error(`The table has changed: ${at} is ${cells.get(at)}, not ${name}`)

/** Longitude and latitude in degrees, distance of the inner and outer border in au, category. */
const points = Array.from({ length: 56 }, (_, i) => ['B', 'C', 'J', 'L', 'N'].map((column) => Number(cells.get(`${column}${i + 5}`))))
if (cells.get('O5') !== 'South Pole' || cells.get('O60') !== 'North Pole' || points.flat().some(Number.isNaN)) throw new Error('The table has changed')

/** Weights of a smooth surface that runs through every point. */
const places = points.map(([lon, lat]) => toward(lon, lat))
const fit = (values: number[]) => {
  const rows = places.map((p, i) => [...places.map((q) => bond(p, q)), 1, ...p, values[i]])
  const rest = [0, 1, 2, 3].map((c) => [...places.map((q) => [1, ...q][c]), 0, 0, 0, 0, 0])
  return solve([...rows, ...rest]).map((w) => Number(w.toPrecision(9)))
}
const heliosphere = { points, shock: fit(points.map((p) => p[2])), edge: fit(points.map((p) => p[3])), sure: fit(points.map((p) => SURE[p[4] - 1])) }
await writeFile(new URL('../src/data/borders.json', import.meta.url), `${JSON.stringify({ heliosphere })}\n`)
console.log(`${points.length} directions, outer border from ${Math.min(...points.map((p) => p[3]))} to ${Math.max(...points.map((p) => p[3]))} au`)
