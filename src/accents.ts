import { BODIES, satelliteOf, type BodyId } from './bodies.ts'
import { ORBITS } from './orbits.ts'

/** Lines, dots and marks are guides, so they are white like the names. The bodies themselves keep their true colors. */
export const PLAIN = '#e8e8e0'
/** What people built is told apart from nature. */
export const MADE = '#d9cf4a'
/** Light on its way, and whatever is active. The same value is in base.css. */
export const SIGNAL = '#f2e205'

const BUILT = new Set<string>([...ORBITS, ...BODIES.filter(({ look }) => look === 'probe')].map(({ id }) => id))
export const accentOf = (id: string) => (BUILT.has(id) || satelliteOf(id as BodyId) ? MADE : PLAIN)
