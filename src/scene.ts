import * as THREE from 'three'
import { AIR, TABLE, sunlightTable } from './air.ts'
import { BODIES, info, isDeep, type BodyId } from './bodies.ts'
import type { Basis } from './camera.ts'
import { GLOW } from './center.ts'
import type { Vec3 } from './ephemeris.ts'
import { FAINT_RINGS, FLAT_FRAGMENT, HULL_VERTEX, THICK_FRAGMENT, outerOf, ringNumbers, ringZero, turnedBy, type FaintRings } from './faint-rings.ts'
import { FADE_RADII, FULL, GLARE_RADII, SOFT, exposureOf, veilOf } from './glare.ts'
import { HAZE_GLSL, type HazeInfo } from './haze.ts'
import { HAZES, HazeLoader, type HazeTables } from './hazes.ts'
import { MAPS, MapLoader, RETRY_MS, loadPicture, type MapInfo, type Worn } from './maps.ts'
import type { Path } from './paths.ts'
import { FINE, FINE_KM, RINGS, RINGS_FRAGMENT, RINGS_GLSL, ringLevels } from './rings.ts'
import type { Bend } from './hull.ts'
import type { Axes } from './rotation.ts'
import fineFile from './data/rings-fine.bin?url'
import { SHAPES, ShapeLoader } from './shapes.ts'
import { AU_KM, add, dot, physical, reachOf, scale, type Light } from './system.ts'

export interface Frame {
  focus: Vec3
  basis: Basis
  height: number
  k: number
  aspect: number
  /** Where the focus sits on screen, in half-screens from the middle. */
  shift: [number, number]
}

/** Shared by all shaders. Depth is logarithmic on both sides of the focus, so 1 km and several light-years coexist. */
const COMMON = /* glsl */ `
precision highp float;
precision highp int;
uniform vec2 uHalf;     // km from center to screen edge, at the focus
uniform float uK;       // perspective strength, 1/km
uniform float uDepth;   // km around the focus where depth is linear
uniform vec2 uShift;    // moves the focus away from panels
const float PI = 3.14159265;
`
const VERTEX = /* glsl */ `${COMMON}
vec4 toClip(vec3 v) {
  float w = 1.0 + v.z * uK;
  return vec4(v.xy / uHalf + uShift * w, 0.0, w);
}
`
const FRAGMENT = /* glsl */ `${COMMON}
out vec4 outColor;
float depthOf(float z) {
  return 0.5 + 0.5 * sign(z) * log2(1.0 + abs(z) / uDepth) / log2(1.0 + 1.0e20 / uDepth);
}
// Half a step of noise, so that soft gradients show no rings.
float dither() {
  return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}
// Linear light to sRGB.
vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  return c + dither();
}
// Direction of the view ray through a point, not normalized: 1 km deeper per unit.
vec3 rayThrough(vec3 v) {
  return vec3(v.xy * uK / (1.0 + v.z * uK), 1.0);
}
// Where a view ray passes closest to a center, relative to that center. As the depth of a halo
// it lies behind the near side of the globe and in front of everything farther away.
vec3 closest(vec3 v, vec3 ray, vec3 center) {
  vec3 p = v - center;
  return p - ray * dot(p, ray) / dot(ray, ray);
}
`

const shared = { uHalf: { value: new THREE.Vector2() }, uK: { value: 0 }, uDepth: { value: 1 }, uShift: { value: new THREE.Vector2() } }

/** Light added to the night side so that a whole globe can be seen, as a share of full sunlight. */
const NIGHT = 0.045
export const night = { value: NIGHT }
/** Light of the brightest cities, on the same scale. In reality, it is far too faint to see beside a sunlit ground. */
const LAMPS = 1

export const material = (vertex: string, fragment: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) =>
  new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERTEX + vertex,
    fragmentShader: FRAGMENT + fragment,
    uniforms: { ...shared, ...uniforms },
    side: THREE.DoubleSide,
    ...extra,
  })

