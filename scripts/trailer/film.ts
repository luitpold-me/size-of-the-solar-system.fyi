import type {} from '../../tests/browser/app.ts'
import type { BodyId } from '../../src/bodies.ts'
import { FOV, basisOf } from '../../src/camera.ts'
import type { Vec3 } from '../../src/ephemeris.ts'
import type { Box } from '../../src/labels.ts'
import { bodyAxes } from '../../src/rotation.ts'
import { SOUNDS, room, strike, type SoundName } from '../../src/sound.ts'
import { add, length, radiusOf, scale, sub, unit } from '../../src/system.ts'
import { fromUnix } from '../../src/time.ts'
import { painted, stopTime, tick } from './clock.ts'
import './film.css'
import type { Picture } from './pictures.ts'
import { CUTS, LINES, TITLE, type ShotName } from './timeline.ts'

const app = window.app as typeof window.app & { /** How strong the names and lines are, 0 to 1. */ aids: number }
const { camera, system } = app

declare global {
  interface Window {
    /** Read by the app, see `CHANGES` in build-trailer.ts. */
    filmBoxes: Box[]
    /** Whether the title is there. Without it, what it names has its small name too. */
    filmTitle: boolean
    /** How strong the orbits of ISS and Hubble are at least, 0 to 1. */
    filmLoops: number
    /** Whether only the orbits of moons are drawn. */
    filmMoons: boolean
    /** And written by it: what it would play now, and how many semitones higher. */
    filmSounds: [name: SoundName, up: number][]
  }
}
const DEG = Math.PI / 180
const AU = 149_597_870.7
const DAY = 86400

const at = (utc: string) => fromUnix(Date.parse(utc) / 1000)

/** Goes smoothly through these points, and never beyond them. Times in seconds. */
export function track(...points: [s: number, value: number][]) {
  const slopes = points.slice(1).map(([s, v], i) => (v - points[i][1]) / (s - points[i][0]))
  // Fritsch and Carlson 1980: level at the ends and wherever it turns around.
  const tangents = points.map((_, i) => {
    const [a, b] = [slopes[i - 1], slopes[i]]
    return a === undefined || b === undefined || a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  return (s: number) => {
    const i = points.findLastIndex(([from]) => s >= from)
    if (i < 0) return points[0][1]
    if (i === points.length - 1) return points[i][1]
    const [[s0, v0], [s1, v1]] = [points[i], points[i + 1]]
    const long = s1 - s0
    const x = (s - s0) / long
    return v0 * (1 + 2 * x) * (1 - x) ** 2 + v1 * x * x * (3 - 2 * x) + long * x * (1 - x) * (tangents[i] * (1 - x) - tangents[i + 1] * x)
  }
}
const smooth = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c) }
/** From 0 to 1 between two moments. */
const between = (s: number, from: number, to: number) => smooth((s - from) / (to - from))

/** Puts the eye somewhere, km from the Sun. */
function stand(eye: Vec3, yaw: number, pitch: number, fov = FOV) {
  const followed = sub(app.eye(), camera.eye)
  camera.look(yaw, pitch, fov)
  camera.setEye(sub(eye, followed))
}
/** Goes a little further around something, with it in the same place. */
function circle(id: BodyId, angle: number) {
  const middle = system.position(id, app.t)
  const [x, y, z] = sub(app.eye(), middle)
  const [c, n] = [Math.cos(angle), Math.sin(angle)]
  stand(add(middle, [c * x - n * y, n * x + c * y, z]), camera.yaw + angle, camera.pitch)
}
/** Which turn looks along a direction. */
const turnTo = ([x, y, z]: Vec3) => ({ yaw: Math.atan2(-y, -x), pitch: Math.asin(-z) })

/** From the center of Earth toward a place on the ground. */
function place(lat: number, lon: number, t: number): Vec3 {
  const [x, y, z] = bodyAxes('earth', t)
  const c = Math.cos(lat * DEG)
  return add(add(scale(x, c * Math.cos(lon * DEG)), scale(y, c * Math.sin(lon * DEG))), scale(z, Math.sin(lat * DEG)))
}

const root = document.documentElement
/** The upright film shows the app on a phone. */
const TALL = innerHeight > innerWidth
const opacity = (name: string, value: number) => root.style.setProperty(`--film-${name}`, value.toFixed(3))

