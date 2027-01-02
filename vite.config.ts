import { readFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { gzip, gzipSync } from 'node:zlib'
import { defineConfig, runnerImport, type Plugin } from 'vite'
import { version } from './package.json' with { type: 'json' }
import { LIVE } from './src/set-files.ts'

/** Gives every object its page, see scripts/pages.ts. It needs the modules of the app, so Vite has to load it. */
const load = () => runnerImport<typeof import('./scripts/pages.ts')>('./scripts/pages.ts', { logLevel: 'error' }).then(({ module }) => module)
let loaded: ReturnType<typeof load> | undefined
const pages: Plugin = {
  name: 'pages',
  enforce: 'post',
  /** While developing, only the page somebody asks for. */
  transformIndexHtml: {
    order: 'pre',
    async handler(html, { server, originalUrl }) {
      if (!server) return
      const { everything, fill, pageAt } = await (loaded ??= load())
      return html.includes('<!-- article -->') ? fill(html, pageAt(originalUrl?.split(/[?#]/)[0] ?? '')) : html.replace('<!-- list -->', everything)
    },
  },
  async generateBundle(_, bundle) {
    const { everything, fill, pages, sitemap } = await load()
    const html = (name: string) => {
      const file = bundle[name]
      if (file?.type !== 'asset') throw new Error(`${name} is missing.`)
      return file
    }
    const list = html('objects/index.html')
    list.source = String(list.source).replace('<!-- list -->', everything)
    const index = String(html('index.html').source)
    const all = pages()
    for (const page of all) {
      if (page.path) this.emitFile({ type: 'asset', fileName: `${page.path}index.html`, source: fill(index, page) })
      else html('index.html').source = fill(index, page)
    }
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap([...all, { path: 'objects/' }]) })
  },
}

/** What is on main can be ahead of the site, so its pages lead to the docs of their own version. */
const docs: Plugin = { name: 'docs', transformIndexHtml: (html) => html.replaceAll('/blob/main/docs/', `/blob/v${version}/docs/`) }

/** Tells the service worker which files there are. */
const offline: Plugin = {
  name: 'offline',
  enforce: 'post',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter((name) => name.startsWith('assets/'))
    const mapOf = (name: string) => /^assets\/(.+)-(\d+)-[^/]+\.webp$/.exec(name)
    const smallest = new Map<string, number>()
    for (const map of files.map(mapOf)) if (map) smallest.set(map[1], Math.min(smallest.get(map[1]) ?? Infinity, Number(map[2])))
    const isLarge = (name: string) => {
      // Few people fly up close to all spacecraft or to Saturn's rings, meet more than some of the faint stars, or switch on the satellites.
      if (name.startsWith('assets/craft-') || /^assets\/(dots|signs|motion|naked|satellites|rings-fine|(tile|hip|hd)-\d+)-[^/]+\.bin$/.test(name)) return true
      const map = mapOf(name)
      return map !== null && Number(map[2]) > smallest.get(map[1])!
    }
    for (const file of Object.values(bundle)) if (file.type === 'chunk' && /data:(application|image\/webp)/.test(file.code)) throw new Error(`The site's own security policy refuses to load what is packed into ${file.fileName}.`)
    const worker = bundle['sw.js']
    if (worker?.type !== 'chunk') throw new Error('The service worker is missing.')
    worker.code = worker.code
      .replace(/\bNEEDED\b/, () => JSON.stringify(files.filter((name) => !isLarge(name))))
      .replace(/\bLARGE\b/, () => JSON.stringify(files.filter(isLarge)))
      .replace(/\bDAILY\b/, () => JSON.stringify(Object.values(LIVE)))
  },
}

/**
 * Compresses the files with the paths, because servers leave files alone that they do not know. They are not stored that way:
 * git would have to keep all of a compressed file again after every small change. While developing, the app gets them compressed, too.
 */
const PATHS = ['src/data/ephemeris-first.bin', 'src/data/ephemeris-rest.bin']
const packed: Plugin = {
  name: 'packed',
  configureServer({ middlewares }) {
    middlewares.use(async (req, res, next) => {
      const [address, query = ''] = (req.url ?? '').split('?')
      const path = PATHS.find((file) => address === `/${file}`)
      // With "import" behind it, this is the module that only says where the file is.
      if (!path || /\bimport\b/.test(query)) return next()
      try {
        // Quickly rather than well, because every test asks for both.
        const file = await promisify(gzip)(await readFile(path), { level: 1 })
        res.setHeader('Content-Type', 'application/octet-stream')
        res.setHeader('Cache-Control', 'no-cache')
        res.end(file)
      } catch (error) {
        next(error)
      }
    })
  },
  generateBundle(_, bundle) {
    for (const path of PATHS) {
      const file = Object.values(bundle).find((x) => x.type === 'asset' && x.originalFileNames.includes(path))
      if (file?.type !== 'asset') throw new Error(`${path} is missing.`)
      file.source = gzipSync(file.source, { level: 9 })
    }
  },
}

/** Leaves out the second version of satellite.js, as machine code, which nothing here uses. It is five times as large as the first one. */
const lean: Plugin = {
  name: 'lean',
  enforce: 'pre',
  resolveId: (id, from) => (id === './wasm/index.js' && from?.includes('/satellite.js/') ? '\0nothing' : null),
  load: (id) => (id === '\0nothing' ? 'export {}' : null),
}

export default defineConfig({
  // Works at any address, also in a folder.
  base: './',
  plugins: [lean, packed, pages, docs, offline],
  worker: { plugins: () => [lean] },
  build: {
    // Small files would be packed into the code. The security policy in public/.htaccess does not let them be fetched from there.
    assetsInlineLimit: (file) => (/\.(bin|webp)$/.test(file) ? false : undefined),
    // The licenses of three.js and others ask that their text comes along with every copy.
    license: { fileName: 'licenses.txt' },
    rolldownOptions: {
      input: { index: 'index.html', objects: 'objects/index.html', imprint: 'imprint/index.html', privacy: 'privacy/index.html', missing: '404.html', sw: 'src/service-worker.ts' },
      // A service worker needs an address that never changes, above everything it looks after.
      output: { entryFileNames: ({ name }) => (name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') },
    },
  },
})
