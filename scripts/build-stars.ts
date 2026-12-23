/** Naked-eye stars (magnitude 6.5 and brighter) from the HYG catalog, as directions on ecliptic J2000 axes. */
import { writeFile } from 'node:fs/promises'

const URL_HYG = 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv'
const OBLIQUITY = (84381.448 / 3600) * (Math.PI / 180)
const [head, ...rows] = (await (await fetch(URL_HYG)).text()).trim().split('\n')
const cols = head.split(',').map((c) => c.replaceAll('"', ''))
const at = (name: string) => cols.indexOf(name)
const [RA, DEC, MAG, CI, PROPER] = ['rarad', 'decrad', 'mag', 'ci', 'proper'].map(at)
const out: number[] = []
for (const row of rows) {
  const c = row.split(',').map((s) => s.replaceAll('"', '').trim())
  if (c.length !== cols.length) throw new Error(`Unexpected column count: ${row}`)
  const mag = Number(c[MAG])
  if (c[PROPER] === 'Sol' || !(mag <= 6.5)) continue
  const ra = Number(c[RA])
  const dec = Number(c[DEC])
  const [x, y, z] = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
  const [ce, se] = [Math.cos(OBLIQUITY), Math.sin(OBLIQUITY)]
  // 99 marks "color index not measured"; the shader draws those white.
  out.push(x, y * ce + z * se, -y * se + z * ce, mag, c[CI] === '' ? 99 : Number(c[CI]))
}
await writeFile('public/data/stars.bin', new Uint8Array(Float32Array.from(out).buffer))
console.log(out.length / 5, 'stars')
