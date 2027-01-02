import { readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { everything, fill, pageAt, pages, sitemap } from '../scripts/pages.ts'
import { ROUTES, THINGS, addressOf, thingAt } from '../src/addresses.ts'
import { readSwarm } from '../src/set-files.ts'
import { readView } from '../src/share.ts'

const index = readFileSync('index.html', 'utf8')
const all = pages()

/** Stars without a name have no page, only their number. */
const numbered = new Set((JSON.parse(readFileSync('src/data/catalog.json', 'utf8')) as { stars: number[][] }).stars.map(([, hip]) => `#hip-${hip}`))
/** Neither have satellites, only theirs. */
const swarm = readSwarm(new Uint8Array(gunzipSync(readFileSync('src/data/satellites.bin'))).buffer)

describe('addresses', () => {
  test('everything has one of its own that leads back to it', () => {
    for (const { id } of THINGS) {
      expect(addressOf(id)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(thingAt(`/${addressOf(id)}/`)?.id).toBe(id)
    }
    // Links to them are out there, so they must not change.
    expect(['saturn', 'voyager1', 'star-atlas', 'atlas', 'figure-hya', 'sgra', 'galaxy', 'iss'].map((id) => addressOf(id as 'saturn')))
      .toEqual(['saturn', 'voyager-1', 'atlas-star', 'atlas', 'hydra-constellation', 'sagittarius-a', 'milky-way', 'iss'])
    // Files and pages of the site.
    for (const { address } of ROUTES) expect(thingAt(address)).toBeUndefined()
    expect(ROUTES.map(({ address }) => address)).toEqual(['sizes', 'route', 'eight-planets-and-pluto', 'how-big-is-it', 'four-planets-in-twelve-years', 'moons-worth-a-visit', 'what-constellations-really-are', 'the-sky-in-a-million-years'])
    for (const taken of ['assets', 'live', 'objects', 'previews', 'imprint', 'privacy', '', '/']) expect(thingAt(taken)).toBeUndefined()
  })

  test('a link can name things by their address', () => {
    expect(readView('#at=voyager-1&view=top&km=4e7&turn=0,90&card=hydra-constellation')).toMatchObject({ at: 'voyager1', card: 'figure-hya' })
    // A constellation is no place to travel with.
    expect(readView('#at=orion&view=top&km=4e7&turn=0,90')).toBeNull()
  })
})

describe('pages', () => {
  test('each has its own title and words of a fitting length', () => {
    expect(all).toHaveLength(THINGS.length + ROUTES.length + 1)
    expect(new Set(all.map((p) => p.title)).size).toBe(all.length)
    for (const { path, text } of all) {
      expect(text.length, path).toBeGreaterThan(50)
      expect(text.length, path).toBeLessThanOrEqual(160)
      expect(text, path).not.toMatch(/undefined|NaN|null|\bseptember|\bjuly/)
    }
  })

  test('names in the middle of a title keep their capital letters, and articles do not', () => {
    const titles = all.map((p) => p.title).join('\n')
    expect(titles).toContain('(Earth and the Moon)')
    expect(titles).toContain('(the Sun and Earth)')
    expect(titles).not.toMatch(/\((The|earth) /)
  })

  test('every value names a source, and every link leads somewhere', () => {
    const paths = new Set(['./', 'objects/', ...all.map((p) => p.path)])
    for (const { path, article } of [...all, { path: 'objects/', article: everything() }]) {
      expect(article, path).not.toMatch(/undefined|NaN/)
      for (const [, href] of article.matchAll(/href="([^"]+)"/g)) expect(href.startsWith('https://') || paths.has(href), `${path}: ${href}`).toBe(true)
      // The moments of a flight name their sources together, below them.
      for (const [, value] of article.replace(/<h2>Moments of its flight<\/h2><dl>.*?<\/dl>/, '').matchAll(/<dd>(.*?)<\/dd>/g)) expect(value, path).toContain('<sup>')
    }
  })

  test('what changes with time names its date, and what does not stands above it', () => {
    const { article } = pageAt('/saturn/')
    const [lasting, dated] = article.split(/<h2>On [A-Z][a-z]+ \d+, \d{4}, at \d\d:\d\d UTC<\/h2>/)
    expect(lasting).toContain('120,536 km')
    expect(lasting).not.toContain('From Earth')
    expect(dated).toContain('From Earth')
    // These look the same for years, and are different all the same.
    for (const [path, label] of [['voyager-1', 'Speed relative to the Sun'], ['eris', 'Speed around the Sun'], ['daphnis', 'From Saturn'], ['r34', 'From Sagittarius A*']]) {
      expect(pageAt(`/${path}/`).article.split(/<h2>On /)[1], path).toContain(label)
    }
    // A mission that is over has the values of its last day, and says how it ended.
    const cassini = pageAt('/cassini/').article
    expect(cassini).toMatch(/<h2>On September 15, 2017, at \d\d:\d\d UTC<\/h2>/)
    expect(cassini).toContain('burned up in Saturn’s atmosphere')
  })

  test('the page of the app takes in the words', () => {
    const page = pageAt('/europa/')
    const html = fill(index, page)
    expect(html).toContain('<base href="../"')
    expect(html).toContain('<title>Europa | Size of the Solar System</title>')
    expect(html).toContain('<link rel="canonical" href="https://size-of-the-solar-system.fyi/europa/"')
    const data = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)![1])
    expect(data.mainEntity.variableMeasured).toContainEqual({ '@type': 'PropertyValue', name: 'Diameter at the equator', value: '3,125.2 km' })
    expect(data.mainEntity.creator).toMatchObject({ '@type': 'Person', name: expect.any(String), url: expect.stringMatching(/^https:/) })
    expect(data.mainEntity.license).toBe('https://size-of-the-solar-system.fyi/credits.txt')
    expect(fill(index, pageAt('/'))).toContain('<base href="./"')
  })

  test('the examples in llms.txt work', () => {
    const text = readFileSync('public/llms.txt', 'utf8')
    const paths = new Set(['', 'objects/', 'credits.txt', 'sitemap.xml', ...all.map((p) => p.path)])
    for (const [, path, hash] of text.matchAll(/https:\/\/size-of-the-solar-system\.fyi\/([^\s)#]*)(#[^\s)]+)?/g)) {
      expect(paths.has(path), path).toBe(true)
      const satellite = /^#sat-(\d+)$/.exec(hash ?? '')
      if (satellite) expect(swarm.numbers).toContain(Number(satellite[1]))
      else if (hash && !numbered.has(hash)) expect(readView(hash)).not.toBeNull()
    }
  })

  test('the version has notes for its release, and every link in them leads somewhere', () => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
    const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
    expect([lock.version, lock.packages[''].version]).toEqual([version, version])
    const notes = readdirSync('docs/releases')
    expect(notes).toContain(`${version}.md`)
    const paths = new Set(['', 'objects/', 'credits.txt', ...all.map((p) => p.path)])
    for (const file of notes) {
      expect(file).toMatch(/^\d+\.\d+\.\d+\.md$/)
      const text = readFileSync(`docs/releases/${file}`, 'utf8')
      expect(text, file).toMatch(/^\*\*(New|Better)\*\*$/m)
      // The name of the version, if it has one. The workflow "Deploy" makes it part of the title of the release.
      if (/^#/m.test(text)) expect(text, file).toMatch(/^# \S.{1,38}\S\n\n[^#\s]/)
      for (const [, path, hash] of text.matchAll(/https:\/\/size-of-the-solar-system\.fyi\/([^\s)#]*)(#[^\s)]+)?/g)) {
        expect(paths.has(path), `${file}: ${path}`).toBe(true)
        if (hash && !numbered.has(hash)) expect(readView(hash), `${file}: ${hash}`).not.toBeNull()
      }
      // As they were for this version, and not as they are today.
      expect(text, file).toContain(`/blob/v${file.slice(0, -3)}/docs/known-limits.md)`)
    }
  })

  test('the sitemap names a date only where the page has values of now', () => {
    const entries = new Map([...sitemap(all).matchAll(/<url><loc>https:\/\/size-of-the-solar-system\.fyi\/([^<]*)<\/loc>(?:<lastmod>(.*?)<\/lastmod>)?<\/url>/g)].map(([, path, date]) => [path, date]))
    expect(entries.size).toBe(all.length)
    const [day, minute] = entries.get('europa/')!.split('T')
    const heading = `${new Date(day).toLocaleDateString('en-US', { timeZone: 'UTC', dateStyle: 'long' })}, at ${minute.replace('Z', '')} UTC`
    expect(all.find((p) => p.path === 'europa/')!.article).toContain(`<h2>On ${heading}</h2>`)
    // Its values are those of its last day, forever.
    expect(entries.get('cassini/')).toBeUndefined()
    expect(entries.get('orion/')).toBeUndefined()
  })

  test('the start page says what the site is called and who made it', () => {
    const { '@graph': graph } = pageAt('/').data as { '@graph': Record<string, unknown>[] }
    const ids = new Set(graph.map((node) => node['@id']))
    for (const [, id] of JSON.stringify(graph).matchAll(/"(?:publisher|author|isPartOf)":\{"@id":"([^"]+)"\}/g)) expect(ids, id).toContain(id)
    expect(graph.find((node) => node['@type'] === 'WebSite')).toMatchObject({ name: 'Size of the Solar System', url: 'https://size-of-the-solar-system.fyi/' })
    expect(graph.map((node) => node['@type'])).toEqual(['WebSite', 'WebApplication', 'Person'])
  })
})
