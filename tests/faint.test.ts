import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Texture, type BufferAttribute, type BufferGeometry, type Points, type RawShaderMaterial } from 'three'
import { expect, test, vi } from 'vitest'
import { STARS, info, type BodyId, type Star } from '../src/bodies.ts'
import { borderOf } from '../src/borders.ts'
import { Camera } from '../src/camera.ts'
import { greet } from '../src/catalog.ts'
import { CLUSTERS } from '../src/clusters.ts'
import counts from '../src/data/faint-stars.json' with { type: 'json' }
import index from '../src/data/faint.json' with { type: 'json' }
import { OBLIQUITY, cross } from '../src/elements.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { SOURCES, noteOf } from '../src/facts.ts'
import { BLOCK, DETAILS, KINDS, NOBODY, SIGNS, TILE, distanceOf, radiusOf, readColumns, stepOfDistance, stepOfRadius, writeColumns, type Read } from '../src/faint-files.ts'
import { unpack, type Sky } from '../src/faint-worker.ts'
import { Faint, linkOf, linksIn } from '../src/faint.ts'
import { GALACTIC } from '../src/galactic.ts'
import { closestIn, gridOf } from '../src/grid.ts'
import type { Frame } from '../src/scene.ts'
import { Sky as Dots, faintest } from '../src/sky.ts'
import { SORTS, kindOf } from '../src/sorts.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { distances } from '../src/stars.ts'
import { Supply } from '../src/supply.ts'
import { LY_KM, dot, length, physical, scale, sub, unit } from '../src/system.ts'
import { stars, system } from './data.ts'

const read = (name: string) => new Uint8Array(gunzipSync(readFileSync(`src/data/faint/${name}.bin`))).buffer
const sky = unpack(read('dots'))
const count = sky.magnitude.length
const at = (place: ArrayLike<number>, i: number): Vec3 => [place[i * 3], place[i * 3 + 1], place[i * 3 + 2]]
const tiles = index.first.map((_, key) => readColumns(DETAILS, read(`tile-${key}`)))
const all = <T>(of: (tile: Read<typeof DETAILS>, i: number, at: number) => T) => tiles.flatMap((tile, key) => Array.from(tile.hip, (_, i) => of(tile, i, key * TILE + i)))
const SUN_KM = 695700

test('numbers come out of a file as they went in', () => {
  const form = { far: { bytes: 4, steps: true }, near: { bytes: 2 }, up: { bytes: 3, steps: true } } as const
  const values = { far: [4e9, 1, 4294967295, 0], near: [65535, 0, 256, 1], up: [16777215, 0, 70000, 69999] }
  const back = readColumns(form, writeColumns(form, 4, values).buffer)
  for (const name of ['far', 'near', 'up'] as const) expect([...back[name]]).toEqual(values[name])
  for (const near of [-1, 65536, 0.5, NaN]) expect(() => writeColumns({ near: { bytes: 2 } }, 1, { near: [near] })).toThrow(RangeError)
  expect(() => readColumns(form, new ArrayBuffer(10))).toThrow()
  for (const ly of [3.1, 100, 40000]) expect(distanceOf(stepOfDistance(ly)) / ly).toBeCloseTo(1, 3)
  for (const km of [1e5, SUN_KM, 1e9]) expect(radiusOf(stepOfRadius(km)) / km).toBeCloseTo(1, 3)
})

test('all files belong together', () => {
  expect(count).toBe(index.count)
  expect(count).toBe(counts.count)
  expect(tiles.reduce((sum, tile) => sum + tile.hip.length, 0)).toBe(count)
  tiles.forEach((tile, key) => {
    expect((BigInt(tile.high[0]) << 32n) | BigInt(tile.low[0])).toBe(BigInt(index.first[key]))
    expect(tile.hip.length).toBe(key < tiles.length - 1 ? TILE : count - key * TILE)
  })
  // Gaia's numbers grow from star to star, or none could be found.
  const numbers = all((tile, i) => (BigInt(tile.high[i]) << 32n) | BigInt(tile.low[i]))
  expect(numbers.every((x, i) => !i || x > numbers[i - 1])).toBe(true)
  // Whatever a star names is there.
  expect(all((tile, i) => tile.type[i] < index.types.length && tile.con[i] < index.cons.length && tile.look[i] < index.looks.length && tile.size[i] < index.sources.length && tile.heat[i] < index.sources.length && tile.kind[i] < KINDS.length).every((x) => x)).toBe(true)
  expect(index.sources.filter((x) => x && !(x in SOURCES))).toEqual([])
  for (const name of ['hip', 'hd'] as const) {
    const owners = all((tile, i, place) => [tile[name][i], place]).filter(([number]) => number)
    expect(new Set(owners.map(([number]) => number)).size).toBe(owners.length)
    const blocks = new Map<number, Uint32Array>()
    const block = (key: number) => blocks.get(key) ?? blocks.set(key, readColumns({ at: { bytes: 3 } }, read(`${name}-${key}`)).at).get(key)!
    expect(owners.every(([number, place]) => block(Math.floor(number / BLOCK))[number % BLOCK] === place)).toBe(true)
    expect([...blocks.values()].flatMap((x) => [...x]).filter((x) => x !== NOBODY)).toHaveLength(owners.length)
  }
})

