/**
 * The rings of Jupiter, Uranus and Neptune. They are dark, and most are far too thin to be seen: Jupiter's
 * let more than 99.999% of the light pass. Places, shapes and densities are measured, and how much light they return
 * follows from the density. Only then is it brightened, see LIFT.
 */
import type { BodyId } from './bodies.ts'
import { cross } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import type { SourceId } from './facts.ts'
import { RINGS_SHARED } from './rings.ts'
import { EARTH_NORTH, type Axes } from './rotation.ts'
import { dot, scale, unit } from './system.ts'
import { fromUnix } from './time.ts'

/** Mean distance from the planet's center, and how far the closest point is closer than that, km. */
type Edge = readonly [km: number, closer: number]

export interface FaintRing {
  name: string
  inner: number | Edge
  outer: number | Edge
  /** Optical depth, seen from straight above. An oval ring is denser where it is narrower, so this goes with its mean width. */
  depth: number
  /** Densest here, and fading toward both edges, km. */
  peak?: number
  /** Where its closest point is, or the middle of an arc: a moment, degrees at that moment, and degrees per day. */
  turns?: readonly [t: number, at: number, perDay: number]
  /** Length of an arc in degrees. All others go around the planet. */
  arc?: number
  /** First and last time somebody saw it. Only for what is known to come and go. */
  seen?: readonly [from: number, to: number]
  /** From bottom to top, km. Not known to matter where it is missing. */
  thick?: number
  /**
   * Where its dust is between bottom and top: evenly spread; mostly at both ends, as on the tilted orbits of the moon
   * it comes from; or mostly in the middle, in which case it also thins out toward the planet.
   */
  spread?: 'even' | 'ends' | 'middle'
}

export interface FaintRings {
  rings: readonly FaintRing[]
  /** What the view of the planet should show whole: the outer edge of the brightest of them, km. */
  main: number
  /** They move against what counts as the planet's north, like the planet itself. */
  backward?: boolean
  /** Where their places come from. */
  sources: SourceId[]
}

const VOYAGER = fromUnix(Date.UTC(1986, 0, 19, 12) / 1000)
const VOYAGER_NEPTUNE = fromUnix(Date.UTC(1989, 7, 18, 12) / 1000)
/** Degrees per day of Neptune's arcs, from Voyager 2 to 2016 (Souami et al. 2022). */
const ARCS = 820.11178
/** The Webb telescope saw them last (CBET 5759). */
const WEBB = fromUnix(Date.UTC(2022, 6, 12, 12) / 1000)

const uranus = (name: string, inner: Edge, outer: Edge, depth: number, at = 0, perDay = 0): FaintRing =>
  ({ name, inner, outer, depth, turns: [VOYAGER, at, perDay] })
const arc = (name: string, from: number, to: number): FaintRing =>
  ({ name, inner: 62_925.5, outer: 62_940.5, depth: 0.1, arc: to - from, turns: [VOYAGER_NEPTUNE, (from + to) / 2, ARCS], seen: [VOYAGER_NEPTUNE, WEBB] })