/** Unit globe with z through the north pole and longitude 0 in the middle of the map, whose first row is the north. */
function globe(columns = 256, rows = 128) {
  const position: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let r = 0; r <= rows; r++) {
    const lat = (r / rows - 0.5) * Math.PI
    for (let c = 0; c <= columns; c++) {
      const lon = (c / columns - 0.5) * 2 * Math.PI
      position.push(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat))
      uv.push(c / columns, 1 - r / rows)
      if (r < rows && c < columns) {
        const i = r * (columns + 1) + c
        index.push(i, i + 1, i + columns + 1, i + 1, i + columns + 2, i + columns + 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  // On a ball, the ground faces away from the middle.
  g.setAttribute('normal', g.getAttribute('position'))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

/** Smooth up close, and a light version for bodies that are small on screen. */
const GLOBE = globe()
const SMALL_GLOBE = globe(64, 32)
const SMALL_PX = 30

const GLOBE_VERTEX = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec2 uv;
uniform vec3 uCenter;
uniform vec3 uRadii;
uniform mat3 uAxes;
out vec3 vNormal;
out vec3 vView;
uniform bool uGeodetic;
out vec2 vUv;
#ifdef HAS_SHAPE
uniform mat3 uFromSun;
uniform float uLift;    // km
out vec3 vFromSun;
#endif
void main() {
  // Maps count longitude and latitude as angles at the center, which are not even steps on a body that is not round.
  // Some count latitude by where the ground points instead.
  vec3 ground = position * uRadii;
  // Not as atan(a, b): for a zero with a minus sign, some graphics drivers answer with half a turn.
  float east = atan((uRadii.y - uRadii.x) * position.x * position.y / (dot(uRadii.xy, position.xy * position.xy) + 1.0e-9));
  float north = uGeodetic ? atan(position.z * uRadii.x, length(position.xy) * uRadii.z) : atan(ground.z, length(ground.xy));
  vUv = vec2(uv.x + east / (2.0 * PI), 0.5 - north / PI);
  vNormal = uAxes * (normal / uRadii) * uRadii.x;
  vView = uCenter + uAxes * (position * uRadii);
#ifdef HAS_SHAPE
  // A little above the ground, or it would hide itself.
  vFromSun = uFromSun * (ground + normalize(normal / uRadii) * uLift) * 0.5 + 0.5;
#endif
  gl_Position = toClip(vView);
}`

const glsl = (v: number | number[]) => (Array.isArray(v) ? `vec3(${v.map((x) => x.toFixed(7)).join(', ')})` : v.toFixed(7))

/** Everything around a globe works in its own frame, stretched so that the ellipsoid is a sphere. */
const ROUND_GLSL = /* glsl */ `
uniform vec3 uCenter;
uniform vec3 uRadii;
uniform mat3 uAxes;
uniform vec3 uSun;
vec3 toAir(vec3 v) { return (v * uAxes) / uRadii * uRadii.x; }
// Where the viewer is on a ray, counted from the point closest to the center.
float eyeAlong(vec3 d) { return uK > 0.0 ? dot(toAir(vec3(0.0, 0.0, -1.0 / uK) - uCenter), d) : -1.0e20; }
// Where a ray crosses a sphere around the planet; x > y means it misses.
vec2 crossing(vec3 p, vec3 d, float r) {
  float b = dot(p, d);
  vec3 side = p - d * b;
  float h = r * r - dot(side, side);
  return h < 0.0 ? vec2(1.0, -1.0) : vec2(-b - sqrt(h), -b + sqrt(h));
}
`
/** Sunlight scattered once in clear air. How much of it arrives where comes from a table (air.ts). */
const AIR_GLSL = /* glsl */ `${ROUND_GLSL}
uniform sampler2D uSunlight;
const float TOP = ${glsl(AIR.topKm)};
const float AIR_KM = ${glsl(AIR.airKm)};
const vec3 RAYLEIGH = ${glsl(AIR.rayleigh)};
const vec3 OZONE = ${glsl(AIR.ozone)};
const float HAZE = ${glsl(AIR.haze)};
const float HAZE_LOSS = ${glsl(AIR.hazeLoss)};
// Exposed like a photo: dark sea and land come up, bright ice does not burn out.
vec3 expose(vec3 c) { return 1.0 - exp(-1.7 * c); }

vec3 airAt(float h) {
  return vec3(exp(-h / AIR_KM), exp(-h / ${glsl(AIR.hazeKm)}), max(0.0, 1.0 - abs(h - ${glsl(AIR.ozoneKm)}) / ${glsl(AIR.ozoneHalfWidthKm)}));
}
vec3 loss(vec3 air) { return RAYLEIGH * air.x + HAZE_LOSS * air.y + OZONE * air.z; }

vec3 sunlightAt(vec3 p, vec3 s) {
  float r = length(p);
  float h = clamp(r - uRadii.x, 0.0, TOP);
  float mu = dot(p, s) / r;
  float ratio = uRadii.x / (uRadii.x + h);
  float low = -sqrt(1.0 - ratio * ratio);
  vec2 at = sqrt(vec2(clamp((mu - low) / (1.0 - low), 0.0, 1.0), h / TOP));
  const vec2 SIZE = vec2(${glsl(TABLE.width)}, ${glsl(TABLE.height)});
  // The Sun is half a degree wide, so it sets gradually.
  return texture(uSunlight, (at * (SIZE - 1.0) + 0.5) / SIZE).rgb * smoothstep(low - 0.0047, low + 0.0047, mu);
}

// Light scattered toward the eye between two points of a ray; \`through\` is what gets past.
// Toward the ground the steps get shorter as the air gets denser. Against a fine sum, the worst
// error of 4 such steps is 8 of 255 brightness levels; 8 even steps reach 22.
vec3 airlight(vec3 p, vec3 d, float from, float to, vec3 s, int steps, bool toGround, out vec3 through) {
  float c = dot(d, s);
  const float G = 0.8;
  float air = 3.0 / (16.0 * PI) * (1.0 + c * c);
  float haze = 3.0 / (8.0 * PI) * (1.0 - G * G) * (1.0 + c * c) / ((2.0 + G * G) * pow(1.0 + G * G - 2.0 * G * c, 1.5));
  vec3 sum = vec3(0.0);
  vec3 passed = vec3(0.0);
  float start = from;
  for (int i = 1; i <= steps; i++) {
    float left = 1.0 - float(i) / float(steps);
    float end = to - (to - from) * (toGround ? left * left : left);
    float dt = end - start;
    vec3 q = p + d * (start + 0.5 * dt);
    start = end;
    vec3 a = airAt(max(length(q) - uRadii.x, 0.0));
    vec3 here = loss(a) * dt;
    sum += exp(-passed - here * 0.5) * sunlightAt(q, s) * (RAYLEIGH * a.x * air + HAZE * a.y * haze) * dt;
    passed += here;
  }
  through = exp(-passed);
  return sum * PI;                      // a white, matte surface facing the Sun is 1
}
`

const HALO_VERTEX = GLOBE_VERTEX
  .replace('uniform mat3 uAxes;', 'uniform mat3 uAxes;\nuniform float uHalo;')
  .replace('position * uRadii)', 'position * uRadii * uHalo)')

const PLANET_FRAGMENT = /* glsl */ `
in vec3 vNormal;
in vec3 vView;
in vec2 vUv;
uniform sampler2D uMap;
uniform vec3 uColor;     // of the whole surface, or what white in the map stands for
uniform float uNight;
#ifdef HAS_AIR
uniform sampler2D uLights;
#elif defined(HAS_HAZE)
uniform vec3 uMean;      // color of the whole disk, dimmed as it is drawn
uniform vec3 uContrast;
#else
uniform vec3 uSun;
#endif
#ifdef HAS_RINGS
uniform vec3 uCenter;
uniform mat3 uAxes;
#endif
#ifdef HAS_SHAPE
uniform highp sampler2DShadow uShade;
uniform float uSoft;
uniform float uShaded;  // whether there is such a picture
in vec3 vFromSun;
const vec2 AROUND[8] = vec2[](vec2(-0.38, -0.92), vec2(0.38, 0.92), vec2(0.92, -0.38), vec2(-0.92, 0.38), vec2(0.35, -0.35), vec2(-0.35, 0.35), vec2(0.35, 0.35), vec2(-0.35, -0.35));
#endif
void main() {
  vec3 surface = texture(uMap, vUv).rgb * uColor;
  float day = max(dot(normalize(vNormal), uSun), 0.0);
#ifdef HAS_SHAPE
  // Also where the ground faces the Sun, a hill or the rest of the body can stand in the way. The edge of such a shadow
  // is only known to about one step of the net, so it is that soft.
  float seen = 0.0;
  for (int i = 0; i < 8; i++) seen += texture(uShade, vFromSun + vec3(AROUND[i] * uSoft, 0.0));
  day *= mix(1.0, seen / 8.0, uShaded);
#endif
#ifdef HAS_RINGS
  day *= throughRings(vView - uCenter, uAxes[2], uSun);
#endif
  vec3 light = surface * day;
  vec3 dark = surface * uNight * (1.0 - day);
#ifdef HAS_SHAPE
  // As if this light came from the viewer. Otherwise the night side would be a flat patch.
  dark *= abs(dot(normalize(vNormal), normalize(rayThrough(vView))));
#endif
#ifdef HAS_AIR
  vec3 p = toAir(vView - uCenter);
  vec3 d = normalize(toAir(rayThrough(vView)));
  vec3 s = normalize(toAir(uSun));
  vec3 through;
  // End at the true round surface: the mesh dips up to half a kilometer below it.
  vec2 ground = crossing(p, d, uRadii.x);
  vec3 glow = airlight(p, d, crossing(p, d, uRadii.x + TOP).x, ground.x < ground.y ? ground.x : 0.0, s, 4, true, through);
  // The night side gets the blue of the air as well, as seen from above at noon.
  dark += RAYLEIGH * AIR_KM * 0.375 * uNight * (1.0 - day);
  // Lamps go on between sunset and the end of civil twilight, when the Sun is 6 degrees below the horizon. They shine by
  // themselves, so they do not depend on whether the night side is brightened.
  float lamps = texture(uLights, vUv).r * (1.0 - smoothstep(-0.1045, 0.0, dot(normalize(vNormal), uSun)));
  light = expose((light * sunlightAt(normalize(p) * (uRadii.x + 0.01), s) + ${glsl(LAMPS)} * lamps) * through + glow + dark);
#else
#ifdef HAS_HAZE
  vec3 through;
  vec3 d = normalize(toAir(rayThrough(vView)));
  vec3 side = toAir(vView - uCenter);
  side -= d * dot(side, d);
  float wide = fwidth(length(side));
  // The measured brightness is that of the ground and the dust above it, which takes some of the contrast.
  vec3 ground = max(1.0 + (surface / uMean - 1.0) / uContrast, 0.0);
  if (uReady > 0.5) light = hazelight(side, d, normalize(toAir(uSun)), eyeAlong(d), wide, ground, through);
#endif
  light += dark;
#endif
  outColor = vec4(encode(light), 1.0);
  gl_FragDepth = depthOf(vView.z);
}`

/** The rim of air beside the globe. Drawn once per pixel, on the far side of its shell. */
const AIR_FRAGMENT = /* glsl */ `
in vec3 vNormal;
in vec3 vView;
in vec2 vUv;
void main() {
  vec3 ray = rayThrough(vView);
  if (dot(vNormal, ray) < 0.0) discard;
  vec3 p = toAir(vView - uCenter);
  vec3 d = normalize(toAir(ray));
  vec2 air = crossing(p, d, uRadii.x + TOP);
  if (air.x > air.y) discard;
  // Skip what the globe covers. Being a polygon, it leaves slivers of the true sphere open:
  // there the ray ends at the ground.
  if (crossing(p, d, uRadii.x - 2.0).x < crossing(p, d, uRadii.x - 2.0).y) discard;
  vec2 ground = crossing(p, d, uRadii.x);
  if (ground.x < ground.y) air.y = ground.x;
  vec3 through;
  vec3 glow = airlight(p, d, air.x, air.y, normalize(toAir(uSun)), 24, false, through);
  outColor = vec4(encode(expose(glow)), dot(through, vec3(1.0 / 3.0)));
  gl_FragDepth = depthOf(uCenter.z + closest(vView, ray, uCenter).z);
}`

/** What can be seen of the haze beside the globe, on the far side of its shell like the air. */
const HAZE_FRAGMENT = /* glsl */ `
in vec3 vNormal;
in vec3 vView;
in vec2 vUv;
uniform vec3 uMean;
uniform float uNight;
void main() {
  vec3 ray = rayThrough(vView);
  vec3 d = normalize(toAir(ray));
  vec3 s = normalize(toAir(uSun));
  vec3 side = toAir(vView - uCenter);
  side -= d * dot(side, d);
  float aside = length(side);
  float wide = fwidth(aside);
  float eye = eyeAlong(d);
  if (uReady < 0.5 || dot(vNormal, ray) < 0.0) discard;
  // What is well inside of the opaque part is behind it. Being a polygon, the globe leaves slivers of it open.
  if (aside > uShell.y + wide * 0.5 || (eye < 0.0 && aside < uShell.z * 0.996 - wide)) discard;
  vec3 through;
  vec3 light = hazelight(side, d, s, eye, wide, vec3(1.0), through);
  float passed = dot(through, vec3(1.0 / 3.0));
  light += uMean * uNight * (1.0 - max(dot(side / aside, s), 0.0)) * (1.0 - through);
  outColor = vec4(encode(light), passed);
  gl_FragDepth = depthOf(uCenter.z + closest(vView, ray, uCenter).z);
}`

/** Hides lines and dots behind haze that lets less than half of their light pass. They come after it, so it cannot dim them. */
const COVER_FRAGMENT = /* glsl */ `
in vec3 vNormal;
in vec3 vView;
in vec2 vUv;
uniform float uReady;
void main() {
  if (uReady < 0.5) discard;
  outColor = vec4(0.0);
  gl_FragDepth = depthOf(vView.z);
}`

/**
 * Like a photo that is overexposed: what is brighter than the screen turns white, and its color stays where there is less light.
 * Each color on its own would turn red stars yellow, so all three follow the strongest one.
 */
const EXPOSE_GLSL = /* glsl */ `
uniform vec3 uVeil;      // color and strength of the light that scatters in the eye (glare.ts)
uniform float uExposure; // 0 for the Sun, whose picture shows its spots
vec3 expose(vec3 light) {
  float most = max(max(light.r, light.g), max(light.b, 1.0e-6));
  float bright = 1.0 - exp(-uExposure * most);
  float middle = 1.0 + max(max(uVeil.r, uVeil.g), uVeil.b) * ${glsl(FULL)};
  return mix(light / most, vec3(1.0), 0.85 * pow(bright, 4.0)) * bright / (1.0 - exp(-uExposure * middle));
}`
// The Sun and all other stars, each as bright as a screen can be.
const STAR_FRAGMENT = /* glsl */ `
in vec3 vNormal;
in vec3 vView;
in vec2 vUv;
uniform vec3 uCenter;
uniform mat3 uAxes;
uniform vec3 uColor;   // of the poles
uniform vec3 uBelt;    // of the equator
uniform float uRise;
uniform vec3 uEdge;
uniform sampler2D uMap;
uniform float uWhite;  // light that white in the map stands for
${EXPOSE_GLSL}
// The map shows the light at 617.3 nm. By Planck's law, a cooler place loses more of the shorter waves.
const vec3 COOLER = 617.3 / vec3(611.4, 549.1, 464.2);
void main() {
  float mu = clamp(-dot(normalize(vNormal), normalize(rayThrough(vView))), 1.0e-3, 1.0);
  float up = abs(dot(normalize(vView - uCenter), uAxes[2]));
  vec3 light = mix(uBelt, uColor, pow(up, uRise)) * pow(vec3(mu), uEdge) * pow(vec3(uWhite * texture(uMap, vUv).r), COOLER);
  if (uExposure > 0.0) light = expose(light + uVeil * ${glsl(FULL)});
  outColor = vec4(encode(light), 1.0);
  gl_FragDepth = depthOf(vView.z);
}`

/**
 * What an eclipse shows around the Sun. The corona follows Baumbach's average of ten eclipses,
 * I(r) in millionths of the disk's center; the chromosphere is a red layer up to 5,000 km.
 * Both are far too faint to see beside the disk, so their brightness is raised and compressed.
 * Their size is not.
 */
const CORONA_RADII = 9
const CORONA_FRAGMENT = /* glsl */ `
in vec3 vNormal;
in vec3 vView;
in vec2 vUv;
uniform vec3 uCenter;
uniform vec3 uRadii;
float baumbach(float r) { return 0.0532 * pow(r, -2.5) + 1.425 * pow(r, -7.0) + 2.565 * pow(r, -17.0); }
void main() {
  vec3 ray = rayThrough(vView);
  if (dot(vNormal, ray) < 0.0) discard;
  vec3 close = closest(vView, ray, uCenter);
  gl_FragDepth = depthOf(uCenter.z + close.z);
  float ahead = 1.0;      // share of the corona along this line that lies in front of the eye
  if (uK > 0.0) {
    vec3 way = ray * (1.0 + (close.z + uCenter.z) * uK) / uK;
    ahead = 0.5 + 0.5 * sign(way.z) * length(way) / max(length(way - close), 1.0);
    if (way.z < 0.0) close -= way;
  }
  bool sliver = length(close) < uRadii.x;     // the globe is a polygon and leaves gaps at its edge
  float r = max(length(close) / uRadii.x, 1.0);
  float glow = 0.4 * ahead * pow(baumbach(r) / baumbach(1.0), 0.75) * smoothstep(${CORONA_RADII}.0, 2.0, r);
  float km = (r - 1.0) * uRadii.x;
  vec3 layer = vec3(0.95, 0.09, 0.13) * exp(-km / 1700.0) * step(km, 5000.0);
  outColor = vec4(encode(sliver ? vec3(glow) : glow + layer), 1.0);
}`

/** The veil around a star. It is as flat as the star, and has no place in space, so it is where the star is. */
const GLARE_FRAGMENT = /* glsl */ `
in vec3 vNormal;
in vec3 vView;
in vec2 vUv;
${ROUND_GLSL}${EXPOSE_GLSL}
void main() {
  vec3 ray = rayThrough(vView);
  if (dot(vNormal, ray) < 0.0) discard;
  // Light from the side meets less of the eye, by the cosine of the angle, and from behind it none.
  vec3 way = uCenter * uK + vec3(0.0, 0.0, 1.0);
  float facing = dot(ray, way) / (length(ray) * length(way));
  if (facing <= 0.0) discard;
  vec3 p = toAir(vView - uCenter);
  vec3 d = toAir(ray);
  float back = dot(p, d) / dot(d, d);
  gl_FragDepth = depthOf(vView.z - back);
  p = (p - d * back) / uRadii.x;
  float r2 = max(dot(p, p), 1.0);     // the globe is a polygon and leaves gaps at its edge
  float veil = facing * log(r2 / (r2 - 1.0 + ${glsl(SOFT)})) * (1.0 - smoothstep(${FADE_RADII}.0, ${GLARE_RADII}.0, sqrt(r2)));
  outColor = vec4(encode(expose(uVeil * veil)), 1.0);
}`

/**
 * The light of the gas around a black hole, looked up in pictures that were calculated for light that its gravity bends.
 * Each is the view from some angle off the axis of the gas. From below, it is the same upside down. It lies in front of the
 * black globe, which would leave an edge that no telescope sees.
 */
const HOLE_FRAGMENT = /* glsl */ `
in vec3 vNormal;
in vec3 vView;
in vec2 vUv;
uniform vec3 uCenter;
uniform vec3 uRadii;
uniform mat3 uAxes;
uniform float uHalo;
uniform sampler2D uGlow;
const float SIZE = ${GLOW.size}.0;
const float TILTS = ${GLOW.tilts}.0;
vec3 seen(vec2 at, float tilt) {
  return textureLod(uGlow, vec2((clamp(at.x, 0.5 / SIZE, 1.0 - 0.5 / SIZE) + tilt) / TILTS, at.y), 0.0).rgb;
}
void main() {
  vec3 ray = rayThrough(vView);
  if (dot(vNormal, ray) < 0.0) discard;
  vec3 close = closest(vView, ray, uCenter);
  // Whoever is inside and looks away from the middle has it behind them.
  if (1.0 + (close.z + uCenter.z) * uK < 0.0) discard;
  gl_FragDepth = depthOf(uCenter.z + close.z - 1.1 * uRadii.x);
  vec3 back = -normalize(ray);
  float north = dot(uAxes[2], back);
  vec3 up = uAxes[2] - north * back;
  up /= max(length(up), 1.0e-6);
  vec2 at = vec2(dot(close, cross(back, up)), dot(close, north < 0.0 ? up : -up)) / (uRadii.x * uHalo);
  if (max(abs(at.x), abs(at.y)) > 1.0) discard;
  at = 0.5 + 0.5 * at;
  float tilt = acos(min(abs(north), 1.0)) / (0.5 * PI) * (TILTS - 1.0);
  float below = min(floor(tilt), TILTS - 2.0);
  outColor = vec4(encode(mix(seen(at, below), seen(at, below + 1.0), tilt - below)), 1.0);
}`

/** Flat rings around the equator. Their real thickness, about 10 m, would never cover a pixel here. */
const RING_SIDES = 128
const RING_PLANE = new THREE.RingGeometry(RINGS.inner, RINGS.outer / Math.cos(Math.PI / RING_SIDES), RING_SIDES)
const RING_VERTEX = /* glsl */ `
in vec3 position;
uniform vec3 uCenter;
uniform mat3 uAxes;
out vec3 vView;
out vec2 vPlane;
void main() {
  vPlane = position.xy;
  vView = uCenter + uAxes * position;
  gl_Position = toClip(vView);
}`

/** Faint rings reach a little beyond their edges where they are drawn as wide as a pixel. */
const ROOM = 1.1
/** Width of the whole system on the screen, in pixels from the center, where it begins to show and is there in full. */
const FAINT_PX = [10, 30]

/** Whether faint rings are brightened, 1, or as dark as they are, 0. */
export const lifted = { value: 1 }

/** The thin and dark rings of a planet, brightened: either those that are flat, or those with a height. */
class Faint {
  readonly mesh: THREE.Mesh
  readonly outer: number
  private readonly of: FaintRings
  private readonly looks: THREE.Vector4[]
  private readonly edges: THREE.Vector4[]
  private readonly depths: number[]
  private readonly fade = { value: 0 }

  constructor(of: FaintRings, around: Record<string, THREE.IUniform>) {
    this.of = of
    this.outer = outerOf(of)
    const { edges, looks, shapes, shines } = ringNumbers(of.rings)
    const vectors = (rows: number[][]) => rows.map((row) => new THREE.Vector4(...row))
    this.looks = vectors(looks)
    this.edges = vectors(edges)
    this.depths = looks.map(([, , depth]) => depth)
    const thick = Math.max(...shapes.map(([, km]) => km))
    const reach = (this.outer * ROOM) / Math.cos(Math.PI / RING_SIDES)
    const hull = thick ? new THREE.CylinderGeometry(reach, reach, thick, RING_SIDES).rotateX(Math.PI / 2)
      : new THREE.RingGeometry(Math.min(...edges.map(([km]) => km)) * 0.9, reach, RING_SIDES)
    this.mesh = new THREE.Mesh(hull, material(thick ? HULL_VERTEX : RING_VERTEX, `#define RINGS ${of.rings.length}\n#define FLARED ${Number(of.rings.some(({ spread }) => spread === 'flared'))}\n${thick ? THICK_FRAGMENT : FLAT_FRAGMENT}`,
      { ...around, uEdges: { value: this.edges }, uLooks: { value: this.looks }, uShapes: { value: vectors(shapes) }, uShines: { value: vectors(shines) }, uFade: this.fade, uBright: { value: of.bright }, uDense: { value: of.dense ?? 0 }, uLifted: lifted }, {
        transparent: true, depthWrite: false, blending: THREE.CustomBlending, side: thick ? THREE.BackSide : THREE.DoubleSide,
        blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
      }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -1
  }

  show(pxPerKm: number) {
    this.fade.value = Math.min(1, Math.max(0, (this.outer * pxPerKm - FAINT_PX[0]) / (FAINT_PX[1] - FAINT_PX[0])))
    this.mesh.visible = this.fade.value > 0
  }

  /** `narrow` leaves out what lies beyond the brightest ones. */
  turn(axes: Axes, t: number, narrow = false) {
    const zero = ringZero(axes, this.of.backward)
    this.of.rings.forEach((ring, i) => {
      this.looks[i].z = narrow && this.edges[i].z > this.of.main ? 0 : this.depths[i]
      if (!ring.turns) return
      const by = turnedBy(ring, t)
      const angle = zero + (this.of.backward ? -1 : 1) * (by ?? 0)
      // Without a direction, no place is within an arc.
      this.looks[i].x = by === null ? 0 : Math.cos(angle)
      this.looks[i].y = by === null ? 0 : Math.sin(angle)
    })
  }
}

const halfFloats = (values: Float32Array) => Uint16Array.from(values, THREE.DataUtils.toHalfFloat)

function sunlightTexture(radius: number) {
  const map = new THREE.DataTexture(halfFloats(sunlightTable(radius)), TABLE.width, TABLE.height, THREE.RGBAFormat, THREE.HalfFloatType)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

/** What a globe wears until its map arrives, or for good. */
const plain = (value: number) => {
  const map = new THREE.DataTexture(new Uint8Array([value, value, value, 255]), 1, 1)
  map.needsUpdate = true
  return map
}
export const [WHITE, BLACK] = [plain(255), plain(0)]

/** Pixels of the screen for each one of the page. */
let density = 1
/** Pixels along each side of what the Sun sees of a body. That is finer than the net of any measured shape. */
const SHADE_PX = 1024
const SHADE_VERTEX = /* glsl */ `
in vec3 position;
uniform vec3 uRadii;
uniform mat3 uFromSun;
void main() { gl_Position = vec4(uFromSun * (position * uRadii), 1.0); }`
/** Cosine of how far the Sun may move, seen from the ground, before its shadows are drawn again: a tenth of a degree. */
const SHADE_AGAIN = Math.cos(Math.PI / 1800)
/** Bodies with a smaller radius, in pixels, are drawn without their shadows. */
const SHADE_LEAST = 4

/** What lies in the shadow of a body itself: how far the ground closest to the Sun is, as a picture seen from there. */
export class Shade {
  readonly uniforms
  private readonly target: THREE.WebGLRenderTarget
  private readonly scene = new THREE.Scene()
  private readonly mesh: THREE.Mesh
  private readonly reach: number
  /** Where the Sun stood in the last picture. */
  private sun: Vec3 = [0, 0, 0]

  constructor(uRadii: THREE.IUniform, reach: number) {
    this.reach = reach
    const depth = new THREE.DepthTexture(SHADE_PX, SHADE_PX, THREE.UnsignedIntType)
    depth.compareFunction = THREE.LessEqualCompare
    depth.minFilter = depth.magFilter = THREE.LinearFilter
    this.target = new THREE.WebGLRenderTarget(SHADE_PX, SHADE_PX, { depthTexture: depth, format: THREE.RedFormat, generateMipmaps: false })
    // Without a picture yet, three.js puts an empty one of the same kind there.
    this.uniforms = { uShade: { value: null as THREE.Texture | null }, uFromSun: { value: new THREE.Matrix3() }, uLift: { value: (7 * reach) / SHADE_PX }, uSoft: { value: 3 / SHADE_PX }, uShaded: { value: 0 } }
    this.mesh = new THREE.Mesh(SMALL_GLOBE, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: `precision highp float;${SHADE_VERTEX}`, fragmentShader: 'void main() {}',
      uniforms: { uRadii, uFromSun: this.uniforms.uFromSun }, side: THREE.DoubleSide, colorWrite: false,
    }))
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  forget() {
    this.sun = [0, 0, 0]
    this.uniforms.uShade.value = null
  }

  /** Gives its memory back until it is drawn again. */
  release() {
    this.forget()
    this.mesh.geometry = SMALL_GLOBE
    this.target.dispose()
  }

  /** `sun` points toward the Sun, in the body's own frame. */
  draw(renderer: THREE.WebGLRenderer, camera: THREE.Camera, ground: THREE.BufferGeometry, sun: Vec3) {
    if (ground === this.mesh.geometry && dot(sun, this.sun) > SHADE_AGAIN) return
    this.mesh.geometry = ground
    this.sun = sun
    const [x, y, z] = sun
    const flat = Math.hypot(x, y)
    // Any two directions across. Above a pole, all longitudes are one.
    const [east, north]: [Vec3, Vec3] = flat > 1e-6 ? [[-y / flat, x / flat, 0], [(-x * z) / flat, (-y * z) / flat, flat]] : [[1, 0, 0], [0, 1, 0]]
    this.uniforms.uFromSun.value.set(...east, ...north, -x, -y, -z).multiplyScalar(1 / (1.01 * this.reach))
    this.uniforms.uShade.value = this.target.depthTexture
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(this.scene, camera)
    renderer.setRenderTarget(null)
  }
}

/** Something that covers more than a pixel up close: a globe, or a spacecraft. */
export interface Solid {
  readonly mesh: THREE.Mesh
  /** Radius with everything around it, km. */
  readonly reachKm: number
  readonly faint?: readonly Faint[]
  /** Loads what it looks like up close, if that is its own work. `reach` is in pixels of the screen. */
  need?(reach: number): void
  /** Draws only what covers enough of a pixel to be seen. `pxPerKm` is measured at its own distance. */
  show(pxPerKm: number): void
  /** `bend` is how far its moving parts are turned, in degrees, and `sunlit` how much of the Sun no planet hides. */
  place(center: Vec3, axes: Axes, toSun: Vec3, b: Basis, t: number, bend?: Bend, sunlit?: number): void
  /** Called before anything else is drawn. */
  drawShade(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void
  /** The shadows have to be drawn again. */
  forgetShade(): void
}

export class Globe implements Solid {
  readonly mesh: THREE.Mesh
  /** Only bodies whose shape was measured throw shadows on themselves. The others are too smooth for that. */
  private readonly shade: Shade | null = null
  /** Toward the Sun, in the body's own frame. */
  private sun: Vec3 = [0, 0, 1]
  /** Its measured surface with fewer and fewer corners, once it has arrived. */
  private shape: THREE.BufferGeometry[] = []
  /** The radius in pixels of the screen down to which every corner counts. */
  private finest = 0
  /** Its radius in pixels of the page. */
  private radius = 0
  /** Air, haze, corona, glare or the light around a black hole, drawn only when it would cover at least a pixel. */
  readonly halo: THREE.Mesh | null = null
  /** Whether nobody can see its ground. */
  private readonly hidden: boolean
  /** Hides what is behind dense haze. */
  readonly cover: THREE.Mesh | null = null
  /** How large the globe itself is drawn, compared with the solid body. */
  private readonly ball = { value: 1 }
  readonly rings: THREE.Mesh[] = []
  /** The pictures of the light around a black hole. */
  readonly glow = { value: BLACK as THREE.Texture }
  readonly faint: Faint[] = []
  readonly radii: Vec3
  private uniforms
  private haloKm = 0
  private readonly reach: number
  /** Where the smooth body is longest, eastward from longitude 0. */
  private readonly longest: number

  constructor(radii: number[], options: { light?: Light; glow?: { km: number }; corona?: boolean; air?: boolean; rings?: boolean; faint?: FaintRings; haze?: HazeInfo; color?: number[]; reach?: number; longest?: number }) {
    const { light, corona, glow, haze } = options
    this.radii = radii as Vec3
    this.reach = options.reach ?? 0
    this.hidden = Boolean(haze?.opaque)
    this.longest = options.longest ?? 0
    this.uniforms = {
      uCenter: { value: new THREE.Vector3() },
      uRadii: { value: new THREE.Vector3(...this.radii) },
      uAxes: { value: new THREE.Matrix3() },
      uSun: { value: new THREE.Vector3() },
      uMap: { value: WHITE as THREE.Texture },
      uGeodetic: { value: false },
      uNight: night,
      uColor: { value: new THREE.Color().fromArray(light?.color ?? options.color ?? [0, 0, 0]) },
      ...(light && { uBelt: { value: light.belt ?? light.color }, uRise: { value: light.rise ?? 1 }, uEdge: { value: light.edge }, uWhite: { value: 1 }, uExposure: { value: corona ? 0 : exposureOf(light) }, uVeil: { value: veilOf(light) } }),
      ...(options.air && { uLights: { value: BLACK as THREE.Texture } }),
      uSunlight: { value: options.air ? sunlightTexture(radii[0]) : null },
      uRings: { value: null as THREE.Texture | null },
      ...(options.rings && { uFine: { value: BLACK as THREE.Texture }, uSharp: { value: 0 } }),
      ...(haze && {
        uCurve: { value: BLACK as THREE.Texture }, uLit: { value: BLACK as THREE.Texture }, uSlim: { value: haze.slim }, uFull: { value: haze.full },
        uShell: { value: new THREE.Vector4(radii[0] + haze.floor, radii[0] + haze.top, radii[0] + haze.opaque, haze.thins) }, uReady: { value: 0 },
        uMean: { value: new THREE.Color().fromArray(options.color!) }, uContrast: { value: haze.contrast }, uDimmed: { value: 1 },
      }),
    }
    if (options.reach) {
      this.shade = new Shade(this.uniforms.uRadii, options.reach)
      Object.assign(this.uniforms, this.shade.uniforms)
    }
    const define = this.shade ? '#define HAS_SHAPE\n' : ''
    const surface = light ? STAR_FRAGMENT : options.air ? `#define HAS_AIR\n${AIR_GLSL}${PLANET_FRAGMENT}`
      : haze ? `#define HAS_HAZE\n${ROUND_GLSL}${HAZE_GLSL}${PLANET_FRAGMENT}`
      : options.rings ? `#define HAS_RINGS\n${RINGS_GLSL}${PLANET_FRAGMENT}` : define + PLANET_FRAGMENT
    // So many corners pay off only if the far side is left out before it is painted.
    this.mesh = new THREE.Mesh(GLOBE, haze ? material(HALO_VERTEX, surface, { ...this.uniforms, uHalo: this.ball })
      : material(define + GLOBE_VERTEX, surface, this.uniforms, this.shade ? { side: THREE.FrontSide } : {}))
    this.mesh.frustumCulled = false
    if (options.rings) {
      // After the globes and before the lines, which are hidden behind dense rings by the second mesh.
      this.rings = ['', '#define ONLY_DEPTH\n'].map((define, i) => {
        const mesh = new THREE.Mesh(RING_PLANE, material(RING_VERTEX, define + RINGS_FRAGMENT, this.uniforms, {
          transparent: true, depthWrite: i === 1, colorWrite: i === 0, blending: THREE.CustomBlending,
          blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
        }))
        mesh.frustumCulled = false
        mesh.renderOrder = i - 2
        return mesh
      })
    }
    if (options.faint) for (const thick of [false, true]) {
      const rings = options.faint.rings.filter((ring) => Boolean(ring.thick) === thick)
      if (rings.length) this.faint.push(new Faint({ ...options.faint, rings }, this.uniforms))
    }
    if (!light && !options.air && !glow && !haze) return
    this.haloKm = corona ? radii[0] * (CORONA_RADII - 1) : light ? radii[0] * (GLARE_RADII - 1) : glow ? glow.km - radii[0] : haze ? haze.top : AIR.topKm
    this.halo = new THREE.Mesh(haze ? SMALL_GLOBE : GLOBE, material(HALO_VERTEX, corona ? CORONA_FRAGMENT : light ? GLARE_FRAGMENT : glow ? HOLE_FRAGMENT : haze ? ROUND_GLSL + HAZE_GLSL + HAZE_FRAGMENT : AIR_GLSL + AIR_FRAGMENT,
      // The coarse net of the haze cuts a little into its shell, so it is larger by as much.
      { ...this.uniforms, uHalo: { value: (1 + this.haloKm / radii[0]) * (haze ? 1.003 : 1) }, ...(glow && { uGlow: this.glow }) }, {
        transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor, blendDst: options.air || haze ? THREE.SrcAlphaFactor
          // Or the Milky Way behind a star would end up brighter than the star.
          : light && !corona ? THREE.OneMinusSrcColorFactor : THREE.OneFactor,
      }))
    this.halo.frustumCulled = false
    if (!haze?.edge) return
    if (haze.opaque) this.ball.value = 1 + haze.edge / radii[0]
    this.cover = new THREE.Mesh(SMALL_GLOBE, material(HALO_VERTEX, COVER_FRAGMENT, { ...this.uniforms, uHalo: { value: 1 + haze.edge / radii[0] } }, { transparent: true, colorWrite: false }))
    this.cover.frustumCulled = false
    // After rings, and before the lines.
    this.halo.renderOrder = -0.5
    this.cover.renderOrder = -0.25
  }

  /** Radius with everything around it. */
  get reachKm() {
    return this.faint.length ? Math.max(...this.faint.map(({ outer }) => outer)) : (this.rings.length ? RINGS.outer : Math.max(this.radii[0] + this.haloKm, this.reach))
  }

  /** Draws only what covers enough of a pixel to be seen. `pxPerKm` is measured at the body's own distance. */
  show(pxPerKm: number) {
    const radius = this.radius = this.radii[0] * pxPerKm
    this.mesh.visible = radius > 0.25
    this.mesh.geometry = this.shape.length ? this.shape[Math.min(this.shape.length - 1, Math.max(0, Math.ceil(Math.log2(this.finest / radius / density))))]
      // Haze is calculated for each pixel anew, and those along the edges of a net more than once. So the net is coarse where
      // haze hides the ground, and elsewhere as long as it is off by at most 0.6 pixels.
      : this.hidden || radius < (this.uniforms.uReady ? 250 / density : SMALL_PX) ? SMALL_GLOBE : GLOBE
    // Only globes that are drawn get a place. From where the Sun is a point, its corona is far too faint to see.
    // With the Sun behind it, haze sends more light than the globe.
    if (this.halo) this.halo.visible = this.mesh.visible && (this.uniforms.uReady !== undefined || this.haloKm * pxPerKm > 0.5)
    if (this.cover) this.cover.visible = this.mesh.visible
    for (const mesh of this.rings) mesh.visible = this.mesh.visible && this.uniforms.uRings.value !== null
    for (const faint of this.faint) faint.show(pxPerKm)
  }

  setMap([map, lights]: Worn, { light, geodetic, dimmed }: MapInfo) {
    const { uMap, uLights, uWhite, uColor, uGeodetic, uMean, uDimmed } = this.uniforms
    uMap.value = map
    if (uLights && lights) uLights.value = lights
    // A star has a color of its own.
    if (uWhite) uWhite.value = light[0]
    else uColor.value.fromArray(light)
    // The larger map comes later, but is dimmed as much.
    if (uMean && uDimmed) uMean.value.multiplyScalar(dimmed / uDimmed.value), uDimmed.value = dimmed
    uGeodetic.value = geodetic
  }

  /** From then on, the globe is only what is opaque. */
  setHaze({ curve, lit }: HazeTables) {
    const { uCurve, uLit, uReady, uShell } = this.uniforms
    uCurve!.value = curve
    uLit!.value = lit
    uReady!.value = 1
    this.ball.value = uShell!.value.z / this.radii[0]
  }

  /** Puts the measured surface in place of the smooth one. Its corners are in km already, and `columns` of them go around it. */
  setShape(shape: THREE.BufferGeometry[], columns: number) {
    this.shape = shape
    // From there on, half as many still leave less than three pixels between two of them.
    this.finest = 0.2 * columns
    this.uniforms.uRadii.value.set(1, 1, 1)
    // Until its size on the screen is asked for again.
    this.mesh.geometry = shape[0]
  }

  /** Back to the smooth body. */
  dropShape() {
    for (const net of this.shape) net.dispose()
    this.shape = []
    this.uniforms.uRadii.value.set(...this.radii)
    this.mesh.geometry = GLOBE
    this.shade!.release()
  }

  /** Called before anything else is drawn. */
  drawShade(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    if (!this.shade || !this.mesh.visible) return
    // What is smooth throws no shadow on itself.
    const shaded = this.shape.length > 0 && this.radius > SHADE_LEAST
    this.shade.uniforms.uShaded.value = Number(shaded)
    if (shaded) this.shade.draw(renderer, camera, this.mesh.geometry, this.sun)
  }

  /** The shadows have to be drawn again. */
  forgetShade() {
    this.shade?.forget()
  }

  setRings(file: ArrayBuffer) {
    const levels = ringLevels(file).map((data) => ({ data: halfFloats(data), width: data.length / 4, height: 1 }))
    const map = new THREE.DataTexture(levels[0].data, levels[0].width, 1, THREE.RGBAFormat, THREE.HalfFloatType)
    map.mipmaps = levels as unknown as typeof map.mipmaps
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    this.uniforms.uRings.value = map
  }

  setFineRings(file: ArrayBuffer) {
    const map = new THREE.DataTexture(new Uint8Array(file), FINE.columns, FINE.rows, THREE.RedFormat)
    map.needsUpdate = true
    this.uniforms.uFine!.value = map
    this.uniforms.uSharp!.value = 1
  }

  /** How many km of the rings a pixel of the screen covers where the eye is closest to them. */
  ringKm(f: Frame) {
    if (!this.rings[0]?.visible) return Infinity
    const { x, y, z } = this.uniforms.uCenter.value
    // On the map, all of it is equally far away.
    if (!f.k) return Math.hypot(x, y) < RINGS.outer + f.height ? f.height / pixels.value.y : Infinity
    const axes = this.uniforms.uAxes.value.elements
    const fromEye = z + 1 / f.k
    const above = Math.abs(x * axes[6] + y * axes[7] + fromEye * axes[8])
    const out = Math.sqrt(Math.max(0, x * x + y * y + fromEye * fromEye - above * above))
    return (Math.hypot(above, Math.max(0, RINGS.inner - out, out - RINGS.outer)) * f.k * f.height) / pixels.value.y
  }

  place(center: Vec3, axes: Axes, toSun: Vec3, b: Basis) {
    this.uniforms.uCenter.value.set(...center)
    this.uniforms.uSun.value.set(dot(toSun, b.right), dot(toSun, b.up), dot(toSun, b.forward))
    let [x, y, z] = axes
    if (this.shade) this.sun = [dot(toSun, x), dot(toSun, y), dot(toSun, z)]
    if (this.longest && !this.shape.length) [x, y] = [add(scale(x, Math.cos(this.longest)), scale(y, Math.sin(this.longest))), add(scale(y, Math.cos(this.longest)), scale(x, -Math.sin(this.longest)))]
    this.uniforms.uAxes.value.set(
      dot(x, b.right), dot(y, b.right), dot(z, b.right),
      dot(x, b.up), dot(y, b.up), dot(z, b.up),
      dot(x, b.forward), dot(y, b.forward), dot(z, b.forward),
    )
  }
}

const LINE_VERTEX = /* glsl */ `
in vec3 position;
in vec4 a;
in vec4 b;
uniform vec2 uPixels;
uniform float uWidth;
out vec2 vSide;       // distance from the middle in pixels, times w so that it stays linear on screen
out float vNear;
out float vZ;
void main() {
  vec3 p = a.xyz;
  vec3 q = b.xyz;
  float wp = 1.0 + p.z * uK;
  float wq = 1.0 + q.z * uK;
  // As close to the eye as the digits allow.
  float near = 1.0e-4 * max(1.0, max(abs(wp), abs(wq)));
  if (wp < near && wq < near) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (wp < near) p = mix(p, q, (near - wp) / (wq - wp));
  if (wq < near) q = mix(q, p, (near - wq) / (wp - wq));
  vec4 cp = toClip(p);
  vec4 cq = toClip(q);
  vec2 along = (cq.xy / cq.w - cp.xy / cp.w) * uPixels;
  float len = length(along);
  vec2 normal = len > 0.0 ? vec2(-along.y, along.x) / len : vec2(0.0);
  vec4 c = position.x < 0.5 ? cp : cq;
  float side = position.y * (0.5 * uWidth + 1.0);
  c.xy += normal * side * 2.0 / uPixels * c.w;
  vSide = vec2(side, 1.0) * c.w;
  vNear = position.x < 0.5 ? a.w : b.w;
  vZ = position.x < 0.5 ? p.z : q.z;
  gl_Position = c;
}`

const LINE_FRAGMENT = /* glsl */ `
in vec2 vSide;
in float vNear;       // 1 just behind the body, 0 half an orbit away
in float vZ;
uniform vec3 uColor;
uniform float uStrength;
uniform float uFull;  // 1 shows the whole path in gray under the color, 0 only the color
uniform float uWidth;
void main() {
  float cover = clamp(0.5 * uWidth + 0.5 - abs(vSide.x / vSide.y), 0.0, 1.0);
  const vec3 FAR = vec3(0.50, 0.53, 0.64);
  outColor = vec4(mix(mix(uColor, FAR, uFull), uColor, vNear), mix(0.42 * uFull, 1.0, vNear) * uStrength * cover);
  gl_FragDepth = depthOf(vZ);
}`

export const pixels = { value: new THREE.Vector2() }
export const lineWidth = { value: 1.3 }

/** A path drawn with constant width in pixels. Points are transformed in 64-bit on the CPU. */
export class PathLine {
  readonly mesh: THREE.Mesh
  private readonly strength = { value: 1 }
  private readonly full = { value: 0 }
  private data = new Float32Array(0)
  private buffer!: THREE.InstancedInterleavedBuffer
  private readonly geometry = new THREE.InstancedBufferGeometry()

  constructor(color: string, width = lineWidth) {
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
    this.geometry.setIndex([0, 1, 2, 0, 2, 3])
    this.mesh = new THREE.Mesh(
      this.geometry,
      material(LINE_VERTEX, LINE_FRAGMENT, {
        uColor: { value: new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace) },
        uStrength: this.strength,
        uFull: this.full,
        uWidth: width,
        uPixels: pixels,
      }, { transparent: true, depthWrite: false }),
    )
    this.mesh.frustumCulled = false
  }

  /** Gives back what it holds on the graphics card. */
  release() {
    this.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }

  private grow(points: number) {
    this.geometry.dispose()
    this.data = new Float32Array(Math.ceil(points * 1.3) * 4)
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, 4)
    this.buffer.setUsage(THREE.DynamicDrawUsage)
    this.geometry.setAttribute('a', new THREE.InterleavedBufferAttribute(this.buffer, 4, 0))
    this.geometry.setAttribute('b', new THREE.InterleavedBufferAttribute(this.buffer, 4, 4))
  }

  /**
   * The color fades out from just behind the body to half an orbit back. `full` adds the rest of the path in gray,
   * from 0 to 1. An `even` line is the same all around.
   */
  set(path: Path, strength: number, full: number, even: boolean, f: Frame) {
    this.strength.value = strength
    this.full.value = full
    const { points, days, center, back } = path
    let { count } = path
    // What lies ahead would be drawn without being seen.
    if (!full && !even) while (count > 1 && days[count - 1] > 0) count--
    if (count * 4 > this.data.length) this.grow(count)
    const { right, up, forward } = f.basis
    const [x0, y0, z0] = [center[0] - f.focus[0], center[1] - f.focus[1], center[2] - f.focus[2]]
    const { data } = this
    for (let i = 0; i < count; i++) {
      const x = points[i * 3] + x0
      const y = points[i * 3 + 1] + y0
      const z = points[i * 3 + 2] + z0
      const d = days[i]
      const o = i * 4
      data[o] = x * right[0] + y * right[1] + z * right[2]
      data[o + 1] = x * up[0] + y * up[1] + z * up[2]
      data[o + 2] = x * forward[0] + y * forward[1] + z * forward[2]
      data[o + 3] = even ? 0.3 : d <= 0 ? Math.max(0, 1 + d / (back || 1)) ** 2 : 0
    }
    this.geometry.instanceCount = Math.max(0, count - 1)
    this.buffer.needsUpdate = true
  }
}

