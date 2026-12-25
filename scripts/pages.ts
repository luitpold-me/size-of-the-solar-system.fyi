/**
 * What search engines, language models and browsers without 3D read: a page for everything that has a card, with the
 * same values, sources and notes. The app starts on each of these pages, at what the page is about.
 */
import { existsSync, readFileSync } from 'node:fs'
import { aboutOf, type About } from '../src/about.ts'
import { SITE, THINGS, addressOf, thingAt, type Thing } from '../src/addresses.ts'
import { BODIES, info, isProbe, moonsOf, starOf, type BodyId } from '../src/bodies.ts'
import manifest from '../src/data/ephemeris.json' with { type: 'json' }
import type { Curve } from '../src/ephemeris.ts'
import { SOURCES, absence, formatKm, sourceUrl, type Fact, type Note, type SourceId } from '../src/facts.ts'
import { momentsOf } from '../src/moments.ts'
import { orbitOf } from '../src/orbits.ts'
import { readStars, starCurves } from '../src/stars.ts'
import { SolarSystem } from '../src/system.ts'
import { fromUnix, toUnix } from '../src/time.ts'
import { allCurves } from './curves.ts'

export const ORIGIN = 'https://size-of-the-solar-system.fyi/'
const TEXT = 'The solar system at true scale, in your browser. Nothing is enlarged, nothing is made up, and every value has a source.'

const read = (path: string) => new Uint8Array(readFileSync(path)).buffer
const table = readStars(read('src/data/stars.bin'), read('src/data/distances.bin'))
const system = new SolarSystem(new Map<string, Curve>([...allCurves(), ...starCurves(table)]))

/** What lies after it was planned when JPL was asked. */
const known = fromUnix(Date.parse(manifest.retrieved) / 1000)

const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** For the middle of a sentence. Names and months keep their capital letter. */
const lower = (text: string) => (/^[A-Z][a-z]+( [A-Z]| \d|$)/.test(text) && text.includes(' ') && !text.startsWith('About') ? text : text.replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase()))
const day = (t: number) => new Date(toUnix(t) * 1000).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' })
const to = (id: Thing['id'], name: string) => `<a href="${addressOf(id)}/">${esc(name)}</a>`
const listOf = (all: { id: Thing['id']; name: string }[]) => `<ul>${all.map(({ id, name }) => `<li>${to(id, name)}</li>`).join('')}</ul>`

/** Numbers beside a value, and the list that they lead to. */
class Sources {
  private readonly used: SourceId[] = []
  private readonly about: BodyId | null
  constructor(about: BodyId | null) {
    this.about = about
  }
  cite(ids: readonly SourceId[]) {
    for (const id of ids) if (!this.used.includes(id)) this.used.push(id)
    return [...new Set(ids)].map((id) => `<sup><a href="${esc(sourceUrl(id, this.about))}">${this.used.indexOf(id) + 1}</a></sup>`).join('')
  }
  get list() {
    return this.used.map((id) => ({ url: sourceUrl(id, this.about), label: SOURCES[id].label }))
  }
}

interface Page {
  /** Below the root, with a slash at its end. Empty for the start page. */
  path: string
  title: string
  text: string
  article: string
  image?: string
  data: object
}

const asBody = (id: Thing['id']) => BODIES.find((b) => b.id === id)?.id ?? null

/** The moment that values are given for: today, or the last day of something that is no more. */
function momentOf(id: Thing['id'], today: number) {
  const orbit = orbitOf(id)
  if (orbit) return Math.min(today, orbit.last)
  const body = asBody(id)
  if (!body || system.exists(body, today)) return today
  const { start, end } = system.span(body)
  return today > end ? end - 0.01 : start + 0.01
}