test('the texts have the numbers of the data', () => {
  const [readme, docs, limits] = ['README.md', 'docs/how-it-works.md', 'docs/known-limits.md'].map((path) => readFileSync(path, 'utf8'))
  const { count: all, neighbors, visitors, pulled, unclear, rough, off } = counts
  for (const text of [readme, docs]) expect(text).toContain(`${all.toLocaleString('en')} more`)
  expect(docs).toContain(`${neighbors.toLocaleString('en')} fainter neighbors`)
  expect(docs).toContain(`${visitors.toLocaleString('en')} that come within five light-years`)
  expect(limits).toContain(`- ${pulled.toLocaleString('en')} of the stars for binoculars have a companion`)
  expect(limits).toContain(`${unclear.toLocaleString('en')} others do not move like single stars`)
  expect(limits).toContain(`- ${rough.toLocaleString('en')} of them stand close to brighter stars`)
  // Gaia's best parallaxes are good to about a hundredth of a thousandth of an arcsecond.
  expect(off).toBeGreaterThan(0.005)
  expect(off).toBeLessThan(0.03)
})

/** The place of the star with this number of Hipparcos. */
const placeOf = (hip: number) => readColumns({ at: { bytes: 3 } }, read(`hip-${Math.floor(hip / BLOCK)}`)).at[hip % BLOCK]

test('stars are as far, large, hot, and fast as others have found', () => {
  // Distances from Hipparcos in 2007, colors B-V from its first catalog. Sizes and temperatures from CHARA, Boyajian et al. 2015,
  // https://arxiv.org/abs/1411.5638. Motion east and north in thousandths of an arcsecond a year, and speed away in km/s, from SIMBAD.
  const known: [name: string, hip: number, ly: number, off: number, color: number, motion: [number, number, number], suns?: number, kelvin?: number][] = [
    ['HD 189733', 98505, 63.4, 0.03, 0.932, [-3.2, -250.3, -2.2], 0.805, 4875], ['HD 209458', 108859, 162, 0.06, 0.594, [29.8, -17.9, -14.8], 1.203, 6092],
    ['HD 80606', 45982, 190, 0.4, 0.765, [55.9, 10.3, 3.9]],
  ]
  for (const [name, hip, ly, off, color, [east, north, away], suns, kelvin] of known) {
    const place = placeOf(hip)
    expect(place, name).not.toBe(NOBODY)
    expect(Math.abs(length(at(sky.place, place)) / ly - 1), name).toBeLessThan(off)
    const [tile, i] = [tiles[Math.floor(place / TILE)], place % TILE]
    if (suns) expect(Math.abs(radiusOf(tile.radius[i]) / SUN_KM / suns - 1), name).toBeLessThan(0.1)
    if (kelvin) expect(Math.abs(tile.kelvin[i] / kelvin - 1), name).toBeLessThan(0.04)
    expect(tile.planets[i], name).toBe(1)
    expect(Math.abs(sky.look[place * 2 + 1] / 1000 - color), name).toBeLessThan(0.06)
    // Its speed on the axes of the sky there: one ends in the pole of the equator.
    const p = at(sky.place, place)
    const out = scale(p, 1 / length(p))
    const right = unit(cross([0, Math.sin(OBLIQUITY), Math.cos(OBLIQUITY)], out))
    const speed: Vec3 = [tile.x[i], tile.y[i], tile.z[i]].map((x) => (x - 32768) / 50) as Vec3
    const across = (4.74047 * length(p)) / PARSEC_LY / 1000
    for (const [way, kmS] of [[right, east * across], [cross(out, right), north * across], [out, away]] as const) expect(Math.abs(dot(speed, way) - kmS), name).toBeLessThan(0.8)
    expect(tile.error[i] / 1e4, name).toBeLessThan(0.002)
  }
})