// Between two steps of the calculation every body follows its ellipse, see drift() in swarm.ts. Here in au and days.
const CLOUD_VERTEX = /* glsl */ `
in vec3 place;
in vec3 speed;
uniform float uDays;   // since the state
uniform float uSun;    // its mass times the gravitational constant
uniform vec3 uFocus;
uniform mat3 uView;
uniform float uSize;
out float vZ;
void main() {
  float r = length(place);
  float a = 1.0 / (2.0 / r - dot(speed, speed) / uSun);
  float n = sqrt(uSun / a) / a;
  float ec = 1.0 - r / a;
  float es = dot(place, speed) / (n * a * a);
  float d = n * uDays;
  for (int i = 0; i < 4; i++) d -= (d - ec * sin(d) + es * (1.0 - cos(d)) - n * uDays) / (1.0 - ec * cos(d) + es * sin(d));
  vec3 p = (1.0 - a / r * (1.0 - cos(d))) * place + (uDays - (d - sin(d)) / n) * speed;
  vec3 v = uView * (p - uFocus) * ${AU_KM.toFixed(1)};
  vZ = v.z;
  gl_Position = toClip(v);
  gl_PointSize = uSize;
}`

const CLOUD_FRAGMENT = /* glsl */ `
in float vZ;
uniform float uLight;
uniform vec3 uColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  outColor = vec4(uColor, uLight * smoothstep(1.0, 0.4, r));
  gl_FragDepth = depthOf(vZ);
}`
/** Width of a dot on the screen. Seen are its middle parts only. */
export const DOT = 1.9
const dotSize = { value: 1 }
/** Of what is nature. */
const DOT_COLOR = new THREE.Vector3(0.62, 0.66, 0.76)

