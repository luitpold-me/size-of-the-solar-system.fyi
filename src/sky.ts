import * as THREE from 'three'
import { LOST, flowAt, isAges, trust } from './ages.ts'
import { STARS, type BodyId } from './bodies.ts'
import { TAN } from './camera.ts'
import { doubtOf } from './faint-files.ts'
import { DIPPER, FIGURES, linksOf, type FigureId } from './figures.ts'
import { Galaxy } from './galaxy.ts'
import { Band } from './milky-way.ts'
import { closestIn, type Grid } from './grid.ts'
import { lineWidth, material, pixels, type Frame } from './scene.ts'
import { apart, pairOf, partOf } from './pairs.ts'
import { PARSEC_LY, UNMEASURED } from './star-files.ts'
import { NOWHERE, PACE, type StarTable } from './stars.ts'
import type { Vec3 } from './ephemeris.ts'
import { C_KM_S, length, LY_KM, scale, sub } from './system.ts'
import { Trails } from './trails.ts'

/** What has less light than this on the screen does not show. */
const DARK = 0.004
/** Stars that are only a little brighter than those that are left out fade, over so many magnitudes. */
const FADE = 0.5

/** Where a star is in the view, in light-years from the focus. */
const PLACE = /* glsl */ `
uniform vec3 uFocus;   // light-years from the Sun, and what does not fit into 32 bits
uniform vec3 uRest;
uniform mat3 uDrift;   // how a place itself turns into motion, see ages.ts. Nothing between 1950 and 2100
uniform mat3 uPace;    // what to multiply a speed with to get a way
uniform float uAge;    // from km/s of error to what makes a star go, light-years
uniform float uLeast;  // the faintest magnitude that shows
uniform mat3 uTurn;
uniform vec2 uHalfLy;
uniform float uFlat;   // 1: seen like everything else. 0: a sky around the focus
uniform float uBend;   // like uK, per light-year
uniform float uSure;   // light of what has a direction and no place
uniform float uDeep;   // how far before and behind the focus stars are shown, light-years
vec3 seen(vec3 place, vec3 way) { return uTurn * ((place - uFocus) + (uDrift * place + uPace * way - uRest)); }
float sure(vec3 place, vec3 way, float doubt) {
  if (uAge == 0.0) return 1.0;
  return 1.0 - smoothstep(0.8, 1.2, 0.001 * exp(doubt / 8.0) * uAge / length(place + uDrift * place + uPace * way));
}
vec4 project(vec3 v) {
  float w = uFlat + v.z * uBend;
  return vec4(v.xy / uHalfLy + uShift * w, 0.0, w);
}
float shown(vec3 v, vec3 place) {
  return (1.0 - smoothstep(uDeep, 2.0 * uDeep, abs(v.z))) * (dot(place, place) > ${(NOWHERE / 2) ** 2}.0 ? uSure : 1.0);
}`

const VERTEX = /* glsl */ `
in vec3 place;
in vec3 way;
in float doubt;        // how far off its speed may be, a step of doubtOf
#ifdef SWINGS
in vec3 swing;         // from the center of mass to a star of a pair, light-years
#endif
in vec2 look;
uniform float uUnit;   // like uBend, with full perspective
uniform float uGain;
uniform float uLight;
uniform float uWidth;
uniform float uCut;    // stars that give off less light are left out, absolute magnitude
out vec3 vColor;
void main() {
  vec3 v = seen(place, way);
#ifdef SWINGS
  v += uTurn * swing;
#endif
  gl_Position = project(v);
  float parsecs = length(vec3(v.xy * uBend, gl_Position.w)) / uUnit / ${PARSEC_LY.toFixed(7)};
  float magnitude = look.x * 1e-3 + 5.0 * log(max(parsecs, 1e-6) / 10.0) / log(10.0) - uGain;
  float flux = pow(10.0, clamp(-0.4 * (magnitude - 3.0), -9.0, 9.0));   // relative to magnitude 3
  gl_PointSize = uWidth * clamp(1.6 * pow(flux, 0.22), 1.3, 5.0);
  float light = min(1.0, pow(flux, 0.62));
  // B-V to temperature (Ballesteros 2012), then a rough black-body tint between warm and blue white.
  float bv = look.y * 1e-3;
  float kelvin = 4600.0 * (1.0 / (0.92 * bv + 1.7) + 1.0 / (0.92 * bv + 0.62));
  float warm = clamp((6500.0 - kelvin) / 3500.0, 0.0, 1.0);
  float cool = clamp((kelvin - 6500.0) / 9000.0, 0.0, 1.0);
  vec3 tint = look.y > ${UNMEASURED - 1}.0 ? vec3(1.0) : mix(mix(vec3(1.0), vec3(1.0, 0.72, 0.45), warm), vec3(0.68, 0.79, 1.0), cool);
  // The star in focus and its partner stand at their places in every view, and never in the sky around them.
  vColor = tint * light * (dot(v, v) < 1e-4 ? uFlat : uLight) * shown(v, place) * sure(place, way, doubt) * (1.0 - smoothstep(uLeast, uLeast + 0.4, magnitude)) * (1.0 - smoothstep(uCut - ${FADE}, uCut, look.x * 1e-3));
  // What is too faint to show costs nothing.
  if (max(vColor.r, vColor.b) < ${DARK}) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
}`

