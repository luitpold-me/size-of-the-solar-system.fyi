import { MADE } from './accents.ts'
import { meetSatellite, type BodyId } from './bodies.ts'
import orbiters from './data/orbiters.json'
import satelliteFile from './data/satellites.bin?url'
import type { SetsMeta, Vec3 } from './ephemeris.ts'
import { Cloud, DOT, type Frame, type SolarScene } from './scene.ts'
import type { Answer, Order } from './satellite-worker.ts'
import { LIVE, STEPS_PER_DAY, readSwarm, type Swarm } from './set-files.ts'
import { AHEAD, Sets, lastsFor } from './sets.ts'
import { AU_KM, learn, physical, type SolarSystem } from './system.ts'
import { fromUnix } from './time.ts'

/** Dots show where things are. Up close they would pass for stars, and from afar they are only a smudge around Earth. Heights of the view, km. */
const CLOSE = [300, 1500]
const WIDE = [4e5, 1.2e6]
/** Farther from Earth, nothing of them is in view. */
const AWAY = 2e6
/** From so many seconds per second on, nobody could follow them. */
export const FAST = 3600
/** Before the day of the list, some of them were elsewhere, or not launched yet. In days. */
const BEFORE = 2
/** For how many steps a state may be carried on until the next one arrives. */
const PATIENCE = 3
/** Typical gap between two of them where most are, km, and the most light that all dots together give to a crowded place. */
const GAP = 210
const CROWD = 0.6
const LIGHT = 0.8

