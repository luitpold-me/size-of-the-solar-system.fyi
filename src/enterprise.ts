import type { SourceId } from './facts.ts'
import { axesOf } from './rotation.ts'
import { add, scale, type SolarSystem } from './system.ts'
import type { Vec3 } from './ephemeris.ts'
import { tr } from './words.ts'

const RAD = Math.PI / 180

/**
 * People look for it, and one of that name is real. It stands in New York, so it has a few words and no place of its own
 * in space, no address, and no mark on the ground.
 */
export const ENTERPRISE = {
  name: 'Enterprise',
  kind: 'Space shuttle',
  also: 'Star Trek Starship USS NCC-1701 Shuttle OV-101',
  text: tr('NASA’s first space shuttle. It flew only in the air, in 1977, and never in space. The view has turned to New York, where it has stood in a museum since 2012. Fans of Star Trek had asked for its name in many letters. Their starship is made up, so it is not on this map.'),
  source: ['enterprise', 'intrepid'] satisfies SourceId[],
}

/** Degrees north and east: the pier on the Hudson. From so far above, more digits would change nothing. */
const [NORTH, EAST] = [40.76, -74]

/** From the center of Earth to the museum. */
export function towardNewYork(t: number, system: SolarSystem): Vec3 {
  const [x, y, z] = axesOf('earth', t, system)
  const flat = add(scale(x, Math.cos(EAST * RAD)), scale(y, Math.sin(EAST * RAD)))
  return add(scale(flat, Math.cos(NORTH * RAD)), scale(z, Math.sin(NORTH * RAD)))
}