function pageOf(thing: Thing, today: number): Page {
  const { id } = thing
  const body = asBody(id)
  const t = momentOf(id, today)
  const about: About = aboutOf(id, t, system, table)
  // What is the same three years earlier or later holds at any time.
  const other = body && !system.exists(body, t - 1000) ? t + 1000 : t - 1000
  const then = body && !system.exists(body, other) ? [] : orbitOf(id) ? about.facts : aboutOf(id, other, system, table).facts
  const lasting = about.facts.filter((f) => then.some((g) => g.label === f.label && g.value === f.value))
  const dated = about.facts.filter((f) => !lasting.includes(f))

  const sources = new Sources(body)
  const rows = (facts: Fact[]) => facts.length ? `<dl>${facts.map((f) => `<div><dt>${f.to ? to(f.to, f.label) : esc(f.label)}</dt><dd>${esc(f.value)}${sources.cite(f.source)}</dd></div>`).join('')}</dl>` : ''
  const part = (title: string, content: string) => (content ? `<h2>${title}</h2>${content}` : '')
  const paragraph = (notes: Note[]) => `<p>${notes.map((n) => esc(n.text) + sources.cite(n.source)).join(' ')}</p>`

  const moments = body && isProbe(body) ? momentsOf(body, system) : []
  const parent = body && info(body).parent
  const sky = body && starOf(body) && THINGS.find((x) => x.id === `figure-${starOf(body)!.con.toLowerCase()}`)
  const around = [
    ...(parent ? [`It circles ${to(parent, info(parent).name)}.`] : []),
    ...(sky ? [`It is in the constellation ${to(sky.id, sky.name)}.`] : []),
    `See it in ${to(id, 'the solar system at true scale').replace(`${addressOf(id)}/`, './')}, or pick from <a href="objects/">everything there is to see</a>.`,
  ]
  const gone = body && !system.exists(body, today) ? [[absence(body, today, system)]] : []
  const parts = [
    `<h1>${esc(about.name)}</h1><p>${esc(about.kind)}</p>`,
    rows(lasting),
    part(`On ${day(t)}`, rows(dated)),
    about.more ? part(about.more.title, rows(about.more.facts)) : '',
    part('Moments of its flight', moments.length ? `<dl>${moments.map((m) => {
      const more = [...(m.t > known ? ['planned'] : []), ...(m.within ? [`within ${formatKm(m.within)}`] : [])].join(', ')
      return `<div><dt>${esc(m.text)}${more ? `, ${more}` : ''}</dt><dd>${day(m.t)}</dd></div>`
    }).join('')}</dl>${paragraph([{ text: 'Distances count from the surface or the clouds.', source: ['horizons', 'pck', 'wikipedia', ...moments.flatMap((m) => m.source ?? [])] }])}` : ''),
    part('Good to know', [...gone, ...about.notes].map(paragraph).join('')),
    body ? part(body === 'sgra' ? 'Stars around it' : 'Moons', moonsOf(body).length ? listOf(moonsOf(body).map(info)) : '') : '',
    `<p>${around.join(' ')}</p>`,
  ]
  const all = [...sources.list, ...(about.wikipedia ? [{ url: about.wikipedia, label: `${about.name} on Wikipedia` }] : [])]
  parts.push(part('Sources', `<ol>${all.map((s) => `<li><a href="${esc(s.url)}">${esc(s.label)}</a></li>`).join('')}</ol>`))

  // As many values as search engines show.
  let text = `${about.name}, ${lower(about.kind)}`
  const end = '. At true scale, with sources.'
  for (const [i, f] of (lasting.length ? lasting : dated).filter((f) => f.value !== 'Not measured yet').entries()) {
    const more = `${i ? ', ' : ': '}${lower(f.label)} ${lower(f.value)}`
    if (text.length + more.length + end.length > 158) break
    text += more
  }
  const twins = THINGS.some((x) => x.name === thing.name && x.id !== id)
  const image = `previews/${addressOf(id)}.jpg`
  const path = `${addressOf(id)}/`
  const property = (f: Fact, on?: string) => ({ '@type': 'PropertyValue', name: f.label, value: f.value, ...(on ? { description: `On ${on}` } : {}) })
  return {
    path, title: `${about.name}${twins ? ` (${lower(thing.kind)})` : ''} | ${SITE}`, text: text + end, article: parts.join(''), ...(existsSync(`public/${image}`) ? { image } : {}),
    data: {
      '@context': 'https://schema.org', '@type': 'WebPage', name: about.name, url: ORIGIN + path, description: text + end, inLanguage: 'en-US',
      isPartOf: { '@type': 'WebSite', name: SITE, url: ORIGIN },
      about: { '@type': 'Thing', name: about.name, description: about.kind, ...(about.wikipedia ? { sameAs: about.wikipedia } : {}) },
      mainEntity: {
        '@type': 'Dataset', name: `Values of ${about.name}`, description: text + end, isAccessibleForFree: true,
        variableMeasured: [...lasting.map((f) => property(f)), ...dated.map((f) => property(f, day(t))), ...(about.more?.facts ?? []).map((f) => property(f))],
        citation: all.map((s) => s.url),
      },
    },
  }
}