test('no star has what belongs to its neighbor', () => {
  const numbers = new Map(all((tile, i, place) => [(BigInt(tile.high[i]) << 32n) | BigInt(tile.low[i]), place]))
  const of = (gaia: bigint) => { const place = numbers.get(gaia)!; const tile = tiles[Math.floor(place / TILE)]; return { hd: tile.hd[place % TILE], hip: tile.hip[place % TILE], planets: tile.planets[place % TILE] } }
  // The companions of Izar, Epsilon Reticuli, and LTT 1445 A: the numbers and the planets are those of the brighter stars.
  for (const gaia of [1279798789901591168n, 4678664766393827328n, 5153091836071381248n]) expect(of(gaia), `${gaia}`).toEqual({ hd: 0, hip: 0, planets: 0 })
  // The Henry Draper Catalogue as the archive has it swaps Eta Carinae with this one.
  expect(of(5350358683250920704n).hd).toBe(303308)
  // Gaia's distances of these are wrong. They look like close neighbors, but hardly move.
  for (const gaia of [5374950845654626944n, 6254675974556090112n, 6886630929834585472n, 5659521497349505664n]) expect(numbers.has(gaia), `${gaia}`).toBe(false)
  // Close pairs, whose brighter star only Hipparcos or its companion can confirm, and neighbors whose distance only the tables of the companions have.
  for (const hip of [96264, 57994, 95287, 113664, 35296, 16134, 101955, 1349, 79762, 71898, 22738]) expect(placeOf(hip), `HIP ${hip}`).not.toBe(NOBODY)
})

test('none of them is one of the stars that are there already', () => {
  let twice = 0
  for (let i = 0; i < stars.count; i++) {
    const p = at(stars.place, i)
    const ly = length(p)
    if (ly > 300) continue
    const next = closestIn(sky.grid, sky.place, p, Math.min(4, 0.01 * ly))
    // At the same distance to within 1%, and as bright: closer than doubles are that both catalogs have as two.
    if (next && Math.abs(sky.magnitude[next.at] - stars.magnitude[i]) < 100) twice++
  }
  expect(twice).toBeLessThan(5)
  // R Doradus and L2 Puppis change so much that they do not look like the same star in two catalogs.
  for (const [name, gaia] of [['R Doradus', 4677205714465503104n], ['L2 Puppis', 5559704601966334848n]] as const) expect(all((tile, i) => ((BigInt(tile.high[i]) << 32n) | BigInt(tile.low[i])) === gaia).some((x) => x), name).toBe(false)
  // Nothing is closer to the Sun than Proxima.
  expect(Math.min(...Array.from({ length: tiles.length }, (_, key) => Math.min(...Array.from(tiles[key].hip, (_, i) => length(at(sky.place, key * TILE + i))))))).toBeGreaterThan(distances(stars)[0])
})

test('the closest star to a place is found as if all had been looked at', () => {
  /** Without a pattern, but the same every time, from -8 to 8. */
  const chance = (i: number) => { const x = Math.sin(i * 12.9898) * 43758.5453; return 16 * (x - Math.floor(x)) - 8 }
  const some = new Float32Array(3000).map((_, i) => chance(i + 1))
  const grid = gridOf(some)
  let near = 0
  for (let k = 0; k < 400; k++) {
    const p = [5000, 6000, 7000].map((from) => chance(from + k)) as Vec3
    const away = Array.from({ length: 1000 }, (_, i) => length(sub(at(some, i), p)))
    const least = Math.min(...away)
    const found = closestIn(grid, some, p, 1)
    if (least >= 1) expect(found).toBeNull()
    else expect(found!.away).toBeCloseTo(least, 5)
    if (least < 1) near++
  }
  expect(near).toBeGreaterThan(200)
})