export const FAINT_RINGS: Partial<Record<BodyId, FaintRings>> = {
  // Edges from the review of de Pater et al. 2018. Sources disagree about the densities: the halo has the 10⁻⁶ of the
  // review's text and NASA's ring table, not the 3 × 10⁻⁶ of the older fact sheet, which gives the main ring. Thebe has the
  // 10⁻⁸ of the review's table, which fits what it says about the ring's brightness, and not the 10⁻⁷ of the others. The
  // halo's thickness is that of the ring table: the review's 5 × 10⁴ km do not fit its own text.
  jupiter: {
    main: 129_100,
    sources: ['jupiterRings'],
    rings: [
      { name: 'Halo', inner: 100_000, outer: 122_400, depth: 1e-6, thick: 10_000, spread: 'middle' },
      { name: 'Main', inner: 122_400, outer: 129_100, depth: 5e-6, thick: 100, spread: 'even' },
      { name: 'Amalthea', inner: 122_400, outer: 181_350, depth: 1e-7, thick: 2300, spread: 'ends' },
      { name: 'Thebe', inner: 122_400, outer: 221_900, depth: 1e-8, thick: 8500, spread: 'ends' },
    ],
  },
  // The ten narrow ones from 34 times that a star passed behind them, 1977 to 2006 (French et al. 2024, table 5),
  // densities and Zeta from the ring tables, Nu and Mu from the telegram of their discovery (CBET 326). Left out are waves
  // of a few km in some edges, and that rings 6, 5 and 4 are tilted by up to 0.06°, which lifts them by 45 km at most.
  uranus: {
    main: 51_179,
    backward: true,
    sources: ['uranusRings', 'uranusOuterRings'],
    rings: [
      { name: 'Zeta', inner: 37_850, outer: 41_350, depth: 0.0045 },
      uranus('6', [41_835.92, 42.068], [41_838.237, 42.93], 0.3, 181.657, 2.7619579),
      uranus('5', [42_233.577, 80.052], [42_236.261, 80.463], 0.5, 176.819, 2.6715756),
      uranus('4', [42_569.511, 44.931], [42_572.743, 45.742], 0.3, 255.88, 2.5980293),
      uranus('Alpha', [44_714.884, 32.512], [44_722.161, 35.335], 0.4, 206.074, 2.1855003),
      uranus('Beta', [45_656.77, 18.573], [45_665.286, 21.745], 0.3, 317.925, 2.0308229),
      uranus('Eta', [47_174.853, 0], [47_177.08, 0], 0.4),
      uranus('Gamma', [47_624.606, 5.016], [47_627.865, 5.47], 0.3, 48.72, 1.751465),
      uranus('Delta', [48_297.775, 0], [48_302.752, 0], 0.5),
      { name: 'Lambda', inner: 50_025.4, outer: 50_027.7, depth: 0.1 },
      uranus('Epsilon', [51_120.014, 386.53], [51_178.588, 425.242], 0.8, 307.076, 1.3632575),
      { name: 'Nu', inner: 66_100, outer: 69_900, peak: 67_300, depth: 6e-6 },
      { name: 'Mu', inner: 86_000, outer: 103_000, peak: 97_700, depth: 9e-6 },
    ],
  },
  // From the review of de Pater et al. 2018. It leaves open how dense Arago is, the brighter outer edge of Lassell.
  // Counted like Lassell itself, on top of it, it is at least denser than its surroundings. The arcs change: these two are
  // as Voyager 2 saw them (Fraternité after Souami et al. 2022, Egalité after Wikipedia, whose numbers 1 and 2 are swapped).
  // Courage and Liberté were gone by 2009, and nobody has published how long the new one is, Sincérité.
  neptune: {
    main: 62_940.5,
    sources: ['neptuneRings'],
    rings: [
      { name: 'Galle', inner: 41_000, outer: 43_000, depth: 1e-4 },
      { name: 'Le Verrier', inner: 53_150, outer: 53_250, depth: 0.003 },
      { name: 'Lassell', inner: 53_200, outer: 57_200, depth: 1e-4 },
      { name: 'Arago', inner: 57_150, outer: 57_250, depth: 1e-4 },
      { name: 'Adams', inner: 62_925.5, outer: 62_940.5, depth: 0.003 },
      arc('Fraternité', 247.08, 256.68),
      arc('Egalité 2', 261, 264),
      arc('Egalité 1', 265, 266),
    ],
  },
}

const edge = (e: number | Edge): Edge => (typeof e === 'number' ? [e, 0] : e)
export const outerOf = ({ rings }: FaintRings) => Math.max(...rings.map(({ outer }) => edge(outer)[0] + edge(outer)[1]))

/**
 * Where rings are counted from: 0° is where they cross Earth's equator of the year 2000 on the way north, 90° is a
 * quarter turn later in the direction in which they move. North of that is not Uranus' own north, it turns backward.
 */
