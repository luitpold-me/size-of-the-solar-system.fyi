/** Saturn's rings: how a thin layer of particles returns and passes light. The measured part is in data/rings.bin and data/rings-fine.bin. */

/**
 * Main rings, from the inner edge of the C ring to the outer edge of the A ring, in km from Saturn's center. The data
 * file covers a little more: `steps` times red, green and blue of the particles, and the light that passes straight down.
 */
export const RINGS = { inner: 74_490, outer: 136_770, from: 74_000, to: 137_200, steps: 4096 }

/**
 * What passes straight down for each kilometer, in data/rings-fine.bin. Loaded only for the view from close up. A picture
 * can be 4,096 wide on every phone, hence the rows.
 */
export const FINE = { from: 74_000, steps: 65_536, columns: 4096, rows: 16 }
/** Steps of a byte that are small where a ring is nearly empty and where it is nearly solid. */
export const toFine = (passes: number) => Math.acos(Math.sqrt(passes)) / (Math.PI / 2)
/** From how many km per pixel on the fine picture is drawn, and from where on alone. */
export const FINE_KM = [16, 8] as const

/** Angle between Sun and eye at the rings when Hubble measured their brightness, in radians. */
export const MEASURED_PHASE = 0.0377

/**
 * Light that is scattered once in a layer and comes back on the sunny side (Chandrasekhar 1960). `mu` and `mu0` are the
 * sines of the heights of eye and Sun above the layer. The particle color is the brightness of a thick layer when both
 * are equal, hence the 2.
 */
export const returned = (depth: number, mu: number, mu0: number) =>
  ((2 * mu0) / (mu + mu0)) * (1 - Math.exp(-depth * (1 / mu + 1 / mu0)))

/** For the rings of all planets. Needs the planet's radii and axes and the direction of the Sun. */
export const RINGS_SHARED = /* glsl */ `
// In the planet's own frame, stretched so that it is a ball.
vec3 toBall(vec3 v) { return (v * uAxes) / uRadii * uRadii.x; }
vec3 toSunBall() { return normalize((uSun * uAxes) / uRadii); }
// Share of sunlight that gets past the planet to a point near it. The Sun is a disk, so shadows get softer with distance.
float besidePlanet(vec3 p, float halfSun) {
  vec3 s = toSunBall();
  float way = dot(p, s);
  float beside = length(p - s * way);
  float soft = halfSun * abs(way) + 0.5 * fwidth(beside);
  return way < 0.0 ? smoothstep(uRadii.x - soft, uRadii.x + soft, beside) : 1.0;
}
// How much is left of what lies behind. The screen adds up encoded light, and this makes the sum right for black and for
// a planet behind the rings.
float dimmed(vec3 color, float past) {
  const float BEHIND = 0.4;
  vec3 left = (encode(color + past * BEHIND) - encode(color)) / encode(vec3(BEHIND));
  return clamp(dot(left, vec3(1.0 / 3.0)), 0.0, 1.0);
}
`

export const RINGS_GLSL = /* glsl */ `
uniform sampler2D uRings;
const float RING_FROM = ${RINGS.from.toFixed(1)};
const float RING_KM = ${(RINGS.to - RINGS.from).toFixed(1)};
const float RING_STEPS = ${RINGS.steps.toFixed(1)};
// Half the width of the Sun in Saturn's sky, in radians. Shadows get softer with distance by this much.
const float HALF_SUN = 4.9e-4;

// Share of sunlight that reaches a point through the rings. Relative to the planet's center.
float throughRings(vec3 p, vec3 pole, vec3 sun) {
  float height = dot(sun, pole);
  float steep = max(abs(height), 1.0e-3);
  float way = -dot(p, pole) / (height < 0.0 ? -steep : steep);
  vec3 hit = p + sun * way;
  float r = length(hit);
  float at = (r - RING_FROM) / RING_KM;
  // The Sun is a disk, so its light crosses the rings on a patch, which is longest in the direction of the Sun.
  float along = dot(hit, sun - pole * height) / (r * sqrt(max(1.0 - height * height, 1.0e-6)));
  float wide = 2.0 * HALF_SUN * abs(way) * sqrt(along * along / (steep * steep) + 1.0 - along * along) / RING_KM;
  wide = max(wide, fwidth(at));
  if (way <= 0.0 || at + wide < 0.0 || at - wide > 1.0) return 1.0;
  // The slant makes light and dark rings differ more, so it has to be applied before they are averaged.
  const int PARTS = 8;
  float level = log2(max(wide * RING_STEPS / float(PARTS), 1.0));
  float light = 0.0;
  for (int i = 0; i < PARTS; i++) {
    float x = at + wide * ((float(i) + 0.5) / float(PARTS) - 0.5);
    light += x < 0.0 || x > 1.0 ? 1.0 : pow(textureLod(uRings, vec2(x, 0.5), level).a, 1.0 / steep);
  }
  return light / float(PARTS);
}
`