const SUN: Vec3 = [0, 0, 0]
/** Many small bodies, each a dot of the same size: a marker, far larger than what it stands for. */
export class Cloud {
  readonly mesh: THREE.Points
  /** The moment of the state it holds. */
  at = NaN
  private buffer!: THREE.InterleavedBuffer
  private readonly own = { uDays: { value: 0 }, uFocus: { value: new THREE.Vector3() }, uView: { value: new THREE.Matrix3() }, uLight: { value: 0 }, uSun: { value: 0 } }

  /** `pull` is the mass of what they circle times the gravitational constant, au^3/day^2. */
  constructor(count: number, pull: number, color?: string) {
    const uColor = { value: color ? new THREE.Vector3(...new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace)) : DOT_COLOR }
    this.mesh = new THREE.Points(new THREE.BufferGeometry(), material(CLOUD_VERTEX, CLOUD_FRAGMENT, { ...this.own, uColor, uSize: dotSize }, { transparent: true, depthWrite: false }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.resize(count, pull)
  }

  resize(count: number, pull: number) {
    this.own.uSun.value = pull
    this.buffer = new THREE.InterleavedBuffer(new Float32Array(count * 6), 6).setUsage(THREE.DynamicDrawUsage)
    const g = this.mesh.geometry
    g.dispose()
    g.setAttribute('place', new THREE.InterleavedBufferAttribute(this.buffer, 3, 0))
    g.setAttribute('speed', new THREE.InterleavedBufferAttribute(this.buffer, 3, 3))
    g.setDrawRange(0, count)
  }

  get light() {
    return this.own.uLight.value
  }

  set(state: Float32Array, at: number) {
    this.buffer.array.set(state)
    this.buffer.needsUpdate = true
    this.at = at
  }

  /** `center` is where what they circle is, km from the Sun. */
  draw(t: number, light: number, fade: number, { focus, basis: { right, up, forward } }: Frame, [x, y, z]: Vec3 = SUN) {
    const { uDays, uFocus, uView, uLight } = this.own
    uLight.value += (light - uLight.value) * fade
    this.mesh.visible = uLight.value > 0.004
    if (!this.mesh.visible) return
    uDays.value = t - this.at
    uFocus.value.set((focus[0] - x) / AU_KM, (focus[1] - y) / AU_KM, (focus[2] - z) / AU_KM)
    uView.value.set(...right, ...up, ...forward)
  }
}

const DOT_VERTEX = /* glsl */ `
in vec3 place;
uniform float uSize;
out float vZ;
void main() {
  vZ = place.z;
  gl_Position = toClip(place);
  gl_PointSize = uSize;
}`

/** Dots like those of a cloud, but placed one by one in 64-bit on the CPU. */
export class Dots {
  readonly mesh: THREE.Points
  /** For each its place in view directions, km from the focus. Changed from outside while `light` is not 0, together with `count`. */
  readonly places: Float32Array
  private readonly attribute: THREE.BufferAttribute
  private readonly uLight = { value: 0 }