/** Whether a link asks for one of them, like `sat-900`. */
export const isListed = (link: string) => /(?:^#?|[=&/])sat-\d/.test(link)

/** As somebody types it, without spaces and dashes. */
const typed = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

const between = ([from, to]: number[], x: number) => Math.max(0, Math.min(1, Math.log(x / from) / Math.log(to / from)))

/** All active satellites but those that have a marker: dots, each at its place at this moment. */
export class Satellites {
  private readonly cloud: Cloud
  private readonly system: SolarSystem
  private readonly heard: (lost: boolean) => void
  private coming: Promise<void> | null = null
  private done = () => {}
  private worker: Worker | null = null
  private wanted = NaN
  private file: ArrayBuffer | null = null
  private swarm: Swarm | null = null
  private typed: string[] | null = null
  /** The number of each that has a card by now. */
  private readonly met = new Set<number>()
  private state: Float32Array | null = null
  private frame: Frame | null = null
  private center: Vec3 = [0, 0, 0]
  private t = NaN
  /** When the list was made, days since J2000. */
  made = NaN
  count = 0
  /** After a failed download, nothing happens until somebody asks again. */
  lost = false
  /** Whether the view is one in which they can be seen. */
  near = false

  constructor(scene: SolarScene, system: SolarSystem, heard: (lost: boolean) => void) {
    this.system = system
    this.heard = heard
    this.cloud = new Cloud(0, 0, MADE)
    scene.add(this.cloud)
  }

  /** Loads them, whether anybody wants to see all of them or not. Ends in any case, and `here` says how. */
  load() {
    return (this.coming ??= new Promise<void>((done) => {
      this.done = done
      this.begin()
    }))
  }
  private begin() {
    this.lost = false
    this.worker = new Worker(new URL('./satellite-worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ('failed' in data) this.failed()
      else if ('file' in data) this.arrived(data.file)
      else {
        this.state = data.state
        this.cloud.set(data.state, data.step / STEPS_PER_DAY)
      }
    }
    this.worker.onerror = () => this.failed()
    const { href } = new URL(import.meta.env.BASE_URL, document.baseURI)
    this.ask({ live: new URL(LIVE.satellites, href).href, own: new URL(satelliteFile, document.baseURI).href, made: orbiters.made, unit: AU_KM })
  }
  private ask(order: Order) {
    this.worker!.postMessage(order)
  }
  private failed() {
    this.worker?.terminate()
    this.worker = null
    this.lost = true
    this.coming = null
    this.done()
    this.heard(true)
  }
  private arrived(file: ArrayBuffer) {
    this.file = file
    const [made, count] = new Float64Array(file, 0, 2)
    this.made = fromUnix(made)
    this.count = count
    this.cloud.resize(count, physical('earth')!.gm! * 86400 ** 2 / AU_KM ** 3)
    this.done()
    this.heard(false)
  }

  get here() {
    return this.file !== null
  }
  /** From when to when there is anything to say about where they are. */
  get start() {
    return this.made - BEFORE
  }
  get end() {
    return this.made + AHEAD
  }

  /** Until they are drawn again. */
  hide() {
    this.near = false
    if (this.frame) this.cloud.draw(this.t, 0, 1, this.frame, this.center)
  }

  /** `aids` is how much light they have, 0 to 1, `rate` in seconds per second, and `kmPerPx` the scale at Earth. */
  draw(t: number, aids: number, rate: number, height: number, kmPerPx: number, fade: number, f: Frame, center: Vec3) {
    this.frame = f
    this.center = center
    this.t = t
    this.near = height < WIDE[1] && Math.hypot(center[0] - f.focus[0], center[1] - f.focus[1], center[2] - f.focus[2]) < AWAY
    if (aids > 0 && this.near && !this.coming && !this.lost) this.load()
    const shown = aids > 0 && this.near && height > CLOSE[0] && this.here && t >= this.start && t <= this.end && Math.abs(rate) < FAST
    if (shown) {
      const step = Math.round(t * STEPS_PER_DAY)
      if (step !== this.wanted) this.ask({ step })
      this.wanted = step
    }
    const ready = Math.abs(t - this.cloud.at) * STEPS_PER_DAY < PATIENCE
    const share = (Math.LN2 / Math.PI) * ((DOT * kmPerPx) / GAP) ** 2
    const crowd = Math.min(1, 1 - (1 - CROWD) ** (1 / share))
    const light = shown && ready ? LIGHT * aids * crowd * between(CLOSE, height) * (1 - between(WIDE, height)) : 0
    this.cloud.draw(t, light, ready ? fade : 1, f, center)
  }

  /** The dot nearest to a point, both within `reach`, unless Earth is in front of it. All in halves of the screen's height, from the middle of the view. */
  nearest(x: number, y: number, reach: number): BodyId | undefined {
    const { frame, state, center, cloud } = this
    if (!frame || !state || cloud.light < LIGHT / 8) return
    const { k, height, focus, basis: { right, up, forward } } = frame
    const [[rx, ry, rz], [ux, uy, uz], [fx, fy, fz]] = [right, up, forward]
    const days = this.t - cloud.at
    const gm = physical('earth')!.gm! * 86400 ** 2 / AU_KM ** 3
    const [wide] = physical('earth')!.radii!
    const to = [0, 1, 2].map((i) => center[i] - focus[i])
    const along = (d: Vec3) => to[0] * d[0] + to[1] * d[1] + to[2] * d[2]
    const [ex, ey, ez] = [along(right), along(up), along(forward)]
    /** Where the eye is, in the same directions. Without perspective, all looks are parallel. */
    const eye = k ? -1 / k : -Infinity
    const ground = (wide / AU_KM) ** 2
    let best = -1
    for (let i = 0; i < state.length; i += 6) {
      const [sx, sy, sz] = [state[i], state[i + 1], state[i + 2]]
      const square = sx * sx + sy * sy + sz * sz
      // Those that have no orbit anymore wait inside of Earth.
      if (square < ground) continue
      // For the few minutes since the last step, a parabola is good to some km.
      const fall = 1 - (gm * days * days) / (2 * square * Math.sqrt(square))
      const px = (sx * fall + state[i + 3] * days) * AU_KM
      const py = (sy * fall + state[i + 4] * days) * AU_KM
      const pz = (sz * fall + state[i + 5] * days) * AU_KM
      const vz = px * fx + py * fy + pz * fz
      const half = (height / 2) * (1 + (vz + ez) * k)
      if (half <= 0) continue
      const vx = px * rx + py * ry + pz * rz
      const vy = px * ux + py * uy + pz * uz
      const [dx, dy] = [(vx + ex) / half - x, (vy + ey) / half - y]
      const away = Math.sqrt(dx * dx + dy * dy)
      if (away >= reach || this.hidden(vx, vy, vz, ex, ey, ez, eye, wide)) continue
      best = i / 6
      reach = away
    }
    if (best < 0) return
    const id = this.meet(best)
    // In its last minutes, the dot can be there a moment longer.
    return this.system.exists(id, this.t) ? id : undefined
  }
  /** Whether Earth stands between the eye and a point, which is given from the middle of Earth. */
  private hidden(x: number, y: number, z: number, ex: number, ey: number, ez: number, eye: number, wide: number) {
    // The way from the point to the eye.
    let [dx, dy, dz] = eye === -Infinity ? [0, 0, -1] : [-ex - x, -ey - y, eye - ez - z]
    const long = Math.hypot(dx, dy, dz)
    ;[dx, dy, dz] = [dx / long, dy / long, dz / long]
    const nearest = -(x * dx + y * dy + z * dz)
    if (nearest <= 0 || (eye !== -Infinity && nearest >= long)) return false
    return Math.hypot(x + dx * nearest, y + dy * nearest, z + dz * nearest) < wide
  }

  /** Gives one of them a card, and all that comes with it. */
  private meet(place: number): BodyId {
    const { numbers, names, launches, sets } = (this.swarm ??= readSwarm(this.file!))
    const number = numbers[place]
    const id = `sat-${number}` as BodyId
    if (this.met.has(number)) return id
    this.met.add(number)
    const set = sets[place]
    const [, year, launch] = /^(\d{4})-(\d{3})/.exec(launches[place]) ?? []
    meetSatellite({ id, number, name: names[place], ...(year && { launch: { year: Number(year), number: Number(launch) } }) })
    learn(id, { orbitDays: 1 / set.turns, from: {} })
    const meta: SetsMeta = { id, target: String(number), center: '500@399', kind: 'sets', offset: 0, count: 1, days: 1 / set.turns, start: Math.min(this.start, set.epoch), end: set.epoch + lastsFor(set), measured: set.epoch, worstKm: NaN, typicalKm: NaN }
    this.system.add(id, new Sets(meta, [set]), 'earth')
    return id
  }
  /** Those whose name has something in it, or whose number it is. The ones that begin with it come first. Nothing is loaded for that. */
  find(query: string) {
    const asked = typed(query)
    if (asked.length < 3 || !this.file) return []
    const { names, numbers } = (this.swarm ??= readSwarm(this.file))
    this.typed ??= names.map(typed)
    const hits: { id: string; name: string; kind: string; at: number }[] = []
    this.typed.forEach((name, i) => {
      const at = String(numbers[i]) === asked ? -1 : name.indexOf(asked)
      if (at >= 0 || String(numbers[i]) === asked) hits.push({ id: `sat-${numbers[i]}`, name: names[i], kind: 'Satellite', at: Math.min(at, 1) })
    })
    return hits.sort((a, b) => a.at - b.at)
  }
  /** One of them by its short name, like `sat-900`. */
  known(link: string): BodyId | undefined {
    const number = Number(/^sat-(\d{1,9})$/.exec(link)?.[1] ?? NaN)
    if (Number.isNaN(number) || !this.file) return
    const place = (this.swarm ??= readSwarm(this.file)).numbers.indexOf(number)
    return place < 0 ? undefined : this.meet(place)
  }
}