interface Shot {
  /** How many seconds of the app pass in one of the film. */
  pace?: number
  /** Everything that moves by itself, at a moment of the film. A picture lasts so many `seconds`. */
  frame(s: number, seconds: number): void
  /** Where the pointer goes, and when it gets there and presses. The first one is where it comes from. */
  pointer?: { s: number; to: string | [x: number, y: number]; press?: boolean }[]
}

/** The pointer meets the name of Saturn, and the melody begins. */
const CLICK = 28.5
/** And then the list of sources. */
const SOURCES = CLICK + 6.6
/** The flight of the app is over by then. */
const ARRIVED = CLICK + 5.6
const LAUNCH = at('2026-12-25T16:33:10Z')

/** Straight above the middle of Vietnam. From there the eye only goes back, so that nothing moves sideways. */
const ABOVE = turnTo(scale(place(15.9, 106.6, LAUNCH), -1))
/** Upright, the orbits only fit from further away, and fill the height when seen from higher up. */
const FINAL = TALL ? { pitch: 56 * DEG, away: 152 * AU } : { pitch: 30 * DEG, away: 74 * AU }
const path = {
  /** From the center of Earth, and later from the Sun. */
  power: track([0, Math.log(1.36 * radiusOf('earth'))], [8, Math.log(6.5e4)], [14, Math.log(3e7)], [TALL ? 19.4 : 21, Math.log(FINAL.away)], [28, Math.log(FINAL.away * 1.02)]),
  /** Out there it rises above the plane of the planets. */
  pitch: track([8, ABOVE.pitch], [22, FINAL.pitch]),
}

/** Nothing but the picture, the markers in space, and all controls. */
function show(markers: number, controls: number, ruler = controls) {
  opacity('names', markers)
  opacity('ruler', ruler)
  opacity('bar', controls)
  opacity('title', controls)
  window.filmTitle = controls > 0
  app.aids = markers || -1
}

const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']

/** From Vietnam until all orbits are in view, and then to Saturn. */
const take: Shot = {
  frame(s, seconds) {
    // In real time from the minute of the launch. The app adds what passes in this picture.
    const t = LAUNCH + s / DAY
    app.setTime(t)
    const gone = between(s, 24.6, 25.8)
    const back = between(s, 27.7, 28.2)
    const markers = Math.max(between(s, 6, 8) - gone, back)
    show(markers, back, markers)
    // As far as the wheel would turn it.
    const card = document.querySelector('#panel .body')
    if (card && s > SOURCES - 1.2 && s < SOURCES) card.scrollTop = between(s, SOURCES - 1.2, SOURCES - 0.35) * (card.scrollHeight - card.clientHeight)
    if (s >= CLICK) {
      if (s > ARRIVED) circle('saturn', 5 * DEG * between(s, ARRIVED, ARRIVED + 1.5) * seconds)
      return app.setTime(t - seconds / DAY)
    }
    // All eight have to be there as soon as somebody can read that this is the solar system.
    if (s > 19.3) for (const id of PLANETS) {
      const p = app.places.find((p) => p.id === id)
      if (!p?.visible || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight || p.radius > 0.5) throw new Error(`${id} is not in the picture as a point.`)
    }
    const earth = system.position('earth', t)
    const [km, yaw, pitch] = [Math.exp(path.power(s)), ABOVE.yaw, path.pitch(s)]
    // First Earth is in the middle, and far out the Sun.
    const home = 1 - between(Math.log10(km / AU), -0.6, 1.2)
    stand(sub(scale(earth, home), scale(basisOf({ yaw, pitch }).forward, km)), yaw, pitch)
    app.setTime(t - seconds / DAY)
  },
  pointer: [{ s: 27.6, to: [1010, 520] }, { s: CLICK, to: '.label:text(Saturn)', press: true }, { s: CLICK + 1.2, to: [470, 420] }, { s: CLICK + 4, to: '#title .details', press: true }, { s: CLICK + 4.9, to: [1050, 400] }, { s: SOURCES, to: '#panel summary:text(Sources)', press: true }],
}

