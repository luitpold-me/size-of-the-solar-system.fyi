import * as THREE from 'three'
import { STARS, type BodyId } from './bodies.ts'
import { TAN } from './camera.ts'
import { FIGURES, type FigureId } from './figures.ts'
import { Galaxy } from './galaxy.ts'
import { Band } from './milky-way.ts'
import { lineWidth, material, pixels, type Frame } from './scene.ts'
import { apart, pairOf, partOf } from './pairs.ts'
import { PARSEC_LY, UNMEASURED } from './star-files.ts'
import { NOWHERE, PACE, type StarTable } from './stars.ts'
import { length, LY_KM, scale, sub } from './system.ts'

/** Where a star is in the view, in light-years from the focus. */
const PLACE = /* glsl */ `
uniform vec3 uFocus;   // light-years from the Sun, and what does not fit into 32 bits
uniform vec3 uRest;
uniform float uYears;
uniform mat3 uTurn;
uniform vec2 uHalfLy;
uniform float uFlat;   // 1: seen like everything else. 0: a sky around the focus
uniform float uBend;   // like uK, per light-year
uniform float uSure;   // light of what has a direction and no place
uniform float uDeep;   // how far before and behind the focus stars are shown, light-years
vec3 seen(vec3 place, vec3 way) { return uTurn * ((place - uFocus) + (way * uYears - uRest)); }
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
in vec3 swing;         // from the center of mass to a star of a pair, light-years
in vec2 look;
uniform float uUnit;   // like uBend, with full perspective
uniform float uGain;
uniform float uLight;
uniform float uWidth;
out vec3 vColor;
void main() {
  vec3 v = seen(place, way) + uTurn * swing;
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
  vColor = tint * light * (dot(v, v) < 1e-4 ? uFlat : uLight) * shown(v, place);
  // What is too faint to show costs nothing.
  if (max(vColor.r, vColor.b) < 0.004) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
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
in vec2 whose;         // number of the figure, and 1 for a line of sight from the Sun
uniform float uAll;
uniform float uOne;
uniform float uFull;
uniform float uSight;  // light of the lines from the Sun
uniform vec2 uPixels;  // half the canvas
uniform float uLine;
out vec4 vColor;
out float vSide;
void main() {
  bool chosen = whose.x == uOne;
  float strength = whose.y > 0.5 ? (chosen ? uSight * uFull : 0.0) : max(uAll * 0.4, chosen ? uFull : 0.0);
  vec3 va = seen(a, aWay);
  vec3 vb = seen(b, bWay);
  vec4 pa = project(va);
  vec4 pb = project(vb);
  // What lies behind the eye is cut off.
  const float NEAR = 1e-4;
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (strength < 0.004 || (pa.w < NEAR && pb.w < NEAR)) return;
  if (pa.w < NEAR) pa = mix(pa, pb, (NEAR - pa.w) / (pb.w - pa.w));
  if (pb.w < NEAR) pb = mix(pb, pa, (NEAR - pb.w) / (pa.w - pb.w));
  vec2 from = pa.xy / pa.w * uPixels;
  vec2 to = pb.xy / pb.w * uPixels;
  float px = max(length(to - from), 1e-3);
  vec2 along = (to - from) / px;
  // Stops short of the stars, so that they stay free.
  float gap = min(4.0 * uLine, px * 0.2);
  vec2 at = mix(from + along * gap, to - along * gap, position.x) + vec2(-along.y, along.x) * position.y * (uLine + 1.0);
  gl_Position = vec4(at / uPixels, 0.0, 1.0);
  vSide = position.y * (uLine + 1.0);
  vec3 color = whose.y > 0.5 ? vec3(0.95, 0.89, 0.02) : vec3(0.62, 0.62, 0.6);
  // A line to a star without a place would lead nowhere.
  float ends = max(dot(a, a), dot(b, b)) > ${(NOWHERE / 2) ** 2}.0 ? uSure : 1.0;
  vColor = vec4(color, strength * ends * mix(shown(va, a), shown(vb, b), position.x));
}`

const LINE_FRAGMENT = /* glsl */ `
uniform float uLine;
in vec4 vColor;
in float vSide;
void main() { outColor = vec4(vColor.rgb * vColor.a * clamp(uLine * 0.5 + 0.5 - abs(vSide), 0.0, 1.0), 1.0); }`

/** All lines of all figures, and a line of sight from the Sun to each of their stars. */
function linesOf({ place, way }: StarTable) {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const pairs = FIGURES.flatMap(({ lines, stars }, n) => [
    ...lines.flatMap((line) => line.slice(1).map((to, i) => [line[i], to, n, 0])), ...stars.map((to) => [-1, to, n, 1]),
  ])
  const from = (list: Float32Array | Int16Array, i: number) => (i < 0 ? [0, 0, 0] : [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]])
  const add = (name: string, size: number, values: number[]) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), size))
  add('a', 3, pairs.flatMap(([i]) => from(place, i)))
  add('aWay', 3, pairs.flatMap(([i]) => from(way, i)))
  add('b', 3, pairs.flatMap(([, i]) => from(place, i)))
  add('bWay', 3, pairs.flatMap(([, i]) => from(way, i)))
  add('whose', 2, pairs.flatMap(([, , n, sight]) => [n, sight]))
  g.instanceCount = pairs.length
  return g
}