test('the clusters are where their stars crowd', () => {
  for (const { key, at: middle, ly, half } of CLUSTERS) {
    const within = (km: number) => { let n = 0; for (let i = 0; i < count; i++) if (length(sub(at(sky.place, i), middle)) < km) n++; return n }
    // Around the cluster there are far fewer for the same space.
    const [inside, around] = [within(half), within(6 * half) - within(3 * half)]
    // Whoever goes there sees some of them.
    expect(within(4 * half), key).toBeGreaterThan(9)
    expect(inside / half ** 3, key).toBeGreaterThan(4 * (around / ((6 ** 3 - 3 ** 3) * half ** 3)))
    expect(Math.abs(length(middle) / ly - 1), key).toBeLessThan(1e-3)
  }
})

test('nine in ten of the stars are inside the edge of the map, in every direction', () => {
  const { reach } = borderOf('dragons')!.walls[0]
  const isIn = (p: Vec3) => { const ly = length(p); return length(p) < reach(scale(p, 1 / ly)) }
  /** By galactic longitude and latitude, so that no part of the sky can make up for another one. */
  const parts = new Map<string, [inside: number, all: number]>()
  let inside = 0
  for (let i = 0; i < count; i++) {
    const p = at(sky.place, i)
    const [x, y, z] = GALACTIC.map((axis) => dot(p, axis))
    const [part, here] = [`${Math.floor(Math.atan2(y, x) / (Math.PI / 4))} ${Math.round((Math.asin(z / length(p)) / Math.PI) * 4)}`, isIn(p) ? 1 : 0]
    const [some, of] = parts.get(part) ?? [0, 0]
    parts.set(part, [some + here, of + 1])
    inside += here
  }
  expect(inside / count).toBeGreaterThan(0.89)
  expect(inside / count).toBeLessThan(0.92)
  for (const [part, [some, of]] of parts) expect(Math.abs(some / of - 0.9), part).toBeLessThan(0.05)
  // Also of those that are there without the others.
  const seen = Array.from({ length: stars.count }, (_, i) => at(stars.place, i)).filter((p) => length(p) < 5e5)
  expect(seen.filter(isIn).length / seen.length).toBeGreaterThan(0.9)
})

test('numbers in links and in the search are understood however they are written', () => {
  expect(linkOf('HD 189733')).toBe('hd-189733')
  expect(linkOf('hip098505')).toBe('hip-98505')
  for (const written of ['Gaia DR3 1827242816201846144', 'gaia edr3 1827242816201846144', 'Gaia 1827242816201846144']) expect(linkOf(written)).toBe('gaia-1827242816201846144')
  for (const query of ['hd', 'hd dr3 5', 'hr 5', 'hd 12a', 'voyager 1', '12345', '']) expect(linkOf(query), query).toBeUndefined()
  expect(linksIn('#at=gaia-1827242816201846144&km=5&card=HIP-98505')).toEqual(['gaia-1827242816201846144', 'hip-98505'])
  // However it is written, it is one star, and a link that names hundreds is damaged.
  expect(linksIn('#HIP-098505')).toEqual(['hip-98505'])
  expect(linksIn(`#at=${Array.from({ length: 300 }, (_, i) => `hd-${i}`).join('&at=')}`)).toHaveLength(2)
  for (const link of ['#ship-12', 'hip-', '#hd-12x', '#gaia-12345678901234567890', '#hip-12-3']) expect(linksIn(link), link).toEqual([])
})

/** The real class with the real files, but without a network and without a second thread. */
function withFiles(lost: (url: string) => boolean = () => false) {
  const asked: string[] = []
  const nameOf = (url: string | URL) => String(url).split('/').at(-1)!.replace(/\.bin.*/, '')
  vi.stubGlobal('document', { baseURI: 'http://localhost/', documentElement: { lang: 'en' } })
  vi.stubGlobal('fetch', async (url: URL) => {
    asked.push(nameOf(url))
    return lost(nameOf(url)) ? new Response(null, { status: 404 }) : new Response(readFileSync(`src/data/faint/${nameOf(url)}.bin`))
  })
  vi.stubGlobal('Worker', class {
    onmessage: (e: { data: Sky }) => void = () => {}
    postMessage({ file }: { file: string }) { asked.push(nameOf(file)); setTimeout(() => this.onmessage({ data: sky })) }
    terminate() {}
  })
  const met: { star: Star; record: string }[] = []
  const heard = { shine: 0, moved: 0, failed: 0 }
  const faint: Faint = new Faint(new Supply(), {
    welcome: (star, body, record, table, i) => { met.push({ star, record }); greet(star, body, record, table, system, i) },
    shine: () => heard.shine++, goes: () => {}, paced: () => {}, moved: () => heard.moved++, failed: () => heard.failed++,
  })
  return { faint, asked, met, heard }
}

