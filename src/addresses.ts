/** The address of everything that has a card: /saturn/, /voyager-1/, /orion/. And of the row of sizes, the route planner, and the tours. */
import { BODIES, SPOTS } from './bodies.ts'
import { BORDERS } from './borders.ts'
import { FIGURES } from './figures.ts'
import { GROUPS } from './groups.ts'
import { GUIDES, type Guide } from './guides.ts'
import { RING_PARTS } from './ring-parts.ts'
import { FIVES } from './spots.ts'
import { VISTAS } from './vistas.ts'
import { tr } from './words.ts'

export const SITE = 'Size of the Solar System'
export const THINGS = [...BODIES, ...GROUPS, ...BORDERS, ...VISTAS, ...FIGURES, ...RING_PARTS, ...FIVES, ...SPOTS]
export type Thing = (typeof THINGS)[number]

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f’'ʻ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const BY_ADDRESS = new Map<string, Thing>()
const ADDRESSES = new Map<string, string>()
for (const thing of THINGS) {
  const name = plain(thing.key)
  // A few share their name: Atlas is a moon and a star.
  const address = BY_ADDRESS.has(name) ? `${name}-${plain(thing.kind)}` : name
  BY_ADDRESS.set(address, thing)
  ADDRESSES.set(thing.id, address)
}

/** Looks further, among what has no page of its own. */
let further: (address: string) => Thing | undefined = () => undefined
export const lookFurther = (look: typeof further) => { further = look }

export const addressOf = (id: Thing['id']) => ADDRESSES.get(id)!
const lastOf = (path: string) => path.split('/').findLast((part) => part) ?? ''
/** What a path like /saturn/ is about. */
export const thingAt = (path: string) => BY_ADDRESS.get(lastOf(path)) ?? further(lastOf(path))

/** The planets side by side, the route planner, or a tour. */
export type Route = { address: string; name: string; guide: Guide | null }
export const ROUTES: Route[] = [{ address: 'sizes', name: tr('Sizes of the planets'), guide: null }, { address: 'route', name: tr('Route planner'), guide: null }, ...GUIDES.map((guide) => ({ address: guide.address, name: guide.name, guide }))]
export const routeAt = (path: string) => ROUTES.find(({ address }) => address === lastOf(path))
