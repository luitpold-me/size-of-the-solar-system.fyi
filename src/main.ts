import './style.css'
import { BODIES, LOOKS, info, isProbe, type Body, type BodyId } from './bodies.ts'
import manifest from './data/ephemeris.json'
import { Camera, MAX_HEIGHT, toView, type Mode } from './camera.ts'
import { loadCurves, type EphemerisManifest, type Vec3 } from './ephemeris.ts'
import { SOURCES, facts, formatAu, formatDuration, formatKm, launchOf, lightTime, noteOf } from './facts.ts'
import { listen } from './input.ts'
import { Labels, type Box, type Placement } from './labels.ts'
import { Menu, type Settings } from './menu.ts'
import { pathOf, type Line } from './paths.ts'
import { bodyAxes } from './rotation.ts'
import { PathLine, SolarScene, type Frame } from './scene.ts'
import { Search } from './search.ts'
import { C_KM_S, SolarSystem, add, length, orbitKm, physical, radiusOf, scale, sub, unit } from './system.ts'
import { RANGE, now, toUnix } from './time.ts'
import { References, button, icon, link, node, type IconName } from './ui.ts'

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const canvas = $<HTMLCanvasElement>('#view')
const OVERVIEW_KM = 1.16e10 // Neptune's orbit with some margin
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const calm = () => reduced.matches

const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text }

const load = async (path: string) => {
  const res = await fetch(import.meta.env.BASE_URL + path)
  if (!res.ok) throw new Error(`${res.status} ${path}`)
  return res.arrayBuffer()
}