test('a star is found by each of its numbers, and brings only what it needs', async () => {
  const { faint, asked, met, heard } = withFiles()
  expect(asked).toEqual([])
  expect(faint.known('hd-189733')).toBeUndefined()
  await faint.seek('hd-189733')
  expect(faint.known('hd-189733')).toBe('hip-98505')
  expect(asked.toSorted()).toEqual([`hd-${Math.floor(189733 / BLOCK)}`, `tile-${Math.floor(placeOf(98505) / TILE)}`].toSorted())
  expect(heard).toEqual({ shine: 0, moved: 0, failed: 0 })
  const [{ star, record }] = met
  expect(star).toMatchObject({ id: 'hip-98505', name: 'HD 189733', con: 'Vul' })
  expect(star.numbers!.text).toMatch(/^HD 189733, HIP 98505, Gaia DR4 \d+$/)
  expect(record).toContain('HIP%2098505')
  // Half of its diameter in km, and how far off that and the temperature may be. JMMC says how large it is, spectra how hot.
  const { light, from } = physical('hip-98505' as BodyId)!
  expect(light!.off).toBeGreaterThan(0.02)
  expect(light!.off).toBeLessThan(0.2)
  expect(from).toEqual({ size: 'jmmc', heat: 'pastel' })
  // All of its numbers lead to it now.
  const gaia = star.numbers!.text.split(' ').at(-1)!
  for (const link of ['hip-98505', `gaia-${gaia}`]) { await faint.seek(link); expect(faint.known(link)).toBe('hip-98505') }
  expect(met).toHaveLength(1)
  expect(info('hip-98505' as BodyId).name).toBe('HD 189733')
  expect(physical('hip-98505' as BodyId)!.planets).toBe(1)
  // It moves, and stays where it is by its distance.
  const [then, now] = [0, 36000].map((t) => system.position('hip-98505' as BodyId, t))
  expect(length(sub(now, then)) / LY_KM).toBeGreaterThan(0.001)
  expect(length(now) / LY_KM).toBeCloseTo(64.5, 0)
  for (const link of ['hip-098505', 'HIP-98505']) expect(faint.known(link)).toBe('hip-98505')
  // The dots that come later move with what is known already.
  faint.need()
  await vi.waitFor(() => expect(heard).toEqual({ shine: 1, moved: 1, failed: 0 }))
  const place = placeOf(98505)
  const tile = tiles[Math.floor(place / TILE)]
  expect([...faint.table!.way.subarray(place * 3, place * 3 + 3)]).toEqual([tile.x, tile.y, tile.z].map((axis) => axis[place % TILE] - 32768))
  expect(faint.table!.error[place]).toBeCloseTo(tile.error[place % TILE] / 1e4, 6)
  // A number that nobody here has.
  await faint.seek('hip-119999')
  expect(faint.isNew('hip-119999')).toBe(false)
  expect(faint.known('hip-119999')).toBeUndefined()
  vi.unstubAllGlobals()
})

test('the search says that it is looking, then shows the star, and asks nothing twice', async () => {
  const { faint, asked } = withFiles()
  const ask = (query: string) => new Promise<void>((settled) => expect(faint.find(query, settled)).toBeNull())
  // The beginnings of a number are numbers, too, but nobody has asked for those.
  for (const beginning of ['hd 1897', 'hd 18973']) expect(faint.find(beginning, () => {})).toBeNull()
  await ask('HD 189733')
  expect(asked).toHaveLength(2)
  expect(faint.find('hd189733', () => {})).toEqual([{ id: 'hip-98505', name: 'HD 189733', kind: 'Star' }])
  const before = asked.length
  expect(faint.find('hd 189733', () => {})).toHaveLength(1)
  expect(asked).toHaveLength(before)
  // Whoever only types does not need the dots of all others.
  expect(asked).not.toContain('dots')
  await ask('hip 119999')
  expect(faint.find('hip 119999', () => {})).toEqual([])
  expect(faint.find('saturn', () => {})).toEqual([])
  vi.unstubAllGlobals()
})

