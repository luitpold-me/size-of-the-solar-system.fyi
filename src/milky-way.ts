/** The Milky Way, our galaxy: as a band in the sky, seen from the Sun. */
import * as THREE from 'three'
import { sunward } from './ages.ts'
import { widest } from './maps.ts'
import { material, type Frame } from './scene.ts'
import { dot } from './system.ts'

const VERTEX = /* glsl */ `
in vec3 position;
uniform mat3 uTurn;    // from view directions to galactic ones
uniform float uTan;    // half the height of the view, one unit away
out vec3 vRay;
void main() {
  vRay = uTurn * vec3((position.xy - uShift) * uTan * vec2(uHalf.x / uHalf.y, 1.0), 1.0);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const FRAGMENT = /* glsl */ `
in vec3 vRay;
uniform sampler2D uMap;
uniform float uLight;
void main() {
  vec3 d = normalize(vRay);
  // The center is in the middle of the picture, and longitude grows to the left.
  vec2 at = vec2(0.5 - atan(d.y, d.x) / (2.0 * PI), acos(clamp(d.z, -1.0, 1.0)) / PI);
  // Where the picture closes, the step from 1 to 0 would ask for its coarsest version, so whole steps do not count.
  // To choose between two ways of counting would be simpler, but some chips decide that for each pixel alone, and neighbors that disagree turn into noise.
  vec2 dx = dFdx(at), dy = dFdy(at);
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);
  outColor = vec4(encode(textureGrad(uMap, at, dx, dy).rgb * uLight), 1.0);
}`

/** So far from the Sun, in light-years, the sky begins to look different, and from the second on it is another one. */
const [NEAR, FAR] = [100, 1500]
/** Share of the light in NASA's picture. In full, it would outshine the stars and the names. */
const CALM = 0.3
const RETRY_MS = 10_000
/** The picture often arrives when the sky is already in view, and must not pop in. */
const APPEAR_MS = 1500

export class Band {
  readonly mesh: THREE.Mesh
  private readonly own = { uTurn: { value: new THREE.Matrix3() }, uTan: { value: 1 }, uMap: { value: null as THREE.Texture | null }, uLight: { value: 0 } }
  private loading = false
  private arrived = 0
  private readonly picture: (name: string) => Promise<THREE.Texture>

  constructor(picture: (name: string) => Promise<THREE.Texture>) {
    this.picture = picture
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.mesh = new THREE.Mesh(g, material(VERTEX, FRAGMENT, this.own, { depthTest: false, depthWrite: false }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = -1
  }

  /** Gets the small picture and then, for large screens, the sharp one. */
  private async load() {
    if (this.loading) return
    this.loading = true
    try {
      for (const width of [2048, 4096]) {
        if (width > widest()) break
        const map = await this.picture(`milkyway-${width}`)
        this.own.uMap.value?.dispose()
        this.own.uMap.value = map
        this.arrived ||= performance.now()
      }
    } catch (error) {
      console.error(error)
      setTimeout(() => (this.loading = false), RETRY_MS)
    }
  }

  /** `away` is how far the eye is from the Sun, in light-years. `years` from now, the Sun is elsewhere on its way around the center, and sees that in another direction. */
  set({ basis: { right, up, forward }, height, k }: Frame, share: number, away: number, years: number) {
    const light = CALM * share * (1 - Math.max(0, Math.min(1, Math.log(away / NEAR) / Math.log(FAR / NEAR))))
    if (light > 0.004) this.load()
    this.mesh.visible = light > 0.004 && this.own.uMap.value !== null
    if (!this.mesh.visible) return
    const [x, y, z] = sunward(years)
    this.own.uTurn.value.set(dot(x, right), dot(x, up), dot(x, forward), dot(y, right), dot(y, up), dot(y, forward), dot(z, right), dot(z, up), dot(z, forward))
    this.own.uTan.value = (height / 2) * k
    this.own.uLight.value = light * Math.min(1, (performance.now() - this.arrived) / APPEAR_MS)
  }
}
