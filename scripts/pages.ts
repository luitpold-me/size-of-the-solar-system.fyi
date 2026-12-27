/**
 * What search engines, language models and browsers without 3D read: a page for everything that has a card, with the
 * same values, sources and notes. The app starts on each of these pages, at what the page is about.
 */
import { existsSync, readFileSync } from 'node:fs'
import { aboutOf, type About } from '../src/about.ts'
import { ROUTES, SITE, THINGS, addressOf, routeAt, thingAt, type Route, type Thing } from '../src/addresses.ts'
import { BODIES, info, isProbe, moonsOf, starOf, type BodyId } from '../src/bodies.ts'
import manifest from '../src/data/ephemeris.json' with { type: 'json' }
import type { Curve } from '../src/ephemeris.ts'
import { SOURCES, absence, sourceUrl, type Fact, type Note, type SourceId } from '../src/facts.ts'
import { momentsOf } from '../src/moments.ts'
import { ROW } from '../src/row.ts'
import { orbitOf, spanOf } from '../src/orbits.ts'
import { readStars, starCurves } from '../src/stars.ts'
import { LY_KM, SolarSystem } from '../src/system.ts'
import { formatKm, sig } from '../src/units.ts'
import { RANGE, fromUnix, toUnix } from '../src/time.ts'
import { allCurves } from './curves.ts'

export const ORIGIN = 'https://size-of-the-solar-system.fyi/'
/** The same as in the imprint. */
const PERSON = {
  '@type': 'Person', '@id': `${ORIGIN}#person`, name: 'Luitpold-Alexander Zollorsch', url: 'https://luitpold.me/', email: 'hi@lui.vn',
  sameAs: ['https://lui.vn/', 'https://github.com/luitpold-me'],
}
/** Search engines show this name above their results. Every page belongs to it. */
const WEBSITE = { '@type': 'WebSite', '@id': `${ORIGIN}#website`, name: SITE, url: ORIGIN }
const TEXT = 'The solar system at true scale, in your browser. Nothing is enlarged, and every value has a source.'

const read = (path: string) => new Uint8Array(readFileSync(path)).buffer
const table = readStars(read('src/data/stars.bin'), read('src/data/distances.bin'))
const system = new SolarSystem(new Map<string, Curve>([...allCurves(), ...starCurves(table)]))

/** What lies after it was planned when JPL was asked. */
const known = fromUnix(Date.parse(manifest.retrieved) / 1000)

const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** For the middle of a sentence. Names and months keep their capital letter. */
const lower = (text: string) => (/^(Kuiper |[A-Z][a-z]+( [A-Z]| \d|$))/.test(text) && text.includes(' ') && !/^(About|Beyond|Between|From) /.test(text) ? text : text.replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase()))
const day = (t: number) => new Date(toUnix(t) * 1000).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' })
/** Quick moons are elsewhere an hour later, so a day alone would not say enough. */
const minute = (t: number) => `${day(t)}, at ${new Date(toUnix(t) * 1000).toISOString().slice(11, 16)} UTC`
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
  /** The moment its values are for, if they are those of now. */
  asOf?: number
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

/** Some moments from the whole time it is there. */
function momentsIn(id: Thing['id']) {
  const [orbit, body] = [orbitOf(id), asBody(id)]
  const span = orbit ? spanOf(orbit) : body ? system.span(body) : RANGE
  const [start, end] = [Math.max(span.start, RANGE.start), Math.min(span.end, RANGE.end)]
  return [0.01, 0.21, 0.47, 0.76, 0.99].map((share) => start + share * (end - start)).filter((t) => !body || system.exists(body, t))
}

