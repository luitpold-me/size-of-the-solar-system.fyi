/** Lists all moons whose size nobody has measured, with their articles, for src/bodies.ts. */
import { writeFile } from 'node:fs/promises'
import { downloadPage } from './download.ts'
import { MOONS } from './moons.ts'
import { PLANETS, outerMoons } from './outer-moons.ts'
import { satellites } from './satellites.ts'
import { TRACKS } from './tracks.ts'

const outer = await outerMoons()
const known = new Set([...MOONS, ...TRACKS, ...outer].map((m) => m.target))
const missing = (await satellites()).filter((m) => !known.has(m.target))
if (missing.length) throw new Error(`New moons need a line in moons.ts: ${missing.map((m) => `${m.name} (${m.target})`).join(', ')}`)

const small = outer.filter((m) => m.small)
const list: { id: string; name: string; planet: string; article: string }[] = []
for (const { id } of Object.values(PLANETS)) {
  const planet = id[0].toUpperCase() + id.slice(1)
  const overview = `Moons_of_${planet}`
  const page = await downloadPage(`https://en.wikipedia.org/wiki/${overview}`)
  // Each moon with an article of its own is linked there. Links that only lead back to a list are marked as redirects.
  const articles = new Map([...page.matchAll(/<a ([^>]*)href="[^"]*\/wiki\/([^"#]+)"([^>]*)>(?:<[^>]+>)*([^<]+)</g)]
    .filter(([, before, , after]) => !/mw-redirect|class="new"/.test(before + after)).filter(([, , title]) => !title.includes('_group'))
    .map(([, , title, , text]) => [text.replace(/\u00a0/g, ' ').trim(), decodeURIComponent(title)]))
  const own = small.filter((m) => m.planet === planet).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
  for (const m of own) list.push({ id: m.id, name: m.name, planet, article: articles.get(m.name) ?? overview })
}
if (list.length !== small.length) throw new Error('Some moons belong to no planet')
await writeFile('src/data/moons.json', `[\n${list.map((m) => JSON.stringify(m)).join(',\n')}\n]\n`)
for (const planet of new Set(list.map((m) => m.planet))) {
  const own = list.filter((m) => m.planet === planet)
  console.log(planet, own.length, 'moons,', own.filter((m) => !m.article.startsWith('Moons_of')).length, 'with an article')
}