const FRAGMENT = /* glsl */ `
in vec3 vColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  outColor = vec4(vColor * smoothstep(1.0, 0.35, r), 1.0);
}`

/** Each line of a figure is a thin strip between two stars. */
const LINE_VERTEX = /* glsl */ `
in vec3 position;      // along the line, and to which side
in vec3 a;
in vec3 aWay;
in vec3 b;
in vec3 bWay;
in vec2 doubts;
in vec2 whose;         // number of the figure, and 1 for a line of sight from the Sun, 2 for a line of the part with its own name
uniform float uAll;
uniform float uOne;
uniform float uFull;
uniform float uSight;  // light of the lines from the Sun
uniform float uPart;   // how much that part stands out from the rest of the chosen figure
uniform vec2 uPixels;  // half the canvas
uniform float uLine;
out vec4 vColor;
out float vSide;
// Brings an end that lies behind the eye back to just before it. Counted from the other end, whose numbers are small enough to have digits left.
// Otherwise it could come out on the wrong side, and the line would cross the picture.
vec4 cut(vec4 end, vec4 other) {
  float near = 1e-4 * other.w;
  if (end.w > near || end.w > 1e-4 * length(end.xy)) return end;
  return vec4(other.xy + (end.xy - other.xy) * ((other.w - near) / (other.w - end.w)), 0.0, near);
}
void main() {
  bool chosen = whose.x == uOne;
  bool sight = whose.y == 1.0;
  float stands = mix(1.0, whose.y == 2.0 ? 1.5 : 0.3, uPart);
  float strength = sight ? (chosen ? uSight * uFull : 0.0) : max(uAll * 0.4, chosen ? uFull * stands : 0.0);
  vec3 va = seen(a, aWay);
  vec3 vb = seen(b, bWay);
  vec4 pa = project(va);
  vec4 pb = project(vb);
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (strength < 0.004 || max(pa.w, pb.w) <= 0.0) return;
  if (pa.w < pb.w) pa = cut(pa, pb);
  else pb = cut(pb, pa);
  vec2 from = pa.xy / pa.w * uPixels;
  vec2 to = pb.xy / pb.w * uPixels;
  float px = max(length(to - from), 1e-3);
  vec2 along = (to - from) / px;
  // Stops short of the stars, so that they stay free.
  float gap = min(4.0 * uLine, px * 0.2);
  // One end can be millions of pixels away. Mixed with that, the other one would be rounded, on some devices to the middle of the screen.
  vec2 at = (position.x < 0.5 ? from + along * gap : to - along * gap) + vec2(-along.y, along.x) * position.y * (uLine + 1.0);
  gl_Position = vec4(at / uPixels, 0.0, 1.0);
  vSide = position.y * (uLine + 1.0);
  vec3 color = sight ? vec3(0.95, 0.89, 0.02) : vec3(0.62, 0.62, 0.6);
  // A line to a star without a place would lead nowhere.
  float ends = max(dot(a, a), dot(b, b)) > ${(NOWHERE / 2) ** 2}.0 ? uSure : 1.0;
  vColor = vec4(color, strength * ends * mix(shown(va, a), shown(vb, b), position.x) * min(sure(a, aWay, doubts.x), sure(b, bWay, doubts.y)));
}`

const LINE_FRAGMENT = /* glsl */ `
uniform float uLine;
in vec4 vColor;
in float vSide;
void main() { outColor = vec4(vColor.rgb * vColor.a * clamp(uLine * 0.5 + 0.5 - abs(vSide), 0.0, 1.0), 1.0); }`

const PART = new Set(STARS.filter(({ id }) => DIPPER.includes(id)).map(({ at }) => at))
/** All lines of all figures, and a line of sight from the Sun to each of their stars. */
function linesOf({ place, way, pace, doubt }: StarTable) {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const pairs = FIGURES.flatMap((figure, n) => [
    ...linksOf(figure).map(([from, to]) => [from, to, n, PART.has(from) && PART.has(to) ? 2 : 0]), ...figure.stars.map((to) => [-1, to, n, 1]),
  ])
  const from = (list: Float32Array | Int16Array, i: number) => (i < 0 ? [0, 0, 0] : [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]])
  const add = (name: string, size: number, values: number[]) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), size))
  add('a', 3, pairs.flatMap(([i]) => from(place, i)))
  add('aWay', 3, pairs.flatMap(([i]) => from(way, i)))
  add('b', 3, pairs.flatMap(([, i]) => from(place, i)))
  add('bWay', 3, pairs.flatMap(([, i]) => from(way, i)))
  add('doubts', 2, pairs.flatMap(([i, j]) => [i < 0 ? 0 : doubt?.[i] ?? 0, doubt?.[j] ?? 0]))
  if (pace) {
    add('aPace', 3, pairs.flatMap(([i]) => from(pace, i)))
    add('bPace', 3, pairs.flatMap(([, i]) => from(pace, i)))
  }
  add('whose', 2, pairs.flatMap(([, , n, kind]) => [n, kind]))
  g.instanceCount = pairs.length
  return g
}