test('the card of a star says the same as its label', async () => {
  const { faint } = withFiles()
  const signs = readColumns(SIGNS, read('signs')).sign
  for (const [i, sort] of SORTS.entries()) {
    const place = signs.lastIndexOf(i + 1)
    if (place < 0) continue
    const id = await faint.bring(place)
    expect(physical(id)!.sort, id).toBe(sort)
    expect(info(id).kind, id).toBe(kindOf(sort))
  }
  const id = await faint.bring(signs.indexOf(0))
  expect(info(id).kind).toBe('Star')
  vi.unstubAllGlobals()
})

test('while the search waits, it asks again many times a second, and still gets its answer', async () => {
  for (const query of ['saturn', 'HD 189733']) {
    const { faint, asked } = withFiles()
    let settled = 0
    let last: unknown = null
    // Longer than it waits for another letter, and each time sooner than that.
    for (let i = 0; i < 8 && last === null; i++) {
      last = faint.find(query, () => settled++)
      await new Promise((done) => setTimeout(done, 100))
    }
    await vi.waitFor(() => expect(settled, query).toBe(1))
    expect(faint.find(query, () => settled++)).toHaveLength(query === 'saturn' ? 0 : 1)
    expect(new Set(asked).size).toBe(asked.length)
    vi.unstubAllGlobals()
  }
})

test('hosts of planets are found by the name that people know, once the list of those is there', async () => {
  const { faint, asked } = withFiles()
  // So few letters could be anything.
  expect(faint.find('toi', () => {})).toEqual([])
  await new Promise<void>((settled) => expect(faint.find('TOI-1136', settled)).toBeNull())
  const [star, ...others] = faint.find('toi 1136', () => {})!
  expect(star).toMatchObject({ name: 'TOI-1136', kind: 'Star' })
  expect(others).toEqual([])
  expect(faint.find('teegarden', () => {})!.map(({ name }) => name)).toEqual(['Teegarden’s Star'])
  expect(faint.find('wasp', () => {})!.length).toBeGreaterThan(5)
  // No file of any star was needed for that.
  expect(asked).toEqual([])
  await faint.seek(star.id)
  expect(faint.known(star.id)).toBe(star.id)
  expect(info(star.id)).toMatchObject({ name: 'TOI-1136' })
  expect(physical(star.id)!.planets).toBe(6)
  vi.unstubAllGlobals()
})

test('what does not arrive is said, and is no reason to give up', async () => {
  let lost = true
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { faint, heard } = withFiles((name) => lost && name.startsWith('tile'))
  await expect(faint.seek('hip-98505')).rejects.toThrow('404')
  expect(heard.failed).toBe(1)
  expect(faint.isNew('hip-98505')).toBe(true)
  lost = false
  await faint.seek('hip-98505')
  expect(faint.known('hip-98505')).toBe('hip-98505')
  error.mockRestore()
  vi.unstubAllGlobals()
})

test('cards of all kinds of them say what is known, and never what is not', async () => {
  const { faint } = withFiles()
  const words = (id: BodyId) => noteOf(id, system).map((n) => n.text).join(' ')
  const some = new Map<string, number[]>()
  // Spread over the sky.
  all((tile, i, place) => { const list = some.get(KINDS[tile.kind[i]]) ?? []; if (list.length < 12 && place % 311 === 0) some.set(KINDS[tile.kind[i]], [...list, place]) })
  let [unclear, pulled] = [0, 0]
  for (const kind of KINDS) for (const place of some.get(kind) ?? []) {
    const id = await faint.bring(place)
    const [body, text, tile] = [physical(id)!, words(id), tiles[Math.floor(place / TILE)]]
    const sized = ['plain', 'doubtful'].includes(kind)
    expect(Boolean(body.radii), id).toBe(sized)
    expect(text.includes('Its size is an estimate'), id).toBe(kind === 'plain' || kind === 'doubtful')
    expect(text.includes('pass in front of each other'), id).toBe(kind === 'eclipses')
    expect(text.includes('really two stars or more'), id).toBe(kind === 'double')
    expect(text.includes('more than 30% apart'), id).toBe(kind === 'disagree')
    const flags = tile.flags[place % TILE]
    expect(text.includes('does not move like a single star'), id).toBe(Boolean(flags & 2))
    expect(text.includes('A companion pulls at it'), id).toBe(Boolean(flags & 4))
    expect(text.includes('A bright star nearby gets in the way'), id).toBe(Boolean(flags & 8))
    unclear += flags & 2 ? 1 : 0
    pulled += flags & 4 ? 1 : 0
    // A star of which nobody knows a number of an old catalog is looked up by its place, and nothing around it.
    expect(info(id).record).toMatch(/sim-id\?Ident=(HIP|HD)%20\d+$|sim-coo\?Coord=\d+\.\d{5}%20(%2B|-)\d+\.\d{5}&Radius=5&Radius\.unit=arcsec$/)
    for (const { source } of noteOf(id, system)) expect(source.every((x) => x in SOURCES), id).toBe(true)
  }
  expect([...some.keys()].toSorted()).toEqual([...KINDS].toSorted())
  expect(Math.min(unclear, pulled)).toBeGreaterThan(2)
  vi.unstubAllGlobals()
})