export function ringPlane(north: Vec3, backward = false): [zero: Vec3, quarter: Vec3] {
  const pole = backward ? scale(north, -1) : north
  const zero = unit(cross(EARTH_NORTH, pole))
  return [zero, cross(pole, zero)]
}

/** Where rings are counted from, in radians from the x axis of the planet toward its y axis. */
export function ringZero([x, y, north]: Axes, backward?: boolean) {
  const [zero] = ringPlane(north, backward)
  return Math.atan2(dot(zero, y), dot(zero, x))
}

/** Where the closest point or the middle of an arc is, in radians from there. Null: nobody has seen it at that time. */
export function turnedBy({ turns, seen }: FaintRing, t: number) {
  if (!turns || (seen && (t < seen[0] || t > seen[1]))) return null
  return (((turns[1] + (t - turns[0]) * turns[2]) % 360) * Math.PI) / 180
}

/** What each ring needs in the shader, four numbers each. The first two of `looks` change with time. */
export function ringNumbers({ rings }: FaintRings) {
  const edges = rings.map(({ inner, outer }) => [...edge(inner), ...edge(outer)])
  const looks = rings.map(({ depth, peak = 0 }, i) => [1, 0, depth * (edges[i][2] - edges[i][0]), peak])
  const shapes = rings.map(({ arc, thick = 0, spread }) =>
    [arc ? Math.cos((arc * Math.PI) / 360) : -2, thick, ['even', 'ends', 'middle'].indexOf(spread ?? 'even'), 0])
  return { edges, looks, shapes }
}

/**
 * Light of ring particles at their densest, compared with a white surface that faces the Sun: 0.043 as Keck measured at
 * Uranus in 2003 (Gibbard et al. 2005), times 1.5, the exposure of all globes.
 */
export const COAL = 0.043 * 1.5
/**
 * What is a hundred times fainter than another ring is shown as if it were 2.2 times fainter. From so close that they are
 * wider than a pixel, the densest look nearly as they are.
 */
export const LIFT = 6

const SHARED = /* glsl */ `
in vec3 vView;
uniform vec3 uCenter;
uniform vec3 uRadii;
uniform mat3 uAxes;
uniform vec3 uSun;
uniform vec4 uEdges[RINGS];
uniform vec4 uLooks[RINGS];
uniform vec4 uShapes[RINGS];
uniform float uFade;
${RINGS_SHARED}
// Where a ray meets a ball around the center, or nothing, if the second is not larger.
vec2 ballAt(vec3 p, vec3 d, float r) {
  float a = dot(d, d);
  float b = dot(p, d) / a;
  float h = b * b - (dot(p, p) - r * r) / a;
  return h < 0.0 ? vec2(1.0, -1.0) : vec2(-b - sqrt(h), -b + sqrt(h));
}
// The sixth root is what brightens faint rings so much. In front of clouds in daylight, they stay as faint as they are.
float lift(float light, float lifted, float cloud) {
  return ${COAL.toFixed(4)} * mix(pow(lifted, ${(1 / LIFT).toFixed(4)}), light, cloud);
}
`

