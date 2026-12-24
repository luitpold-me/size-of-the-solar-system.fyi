/**
 * The stars that the naked eye can see, and all within 10 parsecs that HYG lists.
 *
 * stars.bin, stars.json, and figures.json come from HYG and Stellarium (both CC BY-SA 4.0), distances.bin from ESA's Gaia and
 * Hipparcos (free for non-commercial use), and so do suns.json with the sizes and pairs.json with the orbits. They stay apart, because
 * neither license allows to pass on a mixture. The browser puts them together. The distances only decide which faint neighbors are
 * in the other files, and which have a name.
 */
import { writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { AWAY_BYTES, PARSEC_LY, SKY_BYTES, SOURCES, STEP_ERROR, STEP_MOTION, UNMEASURED } from '../src/star-files.ts'
import { download, downloadPage } from './download.ts'
import { PAIRS, pairOf, type Far } from './pairs.ts'
import { planetsOf } from './planets.ts'
import { sunsOf } from './suns.ts'

const OBLIQUITY = (84381.448 / 3600) * (Math.PI / 180)

type Row = Record<string, string>
function table(text: string): Row[] {
  const [head, ...rows] = text.trim().split(/\r?\n/).map((line) => [...`${line},`.matchAll(/("[^"]*"|[^,]*),/g)].map((m) => m[1].replaceAll('"', '').trim()))
  return rows.map((row) => {
    if (row.length !== head.length) throw new Error(`Unexpected column count: ${row}`)
    return Object.fromEntries(head.map((name, i) => [name, row[i]]))
  })
}

const pause = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000))
/** Gaia's archive is often too busy to answer at once, and Wikipedia wants no more than a few questions a minute. */
async function patiently(url: string) {
  for (let left = 8; ; left--) {
    try {
      return (await download(url)).toString()
    } catch (error) {
      if (!left) throw error
      await pause(15)
    }
  }
}
const gaia = async (query: string) => table(await patiently(`https://gea.esac.esa.int/tap-server/tap/sync?REQUEST=doQuery&LANG=ADQL&FORMAT=csv&QUERY=${encodeURIComponent(query)}`))

interface Culture { constellations: { id: string; lines: number[][]; common_name: { native: string; english: string } }[] }
const culture = download('https://raw.githubusercontent.com/Stellarium/stellarium/5e7045b839260b249a0b33779fc66e8e6236315e/skycultures/modern_iau/index.json').then((file) => (JSON.parse(file.toString()) as Culture).constellations)

// ---- which stars -------------------------------------------------------------------------
const hyg = table(gunzipSync(await download('https://codeberg.org/astronexus/hyg/media/commit/53e3df311869e813ace5f1ad2ec4ce909f13256c/data/hyg/CURRENT/hyg_v44.csv.gz')).toString())
/** Entries with neither number are companions, whose light is already part of the first star of the system. */
const stars = hyg.filter((s) => s.proper !== 'Sol' && ((+s.mag <= 6.5 && (s.hip || s.hr)) || +s.dist < 10))
/** ξ Ursae Majoris is not in the solution that HYG follows, so its number is missing there. */
const FORGOTTEN: Record<string, string> = { 55203: '4375' }
const byHip = new Map(stars.flatMap((s, i) => (s.hip ? [[s.hip, i]] : [])))
for (const [hip, hr] of Object.entries(FORGOTTEN)) byHip.set(hip, stars.findIndex((s) => s.hr === hr))

// ---- how far, and where to ---------------------------------------------------------------
// HYG has motions too, but dozens are wrong: that of Barnard's Star is cut off at 9999.99.
/** The speed toward us or away, if it is well measured, and not enough to leave the Milky Way: the table of neighbors has GJ 4274 at 1486 km/s. */
const speedOf = (speed: string, error: string) => (speed && +error <= 2 && Math.abs(+speed) < 500 ? { away: +speed } : {})
const BRIGHT = '(p.hp_mag < 7.5 OR p.plx > 90)'
const hipparcos = new Map((await gaia(`SELECT p.hip, p.plx, p.e_plx, p.pm_ra, p.pm_de FROM public.hipparcos_newreduction AS p WHERE ${BRIGHT}`))
  .map((r): [string, Far] => [r.hip, { mas: +r.plx, error: +r.e_plx, east: +r.pm_ra, north: +r.pm_de, from: 'hipparcos' }]))
/** Above 1.4, the archive's measure of fit says that something disturbs the measurement, mostly a companion. */
const dr4 = new Map((await gaia(`SELECT h.original_ext_source_id AS hip, g.parallax, g.parallax_error, g.tentative_parallax_bias AS bias, g.pmra, g.pmdec, g.radial_velocity, g.radial_velocity_error FROM gaiadr3.hipparcos2_best_neighbour AS h JOIN public.hipparcos_newreduction AS p ON p.hip = h.original_ext_source_id JOIN gaiadr4.dr3_neighbourhood AS n ON n.dr3_source_id = h.source_id JOIN gaiadr4.gaia_source AS g ON g.source_id = n.source_id WHERE n.probable_match = 'true' AND g.parallax IS NOT NULL AND g.ruwe < 1.4 AND ${BRIGHT}`))
  .map((r): [string, Far] => [r.hip, { mas: +r.parallax - +r.bias, error: +r.parallax_error, east: +r.pmra, north: +r.pmdec, ...speedOf(r.radial_velocity, r.radial_velocity_error), from: 'dr4' }]))
/** Neighbors within 10 parsecs, with the pull of their companions taken into account in up to three ways. */
const near = new Map<string, Far>()
/** What the two better ways say. The third takes every path for a straight line, so it is wrong for most pairs. */
const curved = new Map<string, number[]>()
const gliese = (name: string) => name.replace(/^(GJ|Gl|NN|Wo)\s*/, '').replace(/\s/g, '')
for (const r of await gaia('SELECT hip, gliese, common_name, model_type, parallax, parallax_error, pmra, pmdec, pmra_error, rv_spect, rv_spect_tot_error FROM gaiadr4.nearest_stars_dynamics')) {
  if (!r.parallax) continue
  // Motion and parallax can hardly be told apart from the way around a companion for Gliese 1005 A.
  const motion = (+r.pmra_error > 10 && hipparcos.get(r.hip)) || { east: +r.pmra, north: +r.pmdec }
  for (const key of [r.hip && `HIP ${r.hip}`, r.gliese && gliese(r.gliese), r.common_name]) {
    if (!key) continue
    if (!(near.get(key)?.error! <= +r.parallax_error)) near.set(key, { mas: +r.parallax, error: +r.parallax_error, east: motion.east, north: motion.north, ...speedOf(r.rv_spect, r.rv_spect_tot_error), from: 'dr4' })
    if (r.model_type !== 'lin') curved.set(key, [...(curved.get(key) ?? []), +r.parallax])
  }
}
// Where they are more than a tenth apart, as for Gliese 644, none of them can be trusted.
for (const [key, mas] of curved) if (Math.max(...mas) > 1.1 * Math.min(...mas)) near.delete(key)
const COMPANION: Record<string, string> = { 11767: '576402619921510144', 24436: '3206991473643150464' }
const companions = await gaia(`SELECT source_id, parallax, parallax_error, tentative_parallax_bias AS bias FROM gaiadr4.gaia_source WHERE source_id IN (${Object.values(COMPANION)})`)
/** Too bright for Gaia. For Polaris and Rigel it measured a faint companion that belongs to them. It is as far away, but circles them, so the motion is from Hipparcos. */
const SPECIAL = new Map<string, Far>([
  ...Object.entries(COMPANION).map(([hip, id]): [string, Far] => {
    const r = companions.find((c) => c.source_id === id)!
    return [hip, { ...hipparcos.get(hip)!, mas: +r.parallax - +r.bias, error: +r.parallax_error, from: 'dr4' }]
  }),
  // Harper et al. 2017, radio telescopes and Hipparcos together, https://arxiv.org/abs/1706.06020
  ['27989', { mas: 4.51, error: 0.8, east: 26.42, north: 9.6, from: 'harper' }],
])
/** One of each system that has a number in Hipparcos, if possible the brightest. */
const first = new Map(stars.filter((s) => s.base && s.hip).sort((a, b) => +b.comp - +a.comp).map((s) => [s.base, s]))
/**
 * The larger the error, the less one over the parallax is a fair guess of the distance: https://arxiv.org/abs/1507.02105
 * calls it trivial up to a fifth. This goes a little further for the sake of Alnilam in Orion, and the cards give the error.
 */
const LIMIT = 0.3
/** The number of a pair in the catalog of Gliese, for its two stars. */
const pairNumber = (s: Row) => gliese(s.gl).match(/^(\d+)[AB]$/)?.[1] ?? ''
function farOf(s: Row): Far | null {
  const own = [PAIRS[pairNumber(s)]?.far, SPECIAL.get(s.hip), near.get(`HIP ${s.hip}`), s.gl && near.get(gliese(s.gl)), near.get(s.proper)].find((x) => x)
  if (own) return own
  // The newer measurement, or the older one where the newer is too rough.
  const good = [dr4.get(s.hip), hipparcos.get(s.hip)].find((x) => x && x.mas > 0 && x.error / x.mas <= LIMIT)
  if (good) return good
  // What belongs to a star is as far away as the star.
  const main = first.get(s.base)
  return main && main !== s ? farOf(main) : null
}
const all = stars.map((s) => ({ s, far: farOf(s) }))
  // Hipparcos took a few faint, distant stars for neighbors, so it needs a second witness: Gaia, or the catalog of Gliese.
  .filter(({ s, far }) => +s.mag <= 6.5 || (far && far.mas >= 100 && (far.from !== 'hipparcos' || s.gl)))
const at = new Map(all.map(({ s }, i) => [s, i]))

const sky = Buffer.alloc(all.length * SKY_BYTES)
const away = Buffer.alloc(all.length * AWAY_BYTES)
const turn = (x: number, y: number, z: number) => [x, y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY), z * Math.cos(OBLIQUITY) - y * Math.sin(OBLIQUITY)]
const n = all.length
all.forEach(({ s, far }, i) => {
  const [ra, dec] = [+s.rarad, +s.decrad]
  const [sr, cr, sd, cd] = [Math.sin(ra), Math.cos(ra), Math.sin(dec), Math.cos(dec)]
  turn(cd * cr, cd * sr, sd).forEach((v, k) => sky.writeFloatLE(v, (i * 3 + k) * 4))
  sky.writeInt16LE(Math.round(+s.rv * 50), n * 12 + i * 2)
  sky.writeInt16LE(Math.round(+s.mag * 1000), n * 14 + i * 2)
  sky.writeInt16LE(s.ci === '' ? UNMEASURED : Math.round(+s.ci * 1000), n * 16 + i * 2)
  if (!far) return
  away.writeFloatLE((1000 / far.mas) * PARSEC_LY, i * 4)
  away.writeInt16LE(Math.round(far.east / STEP_MOTION), n * 4 + i * 2)
  away.writeInt16LE(Math.round(far.north / STEP_MOTION), n * 6 + i * 2)
  away.writeInt16LE(far.away === undefined ? UNMEASURED : Math.round(far.away * 50), n * 8 + i * 2)
  away.writeUInt16LE(Math.round(far.error / far.mas / STEP_ERROR), n * 10 + i * 2)
  away.writeUInt8(SOURCES.indexOf(far.from), n * 12 + i)
})

// ---- names -------------------------------------------------------------------------------
const GREEK: Record<string, string> = Object.fromEntries('Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho Sigma Tau Upsilon Phi Chi Psi Omega'.split(' ').map((g) => [g.slice(0, 3), g]))
const OF: Record<string, string> = Object.fromEntries(`And Andromedae,Ant Antliae,Aps Apodis,Aql Aquilae,Aqr Aquarii,Ara Arae,Ari Arietis,Aur Aurigae,Boo Boötis,Cae Caeli,Cam Camelopardalis,Cap Capricorni,Car Carinae,Cas Cassiopeiae,Cen Centauri,Cep Cephei,Cet Ceti,Cha Chamaeleontis,Cir Circini,CMa Canis Majoris,CMi Canis Minoris,Cnc Cancri,Col Columbae,Com Comae Berenices,CrA Coronae Australis,CrB Coronae Borealis,Crt Crateris,Cru Crucis,Crv Corvi,CVn Canum Venaticorum,Cyg Cygni,Del Delphini,Dor Doradus,Dra Draconis,Equ Equulei,Eri Eridani,For Fornacis,Gem Geminorum,Gru Gruis,Her Herculis,Hor Horologii,Hya Hydrae,Hyi Hydri,Ind Indi,Lac Lacertae,Leo Leonis,Lep Leporis,Lib Librae,LMi Leonis Minoris,Lup Lupi,Lyn Lyncis,Lyr Lyrae,Men Mensae,Mic Microscopii,Mon Monocerotis,Mus Muscae,Nor Normae,Oct Octantis,Oph Ophiuchi,Ori Orionis,Pav Pavonis,Peg Pegasi,Per Persei,Phe Phoenicis,Pic Pictoris,PsA Piscis Austrini,Psc Piscium,Pup Puppis,Pyx Pyxidis,Ret Reticuli,Scl Sculptoris,Sco Scorpii,Sct Scuti,Ser Serpentis,Sex Sextantis,Sge Sagittae,Sgr Sagittarii,Tau Tauri,Tel Telescopii,TrA Trianguli Australis,Tri Trianguli,Tuc Tucanae,UMa Ursae Majoris,UMi Ursae Minoris,Vel Velorum,Vir Virginis,Vol Volantis,Vul Vulpeculae`.split(',').map((x) => [x.slice(0, 3), x.slice(4)]))
/** Alpha Orionis, 61 Cygni. */
function designation(s: Row) {
  const [letter, number] = s.bayer.split('-')
  const start = GREEK[letter] ? GREEK[letter] + (number ? `-${number}` : '') : s.flam
  return start ? `${start} ${OF[s.con]}` : ''
}
const strip = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(+code)).replaceAll('&amp;', '&').trim()
/** Names that the International Astronomical Union has approved. */
const official = new Map([...(await downloadPage('https://exopla.net/star-names/modern-iau-star-names/')).matchAll(/<tr id="table_2_row[^>]*>(.*?)<\/tr>/gs)]
  .map(([, row]) => [...row.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((m) => strip(m[1]))).filter((c) => /^\d+$/.test(c[3])).map((c) => [c[3], c[0]]))
if (official.size < 500) throw new Error('The list of star names has changed its form')
/** Better known by another name than the official one. */
const KNOWN: Record<string, string> = { 71683: 'Alpha Centauri A', 71681: 'Alpha Centauri B', 16537: 'Epsilon Eridani', 45080: 'V357 Carinae' }

/** What many people call them, for the search. */
const NICKNAMES: Record<string, string> = { 11767: 'North Star', 32349: 'Dog Star', UMa: 'Big Dipper' }

/** Known to vary, and by more than Hipparcos could take for an error. By how much is not said: Hipparcos saw only a few years, and missed most of what Betelgeuse can do. */
const varies = (s: Row) => s.var !== '' && +s.var_min - +s.var_max >= 0.1

/** Only a number in a catalog. */
const numbered = (name: string) => /^(Gliese|HR) /.test(name)
const letter = (s: Row) => 'ABCD'[+s.comp - 1]
const named = all.flatMap(({ s, far }, i) => {
  if (!far) return []
  // EZ Aqr is EZ Aquarii.
  const title = (official.get(s.hip) ?? s.proper).replace(/ (\w{3})$/, (whole, con) => (OF[con] ? ` ${OF[con]}` : whole))
  const byLetter = designation(s)
  // The others among the brightest and the nearest go by their letter or number.
  const name = KNOWN[s.hip] ?? (title || (+s.mag <= 3.6 || far.mas > 200 ? byLetter || (s.gl ? `Gliese ${gliese(s.gl).replace(/(\d)([A-D])$/, '$1 $2')}` : `HR ${s.hr}`) : ''))
  return name ? [{ s, i, far, name: name.replaceAll("'", '’'), also: [byLetter, title, NICKNAMES[s.hip]].filter((x) => x && x !== name).join(', ') }] : []
})

// ---- articles ----------------------------------------------------------------------------
interface Answer { query: { normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[]; pages: { title: string; missing?: boolean; pageprops?: object }[] } }
/** Numbers in catalogs lead to the right article without a doubt. Names do not: Atlas and Electra are many things. */
const titles = ({ s, name }: (typeof named)[number]) => [s.hd && `HD ${s.hd}`, s.hip && `HIP ${s.hip}`, s.gl && `Gliese ${gliese(s.gl).replace(/[A-D]+$/, '')}`, designation(s).replace(/-(\d)/, '$1'), name, s.gl && `GJ ${gliese(s.gl).replace(/[A-D]+$/, '')}`].filter((x) => x)
const article = new Map<string, string>()
const articleOf = (star: (typeof named)[number]) => titles(star).map((t) => article.get(t)).find((x) => x)
for (let nth = 0; nth < 6; nth++) {
  const wanted = [...new Set(named.filter((star) => !articleOf(star)).flatMap((star) => titles(star)[nth] ?? []))]
  for (let i = 0; i < wanted.length; i += 50) {
    const some = wanted.slice(i, i + 50)
    const { query } = JSON.parse(await patiently(`https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageprops&ppprop=disambiguation&titles=${some.map(encodeURIComponent).join('%7C')}`)) as Answer
    const moved = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((r) => [r.from, r.to]))
    const good = new Set(query.pages.filter((p) => !p.missing && !p.pageprops).map((p) => p.title))
    for (const title of some) {
      let to = title
      while (moved.has(to)) to = moved.get(to)!
      if (good.has(to)) article.set(title, to)
    }
  }
}
/** What has only a number here is better known by the title of its article, and a companion by the name of its star. */
for (const star of named) {
  const title = articleOf(star)
  const main = named.find((x) => x !== star && x.s.base === star.s.base && x.s.base && !numbered(x.name))
  // Gamma Virginis is Porrima, so its companion needs another name, too.
  const borrowed = main && main.name !== star.name && letter(star.s) !== 'A' && star.name === designation(star.s)
  if (!numbered(star.name) && !borrowed) continue
  const better = main && letter(star.s) !== 'A' ? `${main.name.replace(/ [A-D]$/, '')} ${letter(star.s)}` : title
  if (better && !/^(Gliese|HD|HR) /.test(better)) [star.also, star.name] = [star.name, better]
}
for (const star of named) {
  const same = named.filter((x) => x.name === star.name)
  if (same.length > 1) same.forEach((x, i) => { x.name += ` ${new Set(same.map(({ s }) => s.comp)).size === same.length ? letter(x.s) : 'ABCD'[i]}` })
}
const constellation = Object.fromEntries((await culture).map((c) => [c.id.split(' ').at(-1), c.common_name.native]))
const slug = (name: string) => name.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
const list = named.map((star) => {
  const { s, i, name, also } = star
  const found = articleOf(star)
  if (!found) console.log('No article:', name)
  return { id: slug(name), name, ...(also && { also }), at: i, con: s.con, mag: +s.mag, ...(varies(s) && { varies: true }), ...(s.spect && { type: s.spect }), ...(!+s.rv && star.far.away === undefined && { across: true }), article: (found ?? `List of stars in ${constellation[s.con]}`).replaceAll(' ', '_') }
})
if (new Set(list.map((x) => x.id)).size !== list.length) throw new Error('Two stars have the same name')

// ---- sizes and planets --------------------------------------------------------------------
const known = named.map(({ s, far, name }) => ({
  id: slug(name), hip: s.hip, mas: far.mas, error: far.error, ra: +s.rarad, dec: +s.decrad, east: far.east, north: far.north,
  // Close pairs share a number in the catalog of Henry Draper. It means the brighter one.
  hd: named.some((x) => x.s.hd === s.hd && +x.s.mag < +s.mag) ? '' : s.hd,
}))
const pairs = Object.keys(PAIRS).map((number) => {
  const both = named.filter(({ s }) => pairNumber(s) === number).sort((a, b) => a.s.gl.localeCompare(b.s.gl))
  if (both.length !== 2) throw new Error(`Gliese ${number} is not a pair`)
  return pairOf(number, both.map(({ name }) => `star-${slug(name)}`))
})
const suns = await sunsOf(known)
const planets = await planetsOf(known)
const nearby = Object.fromEntries(known.filter(({ id }) => suns[id] || planets[id]).map(({ id }) => [`star-${id}`, { ...suns[id], ...(planets[id] && { planets: planets[id] }) }]))

// ---- constellations ----------------------------------------------------------------------
/** Where the way of the Sun crosses the official borders, as longitude on the ecliptic of J2000 in degrees: where it comes in, and where it leaves. */
const borders = JSON.parse((await download('https://raw.githubusercontent.com/ofrohn/d3-celestial/d2e20e104b86429d90ac8227a5b021262b45d75a/data/constellations.bounds.json')).toString()) as { features: { id: string; geometry: { coordinates: [number, number][][] } }[] }
function sunIn(id: string) {
  const across: number[] = []
  for (const { geometry: { coordinates: [ring] } } of borders.features.filter((f) => f.id === id)) {
    const points = ring.map(([ra, dec]) => {
      const [a, d] = [ra * (Math.PI / 180), dec * (Math.PI / 180)]
      return turn(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d))
    })
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length]
      if (p[2] > 0 === q[2] > 0) return
      const share = p[2] / (p[2] - q[2])
      across.push((Math.atan2(p[1] + (q[1] - p[1]) * share, p[0] + (q[0] - p[0]) * share) * (180 / Math.PI) + 360) % 360)
    })
  }
  if (!across.length) return {}
  const [a, b] = across.sort((x, y) => x - y)
  if (across.length !== 2) throw new Error(`The Sun crosses the border of ${id} ${across.length} times`)
  return { sun: (b - a < 180 ? [a, b] : [b, a]).map((x) => Number(x.toFixed(2))) }
}
const figures = (await culture).map(({ id, lines, common_name: { native, english } }) => ({ short: id.split(' ').at(-1)!, lines, native, english })).map(({ short, lines, native, english }) => ({
  id: short.toLowerCase(), name: native, english, ...(NICKNAMES[short] && { also: NICKNAMES[short] }), ...sunIn(short),
  lines: lines.map((line) => line.map((hip) => {
    const i = at.get(stars[byHip.get(String(hip))!])
    if (i === undefined) throw new Error(`${native} needs HIP ${hip}`)
    return i
  })),
}))