  constructor(most: number) {
    this.places = new Float32Array(most * 3)
    this.attribute = new THREE.BufferAttribute(this.places, 3).setUsage(THREE.DynamicDrawUsage)
    const g = new THREE.BufferGeometry()
    g.setAttribute('place', this.attribute)
    this.mesh = new THREE.Points(g, material(DOT_VERTEX, CLOUD_FRAGMENT, { uLight: this.uLight, uColor: { value: DOT_COLOR }, uSize: dotSize }, { transparent: true, depthWrite: false }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** How many of them are drawn, from the first. */
  get count() {
    return this.mesh.geometry.drawRange.count
  }

  set count(count: number) {
    this.mesh.geometry.setDrawRange(0, count)
  }

  get light() {
    return this.uLight.value
  }

  set light(light: number) {
    this.uLight.value = light
    this.mesh.visible = light > 0
    this.attribute.needsUpdate = this.mesh.visible
  }
}

/** Light of borders nobody can see: the same neutral tone as the dots. A little noise keeps faint ones from showing steps. */
const HAZE = /* glsl */ `
const vec3 HAZE = vec3(0.62, 0.66, 0.76);
float grain(float light) {
  return light + dither() / 0.66 * step(1.0e-4, light);
}
`

const SHELL_VERTEX = /* glsl */ `
in vec3 position;
in vec3 normal;
in float sure;
uniform vec3 uCenter;
uniform mat3 uAxes;
uniform float uUnit;
out vec3 vView;
out vec3 vNormal;
out float vSure;
out float vKm;
void main() {
  vec3 p = uAxes * (position * uUnit);
  vNormal = uAxes * normal;
  vView = uCenter + p;
  vSure = sure;
  vKm = length(p);
  gl_Position = toClip(vView);
}`

// A thin skin shows where the line of sight runs along it, so from every side its outline appears.
const SHELL_FRAGMENT = /* glsl */ `
in vec3 vView;
in vec3 vNormal;
in float vSure;
in float vKm;
uniform float uLight;
uniform vec2 uPixels;
void main() {
  float facing = abs(dot(normalize(vNormal), normalize(rayThrough(vView))));
  // How many pixels it is from here to the edge, on a ball of this size.
  float inside = 0.25 * facing * facing * vKm * uPixels.y / (uHalf.y * (1.0 + vView.z * uK));
  float skin = 0.5 * pow(1.0 - facing, 4.0) + 0.5 * exp(-0.5 * inside);
  outColor = vec4(HAZE, uLight * vSure * skin * min(1.0, inside));
  outColor.a = grain(outColor.a);
  gl_FragDepth = depthOf(vView.z);
}`

/** Rows from the front to the back and columns around the x axis of a border. */
const SHELL = { rows: 60, columns: 96 }

/** The outline of something nobody can see: a surface around a center, given by its distance in every direction. */
export class Shell {
  readonly mesh: THREE.Mesh
  /** Corners of the surface and the directions it faces there, in its own axes and units, three numbers each, and how much of each to show. */
  readonly corners: Float32Array
  readonly normals: Float32Array
  readonly sure: Float32Array
  /** Distance of the farthest corner, km. */
  readonly reachKm: number
  private readonly own = { uCenter: { value: new THREE.Vector3() }, uAxes: { value: new THREE.Matrix3() }, uLight: { value: 0 } }

  constructor(unitKm: number, reach: (u: Vec3) => number, sure: (u: Vec3) => number) {
    const { rows, columns } = SHELL
    const direction = (angle: number, column: number): Vec3 => {
      const around = (column / columns) * 2 * Math.PI
      return [Math.cos(angle), Math.sin(angle) * Math.cos(around), Math.sin(angle) * Math.sin(around)]
    }
    // An open one ends where nothing of it is left to see.
    let end = Math.PI
    while (end > Math.PI / 2 && [0, 1, 2, 3].every((q) => !sure(direction(end - 0.01, (q * columns) / 4)))) end -= 0.01
    const closed = end === Math.PI
    let farthest = 0
    const across = columns + 1
    const at = (row: number, column: number) => row * across + column
    this.corners = new Float32Array((rows + 1) * across * 3)
    this.sure = new Float32Array((rows + 1) * across)
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
      const u = direction((r / rows) * end, c)
      const long = reach(u)
      farthest = Math.max(farthest, long)
      this.corners.set([u[0] * long, u[1] * long, u[2] * long], at(r, c) * 3)
      this.sure[at(r, c)] = sure(u)
    }
    /** Beyond a pole the rows go on at the other side. */
    const corner = (row: number, column: number) => {
      const beyond = row < 0 || (row > rows && closed)
      const r = row < 0 ? -row : row > rows ? (closed ? 2 * rows - row : rows) : row
      const from = at(r, (column + (beyond ? columns / 2 : 0) + columns) % columns) * 3
      return this.corners.subarray(from, from + 3)
    }
    this.normals = new Float32Array(this.corners.length)
    const index: number[] = []
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
      const back = (column: number) => { const [a, b] = [corner(r + 1, column), corner(r - 1, column)]; return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
      const pole = r === 0 || (closed && r === rows)
      const [a, b] = [corner(r, c + 1), corner(r, c - 1)]
      const [p, q] = [back(c), pole ? back(c + columns / 4) : [a[0] - b[0], a[1] - b[1], a[2] - b[2]]]
      const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
      // Outward is the side away from the center, at the poles too.
      const here = corner(r, c)
      const long = Math.hypot(...n) * Math.sign(n[0] * here[0] + n[1] * here[1] + n[2] * here[2])
      this.normals.set(n.map((x) => x / long), at(r, c) * 3)
      if (r < rows && c < columns) index.push(at(r, c), at(r + 1, c), at(r, c + 1), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1))
    }
    this.reachKm = farthest * unitKm
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.corners, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3))
    g.setAttribute('sure', new THREE.BufferAttribute(this.sure, 1))
    g.setIndex(index)
    this.mesh = new THREE.Mesh(g, material(SHELL_VERTEX, HAZE + SHELL_FRAGMENT, { ...this.own, uUnit: { value: unitKm }, uPixels: pixels }, { transparent: true, depthWrite: false }))
    this.mesh.frustumCulled = false
  }