/** Rings without any thickness: as narrow as they are, but at least as wide as a pixel, with less light instead. */
export const FLAT_FRAGMENT = /* glsl */ `
${SHARED}
in vec2 vPlane;

// Distance of an oval edge, from the cosine of the angle to its closest point.
float edgeAt(vec2 e, float c) {
  float oval = e.y / e.x;
  return (e.x - e.y * oval) / (1.0 + c * oval);
}

// (1 - exp(-x)) / x. For small numbers, rounding would leave holes, and the root makes even the smallest ones visible.
float shrink(float x) { return x < 1.0e-3 ? 1.0 - 0.5 * x : (1.0 - exp(-x)) / x; }

void main() {
  float r = length(vPlane);
  vec2 way = vPlane / r;
  float px = max(length(vec2(dFdx(r), dFdy(r))), 1.0e-3);
  vec3 ray = rayThrough(vView);
  vec3 p = toBall(vView - uCenter);
  float day = besidePlanet(p, 0.0);
  float slope = dot(normalize(ray), uAxes[2]);
  float height = dot(uSun, uAxes[2]);
  float mu = max(abs(slope), 1.0e-4);
  float mu0 = max(abs(height), 1.0e-4);
  bool sunny = slope * height < 0.0;

  float light = 0.0;
  float lifted = 0.0;
  float past = 1.0;
  for (int i = 0; i < RINGS; i++) {
    float c = dot(way, uLooks[i].xy);
    if (c < uShapes[i].x) continue;
    float from = edgeAt(uEdges[i].xy, c);
    float to = edgeAt(uEdges[i].zw, c);
    float wide = to - from;
    float drawn = max(wide, px);
    float cover = clamp((0.5 * (drawn + px) - abs(r - 0.5 * (from + to))) / px, 0.0, 1.0);
    if (cover == 0.0) continue;
    float depth = uLooks[i].z / wide;
    float peak = uLooks[i].w;
    if (peak > 0.0) depth *= max(0.0, r < peak ? (r - from) / (peak - from) : (to - r) / (to - peak));
    // Scattered once, the same as in rings.ts.
    float through = exp(-depth / mu);
    float here = 2.0 * depth / mu * (sunny ? shrink(depth * (1.0 / mu + 1.0 / mu0))
      : exp(-depth / max(mu, mu0)) * shrink(depth * abs(1.0 / mu - 1.0 / mu0)));
    here *= wide / drawn;
    light += here * cover;
    lifted += here * cover * cover * cover * cover * cover * cover;   // the root leaves of it an even edge
    past *= 1.0 - wide / drawn * cover * (1.0 - through);
  }
  if (lifted == 0.0) discard;
  vec3 d = toBall(ray);
  vec2 ground = ballAt(p, d, uRadii.x);
  float cloud = ground.x < ground.y && ground.x > 0.0 ? smoothstep(-0.05, 0.1, dot(p + d * ground.x, toSunBall()) / uRadii.x) : 0.0;
  vec3 color = vec3(lift(light, lifted, cloud) * day);
  outColor = vec4(encode(color) * uFade, mix(1.0, dimmed(color, past), uFade));
  gl_FragDepth = depthOf(vView.z);
}`

export const HULL_VERTEX = /* glsl */ `
in vec3 position;
uniform vec3 uCenter;
uniform mat3 uAxes;
out vec3 vView;
void main() {
  vView = uCenter + uAxes * position;
  gl_Position = toClip(vView);
}`

