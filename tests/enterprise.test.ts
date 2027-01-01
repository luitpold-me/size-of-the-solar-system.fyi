import { expect, test } from 'vitest'
import { BODIES } from '../src/bodies.ts'
import { ENTERPRISE, towardNewYork } from '../src/enterprise.ts'
import { SOURCES } from '../src/facts.ts'
import { axesOf, hasPoles } from '../src/rotation.ts'
import { dot, length, scale, unit } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const at = (date: string) => fromUnix(Date.parse(date) / 1000)
/** How high the Sun stands above New York, in degrees. */
const sunOver = (t: number) => (Math.asin(dot(towardNewYork(t, system), unit(scale(system.position('earth', t), -1)))) * 180) / Math.PI

test('the view turns to New York', () => {
  expect(length(towardNewYork(at('2026-12-31T12:00Z'), system))).toBeCloseTo(1, 10)
  for (const [day, tilt] of [['2026-06-21', 23.44], ['2026-12-21', -23.44]] as const) {
    // Worked out here: 74° west is 4 h 56 min behind Greenwich, and a clock is off from the Sun by about 2 minutes on both days.
    const noon = at(`${day}T16:56Z`)
    const minutes = Array.from({ length: 121 }, (_, i) => i - 60)
    const highest = minutes.reduce((a, b) => (sunOver(noon + b / 1440) > sunOver(noon + a / 1440) ? b : a))
    expect(Math.abs(highest), day).toBeLessThanOrEqual(4)
    // At noon on a solstice, the height depends only on the latitude and on the tilt of Earth.
    expect(sunOver(noon), day).toBeCloseTo(90 - 40.76 + tilt, 0)
  }
  for (const id of ENTERPRISE.source) expect(SOURCES[id]).toBeDefined()
})

test('only what has known poles gets the line through them', () => {
  for (const id of ['sun', 'earth', 'moon', 'uranus', 'pluto', 'bennu', 'titan'] as const) expect(hasPoles(id), id).toBe(true)
  // They tumble, or nobody knows, or it is a spacecraft.
  for (const id of ['hyperion', 'nix', 'voyager1', 'sedna', 'sgra'] as const) expect(hasPoles(id), id).toBe(false)
  for (const { id, kind } of BODIES) if (kind === 'Planet') expect(hasPoles(id), id).toBe(true)
  // The layer says so about Pluto. Its north goes by the way it turns, and that of the planets by the north of the Sun.
  const t = at('2026-12-31T12:00Z')
  for (const [id, up] of [['sun', 1], ['earth', 1], ['venus', 1], ['uranus', 1], ['pluto', -1]] as const) expect(Math.sign(axesOf(id, t, system)[2][2]), id).toBe(up)
})