  /** `center` is in view directions, km from the focus, and so are the columns of `axes`. */
  place(center: Vec3, axes: Axes, light: number) {
    this.own.uCenter.value.set(...center)
    const [x, y, z] = axes
    this.own.uAxes.value.set(x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2])
    this.own.uLight.value = light
  }
}

const VEIL_VERTEX = /* glsl */ `
in vec3 position;
uniform vec3 uCenter;
out vec3 vView;
void main() {
  // The whole screen, as a plane through the focus.
  vView = vec3((position.xy - uShift) * uHalf, 0.0);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const VEIL_FRAGMENT = /* glsl */ `
in vec3 vView;
uniform vec3 uCenter;
uniform vec4 uEdges;
uniform float uLight;
void main() {
  // How close the line of sight comes to the center. What lies behind the eye does not count.
  vec3 ray = rayThrough(vView);
  vec3 p = vView - uCenter;
  float along = -dot(p, ray) / dot(ray, ray);
  if (uK > 0.0) along = max(along, -1.0 / uK);
  float r = log(length(p + ray * along));
  vec4 e = log(uEdges);
  float share = clamp((r - e.x) / (e.y - e.x), 0.0, 1.0) * clamp((e.w - r) / (e.w - e.z), 0.0, 1.0);
  outColor = vec4(HAZE, grain(uLight * share));
}`

/** A cloud around a center with uncertain edges: full between the middle two of four distances, gone at the outer ones. */
export class Veil {
  readonly mesh: THREE.Mesh
  private readonly own = { uCenter: { value: new THREE.Vector3() }, uLight: { value: 0 } }

  constructor(edges: readonly number[]) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.mesh = new THREE.Mesh(g, material(VEIL_VERTEX, HAZE + VEIL_FRAGMENT, { ...this.own, uEdges: { value: new THREE.Vector4(...edges) } }, { transparent: true, depthTest: false, depthWrite: false }))
    this.mesh.frustumCulled = false
    // Behind everything else.
    this.mesh.renderOrder = -1
  }

  place(center: Vec3, light: number) {
    this.own.uCenter.value.set(...center)
    this.own.uLight.value = light
  }
}

/**
 * The corners of the picture are darker by such a share, counted in the values of the screen. Up to such a share of the
 * way there, everything keeps its brightness, so that what somebody looks at looks as it was measured.
 */
const [DARK, CLEAR_TO] = [0.3, 0.5]
const CORNERS_VERTEX = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`