test('a click means the star that a slow and simple search finds, on a map and in the free view', () => {
  vi.stubGlobal('devicePixelRatio', 1)
  const all = new Dots(stars, async () => new Texture())
  const table = { count, place: sky.place, look: sky.look, magnitude: sky.magnitude, way: new Int16Array(count * 3), error: new Float32Array(count), source: new Uint8Array(count), older: new Uint8Array(count) }
  all.addFaint(table, sky.grid, sky.order)
  // Only what has changed goes to the graphics chip: three numbers for each star.
  all.moveFaint(1024, 1024)
  const ways = all.mesh.children.map((x) => (x as Points).geometry?.getAttribute('way')).find((way) => way?.count === count) as BufferAttribute
  expect(ways.updateRanges).toEqual([{ start: 3072, count: 3072 }])
  const camera = new Camera()
  let [seen, faint] = [0, 0]
  for (const [mode, ly] of [['free', 300], ['free', 3000], ['top', 200], ['top', 2500]] as const) {
    camera.restore(mode, 0.7, 0.4, ly * LY_KM, [0, 0, 0])
    const { right, up, forward } = camera.basis()
    const f: Frame = { focus: [0, 0, 0], basis: camera.basis(), height: camera.height, k: camera.k, aspect: 1.5, shift: [0, 0] }
    all.draw(0, f, 0, null, 0, 0, false, false, false, false, [], 1)
    // How bright each star in view looks, and where it is, straight from the words: distance from the eye, and on a map from everywhere alike.
    const [half, eye] = [camera.height / 2 / LY_KM, camera.k ? 1 / camera.k / LY_KM : 0]
    const dots = [stars, table].flatMap((t, i) => Array.from({ length: t.count }, (_, n) => {
      const p = at(t.place, n)
      const [x, y, z] = [right, up, forward].map((way) => p[0] * way[0] + p[1] * way[1] + p[2] * way[2])
      const w = eye ? 1 + z / eye : 1
      const away = eye ? Math.hypot(x, y, z + eye) : 1
      return { at: i ? stars.count + n : n, x: x / half / w, y: y / half / w, w, light: 10 ** (-0.4e-3 * t.look[n * 2]) / away ** 2, z }
    })).filter(({ x, y, w, z }) => w > 0 && Math.abs(x) < 2.25 && Math.abs(y) < 1.5 && (eye || Math.abs(z) < half * 1.5)).sort((a, b) => b.light - a.light).slice(0, 150)
    for (const { x, y } of dots) {
      const best = dots.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a))
      const found = all.nearest(x, y, 0.01, 150, () => true)
      // Only those that are easy to see count.
      if (found === undefined) continue
      expect(found, `${mode} ${ly}`).toBe(best.at)
      seen++
      if (all.faintAt(found) !== undefined) faint++
    }
  }
  // Whoever is right beside a star is told which one it is, of the many as of the few.
  for (const n of [0, 5000, count - 1]) expect(all.closest(0, at(sky.place, n).map((x) => x * LY_KM), 0.5)).toBe(stars.count + n)
  const sirius = STARS.find(({ id }) => id === 'star-sirius')!.at
  expect(all.closest(0, at(stars.place, sirius).map((x) => x * LY_KM), 0.5)).toBe(sirius)
  expect(seen).toBeGreaterThan(400)
  expect(faint).toBeGreaterThan(40)
  vi.unstubAllGlobals()
})