const TWINS = STARS.flatMap(({ id, at }) => {
  const pair = pairOf(id)
  return pair ? [{ at, pair, part: partOf(id, pair) }] : []
})

/** A dot of this magnitude is still easy to see. */
const PLAIN = 5.5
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
  /** How far the stars of pairs are from their center of mass, light-years, and when. */
  private readonly swing: THREE.BufferAttribute
  private swingTime = NaN
  /** The last picture that was drawn. */
  private last: { t: number; f: Frame } | null = null
  /** What shines in it. Only worked out when somebody points at something. */
  private inView: { at: number; x: number; y: number; magnitude: number }[] | null = null

  constructor(table: StarTable, picture: (name: string) => Promise<THREE.Texture>) {
    this.table = table
    this.band = new Band(picture)
    const g = new THREE.BufferGeometry()
    g.setAttribute('place', new THREE.BufferAttribute(table.place, 3))
    g.setAttribute('way', new THREE.BufferAttribute(table.way, 3))
    this.swing = new THREE.BufferAttribute(new Float32Array(table.count * 3), 3)
    g.setAttribute('swing', this.swing)
    g.setAttribute('look', new THREE.BufferAttribute(table.look, 2))
    g.setDrawRange(0, table.count)
    const lines = linesOf(table)
    this.places = new Pass(g, lines)
    this.sky = new Pass(g, lines)
    this.mesh.add(this.band.mesh, this.galaxy.mesh)
    for (const { points, lines } of [this.places, this.sky]) this.mesh.add(points, lines)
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
    const { place, way, look } = this.table
    const swing = this.swing.array
    const { right, up, forward } = f.basis
    const [fx, fy, fz] = [f.focus[0] / LY_KM, f.focus[1] / LY_KM, f.focus[2] / LY_KM]
    const years = (t / 365.25) * PACE
    const [half, bend, whole] = [f.height / 2 / LY_KM, f.k * LY_KM, unit * LY_KM]
    for (const star of STARS) {
      const { at } = star
      const x = place[at * 3] + way[at * 3] * years + swing[at * 3] - fx
      const y = place[at * 3 + 1] + way[at * 3 + 1] * years + swing[at * 3 + 1] - fy
      const z = place[at * 3 + 2] + way[at * 3 + 2] * years + swing[at * 3 + 2] - fz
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
    this.inView ??= this.shining(this.last.t, this.last.f)
    let best: number | undefined
    for (const star of this.inView.slice(0, most)) {
      const away = Math.hypot(star.x - x, star.y - y)
      if (away < reach && counts(star.at)) [best, reach] = [star.at, away]
    }
    return best
  }

  /** All stars on the screen that are easy to see, the brightest first. */
  private shining(t: number, f: Frame) {
    const { unit, deep, gain } = this.look(f)
    const { place, way, look, count } = this.table
    const swing = this.swing.array
    const { right, up, forward } = f.basis
    const [fx, fy, fz] = [f.focus[0] / LY_KM, f.focus[1] / LY_KM, f.focus[2] / LY_KM]
    const years = (t / 365.25) * PACE
    const [half, bend, whole] = [f.height / 2 / LY_KM, f.k * LY_KM, unit * LY_KM]
    const found: { at: number; x: number; y: number; magnitude: number }[] = []
    for (let at = 0; at < count; at++) {
      const i = at * 3
      const px = place[i] + way[i] * years + swing[i] - fx
      const py = place[i + 1] + way[i + 1] * years + swing[i + 1] - fy
      const pz = place[i + 2] + way[i + 2] * years + swing[i + 2] - fz
      const depth = px * forward[0] + py * forward[1] + pz * forward[2]
      const w = 1 + depth * bend
      if (w <= 0 || Math.abs(depth) > deep * 1.5) continue
      const h = px * right[0] + py * right[1] + pz * right[2]
      const v = px * up[0] + py * up[1] + pz * up[2]
      const [x, y] = [h / half / w, v / half / w]
      if (Math.abs(x) > f.aspect * 1.5 || Math.abs(y) > 1.5) continue
      const magnitude = look[at * 2] / 1000 + 5 * Math.log10(Math.max(1e-6, Math.hypot(h * bend, v * bend, w) / whole / PARSEC_LY) / 10) - gain
      if (magnitude < PLAIN) found.push({ at, x, y, magnitude })
    }
    return found.sort((a, b) => a.magnitude - b.magnitude)
  }

  /** The star closest to a point in space, km from the Sun, if it is within `reach` light-years. */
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
    return best
  }

  /** Moves the stars of pairs along. In a minute they come about 1,000 km far, less than the shader can tell apart at light-years. */
  private turnPairs(t: number) {
    if (Math.abs(t - this.swingTime) < 1 / 1440) return
    this.swingTime = t
    this.swing.clearUpdateRanges()
    for (const { at, pair, part } of TWINS) {
      const [x, y, z] = apart(pair, t)
      this.swing.setXYZ(at, (x * part) / LY_KM, (y * part) / LY_KM, (z * part) / LY_KM)
      this.swing.addUpdateRange(at * 3, 3)
    }
    this.swing.needsUpdate = true
  }

  /** `all` is the strength of the lines of all figures, `chosen` the one that stands out by `full`. `band` is whether the Milky Way shows from inside, `galaxy` whether it does from outside, with or without `lines`. */
  draw(t: number, f: Frame, all: number, chosen: FigureId | null, full: number, band: boolean, galaxy: boolean, lines: boolean, strong: string[] = []) {
    this.last = { t, f }
    this.inView = null
    const { unit, eye, perspective, out, real, gain, deep } = this.look(f)
    const years = t / 365.25
    this.turnPairs(t)
    const dots = lineDots()
    this.galaxy.set(f, sub(f.focus, scale(f.basis.forward, 1 / unit)), galaxy ? 1 : 0, lines ? 1 : 0, strong)
    // The stars we know best would outshine the middle of the galaxy.
    const quiet = 1 - 0.8 * this.galaxy.shown
    this.places.set(f, years, 1, f.k * LY_KM, unit * LY_KM, [(f.height / 2 / LY_KM) * f.aspect, f.height / 2 / LY_KM], gain, real * quiet, 1 - out, deep, dots, Math.max(real, out) > 0.004)
    this.sky.set(f, years, 0, 1, 1, [TAN * f.aspect, TAN], 0, 0.4 * (1 - real), 1 - out, DEEP, dots)
    // A map is no view of the sky: there, a cloud of stars would look like something between the planets.
    this.band.set(f, band ? perspective ** 4 : 0, eye / LY_KM)
    const one = FIGURES.findIndex((figure) => figure.id === chosen)
    // Seen from next to the Sun, they would only cross the picture.
    this.places.figures(all * real, one, full * real, out * 0.35)
    this.sky.figures(all * (1 - real) * 0.6, one, full * (1 - real), 0)
  }
}