const TWINS = STARS.flatMap(({ id, at }) => {
  const pair = pairOf(id)
  return pair ? [{ at, pair, part: partOf(id, pair) }] : []
})

/** A dot of this magnitude is still easy to see. */
const PLAIN = 5.5
/** How much light a star gives off, by its absolute magnitude in thousandths, from the least one that a table can have. */
const POWER = Float32Array.from({ length: 65536 }, (_, i) => 10 ** (-0.4e-3 * (i - 32768)))
/** A star in view: its number, where it is, and how bright. */
interface Shining { at: number; x: number; y: number; shine: number }
/** A picture, in light-years. `least` is the light of the faintest star that is easy to see: its power over the square of its distance. */
export interface Sight { f: Frame; deep: number; out: number; move: Move; half: number; bend: number; least: number }
/** How places and speeds turn into places at a moment. `bends`: over millions of years, when a place alone makes a difference, too. */
interface Move { t: number; years: number; bends: boolean; /** Three rows for a place, without the place itself, and then three for a speed. */ rows: number[] }
/** As dim as this, a star can just be seen with the naked eye. */
const EYE = 6.5
/** Hears of a star, how far it is from the eye, and how bright, and answers how bright the next ones have to be. */
type Tell = (at: number, x: number, y: number, away: number, shine: number) => number
/** From here to ten times as far from the Sun, the faint stars light up, light-years. */
const NEAR_LY = 0.3
/** Farther than any star, light-years. */
const DEEP = 1e9

/**
 * The stars at their places. A map view sees along parallel lines, and with those the sky would be a single point, so
 * inside the solar system it shows them as they stand in the sky around the focus instead. On the way out, one fades into the other.
 */
export class Sky {
  readonly mesh = new THREE.Group()
  readonly galaxy = new Galaxy()
  private readonly band: Band
  private readonly table: StarTable
  private readonly places: Pass
  private readonly sky: Pass
  /** The stars that only binoculars show. In the counting here, they come after all others. */
  private faint: { pass: Pass; table: StarTable; grid: Grid } | null = null
  private readonly lone: { pass: Pass; star: { table: StarTable; at: number } | null } = {
    pass: new Pass(starsOf({ place: new Float32Array(3), way: new Int16Array(3), look: new Int16Array(2), count: 1 }), null), star: null,
  }
  /** How strongly they shine, from 0 to 1. */
  private faintLight = 0
  /** How far the stars of pairs are from their center of mass, light-years, and when. */
  private readonly swing: THREE.BufferAttribute
  private swingTime = NaN
  private readonly trails: Trails
  private move: Move = { t: NaN, years: 0, bends: false, rows: [] }
  /** Whether somebody travels through time among the stars. Then all of them are there in the sky of the Sun, too, because a faint one can come close, but only what the eye can see. */
  ages = false
  /** How strongly their ways up to there show, from 0 to 1. */
  trail = 0
  /** The last picture that was drawn. */
  private last: { t: number; f: Frame } | null = null
  /** What shines in it. Only worked out when somebody points at something. */
  private inView: { most: number; lit: boolean; t: number; f: Frame; stars: Shining[] } | null = null

  constructor(table: StarTable, picture: (name: string) => Promise<THREE.Texture>) {
    this.table = table
    this.band = new Band(picture)
    const g = starsOf(table)
    this.swing = new THREE.BufferAttribute(new Float32Array(table.count * 3), 3)
    g.setAttribute('swing', this.swing)
    const lines = linesOf(table)
    this.places = new Pass(g, lines)
    this.sky = new Pass(g, lines)
    this.trails = new Trails(PLACE, table, this.places.own)
    this.mesh.add(this.band.mesh, this.galaxy.mesh, this.trails.mesh, this.lone.pass.points)
    for (const { points, lines } of [this.places, this.sky]) this.mesh.add(points, lines!)
  }