/** How much light the strongest color of a star has on the screen, from 0 to 1, with the formula of the shader. */
const shineOf = (absolute: number, ly: number, light: number, gain: number) =>
  light * Math.min(1, 10 ** (-0.4 * (absolute + 5 * Math.log10(ly / PARSEC_LY / 10) - gain - 3) * 0.62))

test('from far away, first only stars go that are too dark to show, then weak ones, and never many at once', () => {
  const gainAt = (ly: number) => 4 * Math.log10(ly / 100)
  expect(faintest(20_000, 0.2, gainAt(20_000))).toBe(Infinity)
  // Just beyond that, even a star that is as much closer as most of these can be would not show. One step of a screen is 0.0039.
  const ly = 24_001
  expect(shineOf(faintest(ly, 0.2, gainAt(ly)) - 0.5, ly / 1.25, 0.2, gainAt(ly))).toBeLessThan(0.0045)
  let last = faintest(ly, 0.2, gainAt(ly))
  for (let away = ly; away < 1e6; away *= 1.01) {
    const now = faintest(away, 0.2, gainAt(away))
    expect(now).toBeLessThanOrEqual(last)
    expect(last - now).toBeLessThan(0.05)
    last = now
  }
})

test('the stars that are left out are the weakest, the one that somebody has chosen stays, and so do all while somebody travels through time', () => {
  // The stars step back beside the glow of the galaxy, which never gets its dots here.
  for (const [name, value] of Object.entries({ devicePixelRatio: 1, innerWidth: 1200, innerHeight: 800, fetch: () => new Promise(() => {}) })) vi.stubGlobal(name, value)
  expect(new Set(sky.order).size).toBe(count)
  expect(sky.order.every((star, i) => !i || sky.look[star * 2] >= sky.look[sky.order[i - 1] * 2])).toBe(true)
  const all = new Dots(stars, async () => new Texture())
  const table = { count, place: sky.place, look: sky.look, magnitude: sky.magnitude, way: new Int16Array(count * 3), error: new Float32Array(count), source: new Uint8Array(count), older: new Uint8Array(count) }
  all.addFaint(table, sky.grid, sky.order)
  const { geometry, material } = all.mesh.children.find((x) => (x as Points).geometry?.getAttribute('place')?.count === count) as Points<BufferGeometry, RawShaderMaterial>
  const camera = new Camera()
  const draw = (ly: number, lone = -1) => {
    camera.restore('free', 0.7, 0.4, ly * LY_KM, [0, 0, 0])
    const f: Frame = { focus: [0, 0, 0], basis: camera.basis(), height: camera.height, k: camera.k, aspect: 1.5, shift: [0, 0] }
    all.draw(0, f, 0, null, 0, 0, false, true, false, false, [], 1, lone < 0 ? null : { table, at: lone })
    return { drawn: geometry.drawRange.count, ordered: geometry.index !== null, cut: material.uniforms.uCut.value as number }
  }
  expect(draw(3000)).toEqual({ drawn: count, ordered: false, cut: 100 })
  const far = draw(150_000)
  expect(far.ordered).toBe(true)
  // What is not drawn would have been dark: the shader lets nothing through that is weaker than `cut`.
  const rest = Array.from(sky.order.subarray(far.drawn), (star) => sky.look[star * 2] / 1000)
  expect(Math.min(...rest.slice(0, 1000))).toBeGreaterThanOrEqual(far.cut)
  expect(sky.look[sky.order[far.drawn - 1] * 2] / 1000).toBeLessThan(far.cut)
  expect(far.drawn / count).toBeGreaterThan(0.15)
  expect(far.drawn / count).toBeLessThan(0.33)
  // Who chooses one, or lets go of it, changes nothing about the others.
  const single = all.mesh.children.find((x) => (x as Points).geometry?.getAttribute('place')?.count === 1)!
  const [weakest, strongest] = [sky.order[count - 1], sky.order[0]]
  expect(draw(150_000, weakest)).toEqual(far)
  expect(single.visible).toBe(true)
  // Those that are there anyway are not drawn twice.
  expect(draw(150_000, strongest)).toEqual(far)
  expect(single.visible).toBe(false)
  draw(3000, weakest)
  expect(single.visible).toBe(false)
  all.ages = true
  expect(draw(150_000)).toEqual({ drawn: count, ordered: false, cut: 100 })
  all.ages = false
  expect(draw(150_000)).toEqual(far)
  vi.unstubAllGlobals()
})