async function start() {
  const scene = new SolarScene(canvas)
  const [ephemeris, stars] = await Promise.all([load('data/ephemeris.bin'), load('data/stars.bin')])
  const system = new SolarSystem(loadCurves(manifest as unknown as EphemerisManifest, ephemeris))
  scene.setStars(stars)

  const camera = new Camera(calm)
  /** Orbits and flights, made when first seen. */
  const lines = new Map<BodyId, { path: Line; drawn: PathLine }>()
  function lineOf(id: BodyId) {
    let line = lines.get(id)
    if (!line) {
      line = { path: pathOf(id, system), drawn: new PathLine(LOOKS[info(id).look], !isProbe(id)) }
      scene.add(line.drawn)
      lines.set(id, line)
    }
    return line
  }

  // ---- time -------------------------------------------------------------------------------
  const DAY = 86400
  const SPEEDS: [number, string][] = [
    [1, 'Real time'], [60, '1 minute per second'], [3600, '1 hour per second'], [DAY, '1 day per second'],
    [10 * DAY, '10 days per second'], [30 * DAY, '30 days per second'], [365.25 * DAY, '1 year per second'],
  ]
  let t = now()
  /** Position in SPEEDS, starting at 1. Negative runs backward. */
  let gear = 1
  let paused = false
  const rate = () => (paused ? 0 : Math.sign(gear) * SPEEDS[Math.abs(gear) - 1][0])
  function shift(by: number) {
    paused = false
    if (ride) {
      const i = RIDE_SPEEDS.indexOf(ride.speed) + by
      ride.speed = RIDE_SPEEDS[Math.max(0, Math.min(RIDE_SPEEDS.length - 1, i))]
      return
    }
    gear += by
    if (gear === 0) gear = by
    gear = Math.max(-SPEEDS.length, Math.min(SPEEDS.length, gear))
  }
  const isNow = () => !paused && !ride && gear === 1 && Math.abs(t - now()) * DAY < 2
  function goNow() {
    if (ride) overview()
    t = now()
    gear = 1
    paused = false
  }

  // ---- what we follow ---------------------------------------------------------------------
  let target: BodyId | 'photon' = 'sun'
  let ride: Ride | null = null
  /** One panel at a time. Everything about it derives from this value. */
  let panel: { kind: 'body'; id: BodyId } | { kind: 'sources' | 'light' | 'ride' } | null = null
  const selected = () => (panel?.kind === 'body' ? panel.id : null)

  interface Ride {
    to: BodyId
    t0: number
    direction: Vec3
    seconds: number
    startKm: number
    speed: number
    back: boolean
    /** Camera to return to when the ride is left early. */
    before: Mode
  }

  const photon = (r: Ride): Vec3 => scale(r.direction, r.startKm + (t - r.t0) * DAY * C_KM_S)
  const targetPosition = () => (target === 'photon' ? photon(ride!) : system.position(target, t))

  function follow(next: BodyId) {
    if (next === target) return
    const before = targetPosition()
    target = next
    camera.retarget(before, targetPosition())
  }

  /** View height after flying to a body, km: the whole globe with some space around it. */
  const viewKm = (id: BodyId) => (isProbe(id) ? 4e7 : radiusOf(id) * 3.75)

  function minHeight(id: BodyId | 'photon') {
    if (id === 'photon') return 10
    // Stop where the maps run out of detail.
    return isProbe(id) ? 1000 : radiusOf(id) * 0.3
  }

  function select(id: BodyId) {
    if (!system.exists(id, t)) return say(`${info(id).name} has no data for this date.`)
    endRide()
    open({ kind: 'body', id })
    follow(id)
    camera.minHeight = 0
    if (camera.mode === 'free' && id !== 'sun') camera.faceDay(scale(unit(system.position(id, t)), -1))
    const area = freeArea()
    camera.flyTo((viewKm(id) * innerHeight) / Math.min(area.width, area.height))
  }

  function overview() {
    const mode = ride?.before ?? camera.mode
    const riding = ride !== null
    endRide()
    open(null)
    follow('sun')
    if (riding || mode === 'free') camera.setMode(mode)
    camera.flyTo(OVERVIEW_KM / Math.min(1, innerWidth / innerHeight))
  }

  // ---- free flight ------------------------------------------------------------------------
  const PROBE_KM = 1e8 // a selected probe takes the camera along within this distance

  /** The nearest surface, which sets the pace of free flight and the scale on screen. */
  function nearestSurface(eye: Vec3) {
    let best = { id: 'sun' as BodyId, km: Infinity }
    for (const b of BODIES) {
      if (!system.exists(b.id, t)) continue
      const km = length(sub(eye, system.position(b.id, t))) - radiusOf(b.id)
      if (km < best.km) best = { id: b.id, km }
    }
    return { ...best, km: Math.max(1e-3, best.km) }
  }

  /** Travel along with whatever rules this part of space, so that a planet does not race away. */
  function ruler(eye: Vec3): BodyId {
    let best: { id: BodyId; reach: number } = { id: 'sun', reach: Infinity }
    for (const b of BODIES) {
      if (b.id === 'sun' || !system.exists(b.id, t)) continue
      // A body the user has chosen holds the camera a bit farther out than its gravity would.
      const chosen = selected() !== b.id ? 0 : isProbe(b.id) ? PROBE_KM : radiusOf(b.id) * 50
      const reach = Math.max(chosen, system.hill(b.id, t))
      if (reach < best.reach && length(sub(eye, system.position(b.id, t))) < reach) best = { id: b.id, reach }
    }
    return best.id
  }

  const eyeInSpace = () => add(targetPosition(), camera.eye)

  function freeFlight(dt: number) {
    const on = (key: string) => (held.has(key) ? 1 : 0)
    const boost = held.has('shift') ? 4 : 1.2
    const thrust = scale([on('d') - on('a'), on('e') - on('q'), on('w') - on('s')], boost)
    if (!camera.flying && !length(thrust)) return
    camera.fly(thrust, camera.flying ? nearestSurface(eyeInSpace()).km : camera.height, dt)
    if (!camera.flying) return
    let eye = eyeInSpace()
    if (length(eye) > MAX_HEIGHT) eye = scale(unit(eye), MAX_HEIGHT)
    for (const b of BODIES) {
      if (!system.exists(b.id, t)) continue
      const p = system.position(b.id, t)
      const closest = isProbe(b.id) ? 100 : radiusOf(b.id) * 1.05
      if (length(sub(eye, p)) < closest) eye = add(p, scale(unit(sub(eye, p)), closest))
    }
    camera.setEye(sub(eye, targetPosition()))
    follow(ruler(eye))
    camera.setReach(nearestSurface(eye).km)
  }

  // ---- riding the light -------------------------------------------------------------------
  const RIDE_SPEEDS = [1, 10, 60, 600]

  function startRide(to: BodyId) {
    if (!system.exists(to, t)) return say(`${info(to).name} has no data for this date.`)
    const aim = system.aimLight(to, t, radiusOf(to))
    if (t + aim.seconds / DAY >= RANGE.end) return say('This ride would end after 2100.')
    ride = { to, t0: t, ...aim, speed: 1, back: true, before: ride?.before ?? camera.mode }
    paused = false
    target = 'photon'
    camera.jump(10)
    lookAlong()
    open({ kind: 'ride' })
    hint('Drag to look around. Too long? Use the arrows next to pause.')
  }

  function lookAlong() {
    const d = ride!.back ? ride!.direction : scale(ride!.direction, -1)
    camera.look(Math.atan2(d[1], d[0]), Math.asin(d[2]))
  }

  function endRide() {
    if (!ride) return
    const before = targetPosition()
    ride = null
    target = 'sun'
    camera.retarget(before, [0, 0, 0])
    gear = 1
  }

  function arrive() {
    const { to, seconds } = ride!
    say(`After ${formatDuration(seconds)}, this light reaches ${info(to).name}.`)
    select(to)
  }

  // ---- the panel --------------------------------------------------------------------------
  const panelBox = $('#panel')
  /** Updates the numbers in the open panel. */
  let refresh = () => {}

  function open(next: typeof panel) {
    panel = next
    if (next) hint('')
    renderPanel()
    if (next) panelBox.scrollTop = 0
    measure()
  }

  function renderPanel() {
    refresh = () => {}
    const hadFocus = panelBox.contains(document.activeElement)
    panelBox.hidden = !panel
    if (!panel) return panelBox.replaceChildren()
    // The list for the light opens above its button, everything else at the side.
    panelBox.classList.toggle('side', panel.kind !== 'light')
    const content = panel.kind === 'body' ? bodyPanel(panel.id) : { sources: sourcesPanel, light: lightPanel, ride: ridePanel }[panel.kind]()
    const title = content[0] as HTMLElement
    panelBox.ariaLabel = title.textContent
    const leaving = panel.kind === 'ride'
    const close = button('', () => (leaving ? overview() : open(ride ? { kind: 'ride' } : null)), 'close')
    close.innerHTML = icon('close')
    close.ariaLabel = leaving ? 'Leave the ride' : 'Close'
    panelBox.replaceChildren(...content, close)
    if (hadFocus) panelBox.focus({ preventScroll: true })
    refresh()
  }

  const goButton = (id: BodyId, text: string, className = 'go') => {
    const el = button(text, () => startRide(id), className)
    el.append(node('span', '', formatDuration(system.aimLight(id, t, radiusOf(id)).seconds)))
    return el
  }

  function bodyPanel(id: BodyId) {
    const b = info(id)
    const refs = new References(id)
    const rows = facts(id, t, system).map((f) => {
      const value = node('span', '', f.value)
      return { value, el: node('div', '', node('dt', '', f.label), node('dd', '', value, refs.cite(f.source))) }
    })
    refresh = () => facts(id, t, system).forEach((f, i) => rows[i] && set(rows[i].value, f.value))
    const night = settings.night && b.look !== 'star' && b.look !== 'probe'
    const note = node('p', 'note', ...noteOf(id).flatMap((n) => [n.text, refs.cite(n.source), ' ']), night ? 'The night side is brightened to show the whole globe.' : '')
    return [
      node('h1', b.look, b.name), node('p', 'kind', b.kind),
      ...(id === 'sun' ? [] : [goButton(id, 'Ride light here')]),
      node('dl', '', ...rows.map((r) => r.el)), note, refs.list(link(b.wikipedia, `${b.name} on Wikipedia`)),
    ]
  }

  function sourcesPanel() {
    const list = node('ol', 'refs')
    for (const s of Object.values(SOURCES)) list.append(node('li', '', link(s.url, s.label)))
    return [
      node('h1', '', 'Sources'), node('p', 'kind', 'Every number and image here comes from one of these.'), list,
      node('p', 'note', 'Star data adapted from the HYG catalog by astronexus, shared under CC BY-SA 4.0. Typeface: Oxanium by Severin Meyer, OFL 1.1. NASA, JPL and ESA do not endorse this site.'),
    ]
  }

  function lightPanel() {
    const refs = new References()
    return [
      node('h1', 'star', 'Ride the light'),
      node('p', 'kind', 'Leave the Sun’s surface at 299,792.458 km every second.', refs.cite(['light']), ' Where to?'),
      ...BODIES.filter((b) => (b.kind === 'Planet' || isProbe(b.id)) && system.exists(b.id, t)).map((b) => goButton(b.id, b.name, 'pick')),
    ]
  }

  function ridePanel() {
    const r = ride!
    const elapsed = node('p', 'elapsed')
    const [distance, left] = [node('dd'), node('dd')]
    const bar = node('progress')
    bar.max = 1
    bar.ariaLabel = 'Share of the way'
    const look = node('div', 'choices')
    for (const [text, back] of [['Look back', true], ['Look ahead', false]] as const) {
      const el = button(text, () => { r.back = back; lookAlong(); renderPanel() })
      el.ariaPressed = String(r.back === back)
      look.append(el)
    }
    refresh = () => {
      const s = (t - r.t0) * DAY
      const km = r.startKm + s * C_KM_S
      set(elapsed, s < 1 ? '0 s' : formatDuration(Math.floor(s)))
      set(distance, km < 1e7 ? formatKm(km) : `${formatKm(km)} (${formatAu(km)})`)
      set(left, formatDuration(Math.max(0, Math.ceil(r.seconds - s))))
      bar.value = s / r.seconds
    }
    return [
      node('h1', 'star', `Sunlight to ${info(r.to).name}`), node('p', 'kind', 'Time since leaving the Sun'), elapsed, bar,
      node('dl', '', node('div', '', node('dt', '', 'From the Sun'), distance), node('div', '', node('dt', '', `Reaches ${info(r.to).name} in`), left)),
      look,
      node('p', 'note', 'A camera moving with the light, without the distortions relativity would add.'),
    ]
  }

  const status = $('#status')
  let statusTimer = 0
  function say(text: string) {
    status.textContent = text
    status.classList.add('on')
    clearTimeout(statusTimer)
    statusTimer = window.setTimeout(() => status.classList.remove('on'), 6000)
  }

  // ---- controls ---------------------------------------------------------------------------
  const HINTS: Record<Mode, [string, string]> = {
    top: ['Top view. Drag to move, scroll to zoom.', 'Top view. Drag to move, pinch to zoom.'],
    iso: ['Isometric view. Drag to move, scroll to zoom, Q and E to turn.', 'Isometric view. Drag to move, pinch to zoom.'],
    free: ['Free flight. Drag to look around, scroll to fly toward the pointer, W A S D and Q E to move, Shift for more speed.',
      'Free flight. Drag to look around, pinch to fly, two fingers to slide.'],
  }
  function setMode(mode: Mode) {
    if (ride) overview()
    const landing = camera.mode === 'free' && mode !== 'free' && camera.flying
    const away = landing ? length(camera.eye) : 0
    camera.setMode(mode)
    // Back on the map: center on the body the eye was travelling with, at about the same distance.
    if (landing) camera.flyTo(Math.max(minHeight(target) * 4, Math.min(MAX_HEIGHT, away * 0.83)))
    hint(HINTS[mode][coarse.matches ? 1 : 0])
  }
  const coarse = matchMedia('(pointer: coarse)')
  const hintBox = $('#hint')
  let hintTimer = 0
  function hint(text: string) {
    hintBox.textContent = text
    hintBox.style.opacity = '1'
    clearTimeout(hintTimer)
    hintTimer = window.setTimeout(() => (hintBox.style.opacity = '0'), 8000)
  }

  // ---- menu and search --------------------------------------------------------------------
  let settings: Settings
  /** Time was running along with the present when the menu opened. */
  let present = false
  /** The picture stands still behind the menu, unless something about it changed. */
  let redraw = false
  const menu = new Menu({
    settings(s) {
      settings = s
      scene.brightNights = s.night
      redraw = true
      if (panel?.kind === 'body') renderPanel()
    },
    sources: () => open({ kind: 'sources' }),
    opened() {
      present = isNow()
      held.clear()
      tip.hidden = true
    },
    closed: () => { if (present) t = now() },
  })
  $('#menu-button').addEventListener('click', () => menu.show())

  const search = new Search($('#search'), BODIES, {
    choose: select,
    focus: () => { if (panel?.kind === 'light') open(null) },
  })
  /** What the camera is with. The Sun counts only when chosen, because every overview centers on it. */
  const inFocus = () => selected() ?? (target === 'photon' ? ride!.to : target === 'sun' ? null : target)

  const iconButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-icon]')]
  for (const b of iconButtons) b.innerHTML = icon(b.dataset.icon as IconName)
  const modeButtons = iconButtons.filter((b) => b.dataset.mode)
  for (const b of modeButtons) b.addEventListener('click', () => setMode(b.dataset.mode as Mode))
  const toggleLight = () => {
    if (ride) return overview()
    open(panel?.kind === 'light' ? null : { kind: 'light' })
  }
  const toggleSources = () => open(panel?.kind === 'sources' ? (ride ? { kind: 'ride' } : null) : { kind: 'sources' })
  const togglePause = () => (paused = !paused)
  $('#turn').addEventListener('click', () => camera.turn(1))
  $('#slower').addEventListener('click', () => shift(-1))
  $('#faster').addEventListener('click', () => shift(1))
  $('#play').addEventListener('click', togglePause)
  $('#now').addEventListener('click', goNow)
  $('#home').addEventListener('click', overview)
  $('#light').addEventListener('click', toggleLight)
  $('#sources').addEventListener('click', toggleSources)

  // The name and key of an icon, on hover and on keyboard focus.
  const tip = node('div')
  tip.id = 'tip'
  tip.hidden = true
  document.body.append(tip)
  const showTip = (b: HTMLButtonElement) => {
    tip.replaceChildren(b.ariaLabel ?? '', ...(b.dataset.key ? [node('kbd', '', b.dataset.key)] : []))
    tip.hidden = false
    hint('')
    const r = b.getBoundingClientRect()
    const x = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left + r.width / 2 - tip.offsetWidth / 2))
    const above = r.top - tip.offsetHeight - 12
    tip.style.transform = `translate(${x}px, ${above > 0 ? above : r.bottom + 12}px)`
  }
  for (const b of iconButtons) {
    b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && showTip(b))
    b.addEventListener('focus', () => b.matches(':focus-visible') && showTip(b))
    for (const type of ['pointerleave', 'blur', 'click']) b.addEventListener(type, () => (tip.hidden = true))
  }

  const held = new Set<string>()
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || menu.open || e.target instanceof HTMLInputElement) return
    const onButton = document.activeElement?.matches('button, summary')
    const key = e.key.toLowerCase()
    held.add(key)
    if (e.repeat) return
    const actions: Record<string, () => void> = {
      '1': () => setMode('top'), '2': () => setMode('iso'), '3': () => setMode('free'),
      q: () => camera.mode === 'iso' && camera.turn(-1), e: () => camera.mode === 'iso' && camera.turn(1),
      ',': () => shift(-1), '.': () => shift(1), n: goNow, h: overview, l: toggleLight,
      escape: () => {
        if (panel?.kind === 'ride') overview()
        else if (panel) open(ride ? { kind: 'ride' } : null)
        else {
          // Otherwise the browser takes the same key press as a wish to close the menu again.
          e.preventDefault()
          menu.show()
        }
      },
    }
    if (key === '/') {
      e.preventDefault()
      search.focus()
    } else if (key === ' ' && !onButton) {
      e.preventDefault()
      togglePause()
    } else actions[key]?.()
  })
  addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()))
  addEventListener('blur', () => held.clear())

  let places: Placement[] = []
  /** Screen position of the focus. It moves aside when a panel is open. */
  const center = { x: innerWidth / 2, y: innerHeight / 2 }
  /** The part of the screen that no panel covers. */
  function freeArea() {
    const wide = innerWidth > 860
    if (!panel || (wide && panel.kind === 'light')) return { top: 0, width: innerWidth, height: innerHeight }
    const box = panelBox.getBoundingClientRect()
    return wide ? { top: 0, width: box.left, height: innerHeight } : { top: 104, width: innerWidth, height: box.top - 104 }
  }
  /** What labels keep clear of: the screen edge, the panel and all controls. */
  let screen: Box = { l: 0, r: 0, t: 0, b: 0 }
  let blocked: Box[] = []
  let area = freeArea()
  const solid = ['#panel', '#menu-button', '#views', '#console', '#time', '#scale', '#search', '#hint'].map((s) => $(s))
  function measure() {
    screen = { l: 0, r: innerWidth, t: 0, b: innerHeight }
    area = freeArea()
    // An empty or faded hint takes no room.
    blocked = solid.filter((el) => el.offsetWidth && el.style.opacity !== '0').map((el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect()
      return { l: left, r: right, t: top, b: bottom }
    })
  }
  function moveCenter(dt: number) {
    const s = 1 - Math.exp(-dt * 6)
    center.x += (area.width / 2 - center.x) * s
    center.y += (area.top + area.height / 2 - center.y) * s
  }
  const nearest = (x: number, y: number, reach: number) =>
    places.filter((p) => labels.shows(p.id))
      .map((p) => ({ p, d: Math.hypot(p.x - x, p.y - y) - p.radius }))
      .filter((o) => o.d < reach).sort((a, b) => a.d - b.d)[0]?.p.id

  const pointAt = (x: number, y: number) => [(x - center.x) / (innerHeight / 2), (center.y - y) / (innerHeight / 2)] as const
  listen(canvas, {
    drag(dx, dy, pan) {
      if (camera.mode !== 'free') camera.pan(dx, dy, innerHeight)
      else if (pan && !ride) camera.pan(dx, dy, innerHeight)
      else camera.turnHead((dx / innerHeight) * 1.6, (dy / innerHeight) * 1.6)
    },
    zoom(factor, x, y) {
      if (ride) return
      const id = nearest(x, y, 36)
      const [px, py] = pointAt(x, y)
      if (camera.mode === 'free') {
        camera.dolly(factor, id && camera.flying ? unit(sub(system.position(id, t), eyeInSpace())) : camera.rayAt(px, py))
        return
      }
      if (id) follow(id)
      camera.zoom(factor, { x: px, y: py, body: id !== undefined })
    },
    tap(x, y) {
      const id = nearest(x, y, 14)
      if (id) select(id)
    },
    hover(x, y) {
      const id = x === null ? undefined : nearest(x, y, 12)
      labels.hovered = id ?? null
      canvas.classList.toggle('over', id !== undefined)
    },
  })

  const labels = new Labels($('#labels'), select, calm)
  const resize = () => {
    scene.resize(innerWidth, innerHeight)
    redraw = true
    measure()
  }
  addEventListener('resize', resize)
  resize()

  /** At high speed some bodies circle faster than the eye can follow. Then only their lines stay. */
  const blurred = (id: BodyId) => Math.abs(rate()) / DAY / (physical(id)?.orbitDays ?? Infinity) > (info(id).parent ? 0.45 : 3)

  // ---- every frame ------------------------------------------------------------------------
  const clockTime = $('#clock time')
  const clockSpeed = $('#clock span')
  const date = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  })
  const barEl = $('#bar')
  const scaleMain = $('#scale-main')
  const scaleMore = $('#scale-more')

  let last = performance.now()
  let sinceText = 1
  function tick(ms: number) {
    requestAnimationFrame(tick)
    const dt = menu.open ? 0 : Math.min(0.1, (ms - last) / 1000)
    last = ms
    if (menu.open && !redraw) return
    redraw = false

    t += (dt * (ride ? (paused ? 0 : ride.speed) : rate())) / DAY
    if (t < RANGE.start || t > RANGE.end) {
      t = Math.max(RANGE.start, Math.min(RANGE.end, t))
      if (!paused) say(t === RANGE.start ? 'The simulation starts in 1950.' : 'The simulation ends in 2100.')
      paused = true
    }
    if (ride && (t - ride.t0) * DAY >= ride.seconds) {
      t = ride.t0 + ride.seconds / DAY
      arrive()
    }
    // Outside a probe's data: let go of it instead of inventing a place for it.
    if (target !== 'photon' && !system.exists(target, t)) {
      const { start, end } = system.curve(target).meta
      const early = t < start
      const gone = target
      t = early ? start : end
      overview()
      say(early ? `Before ${launchOf(gone)}, ${info(gone).name} was still on the ground.` : `JPL’s data for ${info(gone).name} ends here.`)
    }

    if (camera.mode === 'free' && !ride) freeFlight(dt)
    camera.minHeight = minHeight(target)
    camera.update(dt)
    moveCenter(dt)
    const basis = camera.basis()
    const focus = add(targetPosition(), camera.offset)
    // The map views look from so far away that all lines of sight are parallel.
    const k = Math.max(camera.k, 1e-15)
    const eye = sub(focus, scale(basis.forward, 1 / k))
    const f: Frame = { focus, basis, height: camera.height, k: camera.k, aspect: innerWidth / innerHeight,
      shift: [(center.x / innerWidth) * 2 - 1, 1 - (center.y / innerHeight) * 2] }

    // bodies and markers
    const pxPerKm = innerHeight / camera.height
    /** Width of an orbit on screen, by the distance of its center from the eye. */
    const orbitPx = ({ id, parent }: Pick<Body, 'id' | 'parent'>) =>
      isProbe(id) || id === 'sun' ? Infinity : (2 * orbitKm(id) * pxPerKm) / (k * length(sub(system.position(parent ?? 'sun', t), eye)))
    /** Whether anything within `reach` km of a point, given in view directions, can be on screen. */
    const inView = (v: Vec3, reach: number) => {
      const w = 1 + v[2] * camera.k
      const nearest = w - reach * camera.k
      if (nearest < 1e-6) return true
      const r = (reach * pxPerKm * (1 + (Math.hypot(v[0], v[1]) * camera.k) / w)) / nearest
      const x = center.x + (v[0] * pxPerKm) / w
      const y = center.y - (v[1] * pxPerKm) / w
      return x + r > 0 && x - r < innerWidth && y + r > 0 && y - r < innerHeight
    }
    const seen = BODIES.filter((b) => system.exists(b.id, t)).map((b) => {
      const p = system.position(b.id, t)
      const v = toView(p, focus, basis)
      const w = 1 + v[2] * camera.k
      const globe = scene.globes.get(b.id)
      if (globe) {
        // Behind the eye nothing is drawn, except what is close enough to reach around it.
        globe.show(!inView(v, globe.reachKm) ? 0 : w > 0 ? pxPerKm / w : length(sub(p, eye)) < radiusOf(b.id) * 20 ? Infinity : 0)
        if (globe.mesh.visible) globe.place(v, bodyAxes(b.id, t), b.id === 'sun' ? [0, 0, 1] : scale(p, -1 / length(p)), basis)
      }
      const radius = w > 0 ? (radiusOf(b.id) * pxPerKm) / w : 0
      // Asteroids wait until the camera is among them: seen from far out, their names would hide the planets.
      const early = b.kind === 'Asteroid' && orbitPx(b) < 250
      const marked = target === b.id || selected() === b.id || (!blurred(b.id) && !early)
      return { id: b.id, x: center.x + (v[0] * pxPerKm) / w, y: center.y - (v[1] * pxPerKm) / w, radius, depth: v[2], visible: w > 1e-6 && marked }
    })
    // A marker behind a globe is hidden, like the object itself.
    places = seen.map((p) => ({
      ...p,
      visible: p.visible && !seen.some((o) => o.visible && o.depth < p.depth && o.radius > 6 && Math.hypot(o.x - p.x, o.y - p.y) < o.radius),
    }))
    labels.update(places, selected(), screen, blocked, dt)

    // paths: bright behind the body, faint ahead
    BODIES.forEach(({ id, kind, parent }, i) => {
      if (id === 'sun') return
      const chosen = id === selected() || id === target || id === labels.hovered
      // Even the longest orbit stays within twice its middle distance.
      const near = () => inView(toView(system.position(parent ?? 'sun', t), focus, basis), 2 * orbitKm(id))
      const shown = settings.orbits && (isProbe(id) || (orbitPx({ id, parent }) > 24 && (chosen || kind !== 'Asteroid') && near()))
      if (!shown) {
        const line = lines.get(id)
        if (line) line.drawn.mesh.visible = false
        return
      }
      const { path, drawn } = lineOf(id)
      drawn.mesh.visible = true
      // Dashes cover less, so they are drawn stronger.
      const [least, most] = isProbe(id) ? [0.16, 0.76] : [0.26, 0.95]
      const share = chosen || kind !== 'Dwarf planet' ? 1 : 0.5
      const center = system.anchor(id, t)
      if (parent && blurred(id)) {
        // Too fast to follow: an even ring, renewed five times a second, each at another moment.
        const step = Math.abs(rate()) / DAY / 5
        const when = Math.max(RANGE.start, Math.min(RANGE.end, (Math.round(t / step + i / 5) - i / 5) * step))
        drawn.set(path.at(when, center, focus, camera.height), when, least * 1.6 * share, least * 1.6 * share, f)
      } else drawn.set(path.at(t, center, focus, camera.height), t, least * share, most * share, f)
    })

    scene.render(f, camera.mode === 'free' ? 1 : 0.4)

    // text, ten times a second
    sinceText += dt
    if (sinceText > 0.1) {
      sinceText = 0
      set(clockTime, `${date.format(new Date(toUnix(t) * 1000))} UTC`)
      const speed = SPEEDS[Math.abs(gear) - 1][1]
      set(clockSpeed, paused ? 'Paused' : ride ? (ride.speed === 1 ? 'Real time' : `${ride.speed}× real time`) : gear < 0 ? `Backward: ${speed.toLowerCase()}` : speed)
      const play = $('#play')
      const state = paused ? 'play' : 'pause'
      if (play.dataset.icon !== state) {
        play.dataset.icon = state
        play.innerHTML = icon(state)
        play.ariaLabel = paused ? 'Play' : 'Pause'
      }
      for (const b of modeButtons) b.ariaPressed = String(!ride && b.dataset.mode === camera.mode)
      const light = $('#light')
      light.ariaPressed = String(ride !== null || panel?.kind === 'light')
      light.ariaLabel = ride ? 'Leave the ride' : 'Ride the light'
      $('#sources').ariaPressed = String(panel?.kind === 'sources')
      $('#turn').hidden = camera.mode !== 'iso'
      $('#now').classList.toggle('off', isNow())
      const focused = inFocus()
      search.show(focused && info(focused))

      barEl.hidden = camera.mode === 'free'
      if (ride) {
        set(scaleMain, 'At the speed of light')
        set(scaleMore, '299,792.458 km every second')
      } else if (camera.mode === 'free') {
        // In perspective one scale bar would be wrong for everything but one distance.
        if (camera.flying) {
          const near = nearestSurface(eyeInSpace())
          set(scaleMain, `${formatKm(near.km)} to ${info(near.id).name}`)
          set(scaleMore, `Light needs ${lightTime(near.km)}`)
        }
      } else {
        const kmPerPx = camera.height / innerHeight
        const room = Math.min(220, innerWidth * 0.4) * kmPerPx
        const power = 10 ** Math.floor(Math.log10(room))
        const nice = [5, 2, 1].map((m) => m * power).find((x) => x <= room)!
        barEl.style.width = `${nice / kmPerPx}px`
        set(scaleMain, `${formatKm(nice)}, light needs ${lightTime(nice)}`)
        set(scaleMore, `1 pixel is ${formatKm(kmPerPx)}`)
      }
      refresh()
      measure()
    }
  }

  camera.jump(OVERVIEW_KM / Math.min(1, innerWidth / innerHeight))
  hint('Everything here is at true size. That is why you see nothing. Pick a name to go there.')
  requestAnimationFrame(tick)

  const small = matchMedia('(max-width: 860px)').matches
  const width = small ? 2048 : 4096
  await Promise.all([scene.loadMap('earth', width), scene.loadMap('moon', width)])

  if (import.meta.env.DEV) {
    Object.assign(window, { app: { camera, system, select, startRide, eye: eyeInSpace, setTime: (x: number) => (t = x), get t() { return t }, get places() { return places } } })
  }
}

start().catch((error: unknown) => {
  console.error(error)
  const status = $('#status')
  status.textContent = 'This page needs WebGL 2 and could not start. Please try a current browser.'
  status.classList.add('on')
})