  /** From now on, there are many more. `order` has those first that give off the most light. */
  addFaint(table: StarTable, grid: Grid, order: Uint32Array) {
    const pass = new Pass(starsOf(table), null, { order: new THREE.BufferAttribute(order, 1), look: table.look })
    this.faint = { pass, table, grid }
    this.mesh.add(pass.points)
  }
  /** One of them that shows even while the others do not, because somebody has chosen it. */
  private setLone(star: { table: StarTable; at: number } | null) {
    if (star === this.lone.star) return
    this.lone.star = star
    if (!star) return
    const { place, way, look } = star.table
    const own = { place: place.slice(star.at * 3, star.at * 3 + 3), way: way.slice(star.at * 3, star.at * 3 + 3), look: look.slice(star.at * 2, star.at * 2 + 2) }
    for (const [name, values] of Object.entries(own)) {
      const kept = this.lone.pass.points.geometry.getAttribute(name) as THREE.BufferAttribute
      kept.set(values)
      kept.needsUpdate = true
    }
  }
  /** The motion of some of them is known now. */
  moveFaint(from: number, count: number) {
    const { way } = this.faint!.pass
    way.addUpdateRange(from * 3, count * 3)
    way.needsUpdate = true
  }
  /**
   * Whether somebody travels through millions of years. That takes the finer speeds. At all other times, the same ones count as on the cards,
   * or a dot would stand beside its globe.
   */
  travel(on: boolean) {
    this.ages = on
    if (on) this.trails.renew(this.table)
    this.places.travel(on, this.table)
    this.faint?.pass.travel(on, this.faint.table)
  }
  private speedsOf({ pace, way }: StarTable): Int16Array | Float32Array {
    return (this.ages && pace) || way
  }
  /** What to calculate with for a moment. */
  private moveAt(t: number): Move {
    if (this.move.t === t) return this.move
    const { years, place, pace } = flowAt(t)
    return this.move = { t, years, bends: isAges(t), rows: [...place.map((x, i) => x - Number(i % 4 === 0)), ...pace.map((x) => x * PACE)] }
  }
  /** Where a star is, light-years from the Sun. */
  private placeAt(table: StarTable, at: number, { rows: m }: Move): Vec3 {
    const [place, way] = [table.place, this.speedsOf(table)]
    const i = at * 3
    const [x, y, z, u, v, w] = [place[i], place[i + 1], place[i + 2], way[i], way[i + 1], way[i + 2]]
    return [
      x + (m[0] * x + m[1] * y + m[2] * z + m[9] * u + m[10] * v + m[11] * w),
      y + (m[3] * x + m[4] * y + m[5] * z + m[12] * u + m[13] * v + m[14] * w),
      z + (m[6] * x + m[7] * y + m[8] * z + m[15] * u + m[16] * v + m[17] * w),
    ]
  }
  /** Whether nobody can say any more where one of them is, so far from the Sun by then. */
  private isLost({ doubt, place }: StarTable, at: number, years: number, ly: number) {
    return trust(doubtOf(doubt?.[at] ?? 0) / C_KM_S, years, ly) < 0.5 || Math.abs(place[at * 3]) + Math.abs(place[at * 3 + 1]) + Math.abs(place[at * 3 + 2]) > NOWHERE / 2
  }
  /** Which of the faint ones a number in the counting here means. */
  faintAt(at: number) {
    return this.faint && at >= this.table.count ? at - this.table.count : undefined
  }

  /** How the stars look in a frame. */
  private look(f: Frame) {
    const unit = Math.max(f.k, (2 * TAN) / f.height)
    // How far the eye is from the Sun. In a map view, how far it would have to be to see as much.
    const eye = length(sub(f.focus, scale(f.basis.forward, 1 / unit)))
    const share = (km: number) => Math.max(0, Math.min(1, Math.log10(km / 1e12)))
    const perspective = Math.min(1, f.k / unit)
    return {
      unit, eye, perspective, out: share(eye), real: Math.max(perspective ** 4, share(1 / unit)), gain: Math.max(0, Math.log10(eye / LY_KM / 100)) * 4,
      // A map sees along parallel lines, and would put a star a thousand light-years below next to our neighbors. So it shows a cube.
      deep: f.height / 2 / LY_KM + DEEP * perspective ** 4,
    }
  }

  /** Where the brightest stars with a name are on the screen, seen from here: right and up in half heights of the view. */
  brightest(t: number, f: Frame, most: number, wanted: (star: (typeof STARS)[number]) => boolean) {
    const { unit, real, deep } = this.look(f)
    const found: { id: BodyId; x: number; y: number; magnitude: number }[] = []
    if (real < 0.5) return found
    const { look } = this.table
    const swing = this.swing.array
    const move = this.moveAt(t)
    const { right, up, forward } = f.basis
    const [fx, fy, fz] = [f.focus[0] / LY_KM, f.focus[1] / LY_KM, f.focus[2] / LY_KM]
    const [half, bend, whole] = [f.height / 2 / LY_KM, f.k * LY_KM, unit * LY_KM]
    for (const star of STARS) {
      const { at } = star
      const here = this.placeAt(this.table, at, move)
      const x = here[0] + swing[at * 3] - fx
      const y = here[1] + swing[at * 3 + 1] - fy
      const z = here[2] + swing[at * 3 + 2] - fz
      const depth = x * forward[0] + y * forward[1] + z * forward[2]
      const w = 1 + depth * bend
      if (w <= 0 || Math.abs(depth) > deep * 1.5) continue
      const h = x * right[0] + y * right[1] + z * right[2]
      const v = x * up[0] + y * up[1] + z * up[2]
      const sx = h / half / w
      const sy = v / half / w
      if (Math.abs(sx) > f.aspect * 1.5 || Math.abs(sy) > 1.5 || !wanted(star)) continue
      const magnitude = look[at * 2] / 1000 + 5 * Math.log10(Math.max(1e-6, Math.hypot(h * bend, v * bend, w) / whole / PARSEC_LY) / 10)
      if (found.length === most && magnitude >= found[most - 1].magnitude) continue
      if (move.bends && this.isLost(this.table, at, move.years, length(here))) continue
      const i = found.findIndex((o) => o.magnitude > magnitude)
      found.splice(i < 0 ? found.length : i, 0, { id: star.id, x: sx, y: sy, magnitude })
      if (found.length > most) found.pop()
    }
    return found
  }

