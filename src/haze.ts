/** Haze so thick that it hides what is below it: how light goes through it. The tables are made by scripts/build-haze.ts and loaded by hazes.ts. */

export interface HazeInfo {
  /** Between which heights the tables hold, km above the solid body. */
  floor: number
  top: number
  /** Up to there, nothing can be seen through it. */
  opaque: number
  /** Where half of the light passes beside the globe: its edge, to the eye. */
  edge: number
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
/** A row for each height and one for the ground, a column for each height of the Sun: first for light scattered once, then for light scattered often. */
export const LIT = { rows: 32, columns: 40 }

const [ROWS, COLUMNS] = [LIT.rows.toFixed(1), LIT.columns.toFixed(1)]
/** Goes after ROUND_GLSL of scene.ts. */
export const HAZE_GLSL = /* glsl */ `
uniform sampler2D uCurve;
uniform sampler2D uLit;
uniform vec4 uShell;   // the lowest and the highest place in the tables and the edge of what is opaque, km from the center, and whether the tables are there
uniform vec3 uSlim;
uniform vec3 uFull;

float columnOf(float up) { return (sign(up) * sqrt(abs(up)) + 1.0) * 0.5 * (${COLUMNS} - 1.0) + 0.5; }

// Light that comes from the haze and what is below it along a ray; \`through\` is what gets past. Loss and light are put
// together exactly within each step. Against a fine sum, 8 steps are off by 0.5 of 255 brightness levels on average, and by 6 at worst.
vec3 hazelight(vec3 p, vec3 d, vec3 s, out vec3 through) {
  float middle = dot(p, d);
  vec3 side = p - d * middle;
  float aside = dot(side, side);
  float size = uShell.y - uShell.x;
  float reach = sqrt(max(uShell.y * uShell.y - aside, 0.0));
  float low = uShell.x * uShell.x - aside;
  bool ends = low > 0.0;
  int steps = ends ? 8 : 16;
  float dt = ((ends ? -sqrt(low) : reach) + reach) / float(steps);
  float turned = acos(clamp(dot(d, s), -1.0, 1.0)) / PI;
  vec3 once = texture(uCurve, vec2((turned * ${(CURVE.width - 1).toFixed(1)} + 0.5) / ${CURVE.width.toFixed(1)}, 0.25)).rgb;
  vec3 taken = vec3(0.0);
  vec3 left = vec3(1.0);
  vec3 straight = vec3(1.0);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < steps; i++) {
    vec3 q = side + d * ((float(i) + 0.5) * dt - reach);
    float r = length(q);
    float h = clamp((r - uShell.x) / size, 0.0, 1.0);
    vec2 at = vec2(columnOf(dot(q, s) / r), (h * (${ROWS} - 1.0) + 0.5) / (${ROWS} + 1.0));
    taken += texture(uCurve, vec2((h * ${(CURVE.width - 1).toFixed(1)} + 0.5) / ${CURVE.width.toFixed(1)}, 0.75)).rgb * dt / size;
    vec3 leftNow = exp(-taken);
    vec3 straightNow = exp(-taken * uSlim);
    sum += (straight - straightNow) / uSlim * once * texture(uLit, vec2(at.x / (2.0 * ${COLUMNS}), at.y)).rgb;
    sum += (left - leftNow) * texture(uLit, vec2((at.x + ${COLUMNS}) / (2.0 * ${COLUMNS}), at.y)).rgb;
    left = leftNow;
    straight = straightNow;
  }
  if (ends) {
    vec3 q = side - d * sqrt(low);
    sum += left * texture(uLit, vec2(columnOf(dot(q, s) / uShell.x) / (2.0 * ${COLUMNS}), (${ROWS} + 0.5) / (${ROWS} + 1.0))).rgb;
  }
  through = ends ? vec3(0.0) : exp(-taken * uFull);
  return sum;
}
`