function pageOf(thing: Thing, today: number): Page {
  const { id } = thing
  const body = asBody(id)
  // For exactly the minute that the page names.
  const t = fromUnix(Math.floor(toUnix(momentOf(id, today)) / 60) * 60)
  const about: About = aboutOf(id, t, system, table)
  // Only what is the same all along goes without a date.
  const others = momentsIn(id).map((when) => aboutOf(id, when, system, table).facts)
  const stays = (f: Fact, i: number): boolean => {
    // This one belongs to the value before it.
    if (f.label === 'Give or take') return stays(about.facts[i - 1], i - 1)
    return others.every((then) => then.some((g) => g.label === f.label && g.value === f.value))
  }
  const lasting = about.facts.filter(stays)
  const dated = about.facts.filter((f) => !lasting.includes(f))

  const sources = new Sources(body)
  const article = `${about.name} on Wikipedia`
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
    part(`On ${minute(t)}`, rows(dated)),
    about.more ? part(about.more.title, rows(about.more.facts)) : '',
    part('Moments of its flight', moments.length ? `<dl>${moments.map((m) => {
      const more = [...(m.t > known ? ['planned'] : []), ...(m.within ? [`within ${formatKm(m.within)}`] : [])].join(', ')
      return `<div><dt>${esc(m.text)}${more ? `, ${more}` : ''}</dt><dd>${day(m.t)}</dd></div>`
    }).join('')}</dl>${paragraph([{ text: 'Distances count from the surface or the clouds.', source: ['horizons', 'pck', 'wikipedia', ...moments.flatMap((m) => m.source ?? [])] }])}` : ''),
    part('Good to know', [...gone, ...about.notes].map(paragraph).join('')),
    body ? part(body === 'sgra' ? 'Stars around it' : 'Moons', moonsOf(body).length ? listOf(moonsOf(body).map(info)) : '') : '',
    `<p>${around.join(' ')}</p>`,
  ]
  const all = [...sources.list.map((s) => (s.url === about.wikipedia ? { ...s, label: article } : s)), ...(about.wikipedia && !sources.list.some((s) => s.url === about.wikipedia) ? [{ url: about.wikipedia, label: article }] : [])]
  parts.push(part('Sources', `<ol>${all.map((s) => `<li><a href="${esc(s.url)}">${esc(s.label)}</a></li>`).join('')}</ol>`))

  // As many values as search engines show.
  const far = body && starOf(body) ? ` about ${sig(system.distance(body, 'earth', t) / LY_KM, 2)} light-years from Earth` : ''
  let text = `${about.name}, ${lower(about.kind.split(': ')[0])}${far}${lasting.length ? '' : `, on ${minute(t)}`}`
  const end = '. At true scale, with sources.'
  for (const [i, f] of (lasting.length ? lasting : dated).filter((f) => f.value !== 'Not measured yet' && !(far && ['From Earth', 'Give or take'].includes(f.label))).entries()) {
    const more = `${i ? ', ' : ': '}${lower(f.label)}${/\d$/.test(f.label) ? ':' : ''} ${f.value.replace(/^(A|About|After|Between|From|In|Less|Magnitude|Too|Up) /, (word) => word.toLowerCase())}`
    if (text.length + more.length + end.length > 158) break
    text += more
  }
  const twins = THINGS.some((x) => x.name === thing.name && x.id !== id)
  const image = `previews/${addressOf(id)}.jpg`
  const path = `${addressOf(id)}/`
  const property = (f: Fact, on?: string) => ({ '@type': 'PropertyValue', name: f.label, value: f.value, ...(on ? { description: `On ${on}` } : {}) })
  return {
    path, title: `${about.name}${twins ? ` (${lower(thing.kind)})` : ''} | ${SITE}`, text: text + end, article: parts.join(''), ...(existsSync(`public/${image}`) ? { image } : {}),
    ...(dated.length && momentOf(id, today) === today ? { asOf: t } : {}),
    data: {
      '@context': 'https://schema.org', '@type': 'WebPage', name: about.name, url: ORIGIN + path, description: text + end, inLanguage: 'en-US',
      isPartOf: WEBSITE,
      about: { '@type': 'Thing', name: about.name, description: about.kind, ...(about.wikipedia ? { sameAs: about.wikipedia } : {}) },
      mainEntity: {
        '@type': 'Dataset', name: `Values of ${about.name}`, description: text + end, isAccessibleForFree: true,
        variableMeasured: [...lasting.map((f) => property(f)), ...dated.map((f) => property(f, minute(t))), ...(about.more?.facts ?? []).map((f) => property(f))],
        citation: all.map((s) => s.url),
        creator: { '@type': PERSON['@type'], '@id': PERSON['@id'], name: PERSON.name, url: PERSON.url },
        // The values belong to many sources. This names the terms of each.
        license: `${ORIGIN}credits.txt`,
      },
    },
  }
}