/** Voyager 2 at Neptune, with the hour per second that the app calls so. It was closest at 03:56 UTC. */
const FLYBY = at('1989-08-25T02:15:00Z')
const voyager: Shot = {
  frame(s, seconds) {
    show(1, 1)
    // The app adds what passes in this picture.
    const t = FLYBY + (s - CUTS.voyager[0]) / 24
    app.setTime(t)
    const planet = system.position('neptune', t)
    const eye = scale([170e3, 120e3, 60e3], TALL ? 1.35 : 1)
    const { yaw, pitch } = turnTo(unit(sub([0, 6e3, 2e3], eye)))
    stand(add(planet, eye), yaw, pitch)
    app.setTime(t - seconds / 24)
  },
}

const orion: Shot = {
  // The app takes six seconds for the way to the side.
  pace: 2.1,
  frame() {
    show(1, 1)
    opacity('bar', 0)
    opacity('ruler', 0)
  },
  pointer: [{ s: CUTS.orion[0] - 1, to: '#title .go' }, { s: CUTS.orion[0] + 0.35, to: '#title .go', press: true }],
}

const LY = 9.4607304725808e12
const galaxy: Shot = {
  frame(s) {
    const x = s - CUTS.galaxy[0]
    show(1 - between(x, 4.4, 5), 0)
    opacity('dark', between(x, 4.4, 5.4))
    const middle = system.position('sgra', app.t)
    const km = Math.exp(out.power(x))
    const [yaw, pitch] = [out.yaw(x), out.pitch(x)]
    const { forward, right } = basisOf({ yaw, pitch })
    stand(add(sub(middle, scale(forward, km)), scale(right, km * out.aside(x))), yaw, pitch)
  },
}
const out = {
  // Its light begins at 6,000 light-years. Slow enough there, it dawns and does not flash.
  power: track([0, Math.log(1.6e8)], [1, Math.log(2.2e8)], [2, Math.log(0.09 * LY)], [2.55, Math.log(5.3e3 * LY)], [2.85, Math.log(6e3 * LY)], [4.6, Math.log(1.2e5 * LY)], [10, Math.log(1.5e5 * LY)]),
  yaw: track([0, 118 * DEG], [10, 150 * DEG]),
  pitch: track([0, 8 * DEG], [1, 12 * DEG], [4.6, 50 * DEG], [10, 58 * DEG]),
  aside: track([4, 0], [6, TALL ? -0.04 : -0.17], [10, TALL ? -0.04 : -0.17]),
}

const SHOTS: Record<ShotName, Shot> = { take, voyager, orion, galaxy }

// ---- what the film adds ---------------------------------------------------------------------
const make = (className: string, text = '') => {
  const el = document.createElement('p')
  el.className = className
  el.textContent = text
  return el
}
const sheet = document.createElement('div')
sheet.id = 'film'
const lines = LINES.map(([from, to, text, on = '']) => ({ from, to, el: make(`line ${on}`, text) }))
const hand = document.createElement('div')
hand.id = 'hand'
if (!TALL) hand.innerHTML = '<svg viewBox="0 0 20 28"><path d="M2 1.5v20l4.9-4.4 3.3 7.9 3.6-1.5-3.3-7.7 6.7-.4z"/></svg>'
const end = document.createElement('div')
end.id = 'end'
end.innerHTML = `<h1>Size of the<br>Solar System</h1><p class="address">size-of-the-solar-system.fyi</p><p class="now">You can now visit it.</p><p class="free">It’s free! No ads, no sign-up.</p><p class="music">Music: “Light Years” by Stellardrone, CC BY 4.0</p>`
/** On a still picture. */
const words = make('words')
sheet.append(...lines.map(({ el }) => el), end, hand, words)
document.body.append(sheet)

/** Far out, the Sun is a dot like all others. It stays when everything else goes. */
const sun = [...document.querySelectorAll('#labels > .label')].findIndex((el) => el.textContent === 'Sun')
document.querySelectorAll('#labels > .leaders > g')[sun].classList.add('film-sun')