  /**
   * The star that shines closest to a point, both within `reach`, whether it has a name or not. All in halves of the screen's
   * height, from the middle of the view. Only the brightest `most` in view count, or from far out, every point would be next to one.
   */
  nearest(x: number, y: number, reach: number, most: number, counts: (at: number) => boolean) {
    if (!this.last || this.look(this.last.f).real < 0.5) return
    const { last: { t, f }, inView: old } = this
    const lit = this.faintLight > 0.5
    // While somebody only points around, all stars stay where they are.
    if (!old || old.most !== most || old.lit !== lit || !isStill(old, { t, f })) this.inView = { most, lit, t, f, stars: this.shining(t, f, Math.ceil(most)) }
    let best: number | undefined
    for (const star of this.inView!.stars) {
      const away = Math.hypot(star.x - x, star.y - y)
      if (away < reach && counts(star.at)) [best, reach] = [star.at, away]
    }
    return best
  }

  /** The stars on the screen that are easy to see, of all tables, but no more than the brightest `most`. */
  private shining(t: number, f: Frame, most: number, lit = this.faintLight > 0.5) {
    const found: Shining[] = []
    const sight = this.sightOf(t, f)
    let { least } = sight
    const brightest = () => {
      found.sort((a, b) => b.shine - a.shine)
      if (found.length > most) found.length = most
    }
    const tell: Tell = (at, x, y, _, shine) => {
      found.push({ at, x, y, shine })
      if (found.length < 4 * most) return least
      brightest()
      return least = found[most - 1].shine
    }
    this.through(this.table, 0, this.swing.array, sight, 0, this.table.count, least, tell)
    if (this.faint && lit) this.through(this.faint.table, this.table.count, null, sight, 0, this.faint.table.count, least, tell)
    brightest()
    return found
  }

  /** How many stars show, of all tables. */
  get count() {
    return this.table.count + (this.faint && this.faintLight > 0.5 ? this.faint.table.count : 0)
  }
  /** Tells about those stars that are easy to see on the screen, from one place in the counting here to another. */
  survey(sight: Sight, from: number, to: number, tell: (at: number, x: number, y: number, away: number) => void) {
    const { count } = this.table
    const each: Tell = (at, x, y, away) => { tell(at, x, y, away); return sight.least }
    if (from < count) this.through(this.table, 0, this.swing.array, sight, from, Math.min(to, count), sight.least, each)
    if (to > count && this.faint) this.through(this.faint.table, count, null, sight, Math.max(0, from - count), to - count, sight.least, each)
  }
  /** Where one of them is in a picture, if it is easy to see there. */
  spot(at: number, sight: Sight) {
    let spot: { x: number; y: number } | null = null
    if (at < this.count) this.survey(sight, at, at + 1, (_, x, y) => { spot = { x, y } })
    return spot as { x: number; y: number } | null
  }
  /** Where it is, km from the Sun. */
  positionOf(at: number, t: number): Vec3 {
    const [table, i] = at < this.table.count ? [this.table, at] : [this.faint!.table, at - this.table.count]
    return scale(this.placeAt(table, i, this.moveAt(t)), LY_KM)
  }

