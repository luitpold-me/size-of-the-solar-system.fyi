/** Spacecraft up close: models by NASA and ESA, loaded when somebody comes near one, and let go when others need the room. Made by scripts/build-craft.ts. */
import * as THREE from 'three'
import type { ModelId } from './bodies.ts'
import type { Basis } from './camera.ts'
import models from './data/craft.json'
import type { Vec3 } from './ephemeris.ts'
import { UV_STEPS, bent, movable, partsAt, readHull, type Bend, type Hull, type HullInfo, type HullPart } from './hull.ts'
import { RETRY_MS, STILL_NEEDED_MS } from './maps.ts'
import type { Axes } from './rotation.ts'
import { Shade, WHITE, material, night, type Solid } from './scene.ts'
import { dot } from './system.ts'

const MODELS = models as unknown as Record<ModelId, HullInfo>
/** Addresses of the files, each with a name after its content. */
const FILES = import.meta.glob<string>('./data/craft-*.bin', { eager: true, query: '?url', import: 'default' })
/** One takes up to 45 MB of graphics memory, most of it for pictures. */
const KEPT = 2
/** Loading that takes longer than this is said. Otherwise, there would be brackets around nothing, without a word. */
const SLOW_MS = 800
/** From this many pixels between its middle and its farthest part on, a spacecraft is drawn, and before that it is loaded. */
const [DRAWN, LOADED] = [1.5, 0.5]

/** From where each of them is seen first, along its own axes: where most of it can be made out. */
export const SIDES: Record<ModelId, Vec3> = { voyager: [1.3, 1, 0.7], cassini: [1.3, 1, 0.7], webb: [1, -1.3, 0.6], dart: [-0.9, 0.8, 0.8], juice: [0.9, 1.1, 0.9], bepicolombo: [1, 1.1, 0.9], solarorbiter: [1.4, -0.6, 0.9], hera: [-0.5, 0.6, 1.2], clipper: [1.2, 0.5, 0.9], parker: [1.1, 0.7, 0.8], messenger: [1.1, 0.7, 0.8], pioneer: [1.3, 1, 0.7], newhorizons: [1, 1.3, 0.7], galileo: [1.3, 0.6, 0.5], juno: [1, 1.2, 0.9], ulysses: [1.2, 1, 0.8], iss: [1.2, 0.9, -0.8], hubble: [0.8, 0.7, 1.2], tiangong: [1, 0.5, -1.1], mir: [1.1, -1, 0.8], goes: [1, 0.6, 1.2], chandra: [0.9, 0.8, 1.1] }
/** The lamp for what the Sun does not reach, compared with the one for globes. Most of Webb never sees the Sun. */
const LAMP = 3

type Picture = (name: string, colors: boolean) => Promise<THREE.Texture>
/** What there is to say about a model on its way: that it takes longer, that nobody has to wait any more, and that it did not come. */
interface News { slow: () => void; there: () => void; failed: () => void }
interface Loaded { hull: Hull; pictures: Map<string, THREE.Texture> }

function drop(picture: THREE.Texture) {
  picture.dispose()
  ;(picture.image as ImageBitmap).close()
}

/** Keeps the models. Two spacecraft can wear the same one. */
export class Hangar {
  private readonly there = new Map<ModelId, Loaded>()
  private readonly asked = new Set<ModelId>()
  private readonly needed = new Map<ModelId, number>()
  private readonly wearers: Craft[] = []
  private readonly missing = new Set<ModelId>()
  private readonly picture: Picture
  constructor(picture: Picture) {
    this.picture = picture
  }

  add(craft: Craft) {
    this.wearers.push(craft)
  }

  /** Whether it could not be loaded the last time. */
  lacks(id: ModelId) {
    return this.missing.has(id)
  }

  need(id: ModelId, news: News) {
    this.needed.set(id, performance.now())
    if (this.asked.has(id)) return
    this.asked.add(id)
    const slow = setTimeout(news.slow, SLOW_MS)
    this.load(id).then(news.there, (error) => {
      console.error(error)
      // Said once. After that, it only stops to say that it is on its way.
      if (this.missing.has(id)) news.there()
      else news.failed()
      this.missing.add(id)
      setTimeout(() => this.asked.delete(id), RETRY_MS)
    }).finally(() => clearTimeout(slow))
  }