/** Everything by its kind, best known first. */
function kinds() {
  const groups = new Map<string, Thing[]>()
  for (const thing of THINGS) {
    const { kind } = thing
    const name = thing.id === 'sun' ? 'Sun and planets' : {
      Planet: 'Sun and planets', 'Dwarf planet': 'Dwarf planets', Asteroid: 'Asteroids', Star: 'Stars', Constellation: 'Constellations',
      'Black hole': 'Center of the Milky Way', 'Star around a black hole': 'Center of the Milky Way',
      'Space probe': 'Spacecraft', 'Space telescope': 'Spacecraft', 'International Space Station': 'Spacecraft', Car: 'Spacecraft',
    }[kind] ?? (kind.startsWith('Moon of') ? kind.replace('Moon of', 'Moons of').replace('Moons of Earth', 'Moon of Earth') : 'Regions and borders')
    groups.set(name, [...(groups.get(name) ?? []), thing])
  }
  // The planets go by their distance, everything else by how well known it is.
  return [...groups].map(([name, all]) => ({ name, all: name === 'Sun and planets' ? all : all.sort((a, b) => b.rank - a.rank) }))
}
const FEW = 12

function startPage(): Page {
  const few = kinds().map(({ name, all }) => `<h2>${esc(name)}</h2>${listOf(all.slice(0, FEW))}`).join('')
  return {
    path: '', title: SITE, text: TEXT,
    article: `<h1>${SITE}</h1><p>${TEXT} It covers 1950 to 2100.</p><p><a href="objects/">All ${THINGS.length.toLocaleString('en-US')} objects</a></p>${few}`,
    data: {
      '@context': 'https://schema.org', '@type': 'WebApplication', name: SITE, url: ORIGIN, description: TEXT, applicationCategory: 'EducationalApplication',
      operatingSystem: 'Any', browserRequirements: 'WebGL 2', isAccessibleForFree: true, inLanguage: 'en-US', image: `${ORIGIN}preview.jpg`,
    },
  }
}

const now = () => fromUnix(Date.now() / 1000)
export const pages = () => [startPage(), ...THINGS.map((thing) => pageOf(thing, now()))]
export function pageAt(path: string) {
  const thing = thingAt(path)
  return thing ? pageOf(thing, now()) : startPage()
}
/** The list for the page about all objects. */
export const everything = () => kinds().map(({ name, all }) => `<h2>${esc(name)}</h2>${listOf(all)}`).join('')

/** The page of the app, made to be about something. */
export function fill(index: string, { path, title, text, article, image, data }: Page) {
  let html = index
  const put = (from: RegExp, to: string) => {
    if (!from.test(html)) throw new Error(`index.html has no ${from}`)
    html = html.replace(from, () => to)
  }
  put(/<base href="[^"]*"/, `<base href="${path ? '../' : './'}"`)
  put(/<title>.*<\/title>/, `<title>${esc(title)}</title>`)
  put(/(?<=<meta name="description" content=")[^"]*/, esc(text))
  put(/(?<=<meta property="og:title" content=")[^"]*/, esc(title))
  put(/(?<=<meta property="og:description" content=")[^"]*/, esc(text))
  put(/(?<=<meta property="og:url" content=")[^"]*/, ORIGIN + path)
  put(/(?<=<link rel="canonical" href=")[^"]*/, ORIGIN + path)
  if (image) {
    put(/(?<=<meta property="og:image" content=")[^"]*/, ORIGIN + image)
    put(/(?<=<meta property="og:image:alt" content=")[^"]*/, esc(`${title.split(' | ')[0]} at true scale`))
  }
  put(/<!-- data -->/, `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`)
  put(/<!-- article -->/, article)
  return html
}

export const sitemap = (paths: string[]) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `<url><loc>${ORIGIN}${path}</loc></url>`).join('\n')}
</urlset>
`