export const RINGS_FRAGMENT = /* glsl */ `
${RINGS_GLSL}
in vec3 vView;
in vec2 vPlane;
uniform vec3 uCenter;
uniform vec3 uRadii;
uniform mat3 uAxes;
uniform vec3 uSun;
uniform float uNight;
uniform sampler2D uFine;
uniform float uSharp;    // whether it is there
${RINGS_SHARED}
float passesAt(int km) {
  km = clamp(km, 0, ${FINE.steps - 1});
  float x = cos(texelFetch(uFine, ivec2(km % ${FINE.columns}, km / ${FINE.columns}), 0).r * PI / 2.0);
  return x * x;
}
// What passes straight down, averaged over the width of a pixel.
float fineAt(float r, float wide) {
  const int PARTS = 8;
  float sum = 0.0;
  for (int i = 0; i < PARTS; i++) {
    float x = r - ${FINE.from.toFixed(1)} - 0.5 + wide * ((float(i) + 0.5) / float(PARTS) - 0.5);
    sum += mix(passesAt(int(floor(x))), passesAt(int(floor(x)) + 1), fract(x));
  }
  return sum / float(PARTS);
}
void main() {
  float r = length(vPlane);
  vec4 ring = texture(uRings, vec2((r - RING_FROM) / RING_KM, 0.5));
  float wide = fwidth(r);
  if (uSharp > 0.0 && wide < ${FINE_KM[0].toFixed(1)}) ring.a = mix(ring.a, fineAt(r, wide), uSharp * (1.0 - smoothstep(${FINE_KM[1].toFixed(1)}, ${FINE_KM[0].toFixed(1)}, wide)));
  vec3 ray = normalize(rayThrough(vView));
  float slope = dot(ray, uAxes[2]);
  float height = dot(uSun, uAxes[2]);
  float mu = max(abs(slope), 1.0e-4);
  float mu0 = max(abs(height), 1.0e-4);
  float depth = -log(max(ring.a, 1.0e-5));
  float past = exp(-depth / mu);         // what the eye sees of the things behind
  gl_FragDepth = depthOf(vView.z);
#ifdef ONLY_DEPTH
  // Hides the lines behind the dense parts.
  if (past > 0.5) discard;
  outColor = vec4(0.0);
#else
  if (r < ${RINGS.inner.toFixed(1)} || r > ${RINGS.outer.toFixed(1)}) discard;
  bool sunny = slope * height < 0.0;
  float light;
  if (sunny) light = 2.0 * mu0 / (mu + mu0) * (1.0 - exp(-depth * (1.0 / mu + 1.0 / mu0)));
  else {
    float d = mu - mu0;
    light = abs(d) > 1.0e-3 * mu ? 2.0 * mu0 * (past - exp(-depth / mu0)) / d : 2.0 * depth / mu * past;
  }
  // The particles return light like Callisto does, mostly back to where it came from (Dones et al. 1993).
  float phase = acos(clamp(-dot(ray, uSun), -1.0, 1.0));
  light *= pow((PI - phase) / (PI - ${MEASURED_PHASE}), 3.09);

  float day = besidePlanet(toBall(vView - uCenter), HALF_SUN);
  vec3 color = ring.rgb * (light * day + uNight * (sunny ? 1.0 - day : 1.0) * (1.0 - past));
  outColor = vec4(encode(color), dimmed(color, past));
#endif
}`

/** All sizes of the texture, each half as long as the one before. */
export function ringLevels(file: ArrayBuffer) {
  let level = Float32Array.from(new Uint16Array(file), (x) => x / 65535)
  const levels = [level]
  while (level.length > 4) {
    const from = level
    level = Float32Array.from({ length: from.length / 2 }, (_, i) => {
      const at = (i >> 2) * 8 + (i & 3)
      return (from[at] + from[at + 4]) / 2
    })
    levels.push(level)
  }
  return levels
}