const lineDots = () => Math.min(2, devicePixelRatio)

class Pass {
  readonly points: THREE.Points
  readonly lines: THREE.Mesh
  private readonly own = {
    uFocus: { value: new THREE.Vector3() }, uRest: { value: new THREE.Vector3() }, uYears: { value: 0 }, uTurn: { value: new THREE.Matrix3() },
    uHalfLy: { value: new THREE.Vector2() }, uFlat: { value: 1 }, uBend: { value: 1 }, uUnit: { value: 1 }, uGain: { value: 0 }, uLight: { value: 1 }, uSure: { value: 1 }, uDeep: { value: 1 }, uWidth: { value: 1 },
    uAll: { value: 0 }, uOne: { value: -1 }, uFull: { value: 0 }, uSight: { value: 0 }, uPixels: pixels, uLine: lineWidth,
  }

  constructor(stars: THREE.BufferGeometry, lines: THREE.BufferGeometry) {
    const look = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }
    this.points = new THREE.Points(stars, material(PLACE + VERTEX, FRAGMENT, this.own, look))
    this.lines = new THREE.Mesh(lines, material(PLACE + LINE_VERTEX, LINE_FRAGMENT, this.own, look))
    for (const part of [this.points, this.lines]) part.frustumCulled = false
  }

  /** `all` and `full` are the strengths of all figures and of the one that is chosen, `sight` that of its lines from the Sun. */
  figures(all: number, one: number, full: number, sight: number) {
    this.lines.visible = this.points.visible && (all > 0.004 || full > 0.004)
    this.own.uAll.value = all
    this.own.uOne.value = one
    this.own.uFull.value = full
    this.own.uSight.value = sight
  }

  set({ focus, basis: { right, up, forward } }: Frame, years: number, flat: number, bend: number, unit: number, half: [number, number], gain: number, light: number, sure: number, deep: number, width: number, visible = light > 0.004) {
    const { own } = this
    this.points.visible = visible
    if (!this.points.visible) return
    const [x, y, z] = [focus[0] / LY_KM, focus[1] / LY_KM, focus[2] / LY_KM]
    const [a, b, c] = [Math.fround(x), Math.fround(y), Math.fround(z)]
    own.uFocus.value.set(a, b, c)
    own.uRest.value.set(x - a, y - b, z - c)
    own.uYears.value = years * PACE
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
