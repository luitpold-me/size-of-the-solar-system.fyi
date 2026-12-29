import { BODIES, type BodyId } from './bodies.ts'
import { Dots, type Frame, type SolarScene } from './scene.ts'
import { orbitKm, physical, sub, type SolarSystem } from './system.ts'

/** Width of a typical orbit on the screen, px. Below the first, the dots would only be a smudge around their planet. */
const WIDE = [60, 160]
/** Height of the view, as a share of a typical orbit. Below the first, the few dots left would pass for stars. */
const CLOSE = [0.3, 0.8]
/** Turns per second, from which on nobody can follow them. */
const FAST = 0.45
const LIGHT = 0.6
/** After a jump in time, every moon has to come from far away. Those that take longer than this, ms, follow in the next frames. */
const PATIENCE = 6

const between = ([from, to]: number[], x: number) => Math.max(0, Math.min(1, Math.log(x / from) / Math.log(to / from)))
const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]

/** The moons whose size nobody has measured: dots around their planets, each at its place at this moment. */
export class SmallMoons {
  private readonly planets: { id: BodyId; moons: BodyId[]; km: number; days: number; dots: Dots }[]
  private readonly system: SolarSystem
  private frame: Frame | null = null

  constructor(scene: SolarScene, system: SolarSystem) {
    this.system = system
    const moons = BODIES.filter((b) => b.dot && b.parent)
    this.planets = [...new Set(moons.map((b) => b.parent!))].map((id) => {
      const own = moons.filter((b) => b.parent === id).map((b) => b.id)
      const dots = new Dots(own.length)
      scene.add(dots)
      return { id, moons: own, km: middle(own.map(orbitKm)), days: middle(own.map((m) => physical(m)!.orbitDays!)), dots }
    })
  }

  /**
   * `width` tells how many pixels something that many km wide around a planet has on the screen, `pace` is in days per
   * second, and `fade` is the share of a change to make in this frame.
   */
  draw(t: number, on: boolean, pace: number, width: (planet: BodyId, km: number) => number, fade: number, f: Frame) {
    this.frame = f
    const { focus, basis: { right, up, forward } } = f
    const begin = performance.now()
    for (const { id, moons, km, days, dots } of this.planets) {
      const goal = on && Math.abs(pace) / days < FAST ? LIGHT * between(WIDE, width(id, 2 * km)) * between(CLOSE, f.height / km) : 0
      const light = dots.light + (goal - dots.light) * fade
      dots.light = light < 0.01 && goal === 0 ? 0 : light
      if (!dots.light) continue
      const from = sub(this.system.anchor(moons[0], t), focus)
      let i = 0
      for (; i < moons.length && performance.now() - begin < PATIENCE; i++) {
        const p = this.system.curve(moons[i]).position(t)
        const [x, y, z] = [p[0] + from[0], p[1] + from[1], p[2] + from[2]]
        dots.places[i * 3] = x * right[0] + y * right[1] + z * right[2]
        dots.places[i * 3 + 1] = x * up[0] + y * up[1] + z * up[2]
        dots.places[i * 3 + 2] = x * forward[0] + y * forward[1] + z * forward[2]
      }
      dots.count = i
    }
  }

  /** Until they are drawn again. */
  hide() {
    for (const { dots } of this.planets) dots.light = 0
  }

  /** The dot nearest to a point, both within `reach`. All in halves of the screen's height, from the middle of the view. */
  nearest(x: number, y: number, reach: number) {
    let best: BodyId | undefined
    if (!this.frame) return best
    const { k, height } = this.frame
    for (const { moons, dots: { light, places, count } } of this.planets) {
      if (light < LIGHT / 4) continue
      for (let i = 0; i < count; i++) {
        const half = (height / 2) * (1 + places[i * 3 + 2] * k)
        const away = half > 0 ? Math.hypot(places[i * 3] / half - x, places[i * 3 + 1] / half - y) : Infinity
        if (away < reach) [best, reach] = [moons[i], away]
      }
    }
    return best
  }
}