/** The planets side by side, and the tours: the text of each stop, for today. */
function routePage({ address, name, guide }: Route, today: number): Page {
  const sources = new Sources(null)
  const path = `${address}/`
  const parts = guide
    ? guide.stops.map((stop) => {
      const probe = guide.probe && stop.passes ? momentsOf(guide.probe, system).find((m) => m.near === stop.passes)!.t : today
      const about = THINGS.find((x) => x.id === stop.about)
      return `<h2>${esc(stop.title)}</h2><p>${esc(stop.text(system, probe))}${sources.cite(stop.source)}</p>${about ? `<p>${to(about.id, about.name)}</p>` : ''}`
    })
    : [`<dl>${ROW.map(({ id }) => {
      const size = aboutOf(id, today, system, table).facts.find((f) => f.label.startsWith('Diameter'))!
      return `<div><dt>${to(id, info(id).name)}</dt><dd>${esc(size.value)}${sources.cite(size.source)}</dd></div>`
    }).join('')}</dl>`]
  const text = guide ? `${guide.about}. A tour with ${guide.stops.length} stops through the solar system at true scale, with sources.` : 'The Sun and the planets side by side, at their true sizes and tilts. Only the distances between them are left out.'
  return {
    path, title: `${name} | ${SITE}`, text,
    article: [`<h1>${esc(name)}</h1><p>${esc(text)}</p>`, ...parts, `<p>See it in <a href="./">the solar system at true scale</a>, or pick from <a href="objects/">everything there is to see</a>.</p>`,
      `<h2>Sources</h2><ol>${sources.list.map((s) => `<li><a href="${esc(s.url)}">${esc(s.label)}</a></li>`).join('')}</ol>`].join(''),
    data: { '@context': 'https://schema.org', '@type': 'WebPage', name, url: ORIGIN + path, description: text, inLanguage: 'en-US', isPartOf: WEBSITE, citation: sources.list.map((s) => s.url) },
  }
}

/** Everything by its kind, best known first. */
function kinds() {
  const groups = new Map<string, Thing[]>()
  for (const thing of THINGS) {
    const { kind } = thing
    const name = thing.id === 'sun' ? 'Sun and planets' : {
      Planet: 'Sun and planets', 'Dwarf planet': 'Dwarf planets', Asteroid: 'Asteroids and other small bodies', 'Kuiper belt object': 'Asteroids and other small bodies', Star: 'Stars', Constellation: 'Constellations',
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
    article: `<h1>${SITE}</h1><p>${TEXT} It covers 1950 to 2100.</p><p><a href="objects/">All ${THINGS.length.toLocaleString('en-US')} objects</a></p><ul>${ROUTES.map(({ address, name }) => `<li><a href="${address}/">${esc(name)}</a></li>`).join('')}</ul>${few}`,
    data: {
      '@context': 'https://schema.org',
      '@graph': [
        { ...WEBSITE, description: TEXT, inLanguage: ['en-US', 'vi'], publisher: { '@id': PERSON['@id'] } },
        {
          '@type': 'WebApplication', name: SITE, url: ORIGIN, description: TEXT, applicationCategory: 'EducationalApplication', operatingSystem: 'Any',
          browserRequirements: 'WebGL 2', isAccessibleForFree: true, inLanguage: ['en-US', 'vi'], image: `${ORIGIN}preview.jpg`,
          isPartOf: { '@id': WEBSITE['@id'] }, author: { '@id': PERSON['@id'] },
        },
        PERSON,
      ],
    },
  }
}

const now = () => fromUnix(Date.now() / 1000)
export const pages = () => [startPage(), ...ROUTES.map((route) => routePage(route, now())), ...THINGS.map((thing) => pageOf(thing, now()))]
export function pageAt(path: string) {
  const [thing, route] = [thingAt(path), routeAt(path)]
  return thing ? pageOf(thing, now()) : route ? routePage(route, now()) : startPage()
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

/** Only pages with values of now name a date. The others stay the same from one build to the next. */
export const sitemap = (pages: Pick<Page, 'path' | 'asOf'>[]) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(({ path, asOf }) => `<url><loc>${ORIGIN}${path}</loc>${asOf === undefined ? '' : `<lastmod>${new Date(toUnix(asOf) * 1000).toISOString().slice(0, 16)}Z</lastmod>`}</url>`).join('\n')}
</urlset>
`