/** Names keep clear of the lines. */
const boxes: Box[] = []
window.filmBoxes = boxes
function write(s: number) {
  boxes.length = 0
  const [start, end] = CUTS[name]
  for (const { from, to, el } of lines) {
    if (from < start || from >= end) {
      el.style.visibility = 'hidden'
      continue
    }
    const seen = Math.min(between(s, from, from + 0.5), 1 - between(s, to - 0.4, to))
    // Over other text it opens like a sheet of the app.
    if (TALL && el.classList.contains('card')) el.style.clipPath = `inset(0 0 ${((1 - seen) * 100).toFixed(2)}%)`
    else el.style.opacity = seen.toFixed(3)
    el.style.visibility = seen ? 'visible' : 'hidden'
    if (!seen) continue
    const { left, right, top, bottom } = el.getBoundingClientRect()
    boxes.push({ l: left - 12, r: right + 12, t: top, b: bottom })
  }
}

const labels = [...document.querySelectorAll<HTMLElement>('#labels > .label')]
const leaders = document.querySelectorAll('#labels > .leaders > g')
/** A name can glide across a line on its way to a new place. The line comes first. */
function clear() {
  for (const [i, el] of labels.entries()) {
    if (!el.classList.contains('seen')) continue
    const { left, right, top, bottom } = el.getBoundingClientRect()
    const covers = boxes.some(({ l, r, t, b }) => right > l && left < r && bottom > t && top < b)
    for (const part of [el, leaders[i]]) part.classList.toggle('film-out', covers)
  }
}

/** One after the other, like the beats they come with. */
function close(s: number) {
  for (const [i, el] of ([...end.children] as HTMLElement[]).entries()) {
    const x = between(s, TITLE + i * 0.2, TITLE + i * 0.2 + 0.6)
    el.style.opacity = x.toFixed(3)
    el.style.transform = `translateX(${((1 - x) * -14).toFixed(2)}px)`
  }
}

/** Where something is, by selector or by the text of a name. */
function spotOf(to: string | [number, number]): [number, number] {
  if (typeof to !== 'string') return to
  const text = /:text\((.+)\)/.exec(to)?.[1]
  const el = [...document.querySelectorAll(to.replace(/:text\(.+\)/, ''))].find((el) => !text || el.textContent!.startsWith(text))
  if (!el) throw new Error(`Nothing to point at: ${to}`)
  const { left, top, width, height } = el.getBoundingClientRect()
  return [left + width * 0.55, top + height * 0.6]
}
/** Where the pointer is, and where it was when it set off. */
let tip: [number, number] | null = null
let origin: [number, number] = [0, 0]
let leg = -1
/** On a phone, a finger comes, presses and is gone. */
function touch(s: number, before: number) {
  const stop = shot.pointer?.find((stop) => stop.press && Math.abs(s - stop.s) < 0.45)
  if (!stop) {
    tip = null
    hand.style.opacity = '0'
    return null
  }
  // What it presses may move away at once.
  if (!tip || s < stop.s) tip = spotOf(stop.to)
  const x = Math.abs(s - stop.s) / 0.45
  hand.style.opacity = (1 - x * x).toFixed(3)
  hand.style.transform = `translate(${tip[0]}px, ${tip[1]}px) scale(${1 + (s < stop.s ? 0.5 : 0.9) * x})`
  return { x: tip[0], y: tip[1], press: before < stop.s && s >= stop.s }
}
/** Moves the pointer, and says whether it presses with this picture. */
function point(s: number, before: number) {
  if (TALL) return touch(s, before)
  const { pointer: stops } = shot
  const i = stops ? stops.findLastIndex((stop) => s >= stop.s) : -1
  hand.style.opacity = '0'
  if (!stops || i < 0) return null
  const [from, next] = [stops[i], stops[i + 1]]
  if (i !== leg) {
    leg = i
    origin = tip ?? spotOf(from.to)
  }
  // Quick at first and careful at the end, like a hand.
  const x = next ? 1 - (1 - between(s, Math.max(from.s, next.s - 1.1), next.s - 0.1)) ** 1.6 : 0
  const goal = next ? spotOf(next.to) : origin
  tip = [origin[0] + (goal[0] - origin[0]) * x, origin[1] + (goal[1] - origin[1]) * x - Math.min(26, Math.abs(goal[0] - origin[0]) / 6) * Math.sin(Math.PI * x)]
  const press = stops.some((stop) => stop.press && before < stop.s && s >= stop.s)
  const since = Math.min(...stops.filter((stop) => stop.press && s >= stop.s).map((stop) => s - stop.s))
  hand.style.opacity = between(s, stops[0].s, stops[0].s + 0.3).toFixed(3)
  hand.style.transform = `translate(${tip[0] - 2}px, ${tip[1] - 1}px) scale(${1 - 0.18 * Math.max(0, 1 - since / 0.18)})`
  // On the way it would light up names that nobody means.
  return (next?.press && x > 0.97) || press ? { x: tip[0], y: tip[1], press } : { x: 1, y: 300, press: false }
}

