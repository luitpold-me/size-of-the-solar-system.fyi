import manifest from './data/swarm.json'
import swarmFile from './data/swarm.bin?url'
import type { GroupId } from './groups.ts'
import { PARTS } from './parts.ts'
import { Cloud, DOT, type Frame, type SolarScene } from './scene.ts'
import { EPOCH, stepAt } from './swarm.ts'
import type { Answer, Order } from './swarm-worker.ts'

/**
 * For how many days a state may be carried on along plain ellipses, until the next one arrives. In half a year,
 * Jupiter moves an asteroid by less than a million km, a pixel of the whole belt.
 */
const PATIENCE = 180
/**
 * Dots show where things are in the solar system. Close to a planet or a moon they would only look like stars that
 * nobody can see from there, so they fade out between these heights of the view, km.
 */
const CLOSE = [2e7, 1e8]
/**
 * Each dot is far larger than what it stands for. Where all of them are in view, they would fill a space that is empty,
 * so they get faint between these widths of the view, km: from the asteroid belt to the whole system.
 */
const WIDE = [2.5e9, 9e9]
const FAINT = 0.3
/** The most light that all dots together give to a crowded place. */
const CROWD = 0.45
/** The least light of a dot. With less, it would fall below the smallest of the 256 steps of a screen and vanish. */
const LEAST = 0.014

/** All small bodies: asks the worker for the right step and draws what has arrived. */
export class Belts {
  private readonly clouds: Cloud[]
  private readonly say: () => void
  private worker: Worker | null = null
  private wanted = NaN
  private chosen: GroupId | null = null
  private lost = false

  constructor(scene: SolarScene, failed: () => void) {
    this.say = failed
    this.clouds = PARTS.map(({ count }) => new Cloud(count, manifest.sun))
    for (const c of this.clouds) scene.add(c)
  }

  private ask(order: Order) {
    this.worker!.postMessage(order)
  }

  private failed() {
    this.worker?.terminate()
    this.worker = null
    this.lost = true
    this.say()
  }

  private begin() {
    this.wanted = NaN
    this.worker = new Worker(new URL('./swarm-worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ('failed' in data) this.failed()
      else this.clouds[data.part].set(data.state, EPOCH + data.step * manifest.step)
    }
    this.worker.onerror = () => this.failed()
    this.ask({ file: new URL(swarmFile, document.baseURI).href })
  }

  /** Until they are drawn again. */
  hide() {
    for (const c of this.clouds) c.mesh.visible = false
  }

  /**
   * `chosen` is the group whose card is open, `strength` how much of their light they have, 0 to 1, `height` what the view shows at its focus and `kmPerPx` its scale at the
   * distance of the Sun, and `fade` the share of a change to make in this frame.
   */
  draw(t: number, on: boolean, chosen: GroupId | null, strength: number, height: number, kmPerPx: number, fade: number, f: Frame) {
    // Opening a card is a new try after a failed download.
    if (chosen && chosen !== this.chosen) this.lost = false
    this.chosen = chosen
    if ((on || chosen) && !this.lost) {
      if (!this.worker) this.begin()
      const step = stepAt(t, manifest.step)
      if (step !== this.wanted) this.ask({ step })
      this.wanted = step
    }
    const between = ([from, to]: number[], x: number) => Math.max(0, Math.min(1, Math.log(x / from) / Math.log(to / from)))
    const near = between(CLOSE, height)
    const quiet = 1 - (1 - FAINT) * between(WIDE, kmPerPx * Math.min(innerWidth, innerHeight))
    this.clouds.forEach((cloud, i) => {
      const { group, flatGapKm } = PARTS[i]
      const ready = Math.abs(t - cloud.at) < PATIENCE
      // Half of all dots spread by chance have a neighbor closer than the gap: this many lie on one spot of the screen.
      const share = (Math.LN2 / Math.PI) * ((DOT * kmPerPx) / flatGapKm) ** 2
      const crowd = Math.min(1, 1 - (1 - CROWD) ** (1 / share))
      const light = !ready || !(on || chosen === group) ? 0 : strength * near * Math.max(LEAST, crowd * (chosen === group ? 1 : (chosen ? 0.35 : 0.6) * quiet))
      cloud.draw(t, light, ready ? fade : 1, f)
    })
  }
}