const rows = (items: object[]) => `[\n${items.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`
await Promise.all([writeFile('src/data/stars.bin', sky), writeFile('src/data/distances.bin', away), writeFile('src/data/stars.json', rows(list)), writeFile('src/data/figures.json', rows(figures)), writeFile('src/data/pairs.json', rows(pairs)),
  writeFile('src/data/suns.json', `{\n${Object.entries(nearby).map(([id, x]) => `${JSON.stringify(id)}:${JSON.stringify(x)}`).join(',\n')}\n}\n`)])
const count = (test: (x: (typeof all)[number]) => unknown) => all.filter(test).length
console.log(`${n} stars, ${count(({ s }) => +s.mag <= 6.5)} of them for the naked eye, ${list.length} with a name, ${Object.keys(suns).length} with a size, ${Object.keys(planets).length} with planets, ${pairs.length} pairs, ${figures.length} constellations`)
for (const from of SOURCES) console.log(from, count(({ far }) => far?.from === from))
console.log('The Sun passes', figures.filter((f) => 'sun' in f).map((f) => `${f.name} ${(f as { sun?: number[] }).sun}`).join(', '))
console.log('No distance:', count(({ far }) => !far), 'Error above a tenth:', count(({ far }) => far && far.error / far.mas > 0.1))
console.log('In a constellation without a distance:', figures.flatMap((f) => [...new Set(f.lines.flat())].filter((i) => !all[i].far).map((i) => `${f.name} ${all[i].s.hip} ${designation(all[i].s)}`)).join(', '))