  private async load(id: ModelId) {
    const info = MODELS[id]
    const names = new Map(info.parts.flatMap(({ picture, dents }) => [...(picture ? [[picture, true] as const] : []), ...(dents ? [[dents, false] as const] : [])]))
    const file = async () => {
      const response = await fetch(new URL(FILES[`./data/craft-${id}.bin`], document.baseURI))
      if (!response.ok) throw new Error(`Model ${id}: ${response.status}`)
      return readHull(await new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), info)
    }
    const coming = [...names].map(([name, colors]) => this.picture(name, colors))
    const [hull, ...pictures] = await Promise.all([file(), ...coming]).catch((error) => {
      // What has arrived all the same is loaded again next time.
      for (const picture of coming) picture.then(drop, () => {})
      throw error
    })
    const loaded = { hull, pictures: new Map([...names.keys()].map((name, i) => [name, pictures[i]])) }
    this.missing.delete(id)
    this.there.set(id, loaded)
    for (const craft of this.wearers) if (craft.model === id) craft.wear(loaded)
    const idle = [...this.there.keys()].filter((old) => performance.now() - this.needed.get(old)! > STILL_NEEDED_MS).sort((a, b) => this.needed.get(a)! - this.needed.get(b)!)
    for (const old of idle.slice(0, Math.max(0, this.there.size - KEPT))) {
      for (const craft of this.wearers) if (craft.model === old) craft.undress()
      for (const picture of this.there.get(old)!.pictures.values()) drop(picture)
      this.there.delete(old)
      this.asked.delete(old)
    }
  }
}

const vertex = ({ looks: { length: looks }, steps = UV_STEPS }: HullInfo) => /* glsl */ `
in vec3 position;
in vec3 normal;
in vec2 uv;
in float look;
uniform vec3 uCenter;
uniform vec3 uRadii;    // km for one step of a coordinate
uniform mat3 uAxes;
uniform mat3 uFromSun;
uniform float uLift;    // km
uniform vec4 uLooks[${looks}];
uniform float uRough[${looks}];
out vec3 vNormal;
out vec3 vView;
out vec3 vFromSun;
out vec2 vUv;
flat out vec4 vLook;
flat out float vRough;
void main() {
  vec3 place = position * uRadii;
  vNormal = uAxes * normal;
  vView = uCenter + uAxes * place;
  // A little closer to the Sun than the surface, or it would hide itself. Thin sheets have only one direction, and that can be the other one.
  vec3 lift = uFromSun * normalize(normal) * uLift;
  vFromSun = (uFromSun * place + (lift.z > 0.0 ? -lift : lift)) * 0.5 + 0.5;
  vUv = uv / ${steps.toFixed(1)};
  int at = int(look + 0.5);
  vLook = uLooks[at];
  vRough = uRough[at];
  gl_Position = toClip(vView);
}`

/**
 * Sunlight on paint, plastic, foil, and metal. As on all other bodies here, a white surface that faces the Sun is as bright
 * as the screen gets, however far the Sun is. How the light of a small source is thrown back follows Cook and Torrance with
 * the terms of Trowbridge and Reitz, Smith, and Schlick, for which the numbers of these models are made.
 */