let shot: Shot
let name: ShotName
let before = 0
/** Opens a shot at its first moment, and waits until everything in it is there. */
export async function prepare(which: ShotName) {
  name = which
  shot = SHOTS[name]
  before = CUTS[name][0]
  await stopTime()
  // A flight that the link has begun would go on against the film.
  while (camera.travels) tick(100)
  for (let i = 0; i < 150; i++) {
    step(before, 1 / 60)
    await painted()
  }
}
/** Draws the picture of a moment, and says what the mouse does before the next one, and what is heard. */
export function step(s: number, seconds: number) {
  shot.frame(s, seconds)
  write(s)
  close(s)
  const mouse = point(s, before)
  before = s
  tick(seconds * 1000 * (shot.pace ?? 1))
  clear()
  return { mouse, sounds: window.filmSounds.splice(0) }
}

/** Stands where a still picture is taken, and waits until all of it is there. The names are for pictures that explain something. */
export async function pose(picture: Picture, named: boolean) {
  const { utc, of, from: [around, up] = [0, 0], toward, seenFrom, put: [x, y] = [0, 0], angle = 45, orbits, keeps, only, title } = picture
  sheet.classList.add('still')
  words.textContent = title ?? ''
  const kept = named ? only : keeps
  for (const el of document.querySelectorAll('#labels > .label, #labels > .leaders > g')) el.classList.remove('film-out')
  const t = at(utc)
  const middle = system.position(of, t)
  const eye = seenFrom && system.position(seenFrom, t)
  const km = eye ? length(sub(middle, eye)) : picture.km!
  // From the eye to the thing in the picture. Without anything else, with the Sun behind, and to the Sun itself from Earth.
  const line = eye ? sub(middle, eye) : toward ? sub(system.position(toward, t), middle) : of === 'sun' ? scale(system.position('earth', t), -1) : middle
  const straight = turnTo(unit(line))
  const yaw = straight.yaw + around * DEG
  const pitch = (eye || toward ? straight.pitch : 0) + up * DEG
  const { forward, right, up: above } = basisOf({ yaw, pitch })
  const tan = Math.tan((angle * DEG) / 2)
  const aim = unit(add(add(forward, scale(right, -x * tan * (innerWidth / innerHeight))), scale(above, -y * tan)))
  const look = turnTo(aim)
  for (let i = 0; i < 70; i++) {
    show(named || kept ? 1 : 0, 0)
    if (orbits) app.aids = orbits === 'moons' ? 1 : -1
    window.filmMoons = orbits === 'moons'
    // As bright as the app draws the one that somebody has chosen.
    window.filmLoops = orbits === 'spacecraft' ? 2.5 : 0
    app.setTime(t)
    stand(sub(middle, scale(forward, km)), look.yaw, look.pitch, angle * DEG)
    tick(50)
    await painted()
  }
  // Every name has a group of lines, in the same order.
  const groups = document.querySelectorAll('#labels > .leaders > g')
  if (kept) for (const [i, el] of document.querySelectorAll('#labels > .label').entries()) for (const part of [el, groups[i]]) part.classList.toggle('film-out', !kept.includes(el.textContent!))
}

/** All sounds of the film on one track, as 32-bit samples of both sides in turn. */
export async function mix(sounds: { s: number; name: SoundName; up: number }[], seconds: number, rate: number) {
  const ctx = new OfflineAudioContext(2, seconds * rate, rate)
  const out = room(ctx)
  for (const { s, name, up } of sounds) ctx.suspend(s).then(() => {
    strike(ctx, out, SOUNDS[name], up)
    ctx.resume()
  })
  const { length } = ctx
  const track = await ctx.startRendering()
  const [left, right] = [track.getChannelData(0), track.getChannelData(1)]
  const both = new Float32Array(length * 2)
  for (let i = 0; i < length; i++) both.set([left[i], right[i]], i * 2)
  const bytes = new Uint8Array(both.buffer)
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(text)
}