  /** What the search for stars has to know about a picture. */
  sightOf(t: number, f: Frame): Sight {
    const { unit, deep, gain, out, real } = this.look(f)
    return {
      f, deep, out, move: this.moveAt(t), half: f.height / 2 / LY_KM, bend: f.k * LY_KM,
      least: real < 0.5 ? Infinity : 10 ** (-0.4 * (PLAIN + gain)) / (10 * PARSEC_LY * unit * LY_KM) ** 2,
    }
  }
  /** Goes through a part of a table, and tells about those stars on the screen that shine more than `least`. The answer is how much the next ones have to. */
  private through(table: StarTable, base: number, swing: ArrayLike<number> | null, { f, deep, out, move, half, bend }: Sight, from: number, to: number, least: number, tell: Tell) {
    const { place, look } = table
    const way = this.speedsOf(table)
    const { bends, rows: [ax1, ax2, ax3, ay1, ay2, ay3, az1, az2, az3, bx1, bx2, bx3, by1, by2, by3, bz1, bz2, bz3] } = move
    const [rx, ry, rz] = f.basis.right
    const [ux, uy, uz] = f.basis.up
    const [ax, ay, az] = f.basis.forward
    const [fx, fy, fz] = [f.focus[0] / LY_KM, f.focus[1] / LY_KM, f.focus[2] / LY_KM]
    // There can be hundreds of thousands, so whatever is too faint has to drop out before anything else is calculated.
    for (let at = from, i = from * 3; at < to; at++, i += 3) {
      const px = place[i], py = place[i + 1], pz = place[i + 2], wx = way[i], wy = way[i + 1], wz = way[i + 2]
      let x = px - fx + bx1 * wx
      let y = py - fy + by2 * wy
      let z = pz - fz + bz3 * wz
      if (bends) {
        x += ax1 * px + ax2 * py + ax3 * pz + bx2 * wy + bx3 * wz
        y += ay1 * px + ay2 * py + ay3 * pz + by1 * wx + by3 * wz
        z += az1 * px + az2 * py + az3 * pz + bz1 * wx + bz2 * wy
      }
      if (swing) {
        x += swing[i]
        y += swing[i + 1]
        z += swing[i + 2]
      }
      const depth = x * ax + y * ay + z * az
      const w = 1 + depth * bend
      const far = (x * x + y * y + z * z - depth * depth) * bend * bend + w * w
      const shine = POWER[look[at * 2] + 32768] / far
      if (shine < least || w <= 0 || Math.abs(depth) > deep * 1.5) continue
      const right = (x * rx + y * ry + z * rz) / half / w
      const up = (x * ux + y * uy + z * uz) / half / w
      if (Math.abs(right) > f.aspect * 1.5 || Math.abs(up) > 1.5) continue
      // Those that are only a direction are gone out here.
      if (out > 0.5 && Math.abs(px) + Math.abs(py) + Math.abs(pz) > NOWHERE / 2) continue
      if (bends && this.isLost(table, at, move.years, Math.hypot(x + fx, y + fy, z + fz))) continue
      // A map has no eye, so there it is the distance from the middle.
      least = tell(base + at, right, up, bend ? Math.sqrt(far) / bend : Math.hypot(x, y, z), shine)
    }
  }

  /** The star closest to a point in space, km from the Sun, if it is within `reach` light-years. Only between 1950 and 2100. */
  closest(t: number, [x, y, z]: readonly number[], reach: number) {
    const { place, way, count } = this.table
    const years = (t / 365.25) * PACE
    const [px, py, pz] = [x / LY_KM, y / LY_KM, z / LY_KM]
    let best: number | undefined
    let least = reach * reach
    for (let at = 0; at < count; at++) {
      const i = at * 3
      const dx = place[i] + way[i] * years - px
      const dy = place[i + 1] + way[i + 1] * years - py
      const dz = place[i + 2] + way[i + 2] * years - pz
      const far = dx * dx + dy * dy + dz * dz
      if (far < least) [best, least] = [at, far]
    }
    // Until 2100, even the fastest of those move by less than half of what `reach` ever is.
    const other = this.faint && this.faintLight && closestIn(this.faint.grid, this.faint.table.place, [px, py, pz], Math.sqrt(least))
    return other ? count + other.at : best
  }

  /** Moves the stars of pairs along. In a minute they come about 1,000 km far, less than the shader can tell apart at light-years. */
  private turnPairs(t: number) {
    if (Math.abs(t - this.swingTime) < 1 / 1440 || (isAges(t) && isAges(this.swingTime))) return
    this.swingTime = t
    this.swing.clearUpdateRanges()
    for (const { at, pair, part } of TWINS) {
      // How often they have circled each other after a million years, nobody can say.
      const [x, y, z] = isAges(t) ? [0, 0, 0] : apart(pair, t)
      this.swing.setXYZ(at, (x * part) / LY_KM, (y * part) / LY_KM, (z * part) / LY_KM)
      this.swing.addUpdateRange(at * 3, 3)
    }
    this.swing.needsUpdate = true
  }

