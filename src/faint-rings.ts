/**
 * The rings of Jupiter, Uranus and Neptune, and the faint ones of Saturn. Most are far too thin to be seen: Jupiter's
 * let more than 99.999% of the light pass. Places, shapes and densities are measured, and so is how much light dust
 * sends on in which direction. Only then is it brightened, see LIFT.
 */
import type { BodyId } from './bodies.ts'
import { cross } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import type { SourceId } from './facts.ts'
import { MEASURED_PHASE, RINGS_SHARED } from './rings.ts'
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
  /** How quickly it fades: evenly, or faster at first. The power of the share of the way to the edge. */
  fades?: number
  /** Light that it returns toward the Sun for its density: seen from above, a white surface would be `1 / (shine * depth)` times as bright. */
  shine?: number
  /** Share of its light that comes from dust, which is far brighter with the Sun behind it. Rocks and ice are dark then. */
  dust?: number
  /** How much of red, green and blue it returns, compared with green. */
  tint?: readonly [number, number, number]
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
   * it comes from; mostly in the middle, in which case it also thins out toward the planet; or like the E ring of Saturn,
   * which is flattest where its moon is.
   */
  spread?: 'even' | 'ends' | 'middle' | 'flared'
}

export interface FaintRings {
  rings: readonly FaintRing[]
  /** What the view of the planet should show whole: the outer edge of the brightest of them, km. */
  main: number
  /** Light of the brightest of them as they usually are on the screen, compared with a white surface. It sets how long the picture is exposed. */
  bright: number
  /** Edge of dense rings that are drawn apart from these, km. */
  dense?: number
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

/**
 * What the particles of Uranus' narrow rings return, 0.043 after Gibbard et al. 2005, and a little more, because in a thin
 * layer they shade each other more than in rings only a few particles high. With this, all of these rings together return
 * what Keck measured in 2003 and 2004 (de Pater et al. 2006, table 3), 20% too much in one year and too little in the other.
 */
const COAL = 0.056

const uranus = (name: string, inner: Edge, outer: Edge, depth: number, at = 0, perDay = 0): FaintRing =>
  ({ name, inner, outer, depth, turns: [VOYAGER, at, perDay] })
/** Neptune's particles as Voyager 2 saw them in the arcs (table 5.3 of the review). */
const ARC_SHINE = 0.055
const arc = (name: string, from: number, to: number): FaintRing =>
  ({ name, inner: 62_925.5, outer: 62_940.5, depth: 0.1, shine: ARC_SHINE, dust: 0.5, arc: to - from, turns: [VOYAGER_NEPTUNE, (from + to) / 2, ARCS], seen: [VOYAGER_NEPTUNE, WEBB] })
/** Dust at Saturn whose light was measured, but not its density. That is what particles as dark as coal would need. */
const dusty = (name: string, inner: number, outer: number, light: number, more: Partial<FaintRing> = {}): FaintRing =>
  ({ name, inner, outer, depth: light / COAL, dust: 1, ...more })
/**
 * Its oval orbit after Bosh et al. 2002, as table 5 of Scharringhausen and Nicholson 2013 has it. French et al. 2012: as
 * much light as a white band of `light` km, nine tenths of it within 580 km, and on average 29 stars lost as much light
 * as behind `covers` km of an optical depth of 1.
 */
const F = { closer: 140_223.7 * 2.53e-3, light: 0.66, covers: 9.99, fades: 3, half: 290 / (1 - 0.1 ** (1 / 4)) }
/** The main ring returns this much light in green, and nearly twice as much in red as in blue (figure 6.7 of the review). */
const JUPITER = { shine: 1.4e-7 / 5e-6, dust: 1, tint: [1.35, 1, 0.7] } as const
/** Half of its light comes from larger pieces when the Sun is behind the camera (figure 6.8). */
const JUPITER_MAIN = { ...JUPITER, dust: 0.5 }

export const FAINT_RINGS: Partial<Record<BodyId, FaintRings>> = {
  // Edges from the review of de Pater et al. 2018. Sources disagree about the densities: the halo has the 10⁻⁶ of the
  // review's text and NASA's ring table, not the 3 × 10⁻⁶ of the older fact sheet, which gives the main ring. Thebe has the
  // 10⁻⁸ of the review's table, which fits what it says about the ring's brightness, and not the 10⁻⁷ of the others. The
  // halo's thickness is that of the ring table: the review's 5 × 10⁴ km do not fit its own text.
  jupiter: {
    main: 129_100,
    bright: 3e-6,
    sources: ['jupiterRings'],
    rings: [
      { name: 'Halo', inner: 100_000, outer: 122_400, depth: 1e-6, thick: 10_000, spread: 'middle', ...JUPITER, tint: undefined },
      { name: 'Main', inner: 122_400, outer: 129_100, depth: 5e-6, thick: 100, spread: 'even', ...JUPITER_MAIN },
      { name: 'Amalthea', inner: 122_400, outer: 181_350, depth: 1e-7, thick: 2300, spread: 'ends', ...JUPITER },
      { name: 'Thebe', inner: 122_400, outer: 221_900, depth: 1e-8, thick: 8500, spread: 'ends', ...JUPITER },
    ],
  },
  // How much light they return with the Sun behind the camera. D: Cassini's picture from 2005 in figure 4 of Hedman et al.
  // 2007, whose faintest part only shows against the Sun and is scaled back from there. Its outer part is mostly larger
  // pieces: against the Sun it was hardly brighter. G: table 6 of Hedman & Stark 2015, its shape after Hedman et al. 2007. E: figure 3 of Hedman et al.
  // 2012, seen 50° from the Sun, and scaled back. Its edges and that of G on the inside are those of NASA's ring table.
  saturn: {
    main: 136_770,
    bright: 0.06,
    dense: 136_770,
    sources: ['saturnRingTable'],
    rings: [
      dusty('D', 66_900, 73_200, 2e-6),
      dusty('D68', 67_630, 67_670, 8e-6),
      dusty('D72', 71_300, 71_800, 8e-6, { peak: 71_560 }),
      dusty('D73', 73_100, 73_450, 4e-5, { peak: 73_270, dust: 0.7 }),
      dusty('D, outer part', 73_200, 74_490, 7.6e-5, { dust: 0.025 }),
      { name: 'F', inner: [140_223.7 - F.half, F.closer], outer: [140_223.7 + F.half, F.closer], peak: 140_223.7, fades: F.fades, depth: (F.covers * (F.fades + 1)) / (2 * F.half), shine: F.light / F.covers, dust: 1, turns: [0, 24.1, 2.7001] },
      dusty('G', 166_000, 177_000, 3e-7, { peak: 168_000, fades: 2 }),
      dusty('E', 180_000, 480_000, 1.7e-6, { peak: 240_000, fades: 5, thick: 30_000, spread: 'flared' }),
    ],
  },
  // The ten narrow ones from 34 times that a star passed behind them, 1977 to 2006 (French et al. 2024, table 5),
  // densities and Zeta from the ring tables, Nu and Mu from the telegram of their discovery (CBET 326). How dense Nu and
  // Mu are, and how much light they return, is from de Pater et al. 2026: in Hubble's blue, green, and far red (F775W), 1.93,
  // 1.70 and 1.44 m of a white surface for Mu, and 0.40, 0.41 and 0.45 m for Nu. Zeta returns what Keck saw in 2007, brought from infrared to
  // visible light as in Hedman et al. 2023, section 5. Left out are waves of a few km in some
  // edges, and that rings 6, 5 and 4 are tilted by up to 0.06°, which lifts them by 45 km at most.
  uranus: {
    main: 51_179,
    bright: 0.0085,
    backward: true,
    sources: ['uranusRings', 'uranusOuterRings'],
    rings: [
      { name: 'Zeta', inner: 37_850, outer: 41_350, depth: 0.0045, shine: (0.4 * 1.4e-5) / 0.0045, dust: 1 },
      uranus('6', [41_835.92, 42.068], [41_838.237, 42.93], 0.3, 181.657, 2.7619579),
      uranus('5', [42_233.577, 80.052], [42_236.261, 80.463], 0.5, 176.819, 2.6715756),
      uranus('4', [42_569.511, 44.931], [42_572.743, 45.742], 0.3, 255.88, 2.5980293),
      uranus('Alpha', [44_714.884, 32.512], [44_722.161, 35.335], 0.4, 206.074, 2.1855003),
      uranus('Beta', [45_656.77, 18.573], [45_665.286, 21.745], 0.3, 317.925, 2.0308229),
      uranus('Eta', [47_174.853, 0], [47_177.08, 0], 0.4),
      uranus('Gamma', [47_624.606, 5.016], [47_627.865, 5.47], 0.3, 48.72, 1.751465),
      uranus('Delta', [48_297.775, 0], [48_302.752, 0], 0.5),
      { name: 'Lambda', inner: 50_025.4, outer: 50_027.7, depth: 0.1, dust: 1 },
      uranus('Epsilon', [51_120.014, 386.53], [51_178.588, 425.242], 0.8, 307.076, 1.3632575),
      { name: 'Nu', inner: 66_100, outer: 69_900, peak: 67_300, depth: 3e-5, shine: 0.41 / (3e-5 * 1.9e6), dust: 1, tint: [1.1, 1, 0.98] },
      { name: 'Mu', inner: 86_000, outer: 103_000, peak: 97_700, depth: 1e-5, shine: 1.7 / (1e-5 * 8.5e6), dust: 1, tint: [0.85, 1, 1.13] },
    ],
  },
  // From the review of de Pater et al. 2018, also how much of each is dust. It leaves open how dense Arago is, the brighter
  // outer edge of Lassell. Counted like Lassell itself, on top of it, it is at least denser than its surroundings. The arcs
  // change: these two are as Voyager 2 saw them (Fraternité after Souami et al. 2022, Egalité after Wikipedia, whose numbers
  // 1 and 2 are swapped). Courage and Liberté were gone by 2009, and nobody has published how long the new one is, Sincérité.
  neptune: {
    main: 62_940.5,
    bright: 4e-4,
    sources: ['neptuneRings'],
    rings: [
      { name: 'Galle', inner: 41_000, outer: 43_000, depth: 1e-4, shine: ARC_SHINE, dust: 1 },
      { name: 'Le Verrier', inner: 53_150, outer: 53_250, depth: 0.003, shine: ARC_SHINE, dust: 0.5 },
      { name: 'Lassell', inner: 53_200, outer: 57_200, depth: 1e-4, shine: ARC_SHINE, dust: 1 },
      { name: 'Arago', inner: 57_150, outer: 57_250, depth: 1e-4, shine: ARC_SHINE, dust: 1 },
      { name: 'Adams', inner: 62_925.5, outer: 62_940.5, depth: 0.003, shine: ARC_SHINE, dust: 0.3 },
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

/** How a ring is spread over its height, as the shader counts it. */
const SPREADS = ['even', 'ends', 'middle', 'flared'] as const

/** What each ring needs in the shader, four numbers each. The first two of `looks` change with time. */
export function ringNumbers(rings: readonly FaintRing[]) {
  const edges = rings.map(({ inner, outer }) => [...edge(inner), ...edge(outer)])
  const looks = rings.map(({ depth, peak }, i) => [1, 0, depth * (edges[i][2] - edges[i][0]), peak ? (peak - edges[i][0]) / (edges[i][2] - edges[i][0]) : 0])
  const shapes = rings.map(({ arc, thick = 0, spread = 'even', fades = 1 }) => [arc ? Math.cos((arc * Math.PI) / 360) : -2, thick, SPREADS.indexOf(spread), fades])
  const shines = rings.map(({ shine = COAL, tint = [1, 1, 1], dust = 0 }) => [...tint.map((c) => (c * shine * EXPOSURE) / 2), dust])
  return { edges, looks, shapes, shines }
}

/** That of all globes. */
const EXPOSURE = 1.5
/** What is a thousand times fainter than another ring is shown as if it were 16 times fainter. */
export const LIFT = 2.5
/** How bright a ring like the brightest of its planet is then, compared with a white surface. */
export const TOP = 0.2

/**
 * How dust sends on light, by the angle between where that was going and where it goes now: three times the function of
 * Henyey and Greenstein, which together fit what Cassini measured at the G ring from 0.5° to 170° (Hedman & Stark 2015,
 * table 7). The dust of the D and F rings and of Jupiter's main ring behaves nearly the same. 1 is the light toward the Sun.
 */
const DUST = [[0.995, 0.643], [0.665, 0.176], [0.035, 0.181]] as const
/** Closer to the Sun than this, nobody has measured it, degrees. */
const LEAST_ANGLE = 0.5
const henyey = (g: number, cos: number) => (1 - g * g) / (1 + g * g - 2 * g * cos) ** 1.5
const dustAt = (cos: number) => DUST.reduce((sum, [g, w]) => sum + w * henyey(g, Math.min(cos, Math.cos((LEAST_ANGLE * Math.PI) / 180))), 0)
/** The same for a phase angle in radians: that between the Sun and the eye, as seen from the ring. */
export const dustLight = (phase: number) => dustAt(-Math.cos(phase)) / dustAt(-1)
/** Rocks and ice, like the particles of Saturn's main rings (rings.ts). */
export const rockLight = (phase: number) => Math.min(1, ((Math.PI - phase) / (Math.PI - MEASURED_PHASE)) ** 3.09)

const SHARED = /* glsl */ `
in vec3 vView;
uniform vec3 uCenter;
uniform vec3 uRadii;
uniform mat3 uAxes;
uniform vec3 uSun;
uniform vec4 uEdges[RINGS];
uniform vec4 uLooks[RINGS];
uniform vec4 uShapes[RINGS];
uniform vec4 uShines[RINGS];
uniform float uFade;
uniform float uBright;
uniform float uDense;
uniform float uLifted;
${RINGS_SHARED}
// Where a ray meets a ball around the center, or nothing, if the second is not larger.
vec2 ballAt(vec3 p, vec3 d, float r) {
  float a = dot(d, d);
  float b = dot(p, d) / a;
  float h = b * b - (dot(p, p) - r * r) / a;
  return h < 0.0 ? vec2(1.0, -1.0) : vec2(-b - sqrt(h), -b + sqrt(h));
}
float henyey(float g, float c) {
  float x = 1.0 + g * g - 2.0 * g * c;
  return (1.0 - g * g) / (x * sqrt(x));
}
// How much light comes from rocks, and from dust, toward the eye. Both are 1 toward the Sun. And how far behind the ring that is, from 60° to 120°.
vec3 scattered(vec3 ray) {
  float c = clamp(dot(ray, uSun), -1.0, ${Math.cos((LEAST_ANGLE * Math.PI) / 180).toFixed(8)});
  float dust = ${DUST.map(([g, w]) => `${w.toFixed(3)} * henyey(${g.toFixed(3)}, c)`).join(' + ')};
  return vec3(min(1.0, pow(acos(c) / (PI - ${MEASURED_PHASE}), 3.09)), dust / ${dustAt(-1).toFixed(6)}, smoothstep(-0.5, 0.5, c));
}
// With the Sun behind it, dust bends light past itself, and has no color of its own any more.
vec3 shineOf(int i, vec3 both) {
  vec3 own = uShines[i].rgb;
  return mix(own * both.x, mix(own, own.ggg, both.z) * both.y, uShines[i].w);
}
// The root is what brightens faint rings. In front of clouds in daylight, they stay as faint as they are.
vec3 lift(vec3 light, vec3 lifted, float cloud) {
  float most = max(lifted.r, max(lifted.g, lifted.b));
  if (most <= 0.0) return light;
  float shown = ${TOP.toFixed(2)} * pow(most / (uBright * ${EXPOSURE.toFixed(1)}), ${(1 / LIFT).toFixed(4)});
  return max(light, lifted / most * (shown / (1.0 + shown)) * (1.0 - cloud) * uLifted);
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

  vec3 phase = scattered(normalize(ray));
  vec3 light = vec3(0.0);
  vec3 lifted = vec3(0.0);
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
    float peak = mix(from, to, uLooks[i].w);
    // Once it is narrower than a pixel, only its average counts.
    if (peak > from) depth *= wide < 2.0 * px ? 1.0 / (1.0 + uShapes[i].w) : pow(max(0.0, r < peak ? (r - from) / (peak - from) : (to - r) / (to - peak)), uShapes[i].w);
    // Scattered once, the same as in rings.ts.
    float through = exp(-depth / mu);
    float here = 2.0 * depth / mu * (sunny ? shrink(depth * (1.0 / mu + 1.0 / mu0))
      : exp(-depth / max(mu, mu0)) * shrink(depth * abs(1.0 / mu - 1.0 / mu0)));
    here *= wide / drawn;
    vec3 color = here * shineOf(i, phase);
    light += color * cover;
    lifted += color * cover * cover * cover;   // the root leaves of it an even edge
    past *= 1.0 - wide / drawn * cover * (1.0 - through);
  }
  if (past == 1.0 && lifted.g == 0.0) discard;
  vec3 d = toBall(ray);
  vec2 ground = ballAt(p, d, uRadii.x);
  float cloud = ground.x < ground.y && ground.x > 0.0 ? smoothstep(-0.05, 0.1, dot(p + d * ground.x, toSunBall()) / uRadii.x) : 0.0;
  vec3 color = lift(light, lifted, cloud) * day;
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

// Averaged over the height of a pixel, in which a thin ring would have holes.
vec2 levels(vec2 part, vec3 p, vec3 d, float high) {
  float steep = abs(d.z) < 1.0e-6 ? 1.0e-6 : d.z;
  return both(part, vec2(-p.z, -p.z) / steep + vec2(-high, high) / abs(steep));
}

// Optical depth of a ring along a part of the ray, the same times the middle of that part, and how much of it is in sunlight.
#if FLARED
// Saturn's E ring: half of it within 2500 km of the plane at Enceladus, and 5000 km at Mimas and Tethys (Hedman et al. 2012).
// What changes on the way through is added up in steps.
vec3 along(int i, vec2 part, vec2 dark, vec3 p, vec3 d, float px) {
  const int STEPS = 8;
  float tall = 0.5 * uShapes[i].y;
  part = levels(part, p, d, tall + 0.5 * px);
  if (part.y <= part.x) return vec3(0.0);
  float peak = mix(uEdges[i].x, uEdges[i].z, uLooks[i].w);
  float one = (part.y - part.x) / float(STEPS);
  float half_ = 0.5 * max(abs(d.z) * one, px);
  float most = uLooks[i].z / (uEdges[i].z - uEdges[i].x) * one * length(d) * 0.5 / (2.0 * half_);
  vec3 sum = vec3(0.0);
  for (int k = 0; k < STEPS; k++) {
    float at = part.x + (float(k) + 0.5) * one;
    vec3 middle = p + d * at;
    float r = length(middle.xy);
    float share = max(0.0, r < peak ? (r - uEdges[i].x) / (peak - uEdges[i].x) : (uEdges[i].z - r) / (uEdges[i].z - peak));
    float high = 2500.0 + 0.05 * min(abs(r - peak), 1.0e5);
    vec2 ends = clamp(middle.z + vec2(half_, -half_), -tall, tall) / high;
    float depth = most * pow(share, r < peak ? 2.0 : uShapes[i].w) * (atan(ends.x) - atan(ends.y)) / atan(tall / high);
    vec2 unlit = both(vec2(at - 0.5 * one, at + 0.5 * one), dark);
    sum += depth * vec3(1.0, at, 1.0 - max(0.0, unlit.y - unlit.x) / one);
  }
  return sum;
}
#else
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
vec2 through(int i, vec2 part, vec3 p, vec3 d, float px) {
  part = levels(part, p, d, 0.5 * (uShapes[i].y + px));
  if (part.y <= part.x) return vec2(0.0);
  float at = 0.5 * (part.x + part.y);
  vec3 middle = p + d * at;
  float half_ = 0.5 * max(abs(d.z) * (part.y - part.x), px);
  float wide = uEdges[i].z - uEdges[i].x;
  float depth = uLooks[i].z / wide * (part.y - part.x) * length(d) * (below(middle.z + half_, uShapes[i]) - below(middle.z - half_, uShapes[i])) / (2.0 * half_);
  if (uShapes[i].z > 1.5) depth *= 2.0 * clamp((length(middle.xy) - uEdges[i].x) / wide, 0.0, 1.0);
  return vec2(depth, depth * at);
}
vec3 along(int i, vec2 part, vec2 dark, vec3 p, vec3 d, float px) {
  vec2 here = through(i, part, p, d, px);
  return vec3(here, max(0.0, here.x - through(i, both(part, dark), p, d, px).x));
}
#endif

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
  // In front of dense rings, as in front of clouds.
  float plane = -p.z / (abs(d.z) < 1.0e-6 ? 1.0e-6 : d.z);
  if (uDense > 0.0 && plane > open.x && plane < open.y) cloud = max(cloud, 1.0 - smoothstep(uDense - px, uDense + px, length((p + d * plane).xy)));
  vec3 phase = scattered(normalize(ray));
  vec2 all = vec2(0.0);
  vec3 light = vec3(0.0);
  for (int i = 0; i < RINGS; i++) {
    vec2 outer = tubeAt(p, d, uEdges[i].z);
    if (outer.x >= outer.y || uLooks[i].z == 0.0) continue;
    vec2 hole = tubeAt(p, d, uEdges[i].x);
    vec2 near = both(vec2(outer.x, hole.x), open);
    vec2 far = both(vec2(hole.y, outer.y), open);
    vec3 here = along(i, near, dark, p, d, px) + along(i, far, dark, p, d, px);
    all += here.xy;
    light += 2.0 * here.z * shineOf(i, phase);
  }
  if (all.x <= 0.0) discard;
  outColor = vec4(encode(lift(light, light, cloud)) * uFade, 1.0);
  // Moons go before or behind the middle of what the ray passes.
  gl_FragDepth = depthOf(vView.z + ray.z * all.y / all.x);
}`
