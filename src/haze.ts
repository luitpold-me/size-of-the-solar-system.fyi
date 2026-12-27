/** Haze, clouds and dust around other worlds: how light goes through them. The tables are made by scripts/build-haze.ts and loaded by hazes.ts. */

export interface HazeInfo {
  /** Between which heights the tables hold, km above the solid body. */
  floor: number
  top: number
  /** Up to there, nothing can be seen through it. 0 if the ground shows. */
  opaque: number
  /** Where half of the light passes beside the globe: the edge of a body whose ground does not show. 0 if more passes everywhere. */
  edge: number
  /** Over how many km it thins out by a factor of e. */
  thins: number
  /** How much of the contrast of the ground gets through in the middle of the disk, for each color. */
  contrast: number[]
  /**
   * What happens to light depends on how it is counted. Relative to what light scattered often loses on its way, this is
   * what light scattered once loses, and what a picture of the background does, for each color.
   */
  slim: number[]
  full: number[]
  /** What was fitted to the measured brightness of the disk, see scripts/hazes.ts. */
  fit: number[]
}

/** One row over the angle by which light is turned, and one over the height. */
export const CURVE = { width: 181 }
/** A row for each height and one for the ground, and a column for each height of the Sun, three times: see `scatter` in scripts/scatter.ts. */
export const LIT = { rows: 40, columns: 96 }
/** The cosines of the angle between the Sun and straight up lie evenly in the table around the horizon up to about this, and farther apart above. */
const EVEN = 0.05
const WIDE = Math.asinh(1 / EVEN)
/** Where a cosine lies between the first and the last column, from 0 to 1, and back. */
export const placeOf = (cosine: number) => (Math.asinh(cosine / EVEN) / WIDE + 1) / 2
export const cosineAt = (place: number) => EVEN * Math.sinh((2 * place - 1) * WIDE)

