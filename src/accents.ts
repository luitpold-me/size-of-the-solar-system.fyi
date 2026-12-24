import { TRACES, type TraceId } from './arms.ts'
import { BODIES, type BodyId } from './bodies.ts'
import { BORDERS, type BorderId } from './borders.ts'
import { FIGURES, type FigureId } from './figures.ts'
import { GROUPS, type GroupId } from './groups.ts'
import { ORBITS, type OrbitId } from './orbits.ts'
import { physical } from './system.ts'
import { VISTAS, type VistaId } from './vistas.ts'

/** The two warm colors of the interface, for light and for what people built. The same values are in style.css. */
const LIGHT = '#ffd2ba'
const MADE = '#ff7d6b'

/** How strongly the measured colors are told apart, and how light they all come out. */
const STRENGTH = 3
const LUMINANCE = 0.42
const luminance = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const encode = (c: number) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.min(1, c) ** (1 / 2.4) - 0.055))

/** The measured hue of a body as a color for lines and dots. What was never measured is a neutral gray. */
export function accent(color = [1, 1, 1]) {
  const whole = luminance(color)
  const strong = color.map((c) => (c / whole) ** STRENGTH)
  const light = LUMINANCE / luminance(strong)
  return `#${strong.map((c) => encode(c * light).toString(16).padStart(2, '0')).join('')}`
}

/** One color per object for its orbit, dot and name. These are guides: the bodies themselves keep their true colors. */
export const ACCENTS = Object.fromEntries([
  ...BODIES.map(({ id, look }) => [id, look === 'star' || look === 'hole' ? LIGHT : look === 'probe' ? MADE : accent(physical(id)?.color)]),
  ...[...GROUPS, ...BORDERS, ...TRACES].map(({ id }) => [id, accent()]),
  ...ORBITS.map(({ id }) => [id, MADE]),
  ...[...VISTAS, ...FIGURES].map(({ id }) => [id, LIGHT]),
]) as Record<BodyId | GroupId | OrbitId | BorderId | FigureId | VistaId | TraceId, string>
