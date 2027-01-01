/** The Milky Way from outside: a model of where its stars are, and what was measured one by one. */
import * as THREE from 'three'
import { MADE, PLAIN, SIGNAL } from './accents.ts'
import { TRACES } from './arms.ts'
import counts from './data/galaxy.json' with { type: 'json' }
import placesFile from './data/galaxy.bin?url'
import type { Vec3 } from './ephemeris.ts'
import { CENTER, GALACTIC } from './galactic.ts'
import type { Path } from './paths.ts'
import { PathLine, lineWidth, material, type Frame } from './scene.ts'
import { PARSEC_LY } from './star-files.ts'
import { LY_KM, add, dot, length, scale, sub } from './system.ts'
import { tr } from './words.ts'

/** What was measured, in the order of the file. Colors and shapes only tell the kinds apart. `size` is in widths of a line. */
export const KINDS = [
  { id: 'cepheids', name: tr('Cepheids, pulsating stars'), mark: { color: MADE, shape: 'dot' }, size: 1.7, source: 'cepheids' },
  { id: 'clusters', name: tr('Open star clusters'), mark: { color: PLAIN, shape: 'dot' }, size: 1.5, source: 'openClusters' },
  { id: 'nurseries', name: tr('Where stars are born'), mark: { color: SIGNAL, shape: 'square' }, size: 3, source: 'arms' },
  { id: 'globulars', name: tr('Globular star clusters'), mark: { color: PLAIN, shape: 'ring' }, size: 5, source: 'globulars' },
] as const
export type Mark = { color: string; shape: 'dot' | 'square' | 'ring' }
export const countOf = (id: (typeof KINDS)[number]['id']) => counts[id]

const KPC_LY = 1000 * PARSEC_LY
/** Between the direction from the center to the Sun and the long axis of the bar. Its near end is where galactic longitude grows. */
const BAR = (28 * Math.PI) / 180
/** The axes that the model counts from: along the bar, across it, and north. */
const AXES: Vec3[] = [
  add(scale(GALACTIC[0], -Math.cos(BAR)), scale(GALACTIC[1], Math.sin(BAR))),
  add(scale(GALACTIC[0], -Math.sin(BAR)), scale(GALACTIC[1], -Math.cos(BAR))),
  GALACTIC[2],
]

/**
 * Mass of the stars along a line of sight, in billions of Suns for each square kpc. Distances are in kpc.
 * The bar is the model of Sormani et al. 2022, https://arxiv.org/abs/2204.13114, the discs are those of
 * Hunter et al. 2024, https://arxiv.org/abs/2403.18000.
 */
export const MODEL = /* glsl */ `
float sech(float x) { float e = exp(-abs(x)); return 2.0 * e / (1.0 + e * e); }
float bar(vec3 p, float flat_, float share, vec3 size, float shape, float outer, float fall, float inner, float rise) {
  float far = max(length(p.xy), 0.12);
  float a = pow(pow(abs(p.x) / size.x, shape) + pow(abs(p.y) / size.y, shape), 1.0 / shape);
  float s = sech(p.z / size.z);
  return share * exp(-pow(a, flat_) - pow(far / outer, fall) - pow(inner / far, rise)) * s * s;
}
float density(vec3 p) {
  vec3 q = abs(p);
  float a = pow(pow(pow(q.x / 0.490, 2.232) + pow(q.y / 0.392, 2.232), 1.991 / 2.232) + pow(q.z / 0.229, 1.991), 1.0 / 1.991);
  float above = length(vec2((q.x + 1.342 * q.z) / 0.751, q.y / 0.469));
  float below = length(vec2((q.x - 1.342 * q.z) / 0.751, q.y / 0.469));
  float peanut = 3.16 * sech(pow(a, 0.873)) * (1.0 + 0.626 * (exp(-pow(above, 1.940)) + exp(-pow(below, 1.940)))) * exp(-dot(p, p) / (4.370 * 4.370));
  float short_ = bar(p, 3.051, 0.5, vec3(5.364, 0.959, 0.611), 0.970, 3.190, 16.731, 0.558, 3.196);
  float long_ = bar(p, 0.980, 17430.49, vec3(0.478, 0.267, 0.252), 1.879, 2.204, -27.291, 7.607, 1.630);
  float far = max(length(p.xy), 0.12);
  float discs = 1.3719 / 0.6 * exp(-far / 2.0 - 2.4 / far - q.z / 0.3) + 0.92391 / 1.8 * exp(-far / 2.8 - 2.4 / far - q.z / 0.9);
  return peanut + short_ + long_ + discs;
}
// Steps are even in the angle seen from the place next to the center, so most are where the light is. The disc is so
// flat that it helps to count the way up several times.
const int STEPS = 24;
const vec3 FLAT = vec3(1.0, 1.0, 8.0);
const float RIM = 25.0;
float column(vec3 from, vec3 way, float start) {
  float b = dot(from, way);
  float inside = b * b - dot(from, from) + RIM * RIM;
  if (inside <= 0.0) return 0.0;
  inside = sqrt(inside);
  float first = max(start, -b - inside);
  float last = inside - b;
  if (last <= first) return 0.0;
  vec3 f = from * FLAT;
  vec3 w = way * FLAT;
  float next = -dot(f, w) / dot(w, w);
  float near = max(length(f + w * next), 2.0) / length(w);
  float low = atan((first - next) / near);
  float turn = (atan((last - next) / near) - low) / float(STEPS);
  float sum = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float angle = low + (float(i) + 0.5) * turn;
    float c = cos(angle);
    sum += density(from + way * (next + near * tan(angle))) * near / (c * c);
  }
  return sum * turn;
}`