  /** `all` is the strength of the lines of all figures, `chosen` the one that stands out by `full`, and `part` how much a part of it does. `band` is whether the Milky Way shows from inside, `galaxy` whether it does from outside, with or without `lines`. */
  draw(t: number, f: Frame, all: number, chosen: FigureId | null, full: number, part: number, band: boolean, galaxy: boolean, marks: boolean, lines: boolean, strong: string[] = [], faint = 0, lone: { table: StarTable; at: number } | null = null) {
    this.last = { t, f }
    const { unit, eye, perspective, out, real, gain, deep } = this.look(f)
    const move = this.moveAt(t)
    this.turnPairs(t)
    const dots = lineDots()
    // The sky of the planets has only what the eye can see there. The others light up on the way to the nearest stars.
    const gone = smooth(Math.log10(eye / LY_KM / NEAR_LY))
    this.galaxy.set(f, sub(f.focus, scale(f.basis.forward, 1 / unit)), galaxy ? 1 : 0, marks, lines ? 1 : 0, strong)
    // The stars we know best would outshine the middle of the galaxy.
    const quiet = 1 - 0.8 * this.galaxy.shown
    this.faintLight = this.faint ? faint * (this.ages ? 1 : gone) : 0
    const least = this.ages ? EYE + 30 * gone : 100
    for (const pass of [this.places, this.sky, this.lone.pass, this.faint?.pass]) if (pass) pass.least = least
    this.places.set(f, move, 1, f.k * LY_KM, unit * LY_KM, [(f.height / 2 / LY_KM) * f.aspect, f.height / 2 / LY_KM], gain, real * quiet, 1 - out, deep, dots, Math.max(real, out) > 0.004)
    this.setLone(lone)
    // A journey through time may bring each of them close.
    const cut = this.ages ? Infinity : faintest(eye / LY_KM, quiet, gain)
    this.faint?.pass.thin(cut)
    // The one that somebody has chosen stays, also where others like it are left out.
    const isOut = lone !== null && lone.table.look[lone.at * 2] / 1000 > cut - FADE / 2
    for (const [pass, light] of [[this.faint?.pass, this.faintLight], [this.lone.pass, lone ? Math.max(0, (this.ages ? 1 : gone) - (isOut ? 0 : this.faintLight)) : 0]] as const) {
      pass?.set(f, move, 1, f.k * LY_KM, unit * LY_KM, [(f.height / 2 / LY_KM) * f.aspect, f.height / 2 / LY_KM], gain, real * quiet * light, 1, deep, dots, real * light > 0.004)
    }
    this.sky.set(f, move, 0, 1, 1, [TAN * f.aspect, TAN], 0, 0.4 * (1 - real), 1 - out, DEEP, dots)
    // A map is no view of the sky: there, a cloud of stars would look like something between the planets.
    this.band.set(f, band ? perspective ** 4 : 0, eye / LY_KM, move.bends ? move.years : 0)
    this.trails.set(f, move.years, this.trail * real)
    const one = FIGURES.findIndex((figure) => figure.id === chosen)
    // Seen from next to the Sun, they would only cross the picture.
    this.places.figures(all * real, one, full * real, out * 0.35, part)
    this.sky.figures(all * (1 - real) * 0.6, one, full * (1 - real), 0, part)
  }
}

/** What the graphics chip has to know about stars. */
function starsOf({ place, way, look, count, doubt }: Pick<StarTable, 'place' | 'way' | 'look' | 'count' | 'doubt'>) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('place', new THREE.BufferAttribute(place, 3))
  g.setAttribute('way', new THREE.BufferAttribute(way, 3))
  g.setAttribute('look', new THREE.BufferAttribute(look, 2))
  g.setAttribute('doubt', new THREE.BufferAttribute(doubt ?? new Uint8Array(count), 1))
  g.setDrawRange(0, count)
  return g
}
/** Between two pictures so little apart, no star moves by more than a small part of a pixel. */
const STILL_DAYS = 30
/** The last digits tremble while nothing moves. */
const isAbout = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.abs(b)
const isSame = (a: Frame, b: Frame) => isAbout(a.k, b.k) && isAbout(a.height, b.height) && a.aspect === b.aspect && length(sub(a.focus, b.focus)) < 1e-4 * b.height &&
  (['right', 'up', 'forward'] as const).every((way) => length(sub(a.basis[way], b.basis[way])) < 1e-6)
export const isStill = (a: { t: number; f: Frame }, b: { t: number; f: Frame }) => Math.abs(a.t - b.t) <= STILL_DAYS && isSame(a.f, b.f)
const smooth = (x: number) => { const y = Math.max(0, Math.min(1, x)); return y * y * (3 - 2 * y) }

/** From here on, all stars together are a small spot, too bright for a screen with or without the weaker ones. At the second distance it has to do with the brightest. In light-years. */
const SPOT = [24_000, 120_000]
/**
 * The absolute magnitude of the weakest stars to draw from so far away. At first, it leaves out only what is too dark to show anyway.
 * Then it goes up slowly, so that no star comes or goes at once.
 */
export function faintest(away: number, light: number, gain: number) {
  if (away < SPOT[0]) return Infinity
  // What the shader does, backward. Some stars are closer than the Sun, and look up to one magnitude brighter for that.
  const dark = 3 - (2.5 * Math.log10(DARK / light)) / 0.62 + gain - 5 * Math.log10(away / PARSEC_LY / 10) + 1
  return dark - 5 * Math.min(1, Math.log(away / SPOT[0]) / Math.log(SPOT[1] / SPOT[0]))
}

const lineDots = () => Math.min(2, devicePixelRatio)

