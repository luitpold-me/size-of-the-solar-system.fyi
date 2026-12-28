/** Star clusters that people know by name, among the stars around the Sun. */
import list from './data/clusters.json' with { type: 'json' }
import type { Vec3 } from './ephemeris.ts'
import { tr } from './words.ts'

export type ClusterId = `cluster-${string}`
export interface Cluster {
  id: ClusterId
  name: string
  /** The name in English. */
  key: string
  article: string
  /** Its name in catalogs and other names, for the search. */
  also: string
  /** Light-years from the Sun, on ecliptic axes. */
  at: Vec3
  ly: number
  /** So many light-years around its middle are half of its stars. */
  half: number
  /** How many stars were found in it. */
  stars: number
  /** Years. The true age is between them with a chance of two in three. */
  age: [least: number, most: number]
}

export const CLUSTERS = list.map((c) => ({ ...c, id: `cluster-${c.key.toLowerCase().replaceAll(' ', '-')}`, name: tr(c.key) })) as Cluster[]
export const clusterOf = (id: string) => CLUSTERS.find((c) => c.id === id)