/** Rings as thick clouds. Drawn on the far side of a hull around them, so that it works from inside as well. */
export const THICK_FRAGMENT = /* glsl */ `
${SHARED}
// Like ballAt, for an endless tube along the axis of the rings. A ray that misses it gets the closest point, twice.
vec2 tubeAt(vec3 p, vec3 d, float r) {
  float a = max(dot(d.xy, d.xy), 1.0e-9);
  float b = dot(p.xy, d.xy) / a;
  float h = sqrt(max(0.0, b * b - (dot(p.xy, p.xy) - r * r) / a));
  return vec2(-b - h, -b + h);
}
vec2 both(vec2 a, vec2 b) { return vec2(max(a.x, b.x), min(a.y, b.y)); }

// How much of a ring's dust lies below a height, from 0 to 1.
float below(float z, vec4 shape) {
  float at = clamp(2.0 * z / shape.y, -1.0, 1.0);
  if (shape.z < 0.5) return 0.5 + 0.5 * at;
  if (shape.z < 1.5) return 0.5 + asin(at) / PI;
  // Jupiter's halo thins out with height to the power of -0.6, and of -1.5 some thousand km up (Showalter 2001).
  const float BEND = 0.6;
  const float INNER = pow(BEND, 0.4) / 0.4;
  const float OUTER = 2.0 * pow(BEND, 0.9) * (1.0 / sqrt(BEND) - 1.0);
  float up = abs(at);
  float sum = up < BEND ? pow(up, 0.4) / 0.4 : INNER + 2.0 * pow(BEND, 0.9) * (1.0 / sqrt(BEND) - 1.0 / sqrt(up));
  return 0.5 + 0.5 * sign(at) * sum / (INNER + OUTER);
}

// Optical depth of a ring along a part of the ray, averaged over the height of a pixel, and times the middle of that part.
vec2 along(int i, vec2 part, vec3 p, vec3 d, float px) {
  float steep = abs(d.z) < 1.0e-6 ? 1.0e-6 : d.z;
  float high = 0.5 * (uShapes[i].y + px);
  part = both(part, vec2(-p.z, -p.z) / steep + vec2(-high, high) / abs(steep));
  if (part.y <= part.x) return vec2(0.0);
  float at = 0.5 * (part.x + part.y);
  vec3 middle = p + d * at;
  float half_ = 0.5 * max(abs(d.z) * (part.y - part.x), px);
  float km = (part.y - part.x) * length(d);
  float wide = uEdges[i].z - uEdges[i].x;
  float depth = uLooks[i].z / wide;
  if (uShapes[i].z > 1.5) depth *= 2.0 * clamp((length(middle.xy) - uEdges[i].x) / wide, 0.0, 1.0);
  depth *= km * (below(middle.z + half_, uShapes[i]) - below(middle.z - half_, uShapes[i])) / (2.0 * half_);
  return vec2(depth, depth * at);
}

void main() {
  vec3 ray = rayThrough(vView);
  float px = max(abs(dFdx(vView.x)), 1.0e-3);
  vec3 q = toBall(vView - uCenter);
  vec3 e = toBall(ray);
  vec3 sun = toSunBall();
  // From the eye to the ground, or on forever.
  vec2 open = vec2(uK > 0.0 ? -1.0 / uK - vView.z : -1.0e9, 1.0e9);
  float cloud = 0.0;
  vec2 ground = ballAt(q, e, uRadii.x);
  if (ground.x < ground.y && ground.y > open.x) {
    open.y = ground.x;
    cloud = smoothstep(-0.05, 0.1, dot(q + e * ground.x, sun) / uRadii.x);
  }
  // The planet's shadow: a tube behind it.
  float back = dot(q, sun);
  float turn = dot(e, sun);
  vec3 across = e - sun * turn;
  vec2 dark = ballAt(q - sun * back, across, uRadii.x);
  float edge = -back / turn;
  dark = both(dark, turn > 0.0 ? vec2(-1.0e9, edge) : vec2(edge, 1.0e9));

  vec3 p = (vView - uCenter) * uAxes;
  vec3 d = ray * uAxes;
  vec2 all = vec2(0.0);
  vec2 unlit = vec2(0.0);
  for (int i = 0; i < RINGS; i++) {
    vec2 outer = tubeAt(p, d, uEdges[i].z);
    if (outer.x >= outer.y) continue;
    vec2 hole = tubeAt(p, d, uEdges[i].x);
    vec2 near = both(vec2(outer.x, hole.x), open);
    vec2 far = both(vec2(hole.y, outer.y), open);
    all += along(i, near, p, d, px) + along(i, far, p, d, px);
    unlit += along(i, both(near, dark), p, d, px) + along(i, both(far, dark), p, d, px);
  }
  if (all.x <= 0.0) discard;
  float light = 2.0 * all.x;
  outColor = vec4(encode(vec3(lift(light, light, cloud) * (1.0 - unlit.x / all.x))) * uFade, 1.0);
  // Moons go before or behind the middle of what the ray passes.
  gl_FragDepth = depthOf(vView.z + ray.z * all.y / all.x);
}`
