/** The address of everything that has a card: /saturn/, /voyager-1/, /orion/. */
import { BODIES } from './bodies.ts'
import { BORDERS } from './borders.ts'
import { FIGURES } from './figures.ts'
import { GROUPS } from './groups.ts'
import { ORBITS } from './orbits.ts'
import { VISTAS } from './vistas.ts'

export const SITE = 'Size of the Solar System'
export const THINGS = [...BODIES, ...GROUPS, ...ORBITS, ...BORDERS, ...VISTAS, ...FIGURES]
export type Thing = (typeof THINGS)[number]

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f’'ʻ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const BY_ADDRESS = new Map<string, Thing>()
const ADDRESSES = new Map<string, string>()
for (const thing of THINGS) {
  const name = plain(thing.name)
  // A few share their name: Atlas is a moon and a star.
  const address = BY_ADDRESS.has(name) ? `${name}-${plain(thing.kind)}` : name
  BY_ADDRESS.set(address, thing)
  ADDRESSES.set(thing.id, address)
}

export const addressOf = (id: Thing['id']) => ADDRESSES.get(id)!
/** What a path like /saturn/ is about. */
export const thingAt = (path: string) => BY_ADDRESS.get(path.split('/').findLast((part) => part) ?? '')
