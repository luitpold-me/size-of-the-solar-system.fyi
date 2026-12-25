import { defineConfig, type Plugin } from 'vite'

/** Tells the service worker which files there are. */
const offline: Plugin = {
  name: 'offline',
  enforce: 'post',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter((name) => name.startsWith('assets/'))
    const smallest = new Map<string, number>()
    const mapOf = (name: string) => /^assets\/(.+)-(\d+)-[^/]+\.webp$/.exec(name)
    for (const map of files.map(mapOf)) if (map) smallest.set(map[1], Math.min(smallest.get(map[1]) ?? Infinity, Number(map[2])))
    const isLarge = (name: string) => {
      const map = mapOf(name)
      return map !== null && Number(map[2]) > smallest.get(map[1])!
    }
    const worker = bundle['sw.js']
    if (worker?.type !== 'chunk') throw new Error('The service worker is missing.')
    worker.code = worker.code
      .replace(/\bNEEDED\b/, () => JSON.stringify(files.filter((name) => !isLarge(name))))
      .replace(/\bLARGE\b/, () => JSON.stringify(files.filter(isLarge)))
  },
}

export default defineConfig({
  // Works at any address, also in a folder.
  base: './',
  plugins: [offline],
  build: {
    // The licenses of three.js and others ask that their text comes along with every copy.
    license: { fileName: 'licenses.txt' },
    rolldownOptions: {
      input: { index: 'index.html', sw: 'src/service-worker.ts' },
      // A service worker needs an address that never changes, above everything it looks after.
      output: { entryFileNames: ({ name }) => (name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') },
    },
  },
})
