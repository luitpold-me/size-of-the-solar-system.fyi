/** Where the stars came from: behind each one that the eye can see, a line along its way. */
import * as THREE from 'three'
import { flowAt } from './ages.ts'
import { UNMEASURED } from './star-files.ts'
import { material, type Frame } from './scene.ts'
import { PACE, type StarTable } from './stars.ts'
import { LY_KM } from './system.ts'

/** Pieces of a line. Over the time that it shows, a way hardly bends. */
const STEPS = 8
const VERTEX = /* glsl */ `
in float along;        // from the star back to where it was
in vec3 place;
in vec3 way;
in float doubt;
in vec2 look;
uniform mat3 uDrifts[${STEPS + 1}];
uniform mat3 uPaces[${STEPS + 1}];
uniform float uUnit;
uniform float uGain;
uniform float uTrail;
out vec3 vColor;
void main() {
  int i = int(along + 0.5);
  vec3 v = uTurn * ((place - uFocus) + (uDrifts[i] * place + uPaces[i] * way - uRest));
  gl_Position = project(v);
  // All of the line is as bright as the star is now, or a star that has passed the eye would leave a flash behind.
  vec4 now = project(seen(place, way));
  float parsecs = length(vec3(seen(place, way).xy * uBend, now.w)) / uUnit * 0.3066;
  float magnitude = look.x * 1e-3 + 5.0 * log(max(parsecs, 1e-6) / 10.0) / log(10.0) - uGain;
  float light = clamp(1.25 - 0.17 * magnitude, 0.0, 1.0) * (1.0 - smoothstep(uLeast, uLeast + 0.4, magnitude));
  float warm = look.y > ${UNMEASURED - 1}.0 ? 0.3 : clamp(look.y * 1e-3 / 1.5, 0.0, 1.0);
  vColor = mix(vec3(0.6, 0.75, 1.0), vec3(1.0, 0.75, 0.5), warm) * light * uTrail * (1.0 - along / ${STEPS}.0) * shown(v, place) * sure(place, way, doubt);
  if (max(vColor.r, vColor.b) < 0.004) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
}`
const FRAGMENT = /* glsl */ `
in vec3 vColor;
void main() { outColor = vec4(vColor, 1.0); }`

/** How long a time a line shows depends on how much space is in view: so many years for a light-year, between two limits. */
const [YEARS_PER_LY, LEAST, MOST] = [2500, 20_000, 1_000_000]

export class Trails {
  readonly mesh: THREE.LineSegments
  private readonly own: Record<string, { value: unknown }> = {
    uDrifts: { value: Array.from({ length: STEPS + 1 }, () => new THREE.Matrix3()) }, uPaces: { value: Array.from({ length: STEPS + 1 }, () => new THREE.Matrix3()) }, uTrail: { value: 0 },
  }

  /** `places` is what the shader of the stars knows about places, and `shared` below their values. */
  constructor(places: string, table: StarTable, shared: Record<string, { value: unknown }>) {
    Object.assign(this.own, shared)
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('along', new THREE.Float32BufferAttribute(Array.from({ length: STEPS + 1 }, (_, i) => i), 1))
    g.setIndex(Array.from({ length: STEPS }, (_, i) => [i, i + 1]).flat())
    g.instanceCount = table.count
    this.mesh = new THREE.LineSegments(g, material(places + VERTEX, FRAGMENT, this.own as never, { depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }))
    this.mesh.frustumCulled = this.mesh.visible = false
    this.renew(table)
  }

  /** The speeds for the travel through time have arrived. */
  private fine = false
  renew({ place, way, pace, look, doubt, count }: StarTable) {
    if (this.fine) return
    this.fine = pace !== undefined
    const { geometry: g } = this.mesh
    g.dispose()
    for (const [name, list, size] of [['place', place, 3], ['way', pace ?? way, 3], ['look', look, 2], ['doubt', doubt ?? new Uint8Array(count), 1]] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(list, size))
  }

  set(f: Frame, years: number, light: number) {
    this.mesh.visible = light > 0.004
    if (!this.mesh.visible) return
    this.own.uTrail.value = light
    const long = Math.max(LEAST, Math.min(MOST, (f.height / LY_KM) * YEARS_PER_LY))
    for (let i = 0; i <= STEPS; i++) {
      const { place, pace } = flowAt((years - (long * i) / STEPS) * 365.25)
      ;(this.own.uDrifts.value as THREE.Matrix3[])[i].fromArray(place.map((x, k) => x - Number(k % 4 === 0))).transpose()
      ;(this.own.uPaces.value as THREE.Matrix3[])[i].fromArray(pace.map((x) => x * PACE)).transpose()
    }
  }
}