const FRAGMENT = /* glsl */ `
in vec3 vNormal;
in vec3 vView;
in vec3 vFromSun;
in vec2 vUv;
flat in vec4 vLook;
flat in float vRough;
uniform sampler2D uMap;
uniform sampler2D uDents;
uniform float uDeep;
uniform vec3 uSun;
uniform float uSunlit;    // how much of the Sun no planet hides, 0 to 1
uniform float uNight;
uniform highp sampler2DShadow uShade;
uniform float uSoft;
uniform float uShaded;
const vec2 AROUND[8] = vec2[](vec2(-0.38, -0.92), vec2(0.38, 0.92), vec2(0.92, -0.38), vec2(-0.92, 0.38), vec2(0.35, -0.35), vec2(-0.35, 0.35), vec2(0.35, 0.35), vec2(-0.35, -0.35));
#ifdef HAS_DENTS
// The directions in which the picture runs across the surface follow from how both change from pixel to pixel.
vec3 dented(vec3 n) {
  vec3 across = dFdx(vView);
  vec3 up = dFdy(vView);
  vec2 s = dFdx(vUv);
  vec2 t = dFdy(vUv);
  vec3 a = cross(up, n);
  vec3 b = cross(n, across);
  vec3 u = a * s.x + b * t.x;
  vec3 v = a * s.y + b * t.y;
  float most = max(dot(u, u), dot(v, v));
  if (most == 0.0) return n;
  vec3 dent = texture(uDents, vUv).xyz * 2.0 - 1.0;
  dent.xy *= uDeep;
  // Right, up, and forward make a left-handed frame, so both cross products point backward. In the picture, up counts backward, too.
  return normalize((v * dent.y - u * dent.x) / sqrt(most) + n * dent.z);
}
#endif
/** What comes back to the eye of light from \`to\`, for each part of it that hits a surface facing it. */
vec3 thrown(vec3 base, vec3 n, vec3 eye, vec3 to, float rough) {
  vec3 middle = normalize(to + eye);
  float facing = max(dot(n, middle), 0.0);
  float a = rough * rough;
  float spread = facing * facing * (a * a - 1.0) + 1.0;
  float glint = a * a / (spread * spread);
  float seen = max(abs(dot(n, eye)), 1.0e-3);
  float lit = max(dot(n, to), 1.0e-3);
  float open = 0.5 / (lit * sqrt(seen * seen * (1.0 - a * a) + a * a) + seen * sqrt(lit * lit * (1.0 - a * a) + a * a));
  vec3 straight = mix(vec3(0.04), base, vLook.a);
  vec3 mirror = straight + (1.0 - straight) * pow(1.0 - max(dot(to, middle), 0.0), 5.0);
  return base * (1.0 - vLook.a) + mirror * glint * open;
}
void main() {
  vec3 eye = -normalize(rayThrough(vView));
  vec3 n = normalize(vNormal);
  // Both sides of a thin wall are seen.
  if (dot(n, eye) < 0.0) n = -n;
#ifdef HAS_DENTS
  n = dented(n);
#endif
  vec3 base = texture(uMap, vUv).rgb * vLook.rgb;
  // Foil and metal have wrinkles too fine for the model. Without them, they would be black but for a few points.
  float rough = max(vRough, ${(0.55).toFixed(2)} * vLook.a);
  float day = max(dot(n, uSun), 0.0);
  float seen = 0.0;
  for (int i = 0; i < 8; i++) seen += texture(uShade, vFromSun + vec3(AROUND[i] * uSoft, 0.0));
  day *= mix(1.0, seen / 8.0, uShaded) * uSunlit;
  vec3 light = thrown(base, n, eye, uSun, rough) * day;
  light += base * uNight * ${LAMP.toFixed(1)} * (1.0 - day) * abs(dot(n, eye));
  outColor = vec4(encode(light), 1.0);
  gl_FragDepth = depthOf(vView.z);
}`

const NOTHING = new THREE.BufferGeometry()

export class Craft implements Solid {
  readonly model: ModelId
  readonly reachKm: number
  readonly mesh: THREE.Mesh
  private readonly info: HullInfo
  private readonly shade: Shade
  private readonly uniforms
  private readonly hangar: Hangar
  private readonly news: News
  private loaded: Loaded | null = null
  /** The parts that are there on the date shown, and how far they are turned. */
  private shown = ''
  private turned = ''
  /** Its corners with everything turned, and which of them can turn. */
  private corners: ReturnType<typeof bent> | null = null
  private movable: ReturnType<typeof movable> = []
  private sun: Vec3 = [0, 0, 1]

  constructor(model: ModelId, hangar: Hangar, news: News) {
    this.model = model
    this.hangar = hangar
    this.news = news
    this.info = MODELS[model]
    this.reachKm = this.info.reach
    const { step, looks } = this.info
    const radii = { value: new THREE.Vector3(step, step, step) }
    // Long wires throw no shadow worth seeing, and with them the picture of all shadows would be too coarse.
    this.shade = new Shade(radii, this.info.frame ?? this.reachKm)
    this.uniforms = {
      uCenter: { value: new THREE.Vector3() }, uRadii: radii, uAxes: { value: new THREE.Matrix3() }, uSun: { value: new THREE.Vector3() }, uSunlit: { value: 1 }, uNight: night,
      uLooks: { value: looks.map(([r, g, b, metal]) => new THREE.Vector4(r, g, b, metal)) }, uRough: { value: looks.map((l) => l[4]) },
      ...this.shade.uniforms,
    }
    this.mesh = new THREE.Mesh(NOTHING)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    hangar.add(this)
  }