const [ROWS, COLUMNS] = [LIT.rows.toFixed(1), LIT.columns.toFixed(1)]
/** Goes after ROUND_GLSL of scene.ts. */
export const HAZE_GLSL = /* glsl */ `
// Not in low precision, which is what phones may take without this: straight ahead, the first goes up to 200.
uniform highp sampler2D uCurve;
uniform highp sampler2D uLit;
uniform vec4 uShell;   // km from the center: the lowest and the highest place in the tables, the top of what is opaque; and over how many km it thins out
uniform float uReady;  // whether the tables are there
uniform vec3 uSlim;
uniform vec3 uFull;
uniform float uDimmed; // as much as the map, so that the haze is not too bright beside it

float columnOf(float up) { return (asinh(up / ${EVEN}) / ${WIDE.toFixed(6)} + 1.0) * 0.5 * (${COLUMNS} - 1.0) + 0.5; }

// How many km a place is outside of the shadow of the body, or less than zero inside of it.
float shadow(vec3 q, vec3 s) {
  float toward = dot(q, s);
  return toward > 0.0 ? uShell.y : length(q - s * toward) - uShell.x;
}

// Light that comes from the haze and what is below it along a ray that passes the center at \`side\`; \`through\` is what gets
// past. The viewer is at \`eye\`, counted along the ray from there, and may be in the haze. \`ground\` is how light the ground is
// where the ray ends, compared with its average. Loss and light are put together exactly within each step. Against a fine
// sum, 10 steps down to the lowest place are off by 0.4 of 255 brightness levels on average, and by 5 at worst.
vec3 along(vec3 side, vec3 d, vec3 s, float eye, vec3 ground, out vec3 through) {
  float aside = dot(side, side);
  float size = uShell.y - uShell.x;
  float reach = sqrt(max(uShell.y * uShell.y - aside, 0.0));
  float low = uShell.x * uShell.x - aside;
  bool ends = low > 0.0 && eye < -sqrt(low);
  float from = clamp(eye, -reach, reach);
  int steps = ends ? 10 : 20;
  float dt = ((ends ? -sqrt(low) : reach) - from) / float(steps);
  float turned = acos(clamp(dot(d, s), -1.0, 1.0)) / PI;
  vec3 once = texture(uCurve, vec2((turned * ${(CURVE.width - 1).toFixed(1)} + 0.5) / ${CURVE.width.toFixed(1)}, 0.25)).rgb;
  vec3 taken = vec3(0.0);
  vec3 left = vec3(1.0);
  vec3 straight = vec3(1.0);
  vec3 sum = vec3(0.0);
  // How far each place is from the shadow of the body, which has the shape of a pipe, changes evenly enough along a step.
  float before = shadow(side + d * from, s);
  for (int i = 0; i < steps; i++) {
    vec3 q = side + d * (from + (float(i) + 0.5) * dt);
    float after = shadow(side + d * (from + float(i + 1) * dt), s);
    float lit = clamp(0.5 + 0.5 * (before + after) / max(abs(after - before), 1.0), 0.0, 1.0);
    before = after;
    float r = length(q);
    float h = clamp((r - uShell.x) / size, 0.0, 1.0);
    vec2 at = vec2(columnOf(dot(q, s) / r), (h * (${ROWS} - 1.0) + 0.5) / (${ROWS} + 1.0));
    taken += texture(uCurve, vec2((h * ${(CURVE.width - 1).toFixed(1)} + 0.5) / ${CURVE.width.toFixed(1)}, 0.75)).rgb * dt / size;
    vec3 leftNow = exp(-taken);
    vec3 straightNow = exp(-taken * uSlim);
    sum += (straight - straightNow) / uSlim * once * lit * texture(uLit, vec2(at.x / (3.0 * ${COLUMNS}), at.y)).rgb;
    sum += (left - leftNow) * (lit * texture(uLit, vec2((at.x + ${COLUMNS}) / (3.0 * ${COLUMNS}), at.y)).rgb
      + texture(uLit, vec2((at.x + 2.0 * ${COLUMNS}) / (3.0 * ${COLUMNS}), at.y)).rgb);
    left = leftNow;
    straight = straightNow;
  }
  if (ends) {
    vec3 q = side - d * sqrt(low);
    sum += left * ground * texture(uLit, vec2(columnOf(dot(q, s) / uShell.x) / (3.0 * ${COLUMNS}), (${ROWS} + 0.5) / (${ROWS} + 1.0))).rgb;
  }
  through = ends ? vec3(0.0) : exp(-taken * uFull);
  return sum;
}

// The same for a pixel \`wide\` km across. At the edge, the haze can be thinner than that: from one point alone, a ring of
// light would break into dashes. So several rays go through the part of the pixel that shows haze, and one through what is
// inside of it.
vec3 hazelight(vec3 side, vec3 d, vec3 s, float eye, float wide, vec3 ground, out vec3 through) {
  float aside = max(length(side), 1e-3);
  float low = aside - 0.5 * wide;
  float high = aside + 0.5 * wide;
  if (high <= uShell.z || wide < 1e-3) return uDimmed * along(side, d, s, eye, ground, through);
  float from = max(low, uShell.z);
  float to = min(high, uShell.y);
  int rays = int(clamp(ceil((to - from) / uShell.w), 1.0, 8.0));
  float share = max(to - from, 0.0) / wide / float(rays);
  vec3 sum = vec3(0.0);
  vec3 passed;
  through = vec3(max(high - max(low, uShell.y), 0.0) / wide);
  if (share > 0.0) for (int i = 0; i < rays; i++) {
    sum += share * along(side / aside * mix(from, to, (float(i) + 0.5) / float(rays)), d, s, eye, ground, passed);
    through += share * passed;
  }
  if (low < uShell.z) {
    share = (uShell.z - low) / wide;
    sum += share * along(side / aside * 0.5 * (low + uShell.z), d, s, eye, ground, passed);
    through += share * passed;
  }
  return uDimmed * sum;
}
`