const CORNERS_FRAGMENT = /* glsl */ `
uniform vec2 uMiddle;   // of what no bar covers, in pixels
uniform float uCorner;  // how far it is from there to the upper corners
void main() {
  float far = length(gl_FragCoord.xy - uMiddle) / uCorner;
  float fade = smoothstep(${CLEAR_TO.toFixed(2)}, 1.0, far);
  outColor = vec4(vec3(1.0 - ${DARK.toFixed(2)} * fade + dither()), 1.0);
}`

export class SolarScene {
  /** Whether the corners of the picture are darker. */
  corners = true
  readonly globes = new Map<BodyId, Globe>()
  /** All that can be seen up close, the globes and the spacecraft. */
  readonly solids = new Map<BodyId, Solid>()
  private readonly maps: MapLoader
  private readonly shapes: ShapeLoader
  private readonly hazes: HazeLoader
  private renderer: THREE.WebGLRenderer
  private world = new THREE.Scene()
  /** Everything but the globes and the stars. */
  private guides = new THREE.Group()
  private sky = new THREE.Scene()
  private lens = new THREE.Scene()
  private middle = { value: new THREE.Vector2() }
  private corner = { value: 1 }
  private camera = new THREE.Camera()
  constructor(canvas: HTMLCanvasElement, mapFailed: (id: BodyId) => void, shapeFailed: (id: BodyId) => void, hazeFailed: (id: BodyId) => void) {
    // Dense screens do without edge smoothing: it doubles the work, and lines and air fade out on their own.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' })
    this.renderer.autoClear = false
    // While the page is in the background, the graphics memory can be taken away. Maps and shapes are sent there again, but not what was drawn.
    canvas.addEventListener('webglcontextrestored', () => { for (const s of this.solids.values()) s.forgetShade() })
    this.maps = new MapLoader(this.renderer, (id, map) => this.globes.get(id)!.setMap(map, MAPS[id]!), mapFailed)
    this.shapes = new ShapeLoader((id, { position, normal, uv, nets }) => {
      const [corners, facing, places] = [new THREE.BufferAttribute(position, 3), new THREE.BufferAttribute(normal, 3), new THREE.BufferAttribute(uv, 2)]
      this.globes.get(id)!.setShape(nets.map((net) => {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', corners)
        g.setAttribute('normal', facing)
        g.setAttribute('uv', places)
        g.setIndex(new THREE.BufferAttribute(net, 1))
        return g
      }), SHAPES[id]!.columns * SHAPES[id]!.pieces.length)
    }, (id) => this.globes.get(id)!.dropShape(), shapeFailed)
    this.hazes = new HazeLoader((id, tables) => this.globes.get(id)!.setHaze(tables), hazeFailed)
    for (const { id } of BODIES) if (!isDeep(id)) this.solid(id)
    // One of the other stars, so that their glare is built ahead, too.
    this.solid('star-proximacentauri')
    this.world.add(this.guides)
    const all = new THREE.BufferGeometry()
    all.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    // Multiplies what is there, and leaves alone how much of the page shows through.
    const corners = new THREE.Mesh(all, material(CORNERS_VERTEX, CORNERS_FRAGMENT, { uMiddle: this.middle, uCorner: this.corner }, {
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }))
    corners.frustumCulled = false
    this.lens.add(corners)
    // Built ahead, so that the first globe does not stutter.
    this.renderer.compile(this.world, this.camera)
  }