/**
 * The light changes so little from pixel to pixel that it is enough to add it up at the corners of a grid, one every few pixels. Outward,
 * the disc gets darker by the same factor again and again, so between the corners its logarithm is nearly a straight line, and the light is not.
 */
const GLOW_VERTEX = /* glsl */ `
in vec3 position;
uniform mat3 uTurn;    // from view directions to the axes of the model
uniform vec3 uFrom;    // the focus, seen from the center, kpc
uniform vec2 uWide;    // from the middle of the view to its edge, kpc
uniform float uBend;   // like uK, for each kpc
out float vMass;        // its logarithm
${MODEL}
void main() {
  vec2 q = (position.xy - uShift) * uWide;
  vec3 way = vec3(q * uBend, 1.0);
  float long_ = length(way);
  vMass = log(max(1.0e-5, column(uFrom + uTurn * vec3(q, 0.0), uTurn * way / long_, uBend > 0.0 ? -long_ / uBend : -1.0e4)));
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const GLOW_FRAGMENT = /* glsl */ `
in float vMass;
uniform float uGlow;
// Its color index B-V as a whole is 0.74, tinted by the same rule as the dots of the stars.
const vec3 TINT = vec3(1.0, 0.917, 0.838);
// As on a photograph, exposed so that the surroundings of the Sun can be seen.
void main() { outColor = vec4(encode(TINT * (1.0 - exp(-exp(vMass) / 2.0)) * uGlow), 1.0); }`

const DOT_VERTEX = /* glsl */ `
in vec3 place;         // light-years from the Sun
in vec3 color;
in float size;
in float shape;
uniform mat3 uView;
uniform vec3 uFocus;
uniform vec2 uHalfLy;
uniform float uBendLy;
uniform float uWidth;
out vec3 vColor;
flat out float vShape;
void main() {
  vec3 v = uView * (place - uFocus);
  float w = 1.0 + v.z * uBendLy;
  gl_Position = vec4(v.xy / uHalfLy + uShift * w, 0.0, w);
  gl_PointSize = uWidth * size;
  vColor = color;
  vShape = shape;
}`
const SHAPES = ['dot', 'square', 'ring']
// Many dots in one place are no brighter than one: they are marks and not light.
const DOT_FRAGMENT = /* glsl */ `
in vec3 vColor;
flat in float vShape;
uniform float uLight;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float dot_ = smoothstep(1.0, 0.5, r);
  float ring = smoothstep(1.0, 0.8, r) * smoothstep(0.4, 0.6, r);
  outColor = vec4(vColor, 0.7 * uLight * (vShape < 0.5 ? dot_ : vShape < 1.5 ? 1.0 : ring));
}`

/** Widths of a cell of that grid, px. */
const CELLS = [12, 9, 6]
/** A cell is no wider than this share of the way on which the disc gets darker by the factor e. More, and its edges show steps. */
const SHARE = 0.42
/** That way, in kpc: within the disc, and up from it, which is all there is of it from the side. */
const [LONG, THICK] = [2, 0.3]
/** `tilt` is how directly the view looks down on the disc, from 0 to 1, and `px` how many pixels a kpc is wide. */
export const cellFor = (tilt: number, px: number) => CELLS.find((cell) => cell <= SHARE * px * (LONG * tilt + THICK * Math.sqrt(1 - tilt * tilt))) ?? CELLS.at(-1)!

function grid(columns: number, rows: number) {
  const g = new THREE.BufferGeometry()
  const corners = new Float32Array((columns + 1) * (rows + 1) * 3)
  const index = new Uint32Array(columns * rows * 6)
  for (let r = 0, i = 0, at = 0; r <= rows; r++) {
    for (let c = 0; c <= columns; c++, i++) {
      corners[i * 3] = (2 * c) / columns - 1
      corners[i * 3 + 1] = (2 * r) / rows - 1
      if (r === rows || c === columns) continue
      index.set([i, i + 1, i + columns + 1, i + 1, i + columns + 2, i + columns + 1], at)
      at += 6
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(corners, 3))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}

/** So far from the Sun, in light-years, something begins to show, and from the second on it is all there. */
const rise = (away: number, near: number, far: number) => Math.max(0, Math.min(1, Math.log(away / near) / Math.log(far / near)))
const PLACES = [2000, 12_000] as const
/** From within, the glow is a haze in front of everything, so it comes last. It also goes on the way to the center. */
const GLOW = [6000, 40_000] as const
const RETRY_MS = 10_000
/** Width of the dark line below a bright one, px. */
const EDGE = { value: 5 }

export class Galaxy {
  readonly mesh = new THREE.Group()
  /** How much of it shows, from 0 to 1. */
  shown = 0
  private readonly own = {
    uTurn: { value: new THREE.Matrix3() }, uFrom: { value: new THREE.Vector3() }, uWide: { value: new THREE.Vector2() }, uBend: { value: 0 },
    uView: { value: new THREE.Matrix3() }, uFocus: { value: new THREE.Vector3() }, uHalfLy: { value: new THREE.Vector2() }, uBendLy: { value: 0 },
    uWidth: lineWidth, uLight: { value: 0 }, uGlow: { value: 0 },
  }
  private readonly glow: THREE.Mesh
  /** The grids for this size of the window, by the width of a cell. */
  private readonly grids = new Map<number, THREE.BufferGeometry>()
  private size = ''
  private readonly lines = TRACES.flatMap(({ id, points, over }) => {
    const path: Path = { count: points.length, points: Float64Array.from(points.flatMap((p) => scale(p, LY_KM))), days: new Float64Array(points.length), center: [0, 0, 0], back: 0 }
    if (!over) return [{ id, path, over: false, drawn: new PathLine(PLAIN) }]
    // Among so many bright dots, a line can only be seen on a dark one.
    return [new PathLine('#000', EDGE), new PathLine(PLAIN)].map((drawn, i) => {
      drawn.mesh.renderOrder = 1 + i
      return { id, path, over: true, drawn }
    })
  })
  private dots: THREE.Points | null = null
  private loading = false

  constructor() {
    this.glow = new THREE.Mesh(new THREE.BufferGeometry(), material(GLOW_VERTEX, GLOW_FRAGMENT, this.own, { depthTest: false, depthWrite: false }))
    this.glow.frustumCulled = false
    this.glow.renderOrder = -1
    this.mesh.add(this.glow, ...this.lines.map(({ drawn }) => drawn.mesh))
    this.mesh.visible = false
  }

  private async load() {
    if (this.loading) return
    this.loading = true
    try {
      const res = await fetch(placesFile)
      if (!res.ok) throw new Error(String(res.status))
      const places = new Float32Array(await res.arrayBuffer())
      const n = places.length / 3
      const [color, sizes, shapes] = [new Float32Array(n * 3), new Float32Array(n), new Float32Array(n)]
      let i = 0
      for (const { id, mark, size } of KINDS) {
        const { r, g, b } = new THREE.Color().setStyle(mark.color, THREE.LinearSRGBColorSpace)
        sizes.fill(size, i, i + counts[id])
        shapes.fill(SHAPES.indexOf(mark.shape), i, i + counts[id])
        for (const end = i + counts[id]; i < end; i++) color.set([r, g, b], i * 3)
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('place', new THREE.BufferAttribute(places, 3))
      g.setAttribute('color', new THREE.BufferAttribute(color, 3))
      g.setAttribute('size', new THREE.BufferAttribute(sizes, 1))
      g.setAttribute('shape', new THREE.BufferAttribute(shapes, 1))
      g.setDrawRange(0, n)
      this.dots = new THREE.Points(g, material(DOT_VERTEX, DOT_FRAGMENT, this.own, { depthTest: false, depthWrite: false, transparent: true }))
      this.dots.frustumCulled = false
      this.mesh.add(this.dots)
    } catch (error) {
      console.error(error)
      setTimeout(() => (this.loading = false), RETRY_MS)
    }
  }

  private fit(cell: number) {
    // In steps, so that not every pixel of a changing window makes new ones.
    const [wide, high] = [innerWidth, innerHeight].map((px) => Math.ceil(px / 72) * 72)
    if (this.size !== `${wide} ${high}`) {
      for (const g of this.grids.values()) g.dispose()
      this.grids.clear()
      this.size = `${wide} ${high}`
    }
    let g = this.grids.get(cell)
    if (!g) this.grids.set(cell, g = grid(Math.min(256, wide / cell), Math.min(208, high / cell)))
    this.glow.geometry = g
  }

  /** `eye` is in km from the Sun, and `share` says how strongly to show it, from 0 to 1. `strong` names the lines that stand out. */
  set(f: Frame, eye: Vec3, share: number, marks: boolean, lines: number, strong: string[]) {
    const place = scale(eye, 1 / LY_KM)
    const away = length(place)
    this.shown = share * rise(away, ...PLACES)
    this.own.uGlow.value = share * rise(Math.min(away, length(sub(place, CENTER))), ...GLOW)
    this.glow.visible = this.own.uGlow.value > 0.004
    this.mesh.visible = this.shown > 0.004
    if (!this.mesh.visible) return
    this.load()
    if (this.dots) this.dots.visible = marks
    const { own } = this
    const { right, up, forward } = f.basis
    const focus = scale(f.focus, 1 / LY_KM)
    const from = scale(sub(focus, CENTER), 1 / KPC_LY)
    const half = f.height / 2 / LY_KM
    const [x, y, z] = AXES
    if (this.glow.visible) this.fit(cellFor(Math.min(1, Math.abs(dot(z, forward))), (innerHeight * KPC_LY) / (2 * half)))
    own.uTurn.value.set(dot(x, right), dot(x, up), dot(x, forward), dot(y, right), dot(y, up), dot(y, forward), dot(z, right), dot(z, up), dot(z, forward))
    own.uFrom.value.set(dot(from, x), dot(from, y), dot(from, z))
    own.uWide.value.set((half * f.aspect) / KPC_LY, half / KPC_LY)
    own.uBend.value = f.k * LY_KM * KPC_LY
    own.uView.value.set(...right, ...up, ...forward)
    own.uFocus.value.set(...focus)
    own.uHalfLy.value.set(half * f.aspect, half)
    own.uBendLy.value = f.k * LY_KM
    own.uLight.value = this.shown
    // Between the stars, a line without anything around it would say nothing. They come when the arms can be seen as arms.
    const strength = lines * Math.max(0, 2 * this.shown - 1)
    for (const { id, path, over, drawn } of this.lines) {
      drawn.mesh.visible = strength > 0
      // An even line has 0.3 of its color, so three times that is nearly all of it.
      if (strength) over || strong.includes(id) ? drawn.set(path, 3 * strength, 0, true, f) : drawn.set(path, strength, 0.8, true, f)
    }
  }
}