type Nine = Parameters<THREE.Matrix3['set']>
class Pass {
  readonly points: THREE.Points
  readonly lines: THREE.Mesh | null
  readonly own = {
    uFocus: { value: new THREE.Vector3() }, uRest: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Matrix3() }, uPace: { value: new THREE.Matrix3() }, uAge: { value: 0 }, uLeast: { value: 100 }, uTurn: { value: new THREE.Matrix3() },
    uHalfLy: { value: new THREE.Vector2() }, uFlat: { value: 1 }, uBend: { value: 1 }, uUnit: { value: 1 }, uGain: { value: 0 }, uLight: { value: 1 }, uSure: { value: 1 }, uDeep: { value: 1 }, uWidth: { value: 1 }, uCut: { value: 100 },
    uAll: { value: 0 }, uOne: { value: -1 }, uFull: { value: 0 }, uSight: { value: 0 }, uPart: { value: 0 }, uPixels: pixels, uLine: lineWidth,
  }

  /** The faintest magnitude that shows. */
  least = 100
  /** The speeds of its stars from 1950 to 2100. */
  readonly way: THREE.BufferAttribute
  private far: { way: THREE.BufferAttribute; doubt: THREE.BufferAttribute } | null = null
  private farLines: Record<'near' | 'far', Record<string, THREE.BufferAttribute | THREE.InterleavedBufferAttribute>> | null = null

  private readonly bright: { order: THREE.BufferAttribute; look: Int16Array } | null

  /** Without lines, it is for stars that belong to no pair and no figure. */
  constructor(stars: THREE.BufferGeometry, lines: THREE.BufferGeometry | null, bright: { order: THREE.BufferAttribute; look: Int16Array } | null = null) {
    this.bright = bright
    const look = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }
    this.way = stars.getAttribute('way') as THREE.BufferAttribute
    this.points = new THREE.Points(stars, material((lines ? '#define SWINGS\n' : '') + PLACE + VERTEX, FRAGMENT, this.own, look))
    this.lines = lines && new THREE.Mesh(lines, material(PLACE + LINE_VERTEX, LINE_FRAGMENT, this.own, look))
    for (const part of [this.points, this.lines]) if (part) part.frustumCulled = false
  }

  /** Changes between the speeds that are on the cards and those for the travel through time. Both stay with the graphics chip. */
  travel(on: boolean, table: StarTable) {
    if (table.pace && !this.far) {
      this.far = { way: new THREE.BufferAttribute(table.pace, 3), doubt: new THREE.BufferAttribute(table.doubt!, 1) }
      if (this.lines) {
        const { attributes: near } = this.lines.geometry
        const { aPace, bPace, doubts } = linesOf(table).attributes
        this.farLines = { near: { aWay: near.aWay, bWay: near.bWay, doubts: near.doubts }, far: { aWay: aPace, bWay: bPace, doubts } }
      }
    }
    if (!this.far) return
    const { geometry } = this.points
    geometry.setAttribute('way', on ? this.far.way : this.way)
    geometry.setAttribute('doubt', this.far.doubt)
    for (const [name, part] of Object.entries(this.farLines?.[on ? 'far' : 'near'] ?? {})) this.lines!.geometry.setAttribute(name, part)
  }

  /** Leaves out what gives off less light than this, an absolute magnitude. */
  thin(cut: number) {
    const { order, look } = this.bright!
    this.own.uCut.value = Math.min(100, cut)
    let [from, to] = [0, order.count]
    while (from < to) {
      const middle = (from + to) >> 1
      if (look[order.array[middle] * 2] < cut * 1000) from = middle + 1
      else to = middle
    }
    // One after the other, they are read faster than in any other order. So that has to save a lot.
    const few = from < order.count / 2
    this.points.geometry.setIndex(few ? order : null)
    this.points.geometry.setDrawRange(0, few ? from : order.count)
  }

  /** `all` and `full` are the strengths of all figures and of the one that is chosen, `sight` that of its lines from the Sun, and `part` how much a part of it stands out. */
  figures(all: number, one: number, full: number, sight: number, part: number) {
    this.lines!.visible = this.points.visible && (all > 0.004 || full > 0.004)
    this.own.uAll.value = all
    this.own.uOne.value = one
    this.own.uFull.value = full
    this.own.uSight.value = sight
    this.own.uPart.value = part
  }

  set({ focus, basis: { right, up, forward } }: Frame, { years, bends, rows }: Move, flat: number, bend: number, unit: number, half: [number, number], gain: number, light: number, sure: number, deep: number, width: number, visible = light > 0.004) {
    const { own } = this
    this.points.visible = visible
    if (!this.points.visible) return
    const [x, y, z] = [focus[0] / LY_KM, focus[1] / LY_KM, focus[2] / LY_KM]
    const [a, b, c] = [Math.fround(x), Math.fround(y), Math.fround(z)]
    own.uFocus.value.set(a, b, c)
    own.uRest.value.set(x - a, y - b, z - c)
    own.uDrift.value.set(...(rows.slice(0, 9) as Nine))
    own.uPace.value.set(...(rows.slice(9) as Nine))
    own.uAge.value = bends ? Math.abs(years) / C_KM_S / LOST : 0
    own.uLeast.value = this.least
    own.uTurn.value.set(...right, ...up, ...forward)
    own.uHalfLy.value.set(...half)
    own.uFlat.value = flat
    own.uBend.value = bend
    own.uUnit.value = unit
    own.uGain.value = gain
    own.uLight.value = light
    own.uSure.value = sure
    own.uDeep.value = deep
    own.uWidth.value = width
  }
}