  /** Other stars and the black hole get theirs when somebody comes close to them. There are many, and to the graphics chip they are all alike. */
  solid(id: BodyId): Solid | undefined {
    const b = physical(id)
    if (this.solids.has(id) || !b?.radii || info(id).model) return this.solids.get(id)
    // A matte ball looks 2/3 as bright as its surface when fully lit, hence 3/2. Nothing on a screen is brighter than white.
    const { light, albedo = 0, color = [albedo, albedo, albedo] } = b
    const share = Math.min(1.5, 1 / Math.max(...color))
    const g = new Globe(b.radii, { light, glow: b.glow, corona: id === 'sun', air: id === 'earth', rings: Boolean(info(id).rings), faint: FAINT_RINGS[id], haze: HAZES[id], color: color.map((c) => c * share), ...(SHAPES[id] && { reach: reachOf(id), longest: MAPS[id] ? 0 : (SHAPES[id].longest * Math.PI) / 180 }) })
    this.globes.set(id, g)
    this.board(id, g)
    if (g.halo) this.world.add(g.halo)
    if (g.cover) this.world.add(g.cover)
    if (g.rings.length) this.world.add(...g.rings)
    for (const faint of g.faint) this.world.add(faint.mesh)
    if (b.glow) this.light(g)
    return g
  }

  board(id: BodyId, solid: Solid) {
    this.solids.set(id, solid)
    this.world.add(solid.mesh)
  }

  /** Loads what a globe in view looks like up close. `radius` is in pixels of the screen. */
  need(id: BodyId, radius: number) {
    this.solids.get(id)?.need?.(radius)
    this.maps.need(id, radius)
    this.shapes.need(id, radius)
    this.hazes.need(id, radius)
  }

  private sharpens = false
  /** The finest measurement of the rings, for whoever is close enough to see more than the other one has. Without it, they stay a little blurred. */
  private async sharpen(g: Globe) {
    this.sharpens = true
    try {
      const answer = await fetch(fineFile)
      if (!answer.ok) throw new Error(`Fine rings: ${answer.status}`)
      g.setFineRings(await answer.arrayBuffer())
    } catch (error) {
      console.error(error)
      setTimeout(() => { this.sharpens = false }, RETRY_MS)
    }
  }

  /** Without this picture, there is nothing to see. So it is tried again until it arrives. */
  private async light(g: Globe) {
    try {
      g.glow.value = await this.picture(`glow-${GLOW.size * GLOW.tilts}`)
    } catch (error) {
      console.error(error)
      setTimeout(() => this.light(g), RETRY_MS)
    }
  }

  set brightNights(on: boolean) {
    night.value = on ? NIGHT : 0
  }

  set brightRings(on: boolean) {
    lifted.value = Number(on)
  }

  /** A picture that is not on a globe. */
  picture(name: string, colors = true) {
    return loadPicture(name, this.renderer, colors)
  }

  add({ mesh }: { mesh: THREE.Object3D }) {
    this.guides.add(mesh)
  }
  remove({ mesh }: { mesh: THREE.Object3D }) {
    this.guides.remove(mesh)
  }

  /** What lies behind everything else. */
  addSky({ mesh }: { mesh: THREE.Object3D }) {
    this.sky.add(mesh)
  }

  resize(width: number, height: number) {
    const ratio = Math.min(2, devicePixelRatio)
    density = ratio
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height, false)
    pixels.value.set(width * ratio, height * ratio)
    lineWidth.value = 1.3 * ratio
    dotSize.value = DOT * ratio
  }

  /** From where to where the picture is seen, px from above. Beyond are bars that nobody can look through. */
  show(top: number, floor: number) {
    const { x, y } = pixels.value
    const half = y / innerHeight / 2
    this.middle.value.set(x / 2, y - (top + floor) * half)
    this.corner.value = Math.hypot(x / 2, (floor - top) * half)
  }

  render(f: Frame, guides = true) {
    this.guides.visible = guides
    shared.uHalf.value.set((f.height / 2) * f.aspect, f.height / 2)
    shared.uK.value = f.k
    shared.uShift.value.set(...f.shift)
    shared.uDepth.value = Math.max(f.height * 1e-3, 1e-3)
    for (const s of this.solids.values()) s.drawShade(this.renderer, this.camera)
    const saturn = this.globes.get('saturn')!
    if (!this.sharpens && saturn.ringKm(f) < FINE_KM[0]) this.sharpen(saturn)
    this.renderer.clear()
    this.renderer.render(this.sky, this.camera)
    this.renderer.render(this.world, this.camera)
    // Side by side, the planets are there to be compared, the ones at the ends as well.
    if (this.corners && guides) this.renderer.render(this.lens, this.camera)
  }
}
