/** Dust that passes by while the view moves. It is the one thing here that is made up, and stands for nothing: without it, most trips lead through a black picture in which nothing moves. */
import * as THREE from 'three'
import type { Vec3 } from './ephemeris.ts'
import { lineWidth, material, pixels, type Frame } from './scene.ts'
import { length } from './system.ts'

/** How bright it is, 0 to 1. */
const STRENGTH = 0.55
/** Each grain draws a line as long as its way in so many seconds. */
const SHUTTER = 0.027
/** Space is filled with cells of 1, 10, 100 km, and so on, with a grain in each. Those that suit the size of the view are drawn, so many cells around the eye. */
const REACH = 6
const ALL = (2 * REACH) ** 3
/** After so many cells, the same places come again. A power of 2. */
const PERIOD = 64
/** The smallest and the largest cells, as powers of 10. */
const [LEAST, MOST] = [-3, 20]

const VERTEX = /* glsl */ `
in vec3 position;
uniform vec3 uAt[2];      // the eye, in cells
uniform vec2 uCell;       // size of the cells, on a scale on which the focus is 1 away
uniform vec2 uLevel;
uniform vec2 uLight;
uniform vec3 uBack;       // where the eye was a moment ago, on the same scale
uniform mat3 uView;
uniform float uAway;      // km to the focus
uniform vec2 uPixels;
uniform float uWidth;     // of the lines elsewhere, in pixels
flat out float vLight;
flat out float vZ;
flat out vec2 vHalf;
out vec2 vSpot;
// Jarzynski and Olano 2020: three random numbers for each cell, the same on every graphics chip.
vec3 random(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777216.0;
}
vec2 onScreen(vec3 v) {
  return (v.xy / v.z * uAway / uHalf + uShift) * 0.5 * uPixels;
}
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  const int WIDE = ${2 * REACH};
  int level = gl_InstanceID / ${ALL};
  ivec3 aside = ivec3(gl_InstanceID, gl_InstanceID / WIDE, gl_InstanceID / (WIDE * WIDE)) % WIDE - ${REACH};
  uvec3 cell = uvec3((ivec3(floor(uAt[level])) + aside) & ${PERIOD - 1}) + uint(uLevel[level]) * ${PERIOD}u;
  vec3 any = random(cell + 7919u);
  vec3 way = vec3(aside) + random(cell) - fract(uAt[level]);
  float far = length(way);
  float light = uLight[level] * (0.35 + 0.9 * any.x) * min(1.0, 1.4 * far) * max(0.0, 1.0 - far / ${REACH}.0);
  vec3 head = uView * way * uCell[level];
  if (light < 0.012 || head.z < 0.05 * uCell[level]) return;
  vec3 tail = head + uView * uBack;
  vec2 spot = onScreen(head);
  vec2 trail = tail.z > 0.03 * uCell[level] ? onScreen(tail) - spot : vec2(0.0);
  float px = length(trail);
  float shown = min(px, 0.12 * uPixels.y);
  trail = px > 0.0 ? trail / px : vec2(1.0, 0.0);
  float radius = (0.54 + 0.69 * any.y) * uWidth * min(2.0, 0.8 + 0.6 / far);
  if (shown > 2.0 * radius) {
    radius *= 0.75;
    light *= clamp(10.8 * uWidth / shown, 0.35, 1.0);
  }
  vHalf = vec2(0.5 * shown + radius, radius);
  vSpot = position.xy * (vHalf + 1.0);
  vLight = min(light, 1.0);
  vZ = (head.z - 1.0) * uAway;
  vec2 corner = spot + trail * (0.5 * shown + vSpot.x) + vec2(-trail.y, trail.x) * vSpot.y;
  gl_Position = vec4(corner / (0.5 * uPixels), 0.0, 1.0);
}`

const FRAGMENT = /* glsl */ `
flat in float vLight;
flat in float vZ;
flat in vec2 vHalf;
in vec2 vSpot;
void main() {
  vec2 cover = clamp(vHalf + 0.5 - abs(vSpot), 0.0, 1.0);
  outColor = vec4(vec3(1.0), vLight * cover.x * cover.y);
  gl_FragDepth = depthOf(vZ);
}`

export class Dust {
  readonly mesh: THREE.Mesh
  /** How much of it is there, 0 to 1. */
  private shown = 0
  /** The eye in the cells of each size. Kept apart, because no number has enough digits for both the smallest cells and the way to the stars. */
  private readonly at = Array.from({ length: MOST - LEAST + 1 }, () => new THREE.Vector3())
  private readonly own = {
    uAt: { value: [this.at[0], this.at[1]] }, uCell: { value: new THREE.Vector2() }, uLevel: { value: new THREE.Vector2() }, uLight: { value: new THREE.Vector2() },
    uBack: { value: new THREE.Vector3() }, uView: { value: new THREE.Matrix3() }, uAway: { value: 1 }, uPixels: pixels, uWidth: lineWidth,
  }

  constructor() {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.instanceCount = 2 * ALL
    this.mesh = new THREE.Mesh(g, material(VERTEX, FRAGMENT, this.own, { transparent: true, depthWrite: false }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** `moved` is the way of the eye since the last frame, `near` how far it is from what is closest, and `away` from the focus, all in km. */
  draw(moved: Vec3, near: number, away: number, dt: number, on: boolean, { basis: { right, up, forward } }: Frame) {
    // How fast that looks: a planet twice as far away seems to come closer half as fast.
    const pace = dt ? length(moved) / near / dt : 0
    const wanted = on ? Math.min(1, 1.2 * pace) : 0
    this.shown += (wanted - this.shown) * Math.min(1, dt * (wanted > this.shown ? 6 : 2.5))
    this.at.forEach((at, i) => {
      const cell = 10 ** (LEAST + i)
      at.set(wrap(at.x + moved[0] / cell), wrap(at.y + moved[1] / cell), wrap(at.z + moved[2] / cell))
    })
    this.mesh.visible = on && this.shown > 0.01
    if (!this.mesh.visible) return
    const { uAt, uCell, uLevel, uLight, uBack, uView, uAway } = this.own
    const best = Math.max(0, Math.min(MOST - LEAST - 1e-6, Math.log10(near / 3) - LEAST))
    const first = Math.floor(best)
    const share = best - first
    uAt.value[0] = this.at[first]
    uAt.value[1] = this.at[first + 1]
    uLevel.value.set(first, first + 1)
    uCell.value.set(10 ** (LEAST + first) / away, 10 ** (LEAST + first + 1) / away)
    uLight.value.set((1 - share) ** 0.8, share ** 0.8).multiplyScalar(1.1 * STRENGTH * this.shown)
    if (dt) uBack.value.set(...moved).multiplyScalar(SHUTTER / dt / away)
    uView.value.set(...right, ...up, ...forward)
    uAway.value = away
  }
}

const wrap = (x: number) => ((x % PERIOD) + PERIOD) % PERIOD