  wear(loaded: Loaded) {
    this.loaded = loaded
    this.shown = ''
    this.corners = null
    this.movable = movable(loaded.hull.nets, this.info)
    const picture = (name?: string) => ({ value: (name && loaded.pictures.get(name)) || WHITE })
    this.mesh.material = this.info.parts.map(({ picture: colors, dents, deep = 1 }) =>
      material(vertex(this.info), `${dents ? '#define HAS_DENTS\n' : ''}${FRAGMENT}`, { ...this.uniforms, uMap: picture(colors), uDents: picture(dents), uDeep: { value: deep } }))
  }

  undress() {
    this.loaded = this.corners = null
    this.mesh.visible = false
    this.mesh.geometry.dispose()
    for (const m of this.mesh.material as THREE.Material[]) m.dispose()
    this.mesh.geometry = NOTHING
    this.shade.release()
  }

  need(reach: number) {
    if (reach > LOADED) this.hangar.need(this.model, this.news)
  }

  show(pxPerKm: number) {
    const reach = this.reachKm * pxPerKm
    this.need(reach)
    this.mesh.visible = this.loaded !== null && reach > DRAWN
  }

  place(center: Vec3, [x, y, z]: Axes, toSun: Vec3, b: Basis, t: number, bend: Bend = 0, sunlit = 1) {
    if (!this.mesh.visible) return
    this.fit(t, typeof bend === 'number' ? Math.round(bend) : bend.map(Math.round))
    this.uniforms.uSunlit.value = sunlit
    this.uniforms.uCenter.value.set(...center)
    this.uniforms.uSun.value.set(dot(toSun, b.right), dot(toSun, b.up), dot(toSun, b.forward))
    this.sun = [dot(toSun, x), dot(toSun, y), dot(toSun, z)]
    this.uniforms.uAxes.value.set(
      dot(x, b.right), dot(y, b.right), dot(z, b.right),
      dot(x, b.up), dot(y, b.up), dot(z, b.up),
      dot(x, b.forward), dot(y, b.forward), dot(z, b.forward),
    )
  }

  /** Puts together what is there at a moment, with everything turned as it was then, to a degree. */
  private fit(t: number, bend: Bend) {
    const there = partsAt(this.info, t)
    const key = there.join()
    if (key === this.shown && String(bend) === this.turned) return
    const { uv, look, nets, ...plain } = this.loaded!.hull
    const { position, normal } = (this.corners = bent(plain, nets, this.info, bend, this.corners))
    this.turned = String(bend)
    if (key === this.shown) {
      // The rest is on the graphics card already.
      const { attributes } = this.mesh.geometry as THREE.BufferGeometry<{ position: THREE.BufferAttribute; normal: THREE.BufferAttribute }>
      for (const attribute of [attributes.position, attributes.normal]) {
        attribute.clearUpdateRanges()
        for (const [from, count] of this.movable) attribute.addUpdateRange(from * 3, count * 3)
        attribute.needsUpdate = true
      }
      this.shade.forget()
      return
    }
    this.shown = key
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(position, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3, true))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('look', new THREE.BufferAttribute(look, 1))
    const index = new Uint32Array(nets.reduce((sum, net, i) => sum + (there[i] ? net.length : 0), 0))
    let at = 0
    const worn = ({ picture, dents, deep }: HullPart) => [picture, dents, deep].join()
    nets.forEach((net, i) => {
      if (!there[i]) return
      index.set(net, at)
      // What looks the same is drawn at once. A station has dozens of parts that came on different days.
      const last = g.groups.at(-1)
      if (last && worn(this.info.parts[last.materialIndex!]) === worn(this.info.parts[i])) last.count += net.length
      else g.addGroup(at, net.length, i)
      at += net.length
    })
    g.setIndex(new THREE.BufferAttribute(index, 1))
    this.mesh.geometry.dispose()
    this.mesh.geometry = g
  }

  drawShade(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    if (!this.mesh.visible || this.mesh.geometry === NOTHING) return
    this.shade.uniforms.uShaded.value = 1
    this.shade.draw(renderer, camera, this.mesh.geometry, this.sun)
  }

  forgetShade() {
    this.shade.forget()
  }
}
