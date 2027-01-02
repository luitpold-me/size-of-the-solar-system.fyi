import './style.css'
import { SIGNAL, accentOf } from './accents.ts'
import { AGES, MOST_YEARS, trust } from './ages.ts'
import { aboutOf } from './about.ts'
import { ROUTES, SITE, THINGS, addressOf, lookFurther, routeAt, thingAt, type Thing } from './addresses.ts'
import { ALBUMS, Zones, type Track, type Zone } from './albums.ts'
import { TRACES, armOf, traceOf } from './arms.ts'
import { BODIES, MARKED, MET, SPOTS, STARS, called, info, isDeep, isMet, isProbe, isStar, moonsOf, satelliteOf, spotOf as emptyOf, starOf, type Body, type BodyId, type SpotId } from './bodies.ts'
import paths from './data/ephemeris.json'
import firstFile from './data/ephemeris-first.bin?url'
import catalogFile from './data/catalog.json?url'
import listsFile from './data/lists.json?url'
import restFile from './data/ephemeris-rest.bin?url'
import near from './data/near.json'
import nearFile from './data/near.bin?url'
import ringsFile from './data/rings.bin?url'
import starsFile from './data/stars.bin?url'
import distancesFile from './data/distances.bin?url'
import { Belts } from './belts.ts'
import { borderOf, type BorderId } from './borders.ts'
import { RingMarks } from './ring-marks.ts'
import { ringPartOf, ringWidth, ringsOf, type RingId } from './ring-parts.ts'
import { Brackets, type Spot } from './brackets.ts'
import { aroundNorth, basisOf, Camera, centerAt, depthOf, FOV, MAX_HEIGHT, POSES, ROW_BASIS, shortest, TAN, toView, wayOut, type Mode } from './camera.ts'
import { Craft, Hangar, SIDES } from './craft.ts'
import { ENOUGH, pulls, sink } from './drawer.ts'
import { Dust } from './dust.ts'
import { loadCurves, type Curve, type EphemerisManifest, type SetsMeta, type Vec3 } from './ephemeris.ts'
import { SOURCES, absence, dayOf, facts, formatAu, formatDuration, formatFar, lightTime, monthOf, nightNotes, noteOf, orbitFacts, orbitNotes, roughly, shortDay, starSort, type Fact, type Note } from './facts.ts'
import { FIGURES, figureOf, meaning, shapeAt, shapeOf, sideOf, sunIn, type Figure, type FigureId } from './figures.ts'
import { brightestAt, epochsOf, reignAt, type Epoch } from './epochs.ts'
import { FAINT_RINGS } from './faint-rings.ts'
import { fitEnds, poseFor, seen, type End } from './fit.ts'
import { CLUSTERS, clusterOf } from './clusters.ts'
import { Calendar, dateIn, dayText } from './calendar.ts'
import { Catalog, greet, isNumbered, type CatalogFile } from './catalog.ts'
import { doubtOf } from './faint-files.ts'
import { Faint, linksIn } from './faint.ts'
import { Supply } from './supply.ts'
import { closeStarOf } from './center.ts'
import { CENTER, GALACTIC } from './galactic.ts'
import { groupOf, type GroupId } from './groups.ts'
import { cross } from './elements.ts'
import { flashFrom, radiusAt, type Flash } from './flash.ts'
import { CLICK_PX, listen, type InputHandlers } from './input.ts'
import { Labels, SEEN, type Box, type LabelId, type Placement } from './labels.ts'
import { takeLists, type StarLists } from './lists.ts'
import { Menu, type Settings } from './menu.ts'
import { momentsOf, stagingOf, type Moment } from './moments.ts'
import { BASICS, GUIDES, OVERVIEW_KM, type Guide } from './guides.ts'
import { orbitersAt } from './orbiters.ts'
import { ORBITS, heightOf, orbitOf, ringOf, setsOf } from './orbits.ts'
import { Outlines } from './outlines.ts'
import { PACES, type Pace } from './paces.ts'
import { circle, pathOf, swingOf, type Line } from './paths.ts'
import { pairOf, partnerOf } from './pairs.ts'
import { axesOf, bendOf, bodyAxes, hasPoles } from './rotation.ts'
import { ENTERPRISE, towardNewYork } from './enterprise.ts'
import { baseOf, crossings, digitsOf as digitsOfWay, earthsBetween, extremes, formatCount, formatWay, inTheWay, nearGround, orbitsAt, sentence, wayKm, type Ends, type Extreme, type Span } from './route.ts'
import { kindInRow, nameHeights, ROW, rowOf, systemKm, type Row } from './row.ts'
import { Scale, type Mark, type Stop } from './scale.ts'
import { SOON, Timeline, placeOf as spotOf, whenIs, yearsAt } from './timeline.ts'
import { Scout } from './scout.ts'
import type { SpotCurve } from './lagrange.ts'
import { SpotMarks, type Around } from './spot-marks.ts'
import { FIVES, WHY_FROM, aboutSpot, fiveOf, pairOfSpot, stoneNotes, type Five, type FiveId, type Thrown } from './spots.ts'
import { Stone, canFall, followedFor } from './stone.ts'
import { PathLine, SolarScene, type Frame } from './scene.ts'
import { Search, type Goal } from './search.ts'
import { loadSets } from './sets.ts'
import { outOfRange, readView, stopIn, writeView, type View } from './share.ts'
import { NEAR, Signs } from './signs.ts'
import { SmallMoons } from './small-moons.ts'
import { FAST, Satellites, isListed } from './satellites.ts'
import { KEYS, LIVE, type NearFile } from './set-files.ts'
import { Music } from './music.ts'
import { Sound } from './sound.ts'
import { answers } from './answers.ts'
import { Sky } from './sky.ts'
import { strangerId, strangerOf } from './sorts.ts'
import { LoadError, Straight, distances, readStars, starCurves } from './stars.ts'
import { AU_KM, C_KM_S, SolarSystem, add, dot, isPoint, length, LY_KM, orbitKm, outlineOf, physical, radiusOf, reachOf, scale, sub, farOf, tallOf, unit, wholeOf } from './system.ts'
import { RANGE, dateAt, fromUnix, now, toUnix } from './time.ts'
import { KM, formatKm, formatSize, formatSpeed, sig, us } from './units.ts'
import { firstFlight } from './tour.ts'
import { Voyage, isGoal, nextFlight, type Transfer } from './transfer.ts'
import { References, button, closer, feedbackLink, glyph, iconButton, link, mainButton, node, setIcon, type IconName } from './ui.ts'
import { vistaOf, type Vista, type VistaId } from './vistas.ts'
import { inLowerCase, language, locale, tr } from './words.ts'

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const canvas = $<HTMLCanvasElement>('#view')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const calm = () => reduced.matches

const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text }

const manifest = paths as unknown as EphemerisManifest

const load = async (url: string, packed = false) => {
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(String(res.status))
    return await (packed ? new Response(res.body!.pipeThrough(new DecompressionStream('gzip'))) : res).arrayBuffer()
  } catch (cause) {
    throw new LoadError(url, { cause })
  }
}

async function start() {
  // What index.html says itself.
  for (const el of document.querySelectorAll('main > [aria-label], #bar, #when, #show, :is(#bar, #when, #away, #tour) [aria-label]')) el.ariaLabel = tr(el.ariaLabel!)
  for (const el of document.querySelectorAll('button small, #find-button span, #now, #skip, #sideways')) el.textContent = tr(el.textContent)
  const scene = new SolarScene(canvas, (id) => say(tr`The picture of ${called(id)} could not be loaded.`), (id) => say(tr`The shape of ${called(id)} could not be loaded.`), (id) => say(tr`The air of ${called(id)} could not be loaded.`))
  const [ephemeris, stars, away, rings] = await Promise.all([load(firstFile, true), load(starsFile), load(distancesFile), load(ringsFile)])
  const table = readStars(stars, away)
  const starsAway = distances(table)
  const curves = new Map<string, Curve>([...loadCurves(manifest, 'first', ephemeris), ...starCurves(table)])
  const system = new SolarSystem(curves)
  const sky = new Sky(table, (name) => scene.picture(name))
  scene.addSky(sky)
  scene.globes.get('saturn')!.setRings(rings)
  const hangar = new Hangar((name, colors) => scene.picture(name, colors))
  for (const { id, model } of BODIES) {
    if (!model || isPoint(id)) continue
    const loading = tr`Loading the model of ${called(id)}`
    scene.board(id, new Craft(model, hangar, {
      slow: () => say(loading, true),
      there: () => unsay(loading),
      failed: () => {
        say(tr`The model of ${called(id)} could not be loaded.`)
        // Up close, there would be nothing to see.
        if (stageOf(id) === 2) camera.flyTo(pathKm(id) * tallness())
      },
    }))
  }

  const belts = new Belts(scene, () => say(tr('The asteroids and icy bodies could not be loaded.')))
  const outlines = new Outlines(scene, system)
  const ringMarks = new RingMarks(scene, system)
  const camera = new Camera(calm)
  const dust = new Dust()
  scene.add(dust)
  const sound = new Sound()
  /** Whether somebody asked their browser to save data. */
  const saveData = (navigator as { connection?: { saveData: boolean } }).connection?.saveData ?? false
  /** Then music only starts when they ask for it, too, and until then it counts as off. */
  let wanted = !saveData
  const music = new Music(nowPlaying, (on) => {
    menu.set('music', on)
    showStates()
  })
  const { press, rests } = answers(sound, calm)
  /** Orbits and flights, made when first seen. */
  const lines = new Map<string, { path: Line; drawn: PathLine; full: number }>()
  /** With a partner, the way of a planet around the point between both, instead of the one around the Sun. */
  const lineName = (id: BodyId, partner?: { moon: BodyId }) => (partner ? `${id}@${partner.moon}` : id)
  function lineOf(id: BodyId, partner?: { moon: BodyId; share: number }) {
    const name = lineName(id, partner)
    let line = lines.get(name)
    if (!line) {
      line = { path: partner ? swingOf(partner, system) : pathOf(id, system), drawn: new PathLine(accentOf(id)), full: 0 }
      scene.add(line.drawn)
      lines.set(name, line)
    }
    return line
  }
  function dropLine(name: string) {
    const line = lines.get(name)
    if (!line) return
    scene.remove(line.drawn)
    line.drawn.release()
    lines.delete(name)
  }

  /** Lines for what has an orbit but no place on it. */
  const loops = ORBITS.map((of) => {
    const drawn = new PathLine(accentOf(of.of))
    scene.add(drawn)
    return { of, drawn, full: 0 }
  })

  // ---- what follows after the first picture -----------------------------------------------
  /** Null until all paths are there. */
  let smallMoons: SmallMoons | null = null
  const satellites = new Satellites(scene, system, (lost) => (lost ? say(tr('The satellites could not be loaded.')) : tellSatellites()))
  /** The stars that go by a number. They come along with the paths. */
  let catalog: Catalog | null = null
  const NO_FAINT = tr('The faint stars could not be loaded.')
  /** The many more that only binoculars show. They come when somebody leaves for the stars, or looks for one of them. */
  const faint = new Faint(new Supply(saveData), {
    welcome: (star, physical, record, table, at) => greet(star, physical, record, table, system, at),
    shine: () => sky.addFaint(faint.table!, faint.grid!, faint.order!),
    moved(from, count) {
      sky.moveFaint(from, count)
      // What a resting mouse points at has a name now.
      if (pointed) hands.hover(...pointed)
    },
    goes: (id, speed) => {
      const curve = system.curve(id, 0)
      if (curve instanceof Straight) curve.goes(speed)
    },
    paced(naked) {
      Object.assign(table, naked)
      for (const { id, at } of [...STARS, ...MET.flatMap((b) => (isMet(b.id) && !faint.spotOf(b.id) ? [starOf(b.id)!] : []))]) {
        const { meta } = system.curve(id, 0)
        const straight = meta.kind === 'swing' ? meta.base : system.curve(id, 0)
        if (straight instanceof Straight) straight.goes([0, 1, 2].map((i) => naked.pace[at * 3 + i] / 50) as Vec3)
      }
    },
    failed: () => say(NO_FAINT),
  })
  /** How much of their light is there, from 0 to 1, so that they do not all appear at once. */
  let faintGlow = 0
  lookFurther((address) => {
    const id = catalog?.known(address) ?? faint.known(address) ?? satellites.known(address)
    return id && info(id)
  })
  let coming: Promise<void> | null = null
  /** What somebody asked for before its path was there. The last wish counts, unless they go on without it. */
  let wish: (() => void) | null = null
  /** The wish of somebody who has only tapped at a star. That goes away once they do anything else. */
  let tapped: (() => void) | null = null
  /** For how long, ms, everything else waits for the orbits from today. A link to the ISS may need them. */
  const NEWS_MS = 2500
  function loadRest() {
    if (coming) return coming
    // Not there, or not what it should be: then nothing changes.
    const news = loadNews().catch(() => null)
    return (coming = Promise.all([load(restFile, true), load(nearFile, true)]).then(async ([file, low]) => {
      loadSets(near as SetsMeta[], low, curves)
      system.take(loadCurves(manifest, 'rest', file, curves))
      await Promise.race([news.then(takeNews), new Promise((go) => setTimeout(go, NEWS_MS))])
      smallMoons = new SmallMoons(scene, system)
      // Until now it could not say where the probes are.
      search.refresh()
    }).catch(() => {
      coming = null
      say(tr('The small moons, asteroids, and probes could not be loaded.'))
    }))
  }
  /** Orbits from today, if the server has them. Without them, those that came with the site go on for two weeks. */
  async function loadNews() {
    const res = await fetch(new URL(LIVE.near, new URL(import.meta.env.BASE_URL, document.baseURI)), { cache: 'no-cache' })
    return res.ok ? ((await res.json()) as NearFile).sets : null
  }
  function takeNews(sets: NearFile['sets'] | null) {
    if (!sets) return
    for (const { id } of near) {
      const [name] = id.split('@') as [BodyId]
      const newer = sets[name]
      if (!Array.isArray(newer) || !newer.every((set) => KEYS.every((key) => Number.isFinite(set[key])))) continue
      if (!setsOf(name, system)?.extend(newer)) continue
      dropLine(name)
      // They came late, and the card says until when its place was measured.
      if (isChosen(name)) render()
    }
  }
  let numbers: Promise<void> | null = null
  /** What stands on the labels of those that the eye sees. */
  let nakedSigns: Uint8Array | null = null
  const loadCatalog = () => (numbers ??= load(catalogFile).then((file) => {
    catalog = new Catalog(JSON.parse(new TextDecoder().decode(file)) as CatalogFile, table, system)
    nakedSigns = catalog.signs()
    search.refresh()
  }).catch(() => {
    numbers = null
    say(tr('The stars without a name could not be loaded.'))
  }))
  let lists: Promise<void> | null = null
  /** Of the stars in the search, those that need more than what is here from the beginning. */
  const loadLists = () => void (lists ??= load(listsFile).then((file) => {
    takeLists(JSON.parse(new TextDecoder().decode(file)) as StarLists, (id, t) => catalog?.distance(id, t))
    search.refresh()
  }).catch(() => {
    lists = null
    takeLists(null)
    search.refresh()
  }))
  // The card of the Oort cloud says when Voyager 1 gets there.
  const LATE = new Set([...[...manifest.curves.rest, ...near].map(({ id }) => id.split('@')[0]), 'oort'])
  /** Light meets everything on its way. */
  const needsRest = (v: View) => v.light !== null || [v.at, v.card, v.route?.from, v.route?.to].some((id) => LATE.has(id ?? ''))
  /** Stars in a link that nobody has met or looked for so far. */
  const strangers = (link: string) => linksIn(link).filter((x) => !catalog?.known(x) && faint.isNew(x))
  /** The same for a link to a star that is not there yet. Until then, nobody can tell it from a damaged one. */
  const needsCatalog = (link: string) => isNumbered(link) && (!catalog || strangers(link).length > 0)
  const needsList = (link: string) => isListed(link) && !satellites.here
  /** Whether a link leads to something that only a list has, of stars or of satellites, which is not here yet. */
  const needsNames = (link: string) => needsCatalog(link) || needsList(link)
  const loadNames = (link: string) => Promise.all([needsCatalog(link) && loadStars(link), needsList(link) && satellites.load()]).then(() => {})
  async function loadStars(link: string) {
    await loadCatalog()
    // What did not arrive has been said already.
    if (catalog) await Promise.all(strangers(link).map((x) => faint.seek(x).catch(() => {})))
  }
  /** Tries again if they could not be loaded. */
  const later = (go: () => void) => wait(go, tr('Loading small moons, asteroids, and probes'), loadRest, () => smallMoons !== null)
  const whenNamed = (link: string, go: () => void) => wait(go, needsList(link) ? tr('Loading the satellites') : tr('Loading the stars without a name'), () => loadNames(link), () => !needsNames(link), () => (needsList(link) || !catalog ? '' : NO_FAINT))
  /** `lost` is what to say if it did not arrive, where whoever loads it does not say so each time. */
  function wait(go: () => void, says: string, bring: () => Promise<void>, there: () => boolean, lost = () => '') {
    say(says, true)
    wish = go
    const how = quiet
    bring().then(() => {
      unsay(says)
      if (wish !== go) return
      if (!there()) return void (lost() && say(lost()))
      if (how) quietly(go)
      else go()
    })
  }

  // ---- time -------------------------------------------------------------------------------
  const DAY = 86400
  const SPEEDS: [number, string][] = [
    [1, tr('Real time')], [60, tr('1 minute per second')], [600, tr('10 minutes per second')], [3600, tr('1 hour per second')], [DAY, tr('1 day per second')],
    [10 * DAY, tr('10 days per second')], [30 * DAY, tr('30 days per second')], [365.25 * DAY, tr('1 year per second')],
  ]
  const YEAR = 365.25 * DAY
  /** The same for the travel through time among the stars. */
  const LEAPS: [number, string][] = [1000, 3000, 10_000, 30_000, 100_000].map((years) => [years * YEAR, tr`${years.toLocaleString(locale)} years per second`])
  /** Whether somebody travels through millions of years. Then only the Sun and the stars are there: the places of everything else are only known from 1950 to 2100. */
  let ages = false
  /** On the way to a moment there: from one place on the timeline to another, and for how many seconds already. */
  let passage: { from: number; to: number; seconds: number; epoch?: Epoch } | null = null
  /** The pace that whoever only listens knows about, and the line that has said it. */
  const heard = { pace: '', line: null as HTMLElement | null }
  const speeds = () => (ages ? LEAPS : SPEEDS)
  const loaded = now()
  let t = loaded
  /** The date for everything that has one. Between the stars of other times, that is today. */
  const day = () => (ages ? now() : t)
  /** Position in the list of speeds, starting at 1. Negative runs backward. */
  let gear = 1
  let paused = false
  /** The clock stands until the camera has arrived, so that nothing is missed on the way. */
  let waiting = false
  /** Where fast time ends: after a moment of a flight, or for good at the last known place of a probe. */
  let slowdown: { t: number; pause: boolean } | null = null
  /** Seconds per second once it runs, and right now. */
  const geared = () => Math.sign(gear) * speeds()[Math.abs(gear) - 1][0]
  const rate = () => (paused ? 0 : geared())
  /** Among the stars around us, nothing moves within the years of the planets. Faster than that begins where millions of years go by. */
  const leaps = (by: number) => !ages && Math.abs(gear) === SPEEDS.length && Math.sign(gear) === by && amongStars() >= 3 && amongStars() < GALAXY_LY / 4
  /** Whether these are the first or the last minutes there are, so that time cannot go on in this direction. */
  const atEnd = (by: number) => {
    const { start, end } = ages ? AGES : thrown?.stone ?? RANGE
    return by < 0 ? t < start + 0.002 : t > end - 0.002
  }
  /** Whether there is another speed in this direction, and time to spend it on. */
  const shifts = (by: number) => (ride ? RIDE_SPEEDS.indexOf(ride.speed) + by in RIDE_SPEEDS : passage !== null || leaps(by) || (!atEnd(by) && gear !== by * speeds().length))
  function shift(by: number) {
    if (!shifts(by)) return
    // Not before this press has had its answer: at the end of the list, there is none.
    setTimeout(showStates)
    paused = waiting = false
    endPassage()
    leaveStop()
    slowdown = null
    if (ride) {
      ride.speed = RIDE_SPEEDS[RIDE_SPEEDS.indexOf(ride.speed) + by]
      return sound.play('step', RIDE_SPEEDS.indexOf(ride.speed) * 2)
    }
    if (leaps(by)) return openAges(by)
    // From the end of time, the only way is back, and not slower toward the end.
    gear = atEnd(-by) && Math.sign(gear) !== by ? by : gear + by
    if (gear === 0) gear = by
    gear = Math.max(-speeds().length, Math.min(speeds().length, gear))
    sound.play('step', gear * 2)
  }
  /** How fast time goes, unless it goes as in reality. */
  function paceNow() {
    const speed = speeds()[Math.abs(gear) - 1][1]
    if (paused) return tr('Paused')
    if (ride) return ride.speed === 1 ? '' : tr`${ride.speed}× real time`
    return gear < 0 ? tr`Backward: ${inLowerCase(speed)}` : gear > 1 || ages ? speed : ''
  }
  /** The clock only shows minutes, and on a slow device, a picture can take seconds. */
  const isNow = () => !ages && !paused && !ride && gear === 1 && Math.abs(t - now()) * DAY < 30
  /** The camera cannot follow a light to another date. */
  function jumpTo(date: number) {
    if (ride) overview()
    endAges()
    const fell = dropStone()
    t = date
    waiting = false
    slowdown = null
    if (fell) render()
  }

  /** To a date with planets. From there, time goes on as it does in reality, unless it stands. */
  function goToDate(date: number) {
    // Whoever looked at the sky from beside the Sun would find nothing there but the same sky without its years.
    const home = ages && fromHome()
    const chart = home && figure()
    const fell = dropStone()
    // Among the stars, time also stands after a press on the timeline.
    const still = paused && !ages
    const lit = flash !== null || fell
    if (home) today('earth')
    endFlash()
    jumpTo(date)
    // Nothing leads back to that light any more.
    if (lit) render()
    gear = 1
    paused = still
    if (home) chart ? seeFigure(chart.id) : overview()
  }
  /** Before something is drawn at another date: what the view follows may have no place there. */
  const letGoAt = (date: number) => { if (target !== 'photon' && !system.exists(target, date)) follow('sun') }
  function goNow() {
    if (ages) forGood(() => goToDate(now()))
    else goToDate(now())
    paused = false
  }

  /** Seconds between the start of a scene and its moment, and again until time slows down. */
  const AHEAD = 4

  // ---- what we follow ---------------------------------------------------------------------
  let target: BodyId | 'photon' = 'sun'
  let ride: Ride | null = null
  let flash: Flash | null = null
  /** What is chosen or running. The card and everything else about it derive from this value. */
  type Card = { kind: 'body' | 'absent' | 'orbit'; id: BodyId } | { kind: 'group'; id: GroupId } | { kind: 'border'; id: BorderId } | { kind: 'vista'; id: VistaId } | { kind: 'figure'; id: FigureId } | { kind: 'ring'; id: RingId } | { kind: 'five'; id: FiveId }
  type Subject = Card | { kind: 'ride' | 'flash' | 'guide' | 'enterprise' | 'route' }
  let panel: Subject | null = null
  /** What somebody let go of while the view is still with it. Being near does not make it the one that all is about again. */
  let dropped: BodyId | 'photon' | null = null
  /** A list in the place of the card. */
  let sheet: 'sources' | 'light' | null = null
  /** A guided tour, where it is, and what its stop is about. It stays while other cards are open. */
  let guide: { of: Guide; step: number; body: BodyId | null; border: BorderId | null; figure: FigureId | null; vista: VistaId | null; /** Somebody has picked a date at this stop. */ dated?: boolean } | null = null
  /** What goes on in the meantime. */
  const meanwhile = (): Subject | null => (ride ? { kind: 'ride' } : flash ? { kind: 'flash' } : guide ? { kind: 'guide' } : null)
  /** It comes back when everything else closes. Only what a stop says about the planets side by side is wrong anywhere else. */
  const resting = () => (!ride && !flash && !row && guide?.of.stops[guide.step].mode === 'row' ? null : meanwhile())
  const selected = () => (panel?.kind === 'body' ? panel.id : panel?.kind === 'guide' ? guide!.body : null)
  const group = () => (panel?.kind === 'group' ? panel.id : null)
  const orbit = () => (panel?.kind === 'orbit' ? panel.id : null)
  const border = () => (panel?.kind === 'border' ? panel.id : panel?.kind === 'guide' ? guide!.border : null)
  const ringNow = () => (panel?.kind === 'ring' ? ringPartOf(panel.id)! : null)
  /** The pair whose empty spots this is about. */
  const fiveNow = (): Five | null => {
    const spot = emptyOf(selected() ?? '')
    return panel?.kind === 'five' ? fiveOf(panel.id)! : spot ? pairOfSpot(spot) : null
  }
  const figure = () => figureOf((panel?.kind === 'figure' ? panel.id : panel?.kind === 'guide' ? guide!.figure : null) ?? '') ?? null
  const absent = () => (panel?.kind === 'absent' ? panel.id : null)
  const vista = () => (panel?.kind === 'vista' ? panel.id : panel?.kind === 'guide' ? guide!.vista : null)
  const armNow = () => armOf(vista() ?? '')?.id ?? null
  /** Like the borders, the lines in the galaxy cannot be seen in reality. */
  const traced = () => settings.borders || Boolean(vistaOf(vista() ?? '')?.wide)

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
  /** When JPL was asked for its paths. What comes later was still a plan. */
  const DATA_FROM = fromUnix(Date.parse(manifest.retrieved) / 1000)
  const targetPosition = () => (target === 'photon' ? photon(ride!) : system.position(target, t))

  function follow(next: BodyId) {
    if (next === target) return
    const before = targetPosition()
    dropped = null
    target = next
    camera.retarget(before, targetPosition())
  }

  /** View height after flying to a body, km: the whole globe with some space around it. Of a moon without a size, its way around the planet. */
  const viewKm = (id: BodyId, when = t): number => {
    // Over millions of years, the places are not known well enough for a look from up close.
    if (ages && id !== 'sun') return 12 * LY_KM
    const { view } = info(id)
    if (view) return view
    if (isStar(id)) {
      const partner = partnerOf(id) as BodyId | undefined
      // Who looks at both stars of a pair and chooses the other keeps both in sight.
      if (partner && stageOf(partner) && (isPoint(id) || stageOf(partner) === 1)) return groupKm(id)
      return isPoint(id) ? mapKm(id) : closeKm(id)
    }
    // The black hole up close, like the Sun, and its stars with their way around it.
    if (isDeep(id)) return isPoint(id) ? groupKm(id) : closeKm(id)
    if (isProbe(id)) return isPoint(id) || hangar.lacks(info(id).model!) ? pathKm(id) : closeKm(id, when)
    return isPoint(id) ? orbitKm(id) * 2.5 : Math.max(outlineOf(id) * 3.75, (info(id).rings?.outer ?? 0) * 2.9, (FAINT_RINGS[id]?.main ?? 0) * 2.4)
  }

  /** Whether something circles Earth so quickly that a view of its orbit has to stay with Earth. */
  const isLow = (id: BodyId) => setsOf(id, system) !== null
  /** A spacecraft with the planet it circles, or else with a piece of its path. */
  const pathKm = (id: BodyId) => {
    const planet = system.around(id, t)
    if (isLow(id)) return Math.max(viewKm('earth'), system.reachKm(id, t) * 2.5)
    return planet ? system.distance(id, planet, t) * 2.5 : 4e7
  }
  /** A star or the black hole with the Sun beside it. */
  const mapKm = (id: BodyId) => system.distance(id, 'sun', t) * 2.5
  /** The thing itself, with some space around it. */
  const closeKm = (id: BodyId, when = t) => {
    const { glow } = physical(id)!
    // Of a spacecraft, all of its panels. A single boom may stick out.
    return Math.max(outlineOf(id) * 3.75, glow ? glow.km * 1.3 : 0, farOf(id, when) * 1.3, tallOf(id, when) * 2.3)
  }
  /** What circles what, wherever on their orbits they are: a star and its partner, or a star and the black hole. That is shown with its best known star. 0 for a star that is alone. */
  const groupKm = (id: BodyId): number => {
    const orbit = pairOf(id) ?? closeStarOf(id)
    if (orbit) return length(orbit.close as Vec3) * (1 + orbit.e) * 2.5
    const [first] = [...moonsOf(id)].sort((a, b) => info(b).rank - info(a).rank)
    return first ? groupKm(first) : 0
  }
  /** How far into it the view goes: 0 for the map, 1 for what circles there, 2 for the globe. */
  function stageOf(id: BodyId) {
    if (target !== id) return 0
    return isNear(id, camera.bound) ? 2 : camera.bound < groupKm(id) * 30 ? 1 : 0
  }

  /** From CSS pixels to those the canvas has. */
  const screenPx = (px: number) => px * Math.min(2, devicePixelRatio)

  /** How close the view comes to a star at another time, light-years. */
  const CLOSEST_LY = 0.3
  function minHeight(id: BodyId | 'photon') {
    if (id === 'photon') return 10
    if (ages && id !== 'sun') return CLOSEST_LY * LY_KM
    // Stop where the maps run out of detail, or the places run out of digits.
    return isPoint(id) ? Math.max(1000, length(system.position(id, t)) * 1e-12) : radiusOf(id) * 0.3
  }

  const isNear = (id: BodyId, km: number) => !isPoint(id) && km < closeKm(id) * 300

  /** Turns to the side of something that shows the most: the day, or for a spacecraft up close the one chosen for it. */
  function faceBest(id: BodyId, km: number) {
    const { model } = info(id)
    if (emptyOf(id)) return camera.face(alongPair(id as SpotId))
    if (!model || !isNear(id, km)) return camera.faceDay(scale(unit(system.position(id, t)), -1))
    const from = axesOf(id, t, system).map((axis, i) => scale(axis, SIDES[model][i])).reduce(add)
    camera.face(scale(unit(from), -1))
  }

  // ---- empty spots ------------------------------------------------------------------------
  /** The direction from the larger to the smaller body of a pair, as an angle in the plane of Earth's orbit. */
  const turnOf = (id: SpotId) => {
    const [[x, y]] = (system.curve(id) as SpotCurve).axes(t)
    return Math.atan2(y, x)
  }
  /** Obliquely from the north, with both bodies along the longer side of the screen. */
  function alongPair(id: SpotId, pitch = 0.95) {
    return basisOf({ yaw: turnOf(id) + (innerWidth > innerHeight ? -Math.PI / 2 : Math.PI), pitch }).forward
  }
  /** What the view turns along with, and where that stood in the last picture. */
  let led: { id: SpotId; angle: number } | null = null
  /** With an empty spot that somebody has chosen, the view turns along with its two bodies. So they all stay in place, and only what does not belong to them moves. */
  function turnAlong() {
    const id = selected()
    const spot = id && emptyOf(id)
    if (!spot || ride || ages || row || camera.mode !== 'free' || !system.exists(spot.id, t)) return (led = null)
    const angle = turnOf(spot.id)
    if (led?.id === spot.id) {
      const by = shortest(angle - led.angle)
      if (by) {
        camera.carry(by)
        settled.yaw += by
        // What a hand holds in empty space goes along, too.
        for (const grip of new Set([hand.turn, hand.zoom, hand.turn?.back, hand.zoom?.back, turning.around])) if (grip) grip.offset = aroundNorth(grip.offset, by)
      }
    }
    led = { id: spot.id, angle }
  }

  /** Whether the card of a spot goes with arrows for what pulls there. */
  let pulling = false
  /** What somebody has let go of, and its way so far. It ends with the card of its spot, or when somebody goes to another time. `from` is how somebody looked at space before. */
  let thrown: { stone: Stone; what: Thrown; way: Float64Array; days: Float64Array; from: Mode } | null = null
  /** About how many seconds that takes to watch, unless it would make the sky spin. */
  const FALL_SECONDS = 18
  const QUICKEST_TURN = 15 // seconds for one turn of the view

  /** Lets go of something at a spot. Its way is calculated first, and then time runs, with the view from above. With `still`, all of its way is there at once. */
  function letFall(id: SpotId, what: Thrown, start = t, still = calm()) {
    if (!canFall(id, start)) return refuse(tr('The data ends too soon for that.'))
    endFlash()
    letGo()
    const from = thrown?.from ?? camera.mode
    thrown = null
    const stone = new Stone(id, start, system)
    jumpTo(still ? stone.end : start)
    paused = still
    thrown = { stone, what, way: new Float64Array(3 * stone.points), days: new Float64Array(stone.points), from }
    const most = physical(id)!.orbitDays! / QUICKEST_TURN
    gear = paused ? 1 : gearFor(Math.min(followedFor(id)! / FALL_SECONDS, most) * DAY)
    waiting = !paused
    sound.play('go')
    if (camera.mode !== 'free') camera.setMode('free')
    led = null
    follow(id)
    camera.face(alongPair(id, 1.35))
    camera.flyTo(viewKm(id) * tallness())
    setStand('part')
    render()
    panelBox.focus({ preventScroll: true })
  }
  /** Without it, time goes on as it does in reality, unless somebody else than its end has stopped it. Gives back whether there was one. */
  function dropStone() {
    if (!thrown) return false
    if (paused && t >= thrown.stone.end) paused = false
    thrown = null
    waiting = false
    gear = 1
    return true
  }
  /** Back to the card of the spot, and to how somebody looked at it before. */
  function endFall() {
    const from = thrown?.from
    if (!dropStone()) return
    paused = false
    if (from !== 'free' && from !== 'row' && camera.mode === 'free') setMode(from!)
    render()
    panelBox.focus({ preventScroll: true })
  }

  function select(id: BodyId, focus = true, size?: number) {
    today(id)
    if (!system.has(id)) return later(() => select(id, focus, size))
    if (!system.exists(id, t)) {
      // To where it would be: its planet, or everything around the Sun.
      const parent = info(id).parent ?? (isLow(id) ? 'earth' : undefined)
      return around(parent && parent !== 'sun' ? (systemKm(parent) ?? viewKm(parent)) : OVERVIEW_KM, { kind: 'absent', id }, parent ?? 'sun')
    }
    const km = size ?? viewKm(id)
    if (isLow(id)) {
      // One of many dots: somebody who points at it sees it already.
      if (satelliteOf(id) && target === 'earth' && camera.height < system.hill('earth', t)) return tellOf({ kind: 'body', id })
      if (!isNear(id, km)) return around(km, { kind: 'body', id }, 'earth', undefined, focus)
      // Beside it, Earth would race past many times a second.
      if (blurred(id, geared())) gear = 1
    }
    leave()
    leaveRow(id)
    sound.play('go')
    const before = ride && ride.to !== id ? ride.before : null
    endRide()
    letGo()
    if (before) camera.setMode(before)
    open({ kind: 'body', id }, focus)
    follow(id)
    if (camera.mode === 'free' && id !== 'sun') faceBest(id, km)
    const height = km * tallness()
    camera.flyTo(height)
    scene.need(id, screenPx(radiusOf(id) * (innerHeight / height)))
  }

  /** For what is not there on this date. The view stays, except that the row says nothing about anything else. */
  function tellOf(card: Subject, focus = true) {
    today('id' in card ? card.id : '')
    if (row) return around(OVERVIEW_KM, card)
    leave()
    sound.play('go')
    open(card, focus)
  }

  /** Looks at everything around the Sun or a planet up to a distance, or around a point `aside` from there. */
  function around(km: number, card: Subject | null = null, center: BodyId = 'sun', aside?: Vec3, focus = true) {
    if (!guide?.of.ages || card?.kind !== 'guide') today(card && 'id' in card ? card.id : '')
    leave()
    leaveRow(center === 'sun' ? null : center)
    const mode = ride?.before ?? camera.mode
    const riding = ride !== null
    sound.play('go', card ? 0 : -5)
    endRide()
    letGo()
    // A card that stays open keeps the focus and its place in the list.
    if (!card || card !== panel) open(card ?? resting(), focus)
    // Beside the view, whoever goes somewhere sees what it is, also if nothing is chosen there.
    if (focus && !quiet && !boxed()) setStand('part')
    follow(center)
    // Also where the view was already: somebody has asked for it.
    dropped = null
    if (riding || mode === 'free') camera.setMode(mode)
    if (mode === 'free' && center !== 'sun') camera.faceDay(scale(unit(system.position(center, t)), -1))
    const height = km * tallness()
    camera.flyTo(height, false, aside)
    scene.need(center, screenPx(radiusOf(center) * (innerHeight / height)))
  }
  const overview = () => around(OVERVIEW_KM)
  /** The first view, at once. From an angle, so that nobody takes space for a map. */
  function seeAll() {
    const pose = { yaw: POSES.free.yaw, pitch: POSES.free.pitch, offset: [0, 0, 0] as Vec3 }
    camera.restore('free', pose.yaw, pose.pitch, OVERVIEW_KM * tallness(), pose.offset)
    Object.assign(settled, { at: 'sun', ...pose })
  }
  /** Out of a ride, on the way to something else. The solar system is no place where somebody has been then. */
  function passBy() {
    if (!ride) return
    passing = true
    try { overview() } finally { passing = false }
  }
  let passing = false
  const toGalaxy = () => overlook(vistaOf('galaxy')!, { kind: 'vista', id: 'galaxy' })

  /** Of the fixed speeds, the one that comes closest. */
  function gearFor(pace: number) {
    const off = (i: number) => Math.abs(Math.log(SPEEDS[i][0] / pace))
    return SPEEDS.reduce((least, _, i) => (off(i) < off(least) ? i : least), 0) + 1
  }

  /** Goes to a view and a date, and lets time run from there. With reduced motion, it stands at a moment that says the most. */
  function play(view: { center: BodyId; km: number }, card: Subject | null, time: { from: number; still: number; until: number; gear: number; pause: boolean }) {
    endFlash()
    // Before the clock changes: what we follow now may have no place at the new date.
    if (ride) overview()
    follow('sun')
    paused = calm()
    jumpTo(paused ? time.still : time.from)
    const stays = card !== null && card === panel
    around(view.km, card, view.center)
    // Somebody has pressed a button in the sheet of a phone, and it would cover what there is to watch.
    if (stays && boxed()) setStand('shut')
    gear = paused ? 1 : time.gear
    waiting = !paused
    slowdown = paused ? null : { t: time.until, pause: time.pause }
  }

  /** Goes back or ahead to a moment of a flight, and lets it happen before the camera. */
  function watch(id: BodyId, moment: Moment, card: Subject | null) {
    const { center, km, pace } = stagingOf(id, moment, system, viewKm)
    const best = gearFor(pace)
    const { start, end } = system.span(id)
    const ahead = (AHEAD * SPEEDS[best - 1][0]) / DAY
    const from = Math.max(start, moment.t - ahead)
    const until = from + 2 * ahead
    play({ center, km }, card, { from, still: moment.t, until: Math.min(until, end), gear: best, pause: until > end })
  }

  // ---- calculated flights -----------------------------------------------------------------
  /** The flight on the screen. It ends with the card of its goal, or when somebody goes to another time. */
  let voyage: { flight: Transfer; path: Voyage } | null = null
  const wake = new PathLine(SIGNAL)
  scene.add(wake)
  /** About how many seconds a flight takes to watch. */
  const VOYAGE_SECONDS = 16

  function depart(flight: Transfer) {
    const { to, leave, arrive } = flight
    const km = 2.4 * Math.max(system.distance('sun', 'earth', leave), system.distance('sun', to, arrive))
    play({ center: 'sun', km }, panel, { from: leave, still: arrive, until: arrive, gear: gearFor(((arrive - leave) * DAY) / VOYAGE_SECONDS), pause: false })
    voyage = { flight, path: new Voyage(flight, system) }
    Object.assign(trip, { at: 0, goes: false })
  }

  // ---- the route planner ------------------------------------------------------------------
  /** Where from, where to, how fast, and how much of the way is done, 0 to 1. It stays as somebody left it. */
  const trip: Ends & { pace: Pace; at: number; /** On the way by itself. */ goes: boolean } = { from: 'earth', to: 'uranus', pace: PACES[0], at: 0, goes: false }
  const planning = () => panel?.kind === 'route'
  /** How much of the way is done, where somebody can go along it. Elsewhere, it is always the whole way. */
  const along = () => (layout === 'wide' && !voyage ? trip.at : 0)
  /** The last moment for which both ends had data. */
  let lastT = 0
  /** Both ends while there is a route on the screen. */
  const routeEnds = (): BodyId[] => (planning() ? [trip.from, trip.to] : [])
  /** The whole way by itself takes so many seconds, however long it is. */
  const TRAVEL_SECONDS = 15
  /** What is shown of a route. The part that is done has the color of everything that is chosen. */
  const [done, ahead] = [new PathLine(SIGNAL), new PathLine('#fff')]
  for (const line of [done, ahead]) {
    line.mesh.visible = false
    scene.add(line)
  }

  /** Opens it with other ends, or as it was. */
  function plan(next: Ends = { from: trip.from, to: trip.to }, pace = trip.pace, at = 0) {
    const both = [next.from, next.to]
    if (!both.every((id) => system.has(id))) return later(() => plan(next, pace, at))
    // Who comes from here would be there before the way has begun.
    today()
    const missing = both.find((id) => !system.exists(id, t))
    if (missing) return refuse(absence(missing, t, system).text)
    /** The same way from the other side needs no other view. */
    const turned = planning() && posed === 'route' && next.from === trip.to && next.to === trip.from
    const before = ride?.before
    leave()
    leaveRow(null)
    sound.play('go')
    endRide()
    endFlash()
    if (!turned) letGo()
    Object.assign(trip, next, { pace, at, goes: false })
    lastT = t
    if (before) camera.setMode(before)
    open({ kind: 'route' })
    if (!turned) aim()
  }

  /** Somebody has answered where from or where to. What is at the other end already changes places with it. */
  function setEnd(slot: 'from' | 'to', id: string) {
    if (needsNames(id)) return whenNamed(id, () => setEnd(slot, id))
    catalog?.known(id)
    satellites.known(id)
    const { from, to } = trip
    if (id === trip[slot]) return panelBox.focus({ preventScroll: true })
    plan(id === from || id === to ? { from: to, to: from } : { from, to, [slot]: id })
    panelBox.querySelector<HTMLElement>(`[data-slot='${slot}']`)?.focus({ preventScroll: true })
  }

  function askFor(slot: 'from' | 'to') {
    search.show(!coarse.matches, null, undefined, {
      words: slot === 'from' ? tr`From where to ${called(trip.to)}?` : tr`Where to from ${called(trip.from)}?`, now: trip[slot],
      // What is only a region or a picture in the sky has no place to go to.
      fits: (id) => isNumbered(id) || isListed(id) || info(id as BodyId) !== undefined,
      answer: (id) => setEnd(slot, id),
    })
  }

  function setPace(pace: Pace) {
    trip.pace = pace
    render()
    sayRoute()
  }
  /** The whole sentence, for whoever does not see that the answer is another one. */
  const sayRoute = () => void speak(panelBox.ariaLabel!)

  /** Somebody goes along the way by hand. */
  function slideTo(at: number) {
    trip.goes = false
    trip.at = at
    moveScale()
    refreshCard()
    tellScale()
  }
  function travel(dt: number) {
    if (!trip.goes) return
    if (layout !== 'wide') return void (trip.goes = false)
    trip.at = Math.min(1, trip.at + dt / TRAVEL_SECONDS)
    if (trip.at < 1) return
    trip.goes = false
    sound.play('arrive')
    speak(tr('You have arrived.'))
    refreshCard()
  }

  /** When the way is shortest and longest, for each two that somebody has asked about. */
  const spans = new Map<string, Span>()
  const spanOf = ({ from, to }: Ends) => [from, to].sort().join(' ')
  let seeking: { of: string; steps: Generator<void, Span> } | null = null
  /** Looks for that, for so many milliseconds of a frame. */
  function seek(ms: number) {
    const of = spanOf(trip)
    if (spans.has(of)) return
    if (seeking?.of !== of) seeking = { of, steps: extremes({ ...trip }, now(), system) }
    const until = performance.now() + ms
    while (performance.now() < until) {
      const { done, value } = seeking.steps.next()
      if (!done) continue
      spans.set(of, value)
      seeking = null
      return refreshCard()
    }
  }

  const endsNow = () => routeEnds().map((id) => ({ at: system.position(id, t), radius: outlineOf(id) })) as [End, End]
  /** The room for a route: what nothing covers, without what the names at its ends need, px. */
  function routeRoom() {
    const narrow = area.width < 600
    return { width: Math.max(60, area.width - (narrow ? 120 : 260)), height: Math.max(60, area.height - (narrow ? 84 : 120)), window: innerHeight }
  }
  /** The view as it was made for a route last, to see whether it still fits. */
  const aimed = { t: 0, width: 0, height: 0 }
  /** How fast time may run before both ends would leave every view that is made for one moment, seconds per second. */
  const hurries = () => Math.abs(rate()) >= (baseOf(trip, t, system) === 'sun' ? DAY : 3600)
  /** Goes to where both ends are in view. With `stays`, it keeps looking in the same direction. While they race around, all places that they come to are in view. */
  function aim(stays = false) {
    const both = endsNow()
    const base = baseOf(trip, t, system)
    const center = system.position(base, t)
    const flat = camera.mode !== 'free'
    const room = routeRoom()
    const pose = flat || stays ? camera.goal : poseFor(both[0].at, both[1].at, room.height > room.width)
    const reach = Math.max(...both.map(({ at }) => length(sub(at, center)))) * 1.05
    const { middle, height } = hurries() && reach ? { middle: center, height: (2 * reach * innerHeight) / Math.min(room.width, room.height) } : fitEnds(both, pose, room, flat)
    follow(base)
    if (!flat) camera.face(basisOf(pose).forward)
    camera.flyTo(Math.min(height, farthest()), false, sub(middle, center))
    posed = 'route'
    Object.assign(aimed, { t, width: area.width, height: area.height })
  }
  /** As long as nobody has moved the view, both ends stay in it when time runs or something opens beside it. */
  function keepRoute() {
    if (posed !== 'route' || !planning() || voyage || camera.travels || (camera.mode === 'free' && !camera.perspective)) return
    const same = Math.abs(area.width - aimed.width) + Math.abs(area.height - aimed.height) < 2
    // Where there is no room for both, another try would end the same way.
    if (same && Math.abs(t - aimed.t) < 0.01) return
    const view = { middle: add(targetPosition(), camera.offset), height: camera.height }
    const spots = endsNow().map((end) => seen(end, view, camera.basis(), innerHeight, camera.mode !== 'free'))
    const [a, b] = spots
    const isIn = (s: typeof a) => s !== null && Math.abs(s.x) + s.r < area.width / 2 - 24 && Math.abs(s.y) + s.r < area.height / 2 - 16
    const room = routeRoom()
    const small = !hurries() && a && b && Math.max((Math.abs(a.x - b.x) + a.r + b.r) / room.width, (Math.abs(a.y - b.y) + a.r + b.r) / room.height) < 0.35
    // Only another date gets another direction, and not time that runs quickly.
    if (!isIn(a) || !isIn(b) || small) aim(Math.abs(t - aimed.t) < 30 + Math.abs(rate()) / DAY)
  }

  /** The places on the line at the lower edge: both ends, and the orbits that it crosses. */
  function routeMarks(): Mark[] {
    const orbits = crossings(trip, t, system).map(({ id, at }) => ({ name: tr`Orbit of ${called(id)}`, km: at }))
    if (isDeep(trip.from) || isDeep(trip.to)) orbits.length = 0
    return [{ name: info(trip.to).name, km: 1, end: true }, { name: info(trip.from).name, km: 0, end: true }, ...orbits]
  }
  /** Whether the line at the lower edge shows the route just now, instead of sizes. */
  let strip = false
  /** Only where there is room for it. On a phone, the ruler stays. */
  function setStrip() {
    const wanted = planning() && layout === 'wide' && !voyage
    if (wanted) {
      if (strip) gauge.move(routeMarks())
      else gauge.follow(routeMarks(), tr('Where you are on the way'), slideTo)
    } else if (strip && !ride) gauge.follow(null)
    strip = wanted
  }

  /** How far somebody has come, in words. */
  function placeOnWay() {
    if (trip.at >= 1) return tr('You have arrived.')
    const through = inTheWay(trip, t, system)
    if (through) return tr`The line leads through ${called(through)}.`
    const edge = orbitsAt(trip, t, system)
    if (edge) {
      // Rounded up, or the last orbit would be beyond it.
      const size = 10 ** Math.floor(Math.log10(edge.share * 100))
      const share = sig(Math.ceil((edge.share * 100) / size) * size, 1)
      return edge.first ? tr`The line crosses orbits of planets only in the first ${share}% of the way.` : tr`The line crosses orbits of planets only in the last ${share}% of the way.`
    }
    if (isDeep(trip.from) || isDeep(trip.to)) return tr('Nothing but space in between.')
    const all = crossings(trip, t, system)
    const [last, next] = [all.findLast(({ at }) => at <= trip.at), all.find(({ at }) => at > trip.at)]
    if (last && next) return last.id === next.id ? tr`Inside the orbit of ${called(last.id)}.` : tr`Between the orbits of ${called(last.id)} and ${called(next.id)}.`
    if (next) return tr`Next is the orbit of ${called(next.id)}.`
    return last ? tr`Past the orbit of ${called(last.id)}.` : tr('Nothing but space in between.')
  }

  /** When the way is shortest and longest, and where between the two it is now. */
  function reachOfWay() {
    const el = node('div', 'reach')
    /** Where the way is now among all its lengths, and where it was today. */
    const [mark, tick] = [node('i'), node('i', 'tick')]
    const back = button(tr('Today'), () => lead(goNow), 'today')
    /** To another date, and the whole way stays in view. */
    function lead(go: () => void) {
      if (guide) guide.dated = true
      go()
      if (posed === 'route') aim()
      sound.play('go')
      sayTime()
      refreshCard()
      sayRoute()
    }
    let shown: Span | undefined
    let buttons: { el: HTMLButtonElement; at: number }[] = []
    const say = (text: string) => el.replaceChildren(node('p', 'note', text))
    function draw() {
      buttons = []
      if (!shown) return say(tr('Looking for the closest and farthest dates'))
      if (shown === 'still') return say(tr('The distance hardly changes within a lifetime.'))
      if (shown === 'fast') return say(tr('The distance changes within hours or days.'))
      if (shown === 'gone') return say(tr`Closest and farthest are unknown, because the data ends on ${dayOf(Math.min(...[trip.from, trip.to].map((id) => system.span(id).end)))}.`)
      const { near, far, end } = shown
      const way = (name: string, { t: at, km }: Extreme) => {
        const b = button('', () => lead(() => goToDate(at)), 'extreme')
        b.append(node('b', '', name), node('small', '', formatKm(km, 4)), node('time', '', shortDay(at)))
        buttons.push({ el: b, at })
        return b
      }
      el.replaceChildren(node('div', 'rail', back, tick, mark), way(tr('Closest'), near), node('p', 'note', end > RANGE.end - 2 ? tr('From today to the end of 2099.') : tr`From today to ${shortDay(end)}.`), way(tr('Farthest'), far))
    }
    return {
      el,
      update() {
        const found = spans.get(spanOf(trip))
        if (found !== shown || !el.firstChild) {
          shown = found
          draw()
        }
        if (!shown || typeof shown === 'string') return
        const { near, far } = shown
        const shareAt = (t: number) => (wayKm(trip, t, system) - near.km) / (far.km - near.km)
        const [share, before] = [shareAt(t), shareAt(now())]
        mark.hidden = share < -0.01 || share > 1.01
        // Before today, the way can be longer or shorter than it will be.
        for (const [part, at] of [[mark, share], [tick, before], [back, before]] as const) part.style.setProperty('--at', Math.max(0, Math.min(1, at)).toFixed(3))
        for (const b of buttons) b.el.ariaPressed = String(Math.abs(t - b.at) < 1)
        back.ariaPressed = String(Math.abs(t - now()) < 1)
      },
    }
  }

  /** So long for so many km. Light needs as many years as there are light-years, so there it is the same number. */
  const takesFor = (km: number, digits: number, pace = trip.pace) => formatWay(km / pace.kmS, digits, pace.id === 'light' ? 4 : 3)

  /** The large sentence, whose underlined words are what somebody can change. */
  function routeCard(far: HTMLElement, act: (...some: HTMLElement[]) => HTMLElement): Content {
    const name = node('h1', 'route')
    const took = node('span', 'took')
    const speeds = speedsPart()
    const asks = { pace: [tr('How fast?'), () => unfold(speeds.fold)], from: [tr('From where?'), () => askFor('from')], to: [tr('Where to?'), () => askFor('to')] } as const
    for (const part of sentence(trip, trip.pace.verb, '…')) {
      if (typeof part === 'string') name.append(part)
      else if (part.slot === 'takes') name.append(took)
      else {
        const [asked, go] = asks[part.slot]
        const word = button(part.text, go, 'word')
        // Beside its name, or a screen reader would read the questions as parts of the sentence.
        word.setAttribute('aria-description', asked)
        word.dataset.slot = part.slot
        if (part.slot !== 'pace') word.ariaHasPopup = 'dialog'
        name.append(word)
      }
    }
    const reach = reachOfWay()
    const start = mainButton('play', tr('Travel'), () => {
      if (trip.at >= 1) trip.at = 0
      trip.goes = !trip.goes
      sound.play(trip.goes ? 'play' : 'pause')
      refreshCard()
    }, 'travel go')
    const swap = mainButton('swap', tr('Swap'), () => {
      plan({ from: trip.to, to: trip.from })
      panelBox.querySelector<HTMLElement>('.swap')?.focus({ preventScroll: true })
    }, 'swap')
    return {
      head: [name], first: [far, reach.el, act(...(layout === 'wide' ? [start] : []), swap)], rest: speeds.content,
      update() {
        const [km, digits] = [wayKm(trip, t, system), digitsOfWay(trip, t, system)]
        const takes = (share = 1) => takesFor(km * share, digits)
        if (took.textContent !== takes()) {
          took.textContent = takes()
          panelBox.ariaLabel = name.textContent!.replaceAll('\n', ' ')
          // Each part has a line of its own, and the longest one decides how large all are.
          name.style.setProperty('--chars', String(Math.max(...name.textContent!.split('\n').map((line) => line.length))))
        }
        reach.update()
        speeds.update()
        const icon = trip.goes ? 'pause' : 'play'
        if (start.dataset.icon !== icon) setIcon(start, icon)
        set(start.querySelector('span')!, trip.goes ? tr('Pause') : trip.at >= 1 ? tr('Start over') : tr('Travel'))
        const at = along()
        if (!at) {
          const earths = earthsBetween(trip, t, system)
          return tell(far, tr`${formatKm(km, digits)} in a straight line, if nothing moved.`, earths === null ? '' : earths === 1 ? tr('One Earth would fit in between.') : tr`${formatCount(earths, Math.min(digits, 4))} Earths would fit in between.`)
        }
        const [past, left] = [at, 1 - at].map((share) => formatKm(km * share, Math.min(digits, 3)))
        if (at >= 1) return tell(far, placeOnWay(), tr`${takes()} ${trip.pace.tail}: ${past} done.`)
        tell(far, tr`${takes(at)} ${trip.pace.tail}: ${past} done, ${left} to go.`, trip.goes ? tr`${takes()} in ${TRAVEL_SECONDS} seconds.` : placeOnWay())
      },
    }
  }

  // ---- guided tours -----------------------------------------------------------------------
  function startGuide(of: Guide) {
    if (of.ages && !isReady()) return loadAges(() => startGuide(of))
    if (!smallMoons) return later(() => startGuide(of))
    begin(of)
  }

  function begin(of: Guide) {
    if (of === BASICS) isNew = false
    leave()
    passBy()
    letGoAt(now())
    // Before the tour begins, or the end of the years would end it, too.
    goNow()
    guide = stopOf(of, 0)
    leaveRow(null)
    camera.setMode(of.mode)
    visit(0)
  }

  function stopOf(of: Guide, step: number): NonNullable<typeof guide> {
    const { about = null } = of.stops[step]
    const [edge, chart, whole] = [borderOf(about ?? ''), figureOf(about ?? ''), vistaOf(about ?? '')]
    return { of, step, body: edge || chart || whole ? null : (about as BodyId | null), border: edge?.id ?? null, figure: chart?.id ?? null, vista: whole?.id ?? null }
  }

  /** From the side: along the plane in which Earth circles the Sun. */
  const LEVEL = unit([ROW_BASIS.forward[0], ROW_BASIS.forward[1], 0])

  /** Goes to a stop, and back to it when a card that was open in between is closed. */
  function visit(step: number) {
    const { of } = guide!
    const { view, passes, apart, pace, level } = of.stops[step]
    // After a stop with a way to look of its own, the next one has that of the tour again.
    const mode = of.stops[step].mode ?? (of.stops[guide!.step].mode ? of.mode : undefined)
    leave()
    slowAgain()
    if (!of.ages) endAges()
    guide = stopOf(of, step)
    const [chart, whole] = [figureOf(guide.figure ?? ''), vistaOf(guide.vista ?? '')]
    endFlash()
    const { years, sky: fromSun, ly } = of.stops[step]
    if (years !== undefined) {
      beginAges()
      const epoch = epochs.find((e) => e.years === years)
      if (chart) seeFigure(chart.id, { kind: 'guide' })
      else {
        leaveRow(null)
        sound.play('go')
        letGo()
        open({ kind: 'guide' })
        if (fromSun) lookOut(epoch && unit(sky.positionOf(epoch.star, now() + years * 365.25)))
        else lookAround(ly)
      }
      return passTo(years, epoch)
    }
    if (mode === 'row') return lineUp({ kind: 'guide' })
    if (mode && row) usual = mode
    else if (mode) camera.setMode(mode)
    if (chart) return apart ? pullApart(chart.id, { kind: 'guide' }) : seeFigure(chart.id, { kind: 'guide' })
    if (whole) return overlook(whole, { kind: 'guide' })
    if (of.probe) return watch(of.probe, flightOf(of.probe).find((m) => m.near === passes)!, { kind: 'guide' })
    if (guide.body && !system.exists(guide.body, t)) goNow()
    const at = view?.center ?? guide.body!
    around(view ? view.km(system, t) : viewKm(at), { kind: 'guide' }, at)
    if (level) camera.face(LEVEL)
    if (!pace || calm()) return
    paused = false
    gear = gearFor(pace)
  }

  /** The fast time of a stop ends with it. */
  function slowAgain() {
    if (!guide?.of.stops[guide.step].pace) return
    // Whoever has picked a date there keeps it.
    if (!guide.dated) return goNow()
    gear = 1
    paused = false
  }

  function endGuide() {
    forGood(leave)
    if (guide?.of.ages) {
      // The timeline stays, for whoever wants to go on alone.
      guide = null
      open({ kind: 'vista', id: 'ages' })
      return hint(MARKS)
    }
    guide = null
    goNow()
    camera.setMode('free')
    overview()
    hint(tr('More tours are in the menu.'))
  }

  /** The card of whatever has a name. */
  function cardOf(id: LabelId | GroupId | FigureId | VistaId): Card {
    const [region, craft, edge] = [groupOf(id), orbitOf(id), borderOf(id)]
    if (region) return { kind: 'group', id: region.id }
    if (craft) return { kind: system.exists(craft.of, t) ? 'body' : ringOf(craft, t, system) ? 'orbit' : 'absent', id: craft.of }
    if (edge) return { kind: 'border', id: edge.id }
    if (ringPartOf(id)) return { kind: 'ring', id: id as RingId }
    if (fiveOf(id)) return { kind: 'five', id: id as FiveId }
    if (vistaOf(id)) return { kind: 'vista', id: id as VistaId }
    if (traceOf(id)) return { kind: 'vista', id: 'galaxy' }
    if (figureOf(id)) return { kind: 'figure', id: id as FigureId }
    return { kind: system.exists(id as BodyId, t) ? 'body' : 'absent', id: id as BodyId }
  }

  /** Goes so far out that everything of a kind is in view. */
  function overlook({ viewKm, middle, ahead }: Vista, card: Subject) {
    around(viewKm, card, 'sun', middle)
    if (camera.mode === 'free' && ahead) camera.face(ahead)
  }

  /** Goes to whatever has a name. */
  function choose(id: LabelId | GroupId | FigureId | VistaId) {
    // Until now, a star from the search was only a line of a list.
    if (needsNames(id)) return whenNamed(id, () => choose(id))
    catalog?.known(id)
    today(id)
    satellites.known(id)
    const card = cardOf(id)
    // The circle around the Sun has no card of its own. Somebody who points at it is already there, and the card of the galaxy tells about it.
    if (traceOf(id) && !vistaOf(id)) {
      tellOf(card)
      return boxed() ? setStand('whole') : undefined
    }
    if (card.kind === 'vista') return card.id === 'ages' ? openAges() : overlook(vistaOf(card.id)!, card)
    if (card.kind === 'figure') return seeFigure(card.id)
    if (card.kind === 'group') return around(groupOf(card.id)!.viewKm, card)
    if (card.kind === 'border') {
      if (!smallMoons && LATE.has(card.id)) return later(() => choose(id))
      const { unit, view, planet } = borderOf(card.id)!
      return around(unit * view, card, planet)
    }
    if (card.kind === 'ring') return around(ringPartOf(card.id)!.to * 2.6, card, ringPartOf(card.id)!.planet)
    if (card.kind === 'five') {
      const { viewKm, bodies, of } = fiveOf(card.id)!
      around(viewKm, card, bodies[0])
      if (camera.mode === 'free') camera.face(alongPair(`${of}-l1`))
      return
    }
    if (card.kind === 'orbit') return around(viewKm('earth'), card, 'earth')
    enter(card.id)
  }

  /** On a narrow screen, a constellation seen from Earth needs a wider look. Most are smaller than the usual one. */
  function fovFor(f: Figure, { width, height }: ReturnType<typeof freeArea>) {
    const need = Math.tan(Math.min(1.2, shapeNow(f).reach * 1.1)) / (Math.min(width, height) / innerHeight)
    return Math.max(FOV, Math.min(1.9, 2 * Math.atan(need)))
  }

  // ---- constellations ---------------------------------------------------------------------
  /** Whether the eye is so close to the Sun that the figures look as they do from Earth. */
  const fromHome = () => camera.perspective && length(eyeInSpace()) < 0.05 * LY_KM

  /** The same while its stars drift apart. */
  const drifted = new Map<FigureId, { t: number; shape: ReturnType<typeof shapeOf> }>()
  function shapeNow(f: Figure) {
    if (!ages) return shapeOf(f, table)
    let known = drifted.get(f.id)
    if (!known || Math.abs(known.t - t) > 1e-3 * Math.abs(t) + 1e5) drifted.set(f.id, known = { t, shape: shapeAt(f, (star) => scale(sky.positionOf(star, t), 1 / LY_KM)) })
    return known.shape
  }

  /** How somebody sees a constellation: as from Earth, from between the stars, or not at all, because they look at something else. */
  type Look = 'home' | 'apart' | 'away'
  /** Where the camera is going with a constellation. The card says so from the start. */
  let bound: Look | null = null
  /** A constellation pulled apart, or a route as a whole, and not touched since. */
  let posed: FigureId | 'route' | null = null
  function lookAt(f: Figure): Look {
    if (bound && camera.travels) return bound
    if (!fromHome()) return amongStars() < 0.05 ? 'away' : 'apart'
    const [x, y, ahead] = toView(shapeNow(f).toward, [0, 0, 0], camera.basis())
    return ahead > 0 && Math.abs(y) < ahead * camera.tan && Math.abs(x) * innerHeight < ahead * camera.tan * innerWidth ? 'home' : 'away'
  }

  function toFigure(card: Subject, look: Look) {
    leave()
    leaveRow(null)
    sound.play('go')
    endRide()
    letGo()
    open(card)
    bound = look
  }

  /** The whole Earth, from above the museum. Time goes on as it does, or the city would be gone in a moment. */
  function seeEnterprise() {
    around(viewKm('earth'), { kind: 'enterprise' }, 'earth')
    // A flash sets the pace of its own light.
    if (!flash) gear = 1
    camera.setMode('free')
    faceNewYork()
    camera.flyTo(viewKm('earth') * tallness())
  }

  const faceNewYork = () => camera.face(scale(towardNewYork(t, system), -1))

  /** From just above the ground of Earth, in its direction. */
  function seeFigure(id: FigureId, card: Subject = { kind: 'figure', id }) {
    const { toward } = shapeNow(figureOf(id)!)
    toFigure(card, 'home')
    if (camera.mode !== 'free') camera.setMode('free')
    // There is no place for Earth at other times.
    follow(ages ? 'sun' : 'earth')
    camera.face(toward)
    const above = ages ? HOME_KM : 6 * radiusOf('earth')
    camera.flyTo(2 * TAN * above, false, scale(toward, 2 * above))
    refreshCard()
  }

  /** From the side, so that the Sun and all of its stars are in view: next to each other on a wide screen, above each other on a tall one. */
  function pullApart(id: FigureId, card: Subject = { kind: 'figure', id }) {
    toFigure(card, 'apart')
    // The way there needs an eye, and a map has none.
    if (!camera.perspective) camera.look(camera.yaw, camera.pitch)
    stepAside(id, 6)
    refreshCard()
    // The words for this side can take more room, and every star has to stay clear of them.
    measure()
    stepAside(id, 6)
  }

  function stepAside(id: FigureId, seconds: number) {
    const { width, height } = freeArea()
    const { yaw, pitch, at, height: km } = sideOf(figureOf(id)!, table, width / innerHeight, height / innerHeight)
    // The turn goes around the middle of the figure, and by the shorter way.
    camera.setReach(length(at))
    follow('sun')
    camera.circle(camera.yaw + Math.atan2(Math.sin(yaw - camera.yaw), Math.cos(yaw - camera.yaw)), pitch, at, km, seconds)
    posed = id
  }

  // ---- millions of years ------------------------------------------------------------------
  /** How far the camera is from the Sun while it looks at the sky from there, km. The stars are thousands of times farther away. */
  const HOME_KM = 1e9
  const SKY_FOV = 1.25
  /** The view of the closest stars, light-years, and that of a star that passes the Sun, with some room around both. */
  const AMONG_LY = 120
  const passView = ({ value }: Epoch) => Math.max(1.5, 6 * value)
  /** So many seconds take the years between two moments. */
  const PASSAGE_SECONDS = 4
  /** Somebody has asked for the sky of the Sun, so no moment leads away from there. */
  let stays = false
  const MARKS = tr('Yellow marks: a star passes the Sun. White marks: another star is the brightest one.')
  let epochs: Epoch[] = []
  /** The star that the card speaks of, and its number. */
  let hero: BodyId | null = null
  let heroic: number | undefined
  /** The number of that star. In the sky of the Sun, it is the brightest one, if nothing else happens. */
  function heroNow() {
    const epoch = passage?.epoch ?? epochNow()
    if (epoch) return epoch.star
    const star = fromHome() && !passage ? brightestAt(faint.paces!.moments, yearsNow()) : -1
    return star < 0 ? undefined : star
  }
  function meetHero() {
    const star = heroNow()
    if (star === heroic) return
    heroic = star
    hero = null
    if (star === undefined) return
    const place = sky.faintAt(star)
    if (place === undefined) hero = catalog!.at(star) ?? null
    else faint.bring(place).then((id) => { if (heroic === star) hero = id }, () => {})
  }
  const yearsNow = () => (t - now()) / 365.25
  /** A moment lasts for so many years before and after it. */
  const spanAt = (years: number) => Math.max(3000, Math.abs(years) * 0.004)
  /** The moment on the screen, if there is one. */
  const epochNow = () => {
    const years = yearsNow()
    return epochs.filter((e) => Math.abs(e.years - years) < spanAt(years)).sort((a, b) => Math.abs(a.years - years) - Math.abs(b.years - years))[0] as Epoch | undefined
  }
  const loadAges = (go: () => void) => wait(go, tr('Loading how the stars move'), () => Promise.all([faint.bringMotion(), loadCatalog()]).then(() => {}, () => {}), () => faint.moves && catalog !== null, () => NO_FAINT)
  const isReady = () => faint.moves && catalog !== null
  /** From now on, time runs among the stars. */
  function beginAges() {
    if (ages) return
    if (!epochs.length) {
      epochs = epochsOf(faint.paces!.moments, (star) => { const id = catalog!.at(star); return id ? info(id).name : '' })
      timeline.mark(epochs)
    }
    passBy()
    endFlash()
    voyage = slowdown = null
    waiting = false
    ages = true
    sky.travel(true)
    belts.hide()
    smallMoons?.hide()
    satellites.hide()
    // The curves of some planets end years after those of their moons, so not even the first frame may ask for them.
    cast = [info('sun')]
    stays = false
    // What the view went along with has no place there.
    if (!isAgeless(target)) follow('sun')
    // Between the stars, less than that hardly moves anything.
    gear = figure() ? 3 : 4
    t = now()
    document.documentElement.classList.add('ages')
    // Whoever only listens hears the flag with the name, too.
    panelBox.setAttribute('aria-describedby', 'words light year')
    menu.renew()
    measure()
    timeline.measure()
  }
  /** Back to the present, with all the planets. `next` is whether something else comes at once. Otherwise, that would be a step of its own for the way back. */
  function endAges(next = false) {
    if (!ages) return
    forgetWords()
    ages = false
    sky.travel(false)
    endPassage()
    timeline.rest()
    if (hintBox.textContent === MARKS) hint()
    hero = null
    heroic = undefined
    gear = 1
    paused = false
    t = now()
    if (panel?.kind === 'vista' && panel.id === 'ages') panel = null
    if (guide?.of.ages) guide = null
    if (panel?.kind === 'guide' && !guide) panel = null
    document.documentElement.classList.remove('ages')
    panelBox.setAttribute('aria-describedby', 'words light')
    menu.renew()
    if (!next) render()
    measure()
  }
  /** Whether something is there at other times, too. */
  const isAgeless = (id: string) => id === 'sun' || id === 'ages' || Boolean(figureOf(id)) || (Boolean(info(id as BodyId)) && isStar(id as BodyId))
  /** Before somebody goes to something that is only there today. */
  function today(id = '') {
    if (!ages || isAgeless(id)) return
    leave()
    endAges(true)
  }
  /** The date so many years from now. */
  const dateOf = (years: number) => Math.max(AGES.start, Math.min(AGES.end, now() + years * 365.25))

  /** Opens the timeline, where the camera is if that is among the stars. `way` is 1 or -1 if time is to run at once in any case. */
  function openAges(way = 0) {
    if (!isReady()) return loadAges(() => openAges(way))
    leave()
    leaveRow(null)
    sound.play('go')
    const chart = figure()
    letGo()
    const inside = !chart && amongStars() < 3
    beginAges()
    if (!quiet) setStand('part')
    // Stars that move say more than any words. Whoever wants less motion begins with a press on Play.
    paused = calm() && !way
    if (way) gear *= way
    if (chart && fromHome()) return seeFigure(chart.id)
    if (chart) open(null, false)
    // The card of a star says something else at other times.
    if (panel?.kind === 'body' && isStar(panel.id)) render()
    else open({ kind: 'vista', id: 'ages' })
    if (inside || amongStars() > GALAXY_LY / 4) lookAround()
    refreshCard()
    hint(MARKS)
  }
  /** Between the stars, with the Sun in the middle. */
  function lookAround(ly = AMONG_LY) {
    letGo()
    if (camera.mode === 'free' && !camera.perspective) camera.look(camera.yaw, camera.pitch)
    follow('sun')
    camera.flyTo(ly * LY_KM * tallness())
  }
  /** The night sky as it is from the Sun: toward the star that the card speaks of, or in another direction. */
  function lookOut(toward?: Vec3) {
    const { forward, right } = camera.basis()
    const star = epochNow()?.star ?? brightestAt(faint.paces!.moments, yearsNow())
    toward ??= star < 0 ? unit(add(forward, scale(right, 0.3))) : unit(sky.positionOf(star, t))
    letGo()
    if (camera.mode !== 'free') camera.setMode('free')
    follow('sun')
    camera.face(toward)
    // A little aside, because the way there must not lead through the Sun.
    camera.flyTo(2 * TAN * HOME_KM, false, add(scale(toward, 2 * HOME_KM), scale(unit(cross(toward, [0, 0, 1])), HOME_KM / 2)))
  }
  /** Somebody goes on alone. The stop of a tour is about one moment only, so its text gives way, and a button leads back to it. */
  function leaveStop() {
    forgetWords()
    if (panel?.kind !== 'guide' || !guide?.of.ages) return
    open(guide.figure ? { kind: 'figure', id: guide.figure } : { kind: 'vista', id: 'ages' }, false)
  }
  function endPassage() {
    passage = timeline.goal = null
  }
  /** Through the years to another place on the timeline. */
  function passTo(years: number, epoch?: Epoch) {
    if (calm() || Math.abs(spotOf(years) - spotOf(yearsNow())) < 1e-3) {
      endPassage()
      t = dateOf(years)
    } else passage = { from: spotOf(yearsNow()), to: spotOf(years), seconds: 0, epoch }
    timeline.goal = passage && years
    paused = true
    // It stands there because it has arrived. That is no pause worth a word.
    heard.pace = tr('Paused')
    showStates()
  }
  /** To a moment, and to where it can be seen: a star that passes from beside the Sun, and the brightest one of the sky from the Sun itself. */
  function goToEpoch(e: Epoch) {
    leave()
    sound.play('go')
    if (panel?.kind !== 'vista' || panel.id !== 'ages') open({ kind: 'vista', id: 'ages' }, false)
    if (e.kind === 'peak' || (stays && fromHome())) lookOut(unit(sky.positionOf(e.star, now() + e.years * 365.25)))
    else lookAround(passView(e))
    passTo(e.years, e)
  }
  /** To the closest of all. */
  function toPass() {
    if (!isReady()) return loadAges(toPass)
    if (!ages) openAges()
    goToEpoch(epochs.filter(({ kind }) => kind === 'pass').reduce((a, b) => (b.value < a.value ? b : a)))
  }
  /** What somebody asks for with the line of the years. */
  function pickYears(years: number, mark?: Epoch) {
    if (!ages) return
    if (mark) return goToEpoch(mark)
    leaveStop()
    endPassage()
    paused = true
    // From today, Play leads into the future.
    if (!years) gear = Math.abs(gear)
    t = dateOf(years)
    showStates()
  }
  const timeline = new Timeline<Epoch>($('#ages'), pickYears, () => sound.play('notch', 3), (el) => (el ? showTip(el) : hideTip()))

  /** Somebody who has stopped the years at today can set out. Whoever only passes by does not need to know how. */
  const setsOut = () => paused && !passage && Math.abs(yearsNow()) < SOON
  /** So many seconds it takes to read one or two lines. */
  const GLANCE = 3
  /** Whether what is true for so many years stays long enough to be read, or words would flicker while time runs. */
  const lasts = (years: number) => !passage && (paused || years * YEAR > GLANCE * speeds()[Math.abs(gear) - 1][0])
  /**
   * What stands below the name. The stylesheet has room for two lines, on a phone as well, so that nothing moves while
   * time runs. That all of it is calculated is said by the flag.
   */
  function agesText() {
    const [years, epoch] = [yearsNow(), epochNow()]
    if (setsOut()) return tr('All stars move, each its own way. Drag the line, or press Play.')
    if (epoch && lasts(2 * spanAt(years))) return epoch.says
    const { moments } = faint.paces!
    // Close to today, the stars around us count more than those of the sky.
    if (!lasts(reignAt(moments, years)) || (!paused && Math.abs(years) < 200_000)) return tr('All stars move, each its own way.')
    const star = brightestAt(moments, years)
    if (star < 0) return tr('Which star is the brightest in the sky by then is not known well enough.')
    const name = epochs.find((e) => e.star === star)?.name || nameOfStar(star)
    return name ? tr`Brightest star in the sky: ${name}.` : tr('The brightest star in the sky has no name.')
  }
  function nameOfStar(star: number) {
    if (star >= table.count) return faint.paces!.moments.names[star] ?? ''
    const id = catalog!.at(star)
    return id ? info(id).name : ''
  }

  // ---- the planets side by side -----------------------------------------------------------
  /** Where they stand, as long as the view shows them. */
  let row: Row | null = null
  /** While the row forms, the others move in from further out and all turn from where they were seen before. `from` is the planet that was in view. */
  let opening: { from: BodyId | null; yaw: number; pitch: number; seconds: number } = { from: null, yaw: 0, pitch: 0, seconds: Infinity }
  /** One after the other sets off, this many seconds apart, and brakes for so many. */
  const [LATER, BRAKES] = [0.075, 1]
  /** How somebody looked at space before, to go back to that. */
  let usual: Mode = 'free'
  /** On a small phone the row stands upright a little earlier, because the names of the small planets need the room beside it. */
  const tall = (): boolean => area.height > area.width * (area.width < 500 ? 0.6 : 1)
  /** From a planet of the row to its name, and how high a line of names is, px. */
  const [NAME_GAP, NAME_ROOM] = [8, 22]
  /** How many px for a km the row would get in a part of the screen. */
  function rowSize({ width, height }: { width: number; height: number }) {
    const { down, long, wide } = row ?? rowOf(false, system, t)
    return down ? Math.min((width - 2 * NAME_GAP) / wide, height / long) : Math.min(width / long, (height - 4 * NAME_ROOM) / wide)
  }
  const rowHeight = ({ down, long, wide }: Row) => {
    const [width, height] = down ? [wide / (area.width - 2 * NAME_GAP), long / area.height] : [long / area.width, wide / (area.height - 4 * NAME_ROOM)]
    return innerHeight * Math.max(width, height)
  }

  /** Says what is true about the row and what is not. */
  function rowText() {
    // Before it stands, about as long as it will be then.
    const height = row ? (fitted ?? camera.height) : 4e5
    const screen = (height * (row?.down ?? tall() ? innerHeight : innerWidth)) / innerHeight
    const screens = (id: BodyId) => sig(system.distance(id, 'sun', t) / screen, 2)
    return tr`True sizes and tilts, without the faintest rings. Earth would be ${screens('earth')} screens from the Sun, Neptune ${screens('neptune')}. Many look for Pluto. Eris is almost as wide.`
  }

  /** `card` is the stop of a tour that shows the row. Every other tour ends here. */
  function lineUp(card: Subject | null = null) {
    leave()
    today()
    passBy()
    if (!row) {
      if (!quiet) setStand('part')
      sound.play('go', 5)
      letGo()
      endFlash()
      if (!card) {
        slowAgain()
        guide = null
      }
      // From a tour, the way back leads to its view, and not to one that a stop has shown.
      usual = card ? guide!.of.mode : camera.mode
      const from = info(target as BodyId).parent ?? (target as BodyId)
      const [x, y] = toView(add(targetPosition(), camera.offset), system.position(from, t), camera.basis())
      const { yaw, pitch, height } = camera
      const seen = Math.max((Math.abs(x) * innerHeight) / innerWidth, Math.abs(y)) < height / 2
      // The words and the controls take room from the row, so they have to be measured first.
      camera.mode = 'row'
      sheet = null
      open(card, false)
      row = rowOf(tall(), system, t)
      area = freeArea()
      // Ahead of the first frame in which they are large enough to need one.
      for (const { id } of ROW) scene.need(id, 2)
      // A planet on the screen stays in its place, and the others come to it. Without one, or from so far out that
      // nothing would be seen for seconds, the whole row comes closer.
      const far = rowHeight(row) * 4
      const at = seen && height < far ? row.places.get(from) : undefined
      opening = { from: at ? from : null, yaw: shortest(yaw - POSES.row.yaw), pitch: pitch - POSES.row.pitch, seconds: calm() ? Infinity : 0 }
      target = 'sun'
      if (at) camera.restore('row', 0, 0, height, add(at, add(scale(ROW_BASIS.right, x), scale(ROW_BASIS.up, y))))
      else camera.restore('row', 0, 0, far, [0, 0, 0])
    }
    fitted = 0
    fitRow()
  }

  /**
   * Back to space. Whatever stands in the row keeps its place on the screen when it is picked. On the way to anything
   * else, the huge Sun would sweep across the screen, so the view starts from where the Sun is only a point.
   */
  function leaveRow(to: BodyId | null) {
    if (!row) return
    const planet = to && (info(to).parent ?? to)
    const at = planet && row.places.get(planet)
    target = at ? planet : 'sun'
    if (at) camera.offset = sub(camera.offset, at)
    row = null
    camera.setMode(usual)
    if (at) return
    camera.jump(1e9)
    if (!calm()) canvas.animate([{ opacity: 0 }, { opacity: 1 }], 350)
  }

  /** From the row, a planet is the way to its moons. */
  function enter(id: BodyId) {
    const km = row && systemKm(id)
    if (km) around(km, { kind: 'body', id }, id)
    else select(id)
  }

  /** Height of the view that showed the whole row last, km. Null once somebody has moved it. */
  let fitted: number | null = null
  /** Shows the whole row again if the free part of the screen has changed. */
  function fitRow() {
    if (!row) return
    // A phone that was turned needs the other layout in any case.
    if (row.down !== tall()) fitted = 0
    if (fitted === null) return
    row = rowOf(tall(), system, t)
    labelBox.classList.toggle('down', row.down)
    const height = rowHeight(row)
    if (Math.abs(height / fitted - 1) < 0.003) return
    fitted = height
    camera.flyTo(height)
  }

  // ---- the first flight -------------------------------------------------------------------
  /** Seconds since it began, while it lasts. */
  let tour: number | null = null
  /** How far lines, names, and dots have come in, 0 to 1. The flight goes without them, and they follow with the view of the whole system. */
  let aids = 1
  const AIDS_SECONDS = 2
  /** They wait until the view has risen this far, unless somebody goes elsewhere. */
  const AIDS_KM = 0.02 * OVERVIEW_KM
  const [tourBox, labelBox] = [$('#tour'), $('#labels')]
  const [tourLine, tourMore] = [$('#tour-line'), $('#tour-more')]
  const sunlightTo = (id: BodyId) => formatDuration(system.sunlight(id, t))
  /** What it says from which second on. */
  const flightLines = ({ arrives, leaves, seconds }: ReturnType<typeof firstFlight>): [number, string][] => [
    [0, tr('The Sun. Its light starts here, and so do we.')],
    [leaves.sun, tr('Faster than light. Nothing real can do that.')],
    [arrives.earth - 0.8, tr`Earth. Sunlight needs ${sunlightTo('earth')} to get here.`],
    // Only the speed, up to Jupiter.
    [leaves.earth, ''],
    [arrives.jupiter - 0.8, tr`Jupiter. Sunlight needs ${sunlightTo('jupiter')}.`],
    [arrives.saturn - 0.8, tr`Saturn. Sunlight needs ${sunlightTo('saturn')}.`],
    [leaves.saturn, tr`And then almost nothing, for billions of ${us ? KM : tr('kilometers')}.`],
    [arrives.pluto - 0.8, tr`Pluto. Sunlight needs ${sunlightTo('pluto')} to get here.`],
    [seconds, ''],
  ]
  /** The same without any motion, over the view of the whole system. */
  const stillLines = (): [number, string][] => [
    [0, tr('The solar system, at its true size.')],
    [5, tr('The Sun, the planets, and hundreds of moons are here. They are only too small to see.')],
    [11, tr`Sunlight reaches Earth in ${sunlightTo('earth')}, and Pluto in ${sunlightTo('pluto')}.`],
    [17, ''],
  ]

  /** Its sound begins so many seconds before the flight arrives, and before it leaves. */
  const [SWELLS, LIFTS] = [0.9, 0.25]

  function startTour() {
    leave()
    endAges()
    // The date stays, but in faster time the planets would run away from the flight.
    gear = 1
    slowdown = null
    guide = null
    endFlash()
    overview()
    seeAll()
    // While it runs, the address stays as it is. The way back leads to where somebody was before.
    renderCard()
    tour = 0
    document.body.classList.add('touring')
    // The names on the way are no controls, so Skip is the first one.
    labelBox.inert = true
    tourBox.hidden = false
  }

  function stopTour() {
    if (tour === null) return
    tour = null
    document.body.classList.remove('touring')
    watchBack()
    showBar()
    labelBox.inert = false
    const inside = tourBox.contains(document.activeElement)
    tourBox.hidden = true
    // Its button is gone, and the keyboard goes on from the card.
    if (inside) panelBox.focus({ preventScroll: true })
    menu.set('intro', false)
  }

  /** Whether somebody is here for the first time and has not looked at the controls yet. Then the whole system offers to explain them. */
  let isNew = false

  /** From Pluto, the view rises to the whole system. Whoever cuts the flight short is there at once. */
  function endTour(short = true) {
    isNew ||= settings.intro
    stopTour()
    const holder = document.activeElement
    camera.setMode('free')
    quietly(overview)
    // Nobody asked for the card, so it takes the keyboard from nothing.
    if (holder instanceof HTMLButtonElement) holder.focus({ preventScroll: true })
    if (short) seeAll()
    hint(tr('Names, lines, and dots are only markers. '), WELCOME)
  }

  const skip = $('#skip')
  // Not before the click: the controls come back under the finger, and one of them would get the tap.
  skip.addEventListener('click', () => endTour())
  /** Only that button ends the flight, because a tap or a turn of the wheel happens by accident. Everything else points to it. */
  function pointToSkip() {
    const lit = { background: '#fff', color: '#000' }
    skip.animate([lit, calm() ? lit : {}], { duration: 900, easing: 'ease-in' })
  }
  addEventListener('pointerup', (e) => { if (tour !== null && !(e.target as Element).closest?.('button')) pointToSkip() })
  // Before anything else hears of it, and would zoom.
  addEventListener('wheel', (e) => {
    if (tour === null) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (!skip.getAnimations().length) pointToSkip()
  }, { capture: true, passive: false })

  function speedLine(speed: number, km: number) {
    const gone = tr`${formatKm(km, 3)} from Earth`
    return `${speed < C_KM_S ? formatSpeed(speed, 2) : tr`${sig(speed / C_KM_S, 2)} times the speed of light`}, ${gone}`
  }

  function fly(dt: number) {
    const elapsed = (tour! += dt)
    const flight = calm() ? null : firstFlight(system, t, innerWidth / innerHeight)
    const says = flight ? flightLines(flight) : stillLines()
    if (elapsed >= says.at(-1)![0]) return endTour(false)
    const line = says.findLast(([from]) => elapsed >= from)![1]
    if (tourLine.textContent !== line) {
      tourLine.textContent = line
      measure()
    }
    if (!flight) return set(tourMore, '')
    const now = (at: number) => elapsed - dt < at && elapsed >= at
    if (Object.values(flight.arrives).some((at) => now(at - SWELLS))) sound.play('pass')
    if (Object.values(flight.leaves).some((at) => at < flight.seconds && now(at - LIFTS))) sound.play('away')
    const { eye, yaw, pitch, wide, speed } = flight.at(elapsed)
    set(tourMore, speedLine(speed, length(sub(eye, system.position('earth', t)))))
    camera.look(yaw, pitch, FOV * wide)
    camera.setEye(sub(eye, targetPosition()))
    follow(ruler(eye))
    camera.setReach(nearestSurface(eye).km)
    // They come into view within a second, and have to be there by then.
    for (const id of Object.keys(flight.arrives) as BodyId[]) scene.need(id, innerHeight / 4)
    // The first look at a path takes a while. All at once, they would hold up the arrival, so each gets a frame of the empty way after Saturn.
    const next = elapsed > flight.leaves.saturn && MARKED.find(({ id }) => id !== 'sun' && !lines.has(id) && system.exists(id, t))
    if (next) lineOf(next.id).path.at(t, system.anchor(next.id, t), [0, 0, 0], OVERVIEW_KM, false)
  }

  // ---- the free view ----------------------------------------------------------------------
  /** The bodies that matter in the current frame. Most moons are less than a few pixels away from their planet. */
  let cast: Body[] = MARKED

  const toSurface = (id: BodyId, eye: Vec3) => ({ id, km: Math.max(1e-3, length(sub(eye, system.position(id, t))) - outlineOf(id)) })

  /** The nearest surface, which sets the pace of flying. */
  function nearestSurface(eye: Vec3) {
    let best = { id: 'sun' as BodyId, km: Infinity }
    for (const b of cast) {
      if (!system.exists(b.id, t)) continue
      const next = toSurface(b.id, eye)
      if (next.km < best.km) best = next
    }
    return best
  }

  const PLANETS = BODIES.filter((b) => b.kind === 'Planet' || b.id === 'pluto')
  /** The planet closest to a point. */
  const nearestPlanet = (p: Vec3) => PLANETS.map(({ id }) => ({ id, km: length(sub(system.position(id, t), p)) })).reduce((a, b) => (b.km < a.km ? b : a))

  /** Travel along with whatever rules this part of space, so that a planet does not race away. */
  function ruler(eye: Vec3): BodyId {
    let best: { id: BodyId; reach: number } = { id: leader(eye), reach: Infinity }
    for (const b of cast) {
      if (b.id === 'sun' || !system.exists(b.id, t)) continue
      // A body the user has chosen holds the camera a bit farther out than its gravity would.
      const chosen = selected() !== b.id ? 0 : isDeep(b.id) ? mapKm(b.id) * 2.5 : isLow(b.id) ? 0 : isProbe(b.id) ? pathKm(b.id) * 2.5 : isPoint(b.id) ? viewKm(b.id) * 2.5 : radiusOf(b.id) * 50
      let reach = Math.max(chosen, system.hill(b.id, t))
      // Around the black hole, a chosen star comes before the hole. From farther out, only the star holds the camera.
      if (b.deep && b.parent && length(sub(eye, system.position(b.parent, t))) < system.hill(b.parent, t)) reach = Math.min(reach, 0.999 * system.hill(b.parent, t))
      if (reach < best.reach && length(sub(eye, system.position(b.id, t))) < reach) best = { id: b.id, reach }
    }
    const craft = craftSeen()
    return craft && length(sub(eye, system.position(craft, t))) < 0.2 * length(sub(eye, system.position(best.id, t))) ? craft : best.id
  }
  /**
   * Between the planets, the view goes along with the one that somebody has chosen, or it would leave the screen as time runs.
   * For a moon, that is its planet. From so far out that the whole orbit is in view, nothing leaves the screen, and everything
   * else would swing. Then it is the Sun, as beside the Sun, and while somebody watches a flight from one planet to another.
   */
  function leader(eye: Vec3): BodyId {
    const id = planning() ? baseOf(trip, t, system) : selected() ?? borderOf(border() ?? '')?.planet ?? ringNow()?.planet ?? (panel?.kind === 'five' ? fiveOf(panel.id)!.bodies[0] : undefined)
    if (!id || id === 'sun' || ages || voyage || isDeep(id) || !system.exists(id, t)) return 'sun'
    const lead = system.around(id, t) ?? id
    const place = system.position(lead, t)
    const [away, far] = [length(sub(eye, place)), length(place)]
    return 2 * TAN * away * Math.min(1, innerWidth / innerHeight) > 2.2 * far || length(eye) < 0.3 * away ? 'sun' : lead
  }
  /** The spacecraft with a model that somebody looks at. Its own gravity is next to nothing, so much closer to it than to a planet, the view goes along with it. */
  function craftSeen(): BodyId | null {
    const id = selected() ?? target
    return id !== 'photon' && info(id).model && system.exists(id, t) ? id : null
  }

  const eyeInSpace = () => add(targetPosition(), camera.eye)
  /** How far out the view goes, km. At other times, it ends before the whole galaxy, of which nothing but the stars here is calculated. */
  const farthest = () => (ages ? 0.9 * GALAXY_LY * LY_KM : MAX_HEIGHT)
  /** Radius of the disc of the galaxy, as far as nearly all of its stars reach. */
  const DISC_KM = 60_000 * LY_KM

  /** What the hand holds: a body, or a point in space that travels with one. */
  interface Grip {
    base: BodyId
    offset: Vec3
    /** Size of the body, or 0 for a point in space. */
    radius: number
    /** Direction in which the point was seen. */
    ray: Vec3
    /** Nothing says how deep the point lies. Then the pace is that of flying, on the way in as on the way out. */
    open?: boolean
    /** What zooming out holds instead, when the body belongs to the sky. */
    back?: Grip
  }
  /** The first globe on a line of sight. Close to the ground it can fill the view while its center lies behind the eye. */
  function globeOn(ray: Vec3, eye: Vec3) {
    let first: { id: BodyId; km: number } | null = null
    for (const { id } of cast) {
      if (isPoint(id) || !system.exists(id, t)) continue
      const v = sub(system.position(id, t), eye)
      const km = dot(v, ray)
      if (km > 0 && km < (first?.km ?? Infinity) && length(sub(v, scale(ray, km))) < outlineOf(id)) first = { id, km }
    }
    return first?.id
  }
  const inSight = ({ visible, x, y, radius: r }: Placement) => visible && x + r > 0 && x - r < innerWidth && y + r > 0 && y - r < innerHeight
  /** What the view is about, if that can be seen. */
  const focused = () => places.find((p) => p.id === (selected() ?? target) && inSight(p))?.id as BodyId | undefined
  /**
   * What two fingers zoom to. Between the objects is next to nothing, so it is one of them: the closest with a name, or
   * what the view is about if none is close. That counts as closer than it is, and what somebody chose even more, so that
   * nobody loses it by accident. Undefined if none of them is in sight.
   */
  function goalAt(x: number, y: number) {
    const mine = focused()
    let best = mine
    let least = 140 // px
    for (const p of places) {
      // From among the planets, a star would be a jump over light-years.
      if ((p.id !== mine && !labels.reads(p.id)) || !inSight(p) || (isDeep(p.id) && amongStars() < 0.05)) continue
      const far = Math.max(0, Math.hypot(p.x - x, p.y - y) - p.radius) / (p.id !== mine ? 1 : selected() ? 6 : 2)
      if (far < least) [best, least] = [p.id, far]
    }
    return best
  }
  const placeOf = (g: Grip) => add(system.position(g.base, t), g.offset)
  const alive = (g: Grip | null) => (g && system.exists(g.base, t) ? g : null)

  /**
   * What lies under a point of the screen. A body, if there is one, or if its brackets hold the point. Otherwise the point is as deep
   * as the body in focus, and far from everything the plane of Earth's orbit gives empty space its
   * depth. Null for turning when the body in focus is out of sight.
   */
  function gripAt(x: number, y: number, use: 'turn' | 'zoom'): Grip | null {
    const eye = eyeInSpace()
    const { forward, right, up } = camera.basis()
    const ray = camera.rayAt(...pointAt(x, y))
    if (figure() && !fromHome()) return { base: 'sun', offset: scale(shapeOf(figure()!, table).toward, (shapeOf(figure()!, table).away.at(-1)! / 2) * LY_KM), radius: 0, ray }
    const body = (id: BodyId): Grip => ({ base: id, offset: [0, 0, 0], radius: outlineOf(id), ray })
    const under = !hand.finger ? nearest(x, y, 24) : use === 'turn' ? focused() : goalAt(x, y)
    if (under) {
      const sky = length(sub(system.position(under, t), eye)) > 1000 * length(sub(targetPosition(), eye))
      // What is a thousand times farther away belongs to the sky: one step back from a star would already lose the planet.
      return sky && use === 'zoom' ? { ...body(under), back: beside()! } : body(under)
    }

    const box = brackets.boxes[0]
    if (use === 'turn' && framed && box && x > box.l && x < box.r && y > box.t && y < box.b) return body(framed)

    return beside()

    /** Where nothing is. */
    function beside(): Grip | null {
      const near = selected() ?? (target === 'sun' || target === 'photon' ? null : target)
      let km: number | null
      if (near) {
        const v = sub(system.position(near, t), eye)
        const depth = dot(v, forward)
        const room = depth * camera.tan
        const seen = depth > 0 && Math.abs(dot(v, right)) < (room * innerWidth) / innerHeight + outlineOf(near) && Math.abs(dot(v, up)) < room + outlineOf(near)
        if (use === 'turn' && !seen) return null
        km = seen ? depth / dot(ray, forward) : null
      } else {
        // Out there, the plane of the galaxy.
        const north = amongStars() < GALAXY_LY ? [0, 0, 1] as Vec3 : GALACTIC[2]
        km = -dot(eye, north) / dot(ray, north)
        const sun = -dot(eye, forward) / dot(ray, forward)
        if (!(km > 0 && km < 3 * length(eye))) km = sun > 0 ? sun : null
      }
      const base = target as BodyId
      const offset = sub(add(eye, scale(ray, km ?? nearestSurface(eye).km)), system.position(base, t))
      return { base, offset, radius: 0, ray, open: km === null }
    }
  }

  /** What a hand holds. A finger covers what it points at, so it holds on to an object and never to an empty point beside it. */
  const hand: { finger: boolean; turn: Grip | null; zoom: Grip | null; goal: BodyId | undefined } = { finger: false, turn: null, zoom: null, goal: undefined }
  /** Turning still to do, in radians, so that it glides. `around` nothing means in place. */
  const turning = { yaw: 0, pitch: 0, around: null as Grip | null, seen: -Infinity }

  /** Somebody does something else than wait for the star that they have tapped at. */
  function moveOn() {
    if (!wish || wish !== tapped) return
    wish = null
    unsay()
  }

  /** Before the camera goes somewhere else. Keys still held must not stop it on the way. */
  function letGo() {
    wish = awaited = null
    unsaid = false
    unsay()
    held.clear()
    bound = posed = null
    hand.turn = hand.zoom = turning.around = null
    turning.yaw = turning.pitch = 0
    turning.seen = -Infinity
  }

  function turn(yaw: number, pitch: number, around: Grip | null) {
    turning.yaw += yaw
    turning.pitch += pitch
    turning.around = around
    if (around) turning.seen = performance.now()
  }

  function glide(dt: number) {
    if (!turning.yaw && !turning.pitch) return
    const s = calm() || Math.abs(turning.yaw) + Math.abs(turning.pitch) < 1e-5 ? 1 : 1 - Math.exp(-dt * 16)
    const [yaw, pitch] = [turning.yaw * s, turning.pitch * s]
    turning.yaw -= yaw
    turning.pitch -= pitch
    const around = alive(turning.around)
    if (around) camera.swing(sub(placeOf(around), targetPosition()), yaw, pitch)
    else camera.turnHead(yaw, pitch)
  }

  /** Where the view went by itself last, and how it looked there. Hands move it away, and a button leads back. */
  const settled: { at: BodyId; offset: Vec3; yaw: number; pitch: number } = { at: 'sun', offset: [0, 0, 0], yaw: camera.yaw, pitch: camera.pitch }
  function keepHome() {
    if (row || target === 'photon') return
    if (camera.travels) {
      const { yaw, pitch, offset } = camera.goal
      Object.assign(settled, { yaw, pitch }, camera.trip ? { at: target, offset } : {})
      // Fingers and flying lead to something else, and with nothing chosen, the card names that.
    } else if ((!panel && target !== settled.at) || !system.exists(settled.at, t)) Object.assign(settled, { at: target, offset: [0, 0, 0] })
  }
  /** A map could be dragged endlessly far away from everything. Its middle stays where the disc of the galaxy is still in sight. */
  function keepMap() {
    if (camera.mode === 'free' || row || ride || camera.travels) return
    const middle = sub(add(targetPosition(), camera.offset), scale(CENTER, LY_KM))
    const [far, most] = [length(middle), DISC_KM + (camera.height * Math.min(1, innerWidth / innerHeight)) / 4]
    if (far > most) camera.offset = sub(camera.offset, scale(middle, 1 - most / far))
  }
  /** Whether hands have moved or turned the view so far that somebody may want to go back. */
  function strayed() {
    if (row) return fitted === null
    if (ride || tour !== null || camera.travels || (camera.mode === 'free' && !camera.perspective)) return false
    const [x, y, z] = toView(add(system.position(settled.at, t), settled.offset), add(targetPosition(), camera.offset), camera.basis())
    const w = 1 + z * camera.k
    if (w <= 0 || (Math.hypot(x, y) * innerHeight) / (camera.height * w) > 0.15 * Math.min(area.width, area.height)) return true
    return camera.mode === 'free' && Math.abs(shortest(camera.yaw - settled.yaw)) * Math.cos(camera.pitch) + Math.abs(camera.pitch - settled.pitch) > 0.2
  }
  /** Back to the middle, and upright. As large as it looks now, so that nobody loses the way they have zoomed. */
  function recenter() {
    if (row) return lineUp()
    if (planning()) {
      letGo()
      sound.play('go')
      return aim()
    }
    const { at, offset } = settled
    const km = camera.perspective ? 2 * TAN * length(sub(add(system.position(at, t), offset), eyeInSpace())) : camera.height
    letGo()
    sound.play('go')
    follow(at)
    if (camera.mode === 'free') {
      if (panel?.kind === 'enterprise' && at === 'earth') faceNewYork()
      else if (panel?.kind === 'five') camera.face(alongPair(`${fiveOf(panel.id)!.of}-l1`))
      else if (at === 'sun' || length(offset)) camera.face(basisOf(settled).forward)
      else faceBest(at, km)
    }
    camera.flyTo(Math.max(km, minHeight(at) * 2), false, offset)
  }

  const on = (key: string) => (held.has(key) ? 1 : 0)
  let steering = false
  /** Arrows, plus and minus do what a drag and the wheel do. */
  function steer(dt: number) {
    const [x, y, z] = [on('arrowright') - on('arrowleft'), on('arrowdown') - on('arrowup'), on('-') - on('+')]
    if (!x && !y && !z) return (steering = false)
    if (!steering) hands.grab(center.x, center.y, false)
    steering = true
    // The view goes where the arrow points, so what a hand would hold goes the other way.
    const px = (ride || (camera.mode === 'free' && !hand.turn) ? 0.6 : -0.6) * innerHeight * dt
    if (x || y) dragView(x * px, y * px, 'turn')
    if (z) hands.zoom(z * dt * 2.5, center.x, center.y)
  }

  function freeFlight(dt: number) {
    const boost = held.has('shift') ? 4 : 1.2
    const thrust = scale([on('d') - on('a'), on('e') - on('q'), on('w') - on('s')], boost)
    if (!camera.flying && !length(thrust)) return
    if (length(thrust) && posed === 'route') posed = null
    const near = nearestSurface(eyeInSpace())
    const reach = camera.flying ? near.km : camera.height
    const aim = alive((camera.backs && hand.zoom?.back) || hand.zoom)
    const way = aim && sub(placeOf(aim), eyeInSpace())
    // A point in space is flown through, a surface is not.
    const toward = aim && way && (aim.radius ? { direction: unit(way), km: Math.max(1e-3, length(way) - aim.radius) } : { direction: aim.ray, km: aim.open ? reach : Math.max(reach, dot(way, aim.ray)) })
    // Out leads back to where everything comes into view again, also when it all lies behind the eye.
    if (toward && camera.backs) {
      const globe = sub(system.position(near.id, t), eyeInSpace())
      toward.direction = scale(wayOut(scale(toward.direction, -1), globe, outlineOf(near.id), camera.basis().up), -1)
    }
    camera.fly(thrust, reach, dt, toward ?? undefined)
    if (!camera.flying) return
    const wanted = eyeInSpace()
    let eye = wanted
    if (length(eye) > farthest()) eye = scale(unit(eye), farthest())
    const craft = craftSeen()
    for (const b of cast) {
      if (!system.exists(b.id, t)) continue
      const p = system.position(b.id, t)
      // Some come so close to the Sun that this would push the eye away from there.
      let closest = ages && b.id !== 'sun' ? Math.min(CLOSEST_LY * LY_KM, length(p) / 4) : isPoint(b.id) ? 100 : reachOf(b.id) * 1.05
      // Some spacecraft came closer than that. The view may go as close as they did, but not into the ground.
      if (craft && craft !== b.id) {
        const place = system.position(craft, t)
        const low = length(sub(place, p))
        closest = Math.min(closest, Math.max(low - length(sub(eye, place)), Math.min(reachOf(b.id) * 1.001, low * 0.999)))
      }
      const out = sub(eye, p)
      // Far from the Sun, the digits can run out so that the eye is exactly in the middle. From there, straight back.
      if (length(out) < closest) eye = add(p, scale(length(out) ? unit(out) : unit(scale(camera.basis().forward, -1)), closest))
    }
    if (eye !== wanted) camera.halt(sub(eye, targetPosition()))
    follow(ruler(eye))
    camera.setReach(nearestSurface(eye).km)
  }

  // ---- riding the light -------------------------------------------------------------------
  const RIDE_SPEEDS = [1, 10, 60, 600]

  function startRide(to: BodyId, t0?: number) {
    if (isDeep(to)) return
    today()
    t0 ??= t
    if (!system.has(to)) return later(() => startRide(to))
    if (!system.exists(to, t0)) return refuse(absence(to, t0, system).text)
    const aim = system.aimLight(to, t0, outlineOf(to))
    if (!aim) return refuse(tr`The data for ${called(to)} ends before this light would arrive.`)
    leave()
    sound.play('ride')
    flash = null
    ride = { to, t0, ...aim, speed: 1, back: true, before: ride?.before ?? (row ? usual : camera.mode) }
    row = null
    paused = false
    letGo()
    target = 'photon'
    gauge.follow(wayOf(ride), tr`Way to ${called(to)}`)
    camera.jump(10)
    lookAlong()
    open({ kind: 'ride' })
    hint(tr('Drag to look around. '), glyph('faster', tr('Faster')), tr(' speeds it up.'))
  }

  /** Its goal, and where a light comes past on the way there: the Sun and the orbits of the planets. Those first that most people look for. */
  function wayOf({ to, direction, startKm, seconds, t0 }: Ride) {
    const goal = { name: info(to).name, km: startKm + seconds * C_KM_S }
    const orbits = BODIES.filter((b) => b.kind === 'Planet' && b.id !== to).map((b) => ({ id: b.id, name: tr`Orbit of ${called(b.id)}`, km: system.orbitToward(b.id, direction, t0) }))
    return [goal, { name: tr('Sun'), km: 0 }, ...orbits.filter((o) => o.km < goal.km * 0.98).sort((a, b) => Number(b.id === 'earth') - Number(a.id === 'earth'))]
  }

  /** Back to where the light comes from, or ahead. `turns` is whether somebody sees the way there. */
  function lookAlong(turns = false) {
    const d = ride!.back ? ride!.direction : scale(ride!.direction, -1)
    const [yaw, pitch] = [Math.atan2(d[1], d[0]), Math.asin(d[2])]
    if (turns) camera.turnAround(yaw, pitch)
    else camera.look(yaw, pitch)
  }

  function endRide() {
    if (!ride) return
    const before = targetPosition()
    const there = (t - ride.t0) * DAY > ride.seconds * 0.99
    ride = null
    gauge.follow(null)
    target = 'sun'
    camera.retarget(before, [0, 0, 0])
    // So close to nothing, the way back would begin in the dark. It begins with the Sun and the light in one view instead.
    if (!there) {
      camera.jump(2.4 * Math.max(AU_KM, length(before)))
      if (!calm()) canvas.animate([{ opacity: 0 }, { opacity: 1 }], 350)
    }
    gear = 1
  }

  /** Where a light has brought somebody, how long it took, and when it was there. For as long as nothing else is chosen. */
  let arrival: { at: BodyId; seconds: number; t: number } | null = null
  /** The next stop for the light of the Sun: the planets, Pluto, and what is the farthest away of all that people have built. */
  const AHEAD_OF_LIGHT: BodyId[] = [...BODIES.filter((b) => b.kind === 'Planet').map((b) => b.id), 'pluto', 'voyager1']
  function nextRide({ at, seconds }: { at: BodyId; seconds: number }) {
    // Not the planet of a moon, which is as good as there already, and none that the data ends for on the way.
    return AHEAD_OF_LIGHT.filter((id) => id !== at && id !== info(at).parent && system.has(id) && system.exists(id, t))
      .map((id) => ({ id, seconds: system.aimLight(id, t, outlineOf(id))?.seconds ?? 0 })).filter((x) => x.seconds > seconds).sort((a, b) => a.seconds - b.seconds)[0]
  }

  function arrive() {
    const { to, seconds } = ride!
    say(tr`After ${formatDuration(seconds)}, this light reaches ${called(to)}.`)
    sound.play('arrive')
    // Nobody asked for that, and going back into the light would only lead here again.
    quietly(() => select(to, false))
    arrival = { at: to, seconds, t }
    renderCard()
  }

  // ---- a flash of light in all directions ---------------------------------------------------
  const FLASH_KM = 6e6 // light needs ten seconds from the middle of such a view to its edge
  const front = new PathLine(SIGNAL)
  front.mesh.visible = false
  scene.add(front)
  /** How many objects the flash has met so far. */
  let met = 0
  const metBy = (f: Flash) => f.arrivals.filter((a) => a.seconds <= (t - f.t0) * DAY).length

  function startFlash(from: BodyId) {
    if (ride || isDeep(from)) return
    if (!smallMoons) return later(() => startFlash(from))
    today()
    const next = flashFrom(from, t, system)
    if (!next?.arrivals.length) return refuse(tr('The data ends before this light would arrive anywhere.'))
    leave()
    sound.play('flash')
    flash = next
    met = 0
    gear = 1
    paused = false
    letGo()
    leaveRow(from)
    follow(from)
    open({ kind: 'flash' })
    const height = FLASH_KM * tallness()
    if (camera.height < height) camera.flyTo(height)
    hint(tr('Zoom out to follow the light. '), glyph('faster', tr('Faster')), tr(' speeds it up.'))
  }

  function endFlash() {
    const waited = flash !== null && panel?.kind !== 'flash'
    flash = null
    if (panel?.kind === 'flash') open(resting(), false)
    // The cross no longer leads back to it.
    else if (waited) render()
  }

  function followFlash() {
    if (!flash) return
    // Time ran back, or jumped to the present.
    if (t < flash.t0) {
      endFlash()
      return say(tr('At this moment, the light has not left yet.'))
    }
    const before = met
    met = metBy(flash)
    for (const { id } of flash.arrivals.slice(before, met)) labels.light(id)
    if (met < flash.arrivals.length) {
      if (met > before) sound.play('reach', [0, 3, 5, 7, 10][met % 5])
      return
    }
    say(tr`After ${formatDuration(flash.arrivals[met - 1].seconds)}, this light has met every object with a marker here${flash.partial ? tr(', as far as the data goes') : ''}.`)
    sound.play('arrive')
    endFlash()
  }

  // ---- links ------------------------------------------------------------------------------
  function viewNow(): View {
    const light = ride ? { kind: 'ride' as const, body: ride.to, after: (t - ride.t0) * DAY, back: ride.back }
      : flash ? { kind: 'flash' as const, body: flash.from, after: (t - flash.t0) * DAY, back: true } : null
    // On the way somewhere, that is what counts, not a point on the way.
    const goal = camera.goal
    return {
      mode: camera.mode, at: target === 'photon' ? ride!.to : target, card: selected() ?? (panel?.kind === 'enterprise' ? 'earth' : null) ?? absent() ?? group() ?? orbit() ?? border() ?? ringNow()?.id ?? (panel?.kind === 'five' ? panel.id : null) ?? figure()?.id ?? vista(), light,
      km: camera.mode === 'free' ? goal.height : goal.height / tallness(),
      offset: goal.offset, yaw: goal.yaw, pitch: goal.pitch,
      t: ages || (isNow() && !flash) ? null : t, years: ages ? (passage ? yearsAt(passage.to) : yearsNow()) : null, speed: ride?.speed ?? Math.sign(gear) * speeds()[Math.abs(gear) - 1][0], paused,
      // Whoever opens a link in the middle of a moment gets to where time slows down, or it would run on and on.
      ...(slowdown && { t: slowdown.t, speed: 1, paused: slowdown.pause }),
      // What somebody has let go of is no part of a view. What stays is its spot, at this moment.
      ...(thrown && { t, speed: 1, paused: false }),
      route: planning() ? { from: trip.from, to: trip.to, pace: trip.pace.id, at: trip.at, whole: posed === 'route' } : null,
    }
  }

  function show(v: View, details = true, without = false) {
    if (!smallMoons && needsRest(v)) return later(() => show(v, details, without))
    stopTour()
    leaveRow(null)
    endRide()
    flash = guide = slowdown = thrown = null
    if (panel?.kind === 'guide' || panel?.kind === 'flash') panel = null
    letGo()
    // Before the clock changes: what we follow now may have no place at the new date.
    follow('sun')
    endAges()
    if (v.years !== null) beginAges()
    t = v.t ?? (v.years === null ? now() : dateOf(v.years))
    led = null
    waiting = false
    if (!system.exists(v.at, t) || (ages && !isAgeless(v.at))) {
      overview()
      return say(tr`There is no data for ${called(v.at)} on the date in this link.`)
    }
    paused = v.paused
    const known = speeds().findIndex(([s]) => s === Math.abs(v.speed)) + 1
    gear = known * Math.sign(v.speed) || 1
    if (v.light?.kind === 'ride') {
      camera.setMode('free')
      startRide(v.light.body, t - v.light.after / DAY)
      if (!ride) return overview()
      if (RIDE_SPEEDS.includes(v.speed)) ride.speed = v.speed
      ride.back = v.light.back
      paused = v.paused
      camera.look(v.yaw, v.pitch)
      return render()
    }
    if (v.light) {
      const made = flashFrom(v.light.body, t - v.light.after / DAY, system)
      met = made ? metBy(made) : 0
      if (made && met < made.arrivals.length) flash = made
    }
    if (v.mode === 'row') {
      // Shown whole: how the row lies depends on the screen, so nothing else about the view would hold on another one.
      camera.setMode('free')
      lineUp()
      return camera.restore('row', 0, 0, rowHeight(row!), [0, 0, 0])
    }
    target = v.at
    dropped = without ? target : null
    const way = v.route && [v.route.from, v.route.to].every((id) => system.has(id) && system.exists(id, t)) ? v.route : null
    if (way) Object.assign(trip, way, { pace: PACES.find(({ id }) => id === way.pace), goes: false })
    open(way ? { kind: 'route' } : v.card && !(ages && !isAgeless(v.card)) ? cardOf(v.card) : resting(), false, details)
    camera.restore(v.mode, v.yaw, v.pitch, v.mode === 'free' ? v.km : v.km * tallness(), v.offset)
    const whole = panel?.kind === 'vista' ? vistaOf(panel.id)!.middle : undefined
    // Where nobody has moved the view, it shows the whole way on any screen, and keeps doing that.
    if (way?.whole) posed = 'route'
    lastT = t
    Object.assign(settled, { at: target, offset: whole ?? (figure() ? v.offset : [0, 0, 0]), yaw: camera.yaw, pitch: camera.pitch })
    Object.assign(center, middle())
    const missing = v.route && !way && [v.route.from, v.route.to].find((id) => system.has(id) && !system.exists(id, t))
    if (missing) say(absence(missing, t, system).text)
  }

  async function share() {
    history.replaceState(history.state, '', viewLink())
    try {
      if (coarse.matches && navigator.share) await navigator.share({ title: document.title, url: location.href })
      else {
        await navigator.clipboard.writeText(location.href)
        say(viewNow().t === null ? tr('Link copied') : tr('Link copied, with this date and time'))
        sound.play('done')
      }
    } catch (error) {
      // Closing the list of apps is no failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) say(tr('The address of this page now leads to this view. Copy it from there.'))
    }
  }

  // ---- the card ----------------------------------------------------------------------------
  /** How the stylesheet lays out the page: tall, wide, or flat. */
  let layout = ''
  /** Everything about what is chosen or in view: at the side, or on a phone at the lower edge. Its name stays, and the rest scrolls below it. */
  const panelBox = $('#panel')
  const [cardHead, cardBody] = [node('header'), node('div', 'body')]
  cardBody.tabIndex = -1
  /** On a phone, for whoever does not pull. */
  const grip = button('', () => (sheet ? showSheet(null) : stand === 'whole' ? setStand('part') : upward()), 'grip')
  const shutter = closer(() => closeCard())
  panelBox.append(grip, shutter, cardHead, cardBody)
  /** Brings its numbers up to date. */
  let refreshCard = () => {}
  /** What it is about, in words. */
  let named = ''

  /**
   * How much of the card shows. Shut, its name is left on a phone, and nothing on a wide screen. A part of it is all down to
   * the buttons, and only a phone makes a difference between that and the whole.
   */
  type Stand = 'shut' | 'part' | 'whole'
  let stand: Stand = 'part'
  const boxed = () => layout === 'tall'
  /** Whether its name can be read, which a phone leaves on the screen. */
  const reads = () => stand !== 'shut' || boxed()
  /** Whether there is more of it than shows. */
  const isPart = () => boxed() && !sheet && stand === 'part' && cardBody.scrollHeight > cardBody.clientHeight + 1
  /** Something goes on while another card is open. */
  const waits = () => { const on = meanwhile(); return on !== null && on.kind !== topic().kind ? on : null }
  /** Whether the cross ends something or leads back to it. Then closing is more than making room, and nobody does it by accident. */
  const holds = () => ages || waits() !== null || topic().kind in exits || thrown !== null
  /** Only somebody who wants that makes it small, or closes what is open. Time and touches on space leave it alone. `by` is how far a finger has pulled it already, px. */
  function setStand(next: Stand, by = 0) {
    // What runs has its controls there. A phone at least leaves its name and the cross.
    if (next === 'shut' && !boxed() && holds()) next = 'part'
    const before = panelBox.offsetHeight
    const same = next === stand
    const inside = panelBox.contains(document.activeElement) && document.activeElement!.matches(':focus-visible')
    stand = next
    arrange()
    if (!same) {
      if (stand !== 'whole') cardBody.scrollTop = 0
      measure()
      watchBack()
      // What had the keyboard is gone.
      if (stand === 'shut' && inside) (boxed() ? grip : opener instanceof HTMLButtonElement && opener.isConnected ? opener : $('#find-button')).focus({ preventScroll: true })
    }
    if (boxed()) sink(panelBox, panelBox.offsetHeight - before + by)
  }
  /** The next height up. */
  const upward = (by = 0) => setStand(stand === 'shut' ? 'part' : isPart() ? 'whole' : by ? stand : 'shut', by)
  /** What the stylesheet needs to know about it. */
  function arrange() {
    const shut = stand === 'shut' && !sheet
    document.body.classList.toggle('shut', shut)
    document.body.classList.toggle('holds', holds())
    panelBox.classList.toggle('whole', sheet !== null || stand === 'whole')
    grip.ariaExpanded = String(!shut)
  }

  /** Where the keyboard goes on when what it was on is gone. */
  const landing = () => (stand === 'shut' && !sheet && !boxed() ? $('#find-button') : panelBox)
  /** What had the focus before the card took it. */
  let opener: Element | null = null
  /** `focus` is off when something opens by itself: then it must not take the keyboard away from anything. `shows` is for whoever knows whether the card was shut there. */
  function open(next: Subject | null, focus = true, shows: boolean | null = null) {
    const inside = panelBox.contains(document.activeElement)
    // From stop to stop of a tour, the focus stays on the button.
    const stays = inside && next?.kind === 'guide' && panel?.kind === 'guide'
    if (!inside) opener = document.activeElement
    const byKeys = inside && document.activeElement!.matches(':focus-visible')
    panel = next
    if (next) dropped = null
    if (next?.kind !== 'body' || next.id !== arrival?.at) arrival = null
    // Lists close when somebody chooses something, but not by themselves.
    if (focus) sheet = null
    if (thrown && !(next?.kind === 'body' && next.id === thrown.stone.id)) dropStone()
    if (voyage && !(planning() && trip.from === 'earth' && trip.to === voyage.flight.to)) voyage = null
    // Whoever has asked for it wants to see what it is. What comes by itself leaves the card as it is.
    if (shows ?? (next !== null && focus && !quiet)) stand = 'part'
    else if (shows === false || (stand === 'shut' && !boxed())) stand = holds() && !boxed() ? 'part' : 'shut'
    hint()
    render()
    if (next) {
      cardBody.scrollTop = 0
      if (focus && !stays) landing().focus({ preventScroll: true })
    }
    // What had the keyboard can be gone with the card.
    if (byKeys && stand === 'shut' && !document.activeElement?.checkVisibility()) (boxed() ? grip : landing()).focus({ preventScroll: true })
    measure()
  }

  function closePanel() {
    if (panel?.kind === 'flash') endFlash()
    else if (panel?.kind === 'guide') {
      slowAgain()
      guide = null
      open(null, true, stand !== 'shut')
    } else if (guide && !ride && !flash) visit(guide.step)
    else {
      // Closing leads nowhere, even right after a trip that led nowhere.
      left = null
      dropped = target
      open(resting(), true, stand !== 'shut')
    }
    sound.play('close')
  }
  /** Lets go of what the view is with, although nobody has chosen it. */
  function drop() {
    dropped = target
    render()
    sound.play('close')
  }

  /** The cross: it ends what runs, leads back to what goes on in the meantime, and closes everything else. */
  function closeCard() {
    const { kind } = topic()
    if (sheet) showSheet(null)
    else if (waits()) closePanel()
    else if (kind in exits) exits[kind as Run]()
    else if (thrown) {
      endFall()
      sound.play('close')
    } else if (ages) panel && !(panel.kind === 'vista' && panel.id === 'ages') ? closePanel() : exits.ages()
    else {
      sound.play('close')
      setStand('shut')
    }
  }
  /** What the cross is called for whoever does not see what it does. */
  function crossWords(about: Topic) {
    if (sheet) return tr('Close')
    const on = waits()
    if (on) return { ride: tr`Back to the ${tr('ride')}`, flash: tr`Back to the ${tr('flash')}`, guide: tr`Back to the ${tr('tour')}` }[on.kind as 'ride' | 'flash' | 'guide']
    // Whoever set out at another date comes back to that one.
    if (about.kind === 'vista' && about.id === 'ages') return began.ages && !began.ages.today ? tr('Back') : tr('Back to today')
    return { ride: tr('End the ride'), flash: tr('End the flash'), guide: tr('End the tour'), route: tr('End the route') }[about.kind as string] ?? (thrown ? tr('Back') : tr('Close'))
  }
  /** Whether a name is what the card is about already. */
  const isChosen = (id: string) => panel !== null && 'id' in panel && panel.id === (orbitOf(id)?.of ?? id)

  function showSheet(next: typeof sheet, answer = true) {
    // Its list has the probes that leave the solar system.
    if (next === 'light' && !smallMoons) return later(() => showSheet(next))
    if (answer && next !== sheet) sound.play(next ? 'open' : 'close')
    const inside = panelBox.contains(document.activeElement)
    if (next && !inside) opener = document.activeElement
    if (next) makeRoom('sheet')
    const before = panelBox.offsetHeight
    sheet = next
    hint()
    render()
    cardBody.scrollTop = 0
    if (boxed()) sink(panelBox, panelBox.offsetHeight - before)
    if (next) cardBody.focus({ preventScroll: true })
    else if (inside) (opener instanceof HTMLButtonElement && opener.checkVisibility() ? opener : boxed() ? grip : panelBox).focus({ preventScroll: true })
    measure()
  }

  /** On a phone, the card, the lists, the menu, and the time are in the same place at the lower edge, one at a time. The search covers everything. */
  const covered = () => boxed() && search.open
  /** Whether something else than the card is there. */
  const behindIt = () => sheet !== null || menu.open || calendar.open
  const drawn = () => boxed() && (behindIt() || stand === 'whole')
  const behind = ['#labels', '#bar'].map((s) => $(s))
  const below = ['#scale', '#ages', '#center', '#away'].map((s) => $(s))
  const truth = $('#truth')
  const madeUp = (what: Thrown) => (what === 'teapot' ? tr('Only calculated. There is no such teapot, as far as we know.') : tr('Only calculated. There is no such stone.'))
  /** What is not true on the screen has to be said for as long as it is there, also while the card is behind something. */
  function sayTruth() {
    const says = !behindIt() && !clean && stand === 'part' ? '' : camera.mode === 'row' ? tr('Not true: distances and light.') : thrown ? madeUp(thrown.what) : ages && Math.abs(yearsNow()) >= SOON ? tr('Calculated from how the stars move today.') : ''
    if (truth.textContent !== says) truth.textContent = says
    truth.hidden = !says
    document.body.classList.toggle('beside', camera.mode === 'row')
  }
  /** On a phone, what does not change the view lies on a darker one, and a tap beside it closes it. */
  const scrim = $('#scrim')
  scrim.addEventListener('click', () => (menu.open ? menu.close() : showSheet(null)))
  /** What cannot be seen is not there for the keyboard either. */
  function cover(on = covered(), under = on || drawn()) {
    for (const el of behind) el.inert = on || clean
    for (const el of below) el.inert = under || clean
    // Says how to get everything back.
    $('#messages').inert = on
    panelBox.inert = clean || on
    document.body.classList.toggle('drawn', under)
    scrim.hidden = !boxed() || on || !(sheet || (menu.open && menu.section !== 'Layers'))
    sayTruth()
  }

  /** Nothing but space: no names, no lines, no controls. A button in the place of the menu, Escape, and all that opens something bring them back. A tap does not, because that happens by accident. */
  let clean = false
  /** Where the keyboard was before. */
  let wasAt: HTMLElement | null = null
  const showButton = $('#show')
  let naming = 0
  function setClean(on: boolean) {
    if (on === clean) return
    if (on) {
      if (calendar.open) when.hidePopover()
      if (menu.open) menu.close(() => {})
      search.close()
    }
    clean = on
    const focused = document.activeElement
    if (on) wasAt = focused instanceof HTMLElement && focused.matches(':focus-visible') ? focused : null
    // The menu is where this button was.
    else if (showButton.matches(':focus-visible')) wasAt ??= $('#menu-button')
    document.body.classList.toggle('clean', on)
    showButton.hidden = !on
    showButton.classList.add('awake')
    clearTimeout(naming)
    if (on) naming = window.setTimeout(() => showButton.classList.remove('awake'), REST)
    hideTip()
    hint()
    // Whoever does not see it hears it.
    if (on) speak(tr('Nothing but space'))
    sound.play(on ? 'close' : 'open')
    cover()
    watchBack()
    measure()
    // The button is in a list that has closed.
    if (!on && wasAt) (wasAt.checkVisibility() ? wasAt : layersButton).focus()
  }

  /** One thing at a time opens from the bar. On a phone, the details are in the same place. */
  function makeRoom(from: 'menu' | 'search' | 'sheet' | 'time') {
    if (from !== 'time' && calendar.open) when.hidePopover()
    wasAt = null
    setClean(false)
    if (from !== 'menu' && menu.open) menu.close(() => {})
    if (from !== 'search') search.close()
    if (boxed() && from !== 'sheet' && sheet) showSheet(null, false)
    // Whatever closes there brings up nothing else, so the card is down to its name by then.
    if (boxed() && from !== 'search' && stand !== 'shut') {
      stand = 'shut'
      arrange()
    }
  }

  /** One step back. False if there is nothing to leave. */
  function goBack() {
    if (clean) setClean(false)
    else if (calendar.open) when.hidePopover()
    else if (menu.open) menu.up() || menu.close()
    else if (search.open) search.back() || search.close()
    else if (sheet || holds() || stand !== 'shut') closeCard()
    else if (panel) closePanel()
    else if (isWith()) drop()
    else return false
    return true
  }

  function render() {
    renderCard()
    watchBack()
  }

  /** Where the system has a gesture or a button to go back, as on Android, that closes what lies open before it leaves the place. What runs is a place of its own. */
  let back: CloseWatcher | null = null
  /** What it closes. */
  let backFrom = ''
  const opened = () => behindIt() || clean || search.open || (boxed() && tour === null && stand !== 'shut' && !holds())
  function watchBack() {
    const wanted = opened() && coarse.matches && 'CloseWatcher' in window
    const from = menu.open ? 'menu' : calendar.open ? 'time' : search.open ? 'search' : clean ? 'clean' : sheet ?? 'card'
    if (wanted === (back !== null) && (!wanted || from === backFrom)) return
    // Only the newest one hears of it, and a dialog has one of its own that does nothing. So whatever opens gets another one on top of that.
    back?.destroy()
    back = null
    if (!wanted) return
    back = new CloseWatcher()
    backFrom = from
    back.onclose = () => {
      back = null
      if (opened()) goBack()
      // From a list of the search, one step back leads to its shelves, which can be left the same way.
      watchBack()
    }
  }

  /** New content for one of them. The keyboard stays where it was. */
  function fill(box: HTMLElement, content: (Node | string)[]) {
    const controls = () => [...box.querySelectorAll<HTMLElement>('button, summary')]
    const focused = box.contains(document.activeElement)
    const place = controls().indexOf(document.activeElement as HTMLElement)
    box.replaceChildren(...content)
    if (!focused) return
    const next = controls()[place]
    ;(next && !next.matches(':disabled') ? next : box).focus({ preventScroll: true })
  }

  /** A large name. The stylesheet makes it fit by the length of its lines: one for a short name, two for a longer one. */
  function heading(text: string, className = '') {
    const el = node('h1', className, text)
    const long = text.length > 14
    el.classList.toggle('long', long)
    el.style.setProperty('--chars', String(!long ? text.length : Math.max(Math.ceil(text.length / 2), ...text.split(/[ -]/).map((word) => word.length))))
    return el
  }

  type Space = { kind: 'system' | 'near' | 'far' } | { kind: 'vista'; id: 'galaxy' | 'ages' }
  type Topic = Subject | Space | { kind: 'row' }
  /** Among the stars, the planets are far smaller than a pixel. What the view shows from top to bottom, light-years. */
  const amongStars = () => (camera.perspective ? 2 * TAN * length(eyeInSpace()) : camera.height) / LY_KM
  /** From here on the view shows the galaxy, and what is close to the Sun is one spot in it. */
  const GALAXY_LY = 10_000
  /** Lets go of what is chosen or followed once somebody has zoomed out so far that it is lost in the galaxy, and of the galaxy or the stars around us once the view is too small or too far away for them. */
  function outgrow() {
    // Somebody reads.
    if (resting() || sheet || stand === 'whole' || row || camera.travels || (!panel && target === 'sun')) return
    if (planning() || (panel?.kind === 'vista' && panel.id === 'ages')) return
    if (panel?.kind === 'vista') {
      // Around what the camera follows, which may be far from the Sun.
      const ly = (camera.perspective ? 2 * TAN * length(camera.eye) : camera.height) / LY_KM
      const inGalaxy = place().kind === 'vista'
      if (vistaOf(panel.id)!.wide ? ly < GALAXY_LY && !inGalaxy : ly < 3 || inGalaxy) open(null, false)
      return
    }
    const about = figure()
    const edge = borderOf(border() ?? '')
    const far = about ? shapeOf(about, table).away.at(-1)! : edge ? (edge.view * edge.unit) / 2 / LY_KM : system.distance(selected() ?? (target as BodyId), 'sun', t) / LY_KM
    // On a tall screen, the same width shows more from top to bottom.
    if (amongStars() < Math.max(GALAXY_LY, 6 * far * Math.max(1, innerHeight / innerWidth))) return
    follow('sun')
    open(null, false)
  }
  /** The part of space in view. A map can show a small one that is far from the Sun. */
  function surroundings(): Space {
    if (ages) return { kind: 'vista', id: 'ages' }
    return spaceAt(Math.max(amongStars(), camera.perspective ? 0 : (2 * TAN * length(add(targetPosition(), camera.offset))) / LY_KM))
  }
  /** What a view of so many light-years is about. */
  const spaceAt = (ly: number): Space => (ly < GALAXY_LY ? { kind: ly < 3 ? 'system' : ly < 100 ? 'near' : 'far' } : { kind: 'vista', id: 'galaxy' })
  const spaceName = (about: Space) => (about.kind === 'vista' ? vistaOf(about.id)!.name : { system: tr('Solar System'), near: tr('Nearest stars'), far: tr('Stars we can see') }[about.kind])
  /** What the camera is with. */
  function place(): Topic {
    const near = target === dropped ? null : inFocus()
    if (near) return { kind: 'body', id: near }
    return surroundings()
  }
  /** Whether the view is with something, and nobody has let go of it. */
  const isWith = () => place().kind === 'body'
  /** What the card is about: what is chosen or running comes first. */
  const topic = (): Topic => (camera.mode === 'row' && panel?.kind !== 'guide' ? { kind: 'row' } : panel ?? place())
  const nameOf = (about: Topic) => about.kind + ('id' in about ? about.id : '')

  /** How far off the speed of a star may be, km/s, and how fast it is. */
  function speedOf(id: BodyId) {
    const { at } = starOf(id)!
    const { doubt, pace } = faint.spotOf(id) ? faint.table! : table
    return { off: doubtOf(doubt![at]), fast: Math.hypot(pace![at * 3], pace![at * 3 + 1], pace![at * 3 + 2]) / 50 }
  }
  /** Whether nobody can say where a star is on the date shown. The view does not show it then. */
  const isLost = (id: BodyId) => trust(speedOf(id).off / C_KM_S, yearsNow(), system.distance(id, 'sun', t) / LY_KM) < 0.5
  const raised = (text: string) => text[0].toUpperCase() + text.slice(1)
  const lowered = (text: string) => text[0].toLowerCase() + text.slice(1)
  /** When a star is closest to the Sun, years from now, and how close that is, light-years. Null where nobody can say it, and undefined if that is outside of the time that is shown. */
  const passes = new Map<BodyId, { years: number; ly: number } | null | undefined>()
  function nextPass(id: BodyId) {
    if (!passes.has(id)) {
      const away = (years: number) => system.distance(id, 'sun', years * 365.25)
      let [best, least] = [0, Infinity]
      const look = (from: number, to: number, steps: number) => {
        for (let i = 0; i <= steps; i++) {
          const years = from + ((to - from) * i) / steps
          const km = away(years)
          if (km < least) [best, least] = [years, km]
        }
      }
      look(-MOST_YEARS, MOST_YEARS, 1000)
      if (Math.abs(best) < MOST_YEARS) look(best - 10_000, best + 10_000, 200)
      const { off, fast } = speedOf(id)
      // At the end of the time that is shown, it may still come closer. And without a good speed, nobody can say when that is.
      passes.set(id, Math.abs(best) > MOST_YEARS - 10_000 ? undefined : off > 0.3 * fast || trust(off / C_KM_S, best, least / LY_KM) < 0.5 ? null : { years: best, ly: least / LY_KM })
    }
    return passes.get(id)
  }
  /** What stands below the name of a star among the years, in two lines like all that stands there. */
  function wayText(id: BodyId) {
    const pass = nextPass(id)
    if (isLost(id)) return `${tr('Its place then is too uncertain to show.')}${pass ? ` ${tr`Closest to the Sun ${lowered(whenIs(pass.years))}.`}` : pass === null ? ` ${tr('When it is closest to the Sun is uncertain, too.')}` : ''}`
    return `${tr`${sig(system.distance(id, 'sun', t) / LY_KM, 3)} light-years from the Sun.`}${pass ? ` ${tr`Closest ${lowered(whenIs(pass.years))}, at ${sig(pass.ly, 2)} light-years.`}` : pass === null ? ` ${tr('When it is closest is not known well enough.')}` : ''}`
  }

  /** One level out from what is chosen: from a moon to its planet, from there to the solar system, and from a star to the stars around us. Null where nothing is beyond it, or the ruler leads there. */
  function outward(about: Topic): { name: string; go: () => void } | null {
    if (about.kind === 'enterprise') return { name: info('earth').name, go: () => select('earth') }
    const spot = 'id' in about && !ages ? emptyOf(about.id) : undefined
    if (spot) return { name: pairOfSpot(spot).name, go: () => choose(pairOfSpot(spot).id) }
    if (ages || !('id' in about) || (about.kind === 'vista' && ['galaxy', 'stars', 'ages'].includes(about.id))) return null
    const id = about.kind === 'body' || about.kind === 'absent' || about.kind === 'orbit' ? (about.id as BodyId) : null
    const home = about.kind === 'border' ? borderOf(about.id)!.planet : about.kind === 'ring' ? ringPartOf(about.id)!.planet : about.kind === 'five' ? fiveOf(about.id)!.bodies[0] : id && (isLow(id) ? 'earth' : info(id).parent ?? system.around(id, t))
    if (home && home !== 'sun') return { name: info(home).name, go: () => select(home) }
    const far = about.kind === 'figure' ? (lookAt(figureOf(about.id)!) === 'home' ? 0 : Math.min(2.5 * shapeOf(figureOf(about.id)!, table).away.at(-1)!, (0.9 * GALAXY_LY) / tallness())) : 0
    const cluster = about.kind === 'vista' ? clusterOf(about.id) : null
    const km = id && isDeep(id) ? mapKm(id) : far ? far * LY_KM : cluster ? 2.5 * cluster.ly * LY_KM : about.kind === 'vista' ? Infinity : OVERVIEW_KM
    const to = spaceAt((km * tallness()) / LY_KM)
    return { name: spaceName(to), go: to.kind === 'vista' ? toGalaxy : () => around(km) }
  }
  /** What kind of thing it is, and in the same line the way to what it belongs to. */
  function kindLine(about: Topic, kind: string) {
    const up = outward(about)
    if (!up) return node('p', 'kind', kind)
    if (kind === tr('Planet')) kind = tr('Planet of the Solar System')
    const at = kind.indexOf(up.name)
    if (at < 0) return node('p', 'kind', kind, ' · ', button(up.name, up.go, 'up'))
    // In German, the name can be the beginning of a longer word, and half a word is no link.
    const end = at + up.name.length + /^\p{L}*/u.exec(kind.slice(at + up.name.length))![0].length
    return node('p', 'kind', kind.slice(0, at), button(kind.slice(at, end), up.go, 'up'), kind.slice(end))
  }

  /** What the card shows. On a phone, what comes first is all that it shows at first. */
  interface Content { head: HTMLElement[]; first: HTMLElement[]; rest?: HTMLElement[]; update(): void }
  function renderCard() {
    const about = topic()
    // First, because it knows from where somebody has come.
    tellAddress(about)
    document.body.classList.toggle('row', about.kind === 'row')
    document.body.classList.toggle('beside', camera.mode === 'row')
    const points = about.kind === 'guide' ? guide!.of.stops[guide!.step].points : undefined
    const pointed = bar.querySelector('.here') !== null
    for (const el of document.querySelectorAll(`.here, ${points ?? '.here'}`)) el.classList.toggle('here', points !== undefined && el.matches(points))
    if (bar.querySelector('.here')) rouse()
    else if (pointed) doze()
    const { head, first, rest = [], update } = sheet === 'sources' ? sourcesCard() : sheet === 'light' ? lightCard() : cardFor(about)
    panelBox.dataset.card = sheet ?? about.kind
    fill(cardHead, head)
    fill(cardBody, [node('div', 'first', ...first), ...rest])
    named = head[0].textContent!
    panelBox.ariaLabel = named
    const words = crossWords(about)
    if (shutter.ariaLabel !== words) shutter.ariaLabel = words
    refreshCard = () => {
      if (nameOf(topic()) !== nameOf(about)) return renderCard()
      // The card of a part of space stays the same while the view leaves what somebody has let go of.
      if (!('id' in about)) tellAddress(about)
      // Of a closed card, nobody sees the values.
      if (stand !== 'shut' || sheet || (boxed() && about.kind !== 'body')) update()
    }
    update()
    arrange()
    cover()
  }

  // Taken now, because later the address is another one.
  const home = new URL('./', document.baseURI).pathname
  /** What the address stands for. Undefined until the one somebody came with has been read. */
  let addressed: string | undefined
  /** The address goes along with the card, so that it can be copied or kept at any time. */
  function tellAddress(about: Topic) {
    // The first flight passes by everything and is about nothing.
    if (addressed === undefined || tour !== null || passing) return
    // Letting go is no step, so the address still says where the view is. Otherwise, going on from there would leave no way back.
    const near = !panel && dropped === target && about.kind !== 'row' ? inFocus() : null
    if (near) about = { kind: 'body', id: near }
    const thing = 'id' in about ? THINGS.find((x) => x.id === about.id) ?? MET.find((b) => b.id === about.id) : about.kind === 'enterprise' ? info('earth') : null
    const route = about.kind === 'row' || about.kind === 'route' ? ROUTES.find((r) => r.address === (about.kind === 'row' ? 'sizes' : 'route')) : about.kind === 'guide' ? ROUTES.find((r) => r.guide === guide!.of) : null
    const name = thing?.name ?? route?.name
    // A ride and each stop of a tour are places too, although they have no address of their own.
    // So is the same star or constellation at other times.
    const now = `${thing?.id ?? route?.address ?? (['ride', 'flash'].includes(about.kind) ? about.kind : '')}${about.kind === 'guide' ? ` ${guide!.step}` : ''}${about.kind === 'enterprise' ? ' enterprise' : ''}${about.kind === 'route' ? ` ${trip.from} ${trip.to}` : ''}${ages ? ' ages' : ''}`
    if (now === addressed || !history.state) return
    addressed = now
    const address = thing ? (isMet(thing.id) ? `${home}#${thing.id}` : `${home}${addressOf(thing.id)}/`) : route ? `${home}${route.address}/` : home
    if (left) {
      const before = left.runs ?? {}
      // Whoever goes somewhere else during a ride has left it for good. No step leads back into the middle of it, so what comes next takes its place.
      const done = before.ride !== undefined && !ride && before.guide === undefined
      if (!done) history.replaceState(left, '')
      const here = done ? before.ride : { entry: left.entry, today: left.today ?? false }
      // What a tour has begun goes on alone after its end, and then it is the tour that all of this began with.
      const outer = ends && before.guide !== undefined ? before.guide : undefined
      began = Object.fromEntries(running().map((run) => [run, outer !== undefined ? outer : before[run] !== undefined ? before[run] : here]))
      if (done) history.replaceState({ entry, runs: began }, '', address)
      else history.pushState({ entry: ++entry, runs: began }, '', address)
      kept.delete(entry)
      left = null
      unsaved = 1
    } else history.replaceState(history.state, '', address)
    document.title = name ? `${name} | ${SITE}` : SITE
  }

  // ---- back and forward -------------------------------------------------------------------
  /** One place in the browser's history. All of it stays in the browser. */
  interface Entry { entry: number; view?: string; guide?: { id: string; step: number; open: boolean } | null; /** The card is shut. */ closed?: boolean; /** Somebody has let go of what the view is with. */ dropped?: boolean; /** What runs there, each with the place from which it began, or with null if a link has led there. */ runs?: Runs; /** Whether its date is that of the present. */ today?: boolean }
  type Run = 'ride' | 'flash' | 'guide' | 'row' | 'ages' | 'route'
  type Runs = { [run in Run]?: { entry: number; today: boolean } | null }
  let { entry = 0 } = (history.state ?? {}) as Partial<Entry>
  /** What goes on by itself or has a look of its own, and is left as a whole. One can run inside another, such as a ride during a tour. */
  const running = (): Run[] => {
    const all = { ages, guide: guide !== null, row: camera.mode === 'row', flash: flash !== null, route: planning(), ride: ride !== null }
    return (Object.keys(all) as Run[]).filter((run) => all[run])
  }
  /** Where each of them began, as far as there is such a place. */
  let began: Runs = (history.state as Partial<Entry> | null)?.runs ?? {}
  // From now on, a place without a state is a link that somebody has just opened. Nothing is written there until it has been read.
  if (!history.state) history.replaceState({ entry }, '')
  /** Places that somebody left by going back or ahead. By then, the browser no longer lets us write to them. */
  const kept = new Map<number, Entry>()
  const entryNow = (): Entry => (awaited ? { ...awaited, entry, runs: began } : { entry, runs: Object.fromEntries(running().map((run) => [run, began[run] ?? null])), today: !ages && Math.abs(t - now()) < 1, view: writeView(viewNow()), guide: guide && { id: guide.of.id, step: guide.step, open: panel?.kind === 'guide' }, closed: stand === 'shut', dropped: target === dropped })
  /** What the place that somebody is about to leave looks like, until the next one has its address, or nothing has changed by the end of the trip. */
  let left: Entry | null = null
  /** Something that ran is over. It must not be one step back from what comes next, or both would lead to each other forever. */
  let over = false
  let ends = false
  /** While something happens that is no step of its own. */
  let quiet = false
  /** What this place is about while that is still on its way, or if it did not arrive: a view, or nothing if the address says it. Until somebody goes on, it must not become the place of what is on the screen. */
  let awaited: Omit<Entry, 'entry'> | null = null
  /** The years of a stop are there already, and only its words are still on their way. */
  let unsaid = false
  /** Somebody goes on through time without them. They would be wrong anywhere else. */
  function forgetWords() {
    if (!unsaid) return
    wish = awaited = null
    unsaid = false
    unsay()
  }

  /** Before somebody goes to another place. Moving and zooming are no steps, or the way back would be endless. */
  function leave() {
    // Light that arrives leads on by itself, and takes nothing away from somebody who reads.
    if (sheet && boxed() && !quiet) showSheet(null, false)
    if (left || quiet || tour !== null || addressed === undefined) return
    left = entryNow()
    ends = over
  }

  /** The same, once it is no longer the browser's current place. */
  function keep() {
    if (tour === null) kept.set(entry, left ?? entryNow())
    left = null
  }

  function forGood(go: () => void) {
    const here = entry
    over = true
    try { go() } finally { over = false }
    if (entry !== here) return
    renderCard()
  }
  /** Out of what runs, to where somebody was before it began, exactly as it was. Whoever came by a link has no such place. */
  function leaveRun(run: Run, go: () => void) {
    const place = began[run]
    if (place) history.go(place.entry - entry)
    else forGood(go)
  }

  /** What the cross of each of them does, and Escape. */
  const exits = { ride: () => leaveRun('ride', overview), flash: () => leaveRun('flash', closePanel), guide: () => leaveRun('guide', closePanel), ages: () => leaveRun('ages', goNow), row: () => leaveRun('row', overview), route: () => leaveRun('route', () => choose(trip.to)) }

  function quietly(go: () => void) {
    const before = quiet
    quiet = true
    try { go() } finally { quiet = before }
  }

  /** Exactly the view that somebody left there. */
  function goTo({ view, guide: at, closed, dropped: without }: Entry) {
    const there = { view, guide: at, closed, dropped: without }
    awaited = null
    unsaid = false
    if (needsNames(view ?? '')) {
      awaited = there
      return whenNamed(view!, () => goTo({ entry, ...there }))
    }
    const [seen, of] = [readView(view ?? ''), [BASICS, ...GUIDES].find(({ id }) => id === at?.id)]
    if ((seen?.years ?? null) !== null && !isReady()) {
      awaited = there
      return loadAges(() => goTo({ entry, ...there }))
    }
    if (menu.open) menu.close()
    if (calendar.open) when.hidePopover()
    search.close()
    if (sheet) showSheet(null, false)
    setStand(closed ? 'shut' : 'part')
    quietly(() => {
      if (!seen) return void (readAddress({ hash: view === undefined ? location.hash : '', pathname: location.pathname }) || overview())
      if (!smallMoons && needsRest(seen)) return later(() => goTo({ entry, ...there }))
      sound.play('go', -5)
      show(seen, !closed, without)
      if (!calm()) canvas.animate([{ opacity: 0 }, { opacity: 1 }], 350)
      if (!of?.stops[at!.step]) return
      const words = () => {
        awaited = null
        unsaid = false
        guide = stopOf(of, at!.step)
        if (at!.open) open({ kind: 'guide' }, false)
        else render()
      }
      if (smallMoons) return words()
      // The view does not have to wait for the numbers in the text.
      later(words)
      awaited = there
      unsaid = of.ages === true
    })
  }

  addEventListener('popstate', ({ state }: { state: Partial<Entry> | null }) => {
    // Somebody typed another address. That has no place of ours yet.
    if (typeof state?.entry !== 'number') return
    keep()
    entry = state.entry
    const at = kept.get(entry) ?? { ...state, entry }
    began = at.runs ?? {}
    // From here on, the browser has it again.
    kept.delete(entry)
    history.replaceState(at, '')
    // On a phone, going back closes what is open and opens nothing. Only the words of a stop are what it leads to.
    goTo(boxed() ? { ...at, closed: !at.guide?.open } : at)
  })
  /** After another page or a new start of this one, everything is as it was. When somebody leaves, it is too late to write that down. */
  let unsaved = 0
  function save(dt: number) {
    unsaved += dt
    // Safari allows 100 changes in 30 seconds.
    if (unsaved < 1 || tour !== null) return
    unsaved = 0
    const old = history.state as Entry | null
    if (!old) return readLink()
    const now = entryNow()
    if (now.view !== old.view || now.guide?.step !== old.guide?.step || now.guide?.open !== old.guide?.open || now.closed !== old.closed || now.dropped !== (old.dropped ?? false)) history.replaceState(now, '')
  }

  /** Writes what is below a name. What `more` says, mostly how long light needs for that way, has a line of its own. */
  function tell(el: HTMLElement, text: string, more = '') {
    if (el.dataset.says === text + more) return
    el.dataset.says = text + more
    el.replaceChildren(node('span', '', text, ...(more ? [text.endsWith('.') ? ' ' : '. ', node('span', 'time', more)] : [])))
  }
  const lightNeeds = (km: number) => tr`Light needs ${lightTime(km)}.`

  /** What runs by itself has the controls of time in its card. */
  const runs = {
    slower: iconButton('slower', tr('Backward, or slower'), () => shift(-1)),
    play: iconButton('pause', tr('Pause'), () => togglePause()),
    faster: iconButton('faster', tr('Forward, or faster'), () => shift(1)),
  }
  const transport = node('div', 'runs', ...Object.values(runs))
  transport.role = 'group'
  transport.ariaLabel = tr('Speed of time')
  /** Among the stars, a player leads from moment to moment. How fast the years run is said and changed where everything about time is. */
  const toMoment = (name: IconName, label: string, by: 1 | -1) => iconButton(name, label, () => { const next = timeline.next(by); if (next) goToEpoch(next) })
  const newPlays = () => ({ before: toMoment('skipback', tr('The moment before'), -1), play: iconButton('pause', tr('Pause'), () => togglePause()), next: toMoment('skip', tr('The next moment'), 1) })
  let plays = newPlays()
  /** Made anew with every card, because a button that is taken along to the next one would lose the keyboard on the way. */
  function player() {
    plays = newPlays()
    showStates()
    const el = node('div', 'runs', ...Object.values(plays))
    el.role = 'group'
    el.ariaLabel = tr('Moments')
    return el
  }

  function cardFor(about: Topic): Content {
    const far = node('p', 'far')
    far.id = 'words'
    /** Only the first of the main actions is white, or none would stand out. Among the stars of other times, whatever is chosen stands in time that runs. */
    const act = (...some: HTMLElement[]) => {
      if (ages && about.kind !== 'guide') some.unshift(player())
      for (const el of some.filter((el) => el.matches('.go')).slice(1)) el.classList.remove('go')
      return node('div', 'act', ...some)
    }
    const kind = (text: string) => node('p', 'kind', text)
    /** This has to be said for as long as the planets stand side by side. */
    const untrue = () => kind(tr('Not true: distances and light.'))
    /** Whoever misses the other dwarf planets in the row finds them in their list. */
    const others = button(tr('All dwarf planets'), () => search.show(false, { shelf: 'planets' }, tr('Dwarf planets')), 'within')
    const agesButton = () => mainButton('ages', tr('Stars over time'), () => openAges())
    /** For everything that needs nothing special. */
    const plain = (id: Thing['id'], says: () => string, ...actions: HTMLElement[]): Content => {
      const { name, kind, rest } = plainPart(id)
      return { head: [heading(name), kindLine(about, tr(kind))], first: [far, ...(actions.length || ages ? [act(...actions)] : [])], rest, update: () => tell(far, says()) }
    }
    const pixel = () => {
      const km = camera.height / innerHeight
      return tr`1 pixel is ${km < LY_KM ? formatKm(km, 3) : tr`${sig(km / LY_KM, 3)} light-years`}`
    }

    switch (about.kind) {
      case 'system': return {
        head: [heading(tr('Solar System'))], first: [far, act(mainButton('tour', tr('Take a tour'), () => menu.show('Tours')),
          ...(isNew ? [mainButton('controls', tr('Learn the controls'), () => startGuide(BASICS))] : []))],
        update() {
          if (camera.perspective) {
            // Everybody knows where a planet is, and from outside of all of them, where the Sun is. The closest thing can be a probe that nobody was looking for.
            const eye = eyeInSpace()
            const { id, km } = (length(eye) < orbitKm('neptune') ? BODIES.filter((b) => b.id === 'sun' || b.kind === 'Planet') : [info('sun')])
              .map((b) => toSurface(b.id, eye)).reduce((a, b) => (b.km < a.km ? b : a))
            return tell(far, tr`${formatKm(km)} to ${called(id)}.`, lightNeeds(km))
          }
          tell(far, `${pixel()}.${(2 * radiusOf('sun') * innerHeight) / camera.height < 1 ? tr(' Even the Sun is smaller.') : ''}`)
        },
      }
      case 'near':
      case 'far': return {
        head: [heading(spaceName(about))], first: [far, act(agesButton())], rest: plainPart('stars').rest,
        update() {
          const all = about.kind === 'near' ? '' : faintGlow ? tr('What binoculars show from Earth. ') : tr('What the naked eye sees from Earth. ')
          if (camera.perspective) return tell(far, tr`${all}The Sun is one of the dots, ${formatKm(length(eyeInSpace()))} away.`)
          const times = camera.height / innerHeight / (2 * orbitKm('neptune'))
          tell(far, `${all}${pixel()}${times < 1.5 ? '' : tr`, ${sig(times, 2)} times the orbit of Neptune`}.`)
        },
      }
      case 'figure': {
        const f = figureOf(about.id)!
        const { away } = shapeOf(f, table)
        const pull = button(tr('Pull it apart'), () => pullApart(f.id), 'go')
        const back = button(tr('See it from Earth'), () => seeFigure(f.id), 'go')
        return {
          ...plain(f.id, () => '', pull, back, ...(ages ? [] : [agesButton()])),
          update() {
            const look = lookAt(f)
            pull.hidden = !(back.hidden = look === 'home')
            if (ages) {
              set(back, tr('See it from the Sun'))
              return tell(far, setsOut() ? tr('It falls apart, because each of its stars has its own way. Drag the line, or press Play.') : tr('The lines stay tied to its stars, wherever they go.'))
            }
            const span = tr`${sig(away[0], 2)} to ${sig(away.at(-1)!, 2)} light-years`
            const unknown = f.stars.length > away.length
            if (look === 'apart') return tell(far, tr`The same stars from elsewhere. The lines from the Sun to them are ${span} long.${unknown ? tr(' One star is left out, because its distance is not well known.') : ''}`)
            const start = look === 'home' ? tr`${meaning(f) ? tr`${meaning(f)}, seen` : tr('Seen')} from Earth. It looks flat, but its stars are ${span} away.` : `${meaning(f) ? `${meaning(f)}. ` : ''}${tr`Its stars are ${span} away.`}`
            const pass = look === 'home' ? sunIn(f, t, system) : null
            const sun = pass && pass[0] <= t && t < pass[1] ? ` ${tr('The Sun is in front of it.')}` : ''
            tell(far, `${start}${sun}${unknown ? tr(' The distance of one more is not well known.') : ''}`)
          },
        }
      }
      case 'vista': {
        if (about.id === 'ages') {
          const view = button('', () => ((stays = !fromHome()) ? lookOut() : lookAround()), 'go')
          return {
            ...plain('ages', agesText, view),
            update() {
              set(view, fromHome() ? tr('Fly among the stars') : tr('See it from the Sun'))
              tell(far, agesText())
            },
          }
        }
        if (about.id === 'stars') return plain('stars', () => (faintGlow ? tr('What binoculars show from Earth, at true distances.') : tr('What the naked eye sees from Earth, at true distances.')), agesButton())
        const cluster = clusterOf(about.id)
        if (cluster) return plain(about.id, () => tr`${cluster.stars.toLocaleString(locale)} stars that were born together, ${Number(cluster.ly.toPrecision(3)).toLocaleString(locale)} light-years from Earth.`)
        const arm = armOf(about.id)
        if (arm) return plain(about.id, () => tr`${arm.places} places where stars are born show where it is.`)
        return plain('galaxy', () => tr`About 100 billion stars. ${camera.perspective ? tr`The Sun is one of them, ${sig(length(eyeInSpace()) / LY_KM, 2)} light-years away` : pixel()}.`, toCenter())
      }
      case 'row': {
        // The numbers change with every zoom, and the button must not lose the keyboard over that.
        const says = node('span')
        far.append(says, ' ', others)
        return { head: [heading(tr('Sizes')), untrue()], first: [far], update: () => tell(says, rowText()) }
      }
      case 'body': {
        const { id } = about
        const b = info(id)
        const head = [heading(b.name), kindLine(about, starSort(id) ?? tr(b.kind))]
        if (emptyOf(id) && !ages) return thrown ? fallCard(thrown, far, act) : spotCard(id as SpotId, head, act)
        const { lead, rest, update } = bodyPart(id)
        if (ages) {
          const says = () => (id === 'sun' ? tr('It moves, too, but the view goes along, so all else seems to move around it.') : wayText(id))
          return { head, first: [far, act()], rest, update() { update(); tell(far, says()) } }
        }
        // In the same places as on the ride: how long it took, and which one could be next.
        const came = arrival?.at === id ? arrival : null
        const next = came && nextRide(came)
        const visit = isDeep(id) ? visitOf(id) : null
        const craft = isProbe(id) && !isPoint(id) ? craftButton(id) : null
        const actions = [
          ...(came && next ? [mainButton('light', tr`Ride to ${called(next.id)}`, () => startRide(next.id))] : visit?.all ?? (id === 'sun' ? [] : [rideButton(id)])),
          ...(craft ? [craft.el] : []),
          ...(id === 'earth' ? [satellitesButton()] : []),
          ...(isStar(id) ? [agesButton()] : []),
          ...(visit ? [] : [mainButton('flash', tr('Send a flash'), () => startFlash(id))]),
          mainButton('route', tr('Directions'), () => plan(id === 'earth' ? undefined : { from: 'earth', to: id })),
        ]
        actions[0].classList.add('go')
        const took = came ? [node('p', 'elapsed', formatDuration(came.seconds), ' ', node('small', '', tr('from the Sun')))] : []
        return {
          head, first: [...took, ...(came && next ? [far] : lead), ...(isProbe(id) && isPoint(id) ? [node('p', 'more', tr('Only its place is shown here.'))] : []), act(...actions)], rest,
          update() {
            update()
            craft?.update()
            visit?.update()
            if (!came || !next) return
            // By then, it is somewhere else.
            if (Math.abs(t - came.t) > 1) {
              arrival = null
              return renderCard()
            }
            tell(far, tr`Next on the way out is ${called(next.id)}.`, tr`Sunlight needs ${formatDuration(next.seconds)}.`)
          },
        }
      }
      case 'absent': {
        const { id } = about
        const b = info(id)
        const refs = new References(id)
        const why = absence(id, t, system)
        far.append(node('span', '', why.text, refs.cite(why.source)))
        return {
          head: [heading(b.name), kindLine(about, tr(b.kind))], first: [far, act(backButton(system.span(id), id))], rest: endOf(refs, aboutLink(id)),
          // Before the launch, the way leads to another date than after the end.
          update() { if (absence(id, t, system).text !== why.text) renderCard() },
        }
      }
      case 'orbit': {
        const { id } = about
        const b = info(id)
        const { rest, update } = orbitPart(id)
        return {
          head: [heading(b.name), kindLine(about, tr(b.kind))], first: [far, act(backButton(system.span(id), id, 1))], rest,
          update() {
            update()
            const ring = ringOf(orbitOf(id)!, t, system)
            if (!ring) return
            const [, , takes] = orbitFacts(ring)
            tell(far, tr`About ${formatKm(Math.round(heightOf(ring)))} above the ground, and one orbit takes ${takes.value}. Its place on the orbit is only known here until ${dayOf(system.span(id).end)}.`)
          },
        }
      }
      case 'group': return plain(about.id, () => `${groupOf(about.id)!.where}.`)
      case 'border': return plain(about.id, () => `${borderOf(about.id)!.where}.`)
      case 'five': {
        const { of, text } = fiveOf(about.id)!
        return plain(about.id, () => text, button(of === 'moon' ? tr('Let a month pass') : tr('Let a year pass'), () => passTurn(about.id), 'go'))
      }
      case 'ring': return plain(about.id, () => `${raised(tr`${ringWidth(ringPartOf(about.id)!, String)} wide`)}.`)
      case 'guide': {
        const { of, step } = guide!
        const stop = of.stops[step]
        const last = step === of.stops.length - 1
        const words = node('span')
        const cite = new References(guide!.body).cite(stop.source)
        far.append(node('span', '', words, cite))
        const next = button(last ? tr('Finish') : tr('Next'), () => (last ? endGuide() : visit(step + 1)), 'go')
        const name = heading(stop.title)
        name.id = 'stop'
        // Read out along with the button that keeps the focus.
        next.setAttribute('aria-describedby', `${name.id} ${far.id}`)
        const before = button(tr('Back'), () => visit(step - 1))
        before.disabled = step === 0
        const count = node('p', 'kind count', tr`${step + 1} of ${of.stops.length}`)
        return {
          head: [name, count, ...(stop.mode === 'row' ? [untrue()] : [])], first: [far, act(before, next)],
          update: () => set(words, stop.text(system, t, coarse.matches)),
        }
      }
      case 'route': return routeCard(far, act)
      case 'enterprise': {
        far.append(node('span', '', ENTERPRISE.text, new References().cite(ENTERPRISE.source)))
        return { head: [heading(ENTERPRISE.name), kindLine(about, tr(ENTERPRISE.kind))], first: [far], update() {} }
      }
      case 'ride': {
        const r = ride!
        const passes = node('span')
        const elapsed = node('p', 'elapsed', passes, ' ', node('small', '', tr`of ${formatDuration(r.seconds)}`))
        const after = (km: number) => (km - r.startKm) / C_KM_S
        /** The orbits that are still ahead, the closest first. */
        const ahead = wayOf(r).slice(1).filter(({ km }) => after(km) > (t - r.t0) * DAY).sort((a, b) => a.km - b.km)
        const look = button('', () => { r.back = !r.back; lookAlong(true); refreshCard() })
        const note = node('p', 'more')
        return {
          head: [heading(tr`Sunlight to ${called(r.to)}`)], first: [elapsed, far, note, act(transport, look)],
          update() {
            set(look, r.back ? tr('Look ahead') : tr('Look back'))
            const s = (t - r.t0) * DAY
            set(passes, s < 1 ? '0 s' : formatDuration(Math.floor(s)))
            // At high speed, several can lie behind at once. The last one says where the light is.
            const passed = ahead.splice(0, ahead.filter(({ km }) => after(km) <= s).length).at(-1)
            if (passed) speak(tr`${passed.name}, after ${formatDuration(Math.round(after(passed.km)))}.`)
            // At first, its surface is all there is to see.
            const white = r.back && Math.asin(Math.min(1, radiusOf('sun') / (r.startKm + s * C_KM_S))) > Math.atan(camera.tan * Math.min(1, innerWidth / innerHeight))
            const left = formatDuration(Math.max(0, Math.ceil(r.seconds - s)))
            tell(far, paceNow() ? tr`${paceNow()}. Arrives in ${left}.` : tr`Arrives in ${left}.`)
            set(note, white ? tr('All this white is the Sun you have just left.') : tr('Without the distortions of relativity.'))
          },
        }
      }
      case 'flash': {
        const f = flash!
        const elapsed = node('p', 'elapsed')
        const { rest, update } = flashPart()
        return {
          head: [heading(tr`Flash from ${called(f.from)}`), kind(tr('Time since the light left'))], first: [elapsed, far, act(transport)], rest,
          update() {
            update()
            const s = (t - f.t0) * DAY
            const next = f.arrivals[met]
            set(elapsed, s < 1 ? '0 s' : formatDuration(Math.floor(s)))
            if (!next) return
            const left = formatDuration(Math.max(0, Math.ceil(next.seconds - s)))
            tell(far, paceNow() ? tr`${paceNow()}. Reaches ${called(next.id)} in ${left}.` : tr`Reaches ${called(next.id)} in ${left}.`)
          },
        }
      }
    }
  }

  /** One turn of both bodies, with the five spots going along. */
  function passTurn(id: FiveId) {
    const { of, viewKm: km, bodies } = fiveOf(id)!
    const days = physical(`${of}-l1`)!.orbitDays!
    if (t + days > RANGE.end) return refuse(tr('The data ends too soon for that.'))
    play({ center: bodies[0], km }, panel, { from: t, still: t + days / 4, until: t + days, gear: gearFor((days * DAY) / FALL_SECONDS), pause: false })
    if (camera.mode === 'free') camera.face(alongPair(`${of}-l1`))
  }

  /** An empty spot: first of all that it is one. */
  function spotCard(id: SpotId, head: HTMLElement[], act: (...some: HTMLElement[]) => HTMLElement): Content {
    const { why, who, holds } = aboutSpot(id)
    let from = node('sup')
    const { lead, rest, update } = bodyPart(id, (refs) => {
      from = refs.cite(WHY_FROM)
      const words = ({ text, source }: Note) => node('p', 'note', text, refs.cite(source))
      return [foldOf('who', [tr('Who is here')], words(who)), foldOf('holds', [tr('Does it hold things?')], words(holds))]
    })
    const empty = node('b')
    const falls = followedFor(id) !== undefined
    const force = mainButton('pulls', pulling ? tr('Hide the pulls') : tr('Show the pulls'), () => {
      pulling = !pulling
      renderCard()
    }, '')
    return {
      head, first: [...lead, node('p', 'more', empty, ` ${why}`, from), act(...(falls ? [mainButton('stone', tr('Let go of a stone'), () => letFall(id, 'stone'))] : []), force, mainButton('route', tr('Directions'), () => plan({ from: 'earth', to: id }), ''))],
      rest,
      update() {
        update()
        // From so close, nothing else is in view that could say where this is.
        set(empty, camera.bound < SPOT_KM ? tr('This is the spot. Nothing is here.') : tr('Nothing is here.'))
      },
    }
  }

  /** While something falls: how far it has come, and that there is no such thing. */
  function fallCard({ stone, what }: NonNullable<typeof thrown>, far: HTMLElement, act: (...some: HTMLElement[]) => HTMLElement): Content {
    const { id, start, end, met } = stone
    const refs = new References()
    const [days, whole] = [node('span'), node('small')]
    const teapot = what === 'teapot'
    const { name } = info(id)
    return {
      head: [heading(teapot ? tr`A teapot at ${name}` : tr`A stone at ${name}`), node('p', 'kind', madeUp(what))],
      first: [node('p', 'elapsed', days, ' ', whole), far, act(transport, button(tr('Again'), () => letFall(id, what, start)), button(tr('Done'), endFall))],
      rest: [node('p', 'note', ...stoneNotes(what).flatMap((n) => [n.text, refs.cite(n.source), ' '])), ...endOf(refs)],
      update() {
        set(days, tr`Day ${Math.floor(t - start + 1e-6)}`)
        set(whole, tr`of ${Math.round(end - start)}`)
        const km = stone.away(t)
        const away = km < 0.5 ? tr('Still in the spot.') : tr`${formatKm(km, 3)} from the spot.`
        tell(far, t >= end && met ? `${away} ${tr`It has met ${called(met)}.`}` : away)
      },
    }
  }
  const SPOT_KM = 30_000

  const rideButton = (id: BodyId) => mainButton('light', tr('Ride the light'), () => startRide(id))
  const goButton = (id: BodyId, text: string) => {
    const el = button(text, () => startRide(id), 'pick')
    const time = node('span')
    el.append(time)
    const update = () => {
      const aim = system.aimLight(id, day(), outlineOf(id))
      set(time, aim ? formatDuration(aim.seconds) : tr('No data'))
    }
    return { el, update }
  }

  const titleOf = ({ wikipedia }: { wikipedia: string }) => decodeURIComponent(wikipedia.split('/wiki/')[1]).replace(/_\(.*/, '').replace(/_/g, ' ')

  const labelOf = ({ label, mark }: Fact) => {
    const el = node('span', mark ? `swatch ${mark.shape}` : '', label)
    if (mark) el.style.setProperty('--c', mark.color)
    return el
  }
  const rowsOf = (list: Fact[], refs: References) => list.map((f) => {
    const value = node('span', '', f.value)
    return { label: f.label, main: f.main, value, el: node('div', '', node('dt', '', f.to ? button(f.label, () => choose(f.to!)) : f.list ? button(f.label, () => search.show(false, f.list)) : labelOf(f)), node('dd', '', value, refs.cite(f.source))) }
  })

  /** What stands below a name: the first value large, and below it, in words, what it is and what follows from it. */
  function leadOf(list: Fact[], refs: References) {
    const [big, small, words, light] = [node('span'), node('small'), node('span'), node('span')]
    words.id = 'words'
    light.id = 'light'
    const el = node('p', 'lead', node('b', '', big, small, refs.cite(list[0].source)), words, light, ...(list[1]?.lead ? [refs.cite(list[1].source)] : []))
    const write = ([first, second]: Fact[]) => {
      // What is in brackets is the same in another unit.
      const [value, other] = first.value.split(' (')
      set(big, value)
      set(small, other ? ` (${other}` : '')
      set(light, second?.lead ? ` ${second.lead}` : '')
      set(words, first.lead!)
    }
    write(list)
    return { el, write }
  }

  /**
   * Parts of the card that can be folded away. Each object begins with them as they are here, whatever was open for the
   * one before. A phone has no room for any of them at first, except for the values if somebody has asked for all of them.
   */
  const atFirst = () => ({ moments: false, who: layout === 'wide', holds: layout === 'wide', values: layout === 'wide' || settings.details, notes: layout === 'wide', speeds: layout === 'wide' })
  let unfolded: { of: string; parts: ReturnType<typeof atFirst> } | null = null
  function foldOf(kind: keyof ReturnType<typeof atFirst>, title: (Node | string)[], ...content: (Node | string)[]) {
    const of = nameOf(topic())
    if (unfolded?.of !== of) unfolded = { of, parts: atFirst() }
    const { parts } = unfolded
    const fold = node('details', '', node('summary', '', ...title), node('div', '', ...content))
    fold.open = parts[kind]
    fold.addEventListener('toggle', () => (parts[kind] = fold.open))
    return fold
  }
  /** Opens one that lies below what shows. */
  function unfold(fold: HTMLDetailsElement) {
    fold.open = true
    setStand('whole')
    fold.scrollIntoView({ block: 'start' })
    fold.querySelector('summary')!.focus({ preventScroll: true })
  }

  /** What happened on the way of a probe. */
  const flights = new Map<BodyId, Moment[]>()
  function flightOf(id: BodyId) {
    let list = flights.get(id)
    if (!list) flights.set(id, (list = momentsOf(id, system)))
    return list
  }
  function momentList(id: BodyId, refs: References) {
    const list = flightOf(id)
    if (!list.length) return []
    const rows = list.map((m) => {
      const more = [...(m.t > DATA_FROM ? [tr('planned')] : []), ...(m.within ? [tr`within ${formatKm(m.within)}`] : [])].join(', ')
      const el = button('', () => watch(id, m, panel), 'pick')
      el.append(node('b', '', m.text, ...(more ? [node('small', '', more)] : [])), node('time', '', shortDay(m.t)))
      return el
    })
    const [far, noon] = [list.some((m) => m.within), list.some((m) => m.dayOnly)]
    const cite = refs.cite(['horizons', 'pck', 'wikipedia', ...list.flatMap((m) => m.source ?? [])])
    const note = far || !noon ? node('p', 'more', tr('Distances count from the surface or the clouds.'), cite, noon ? tr(' Where only the day is known, the view goes to noon.') : '')
      : node('p', 'more', tr(' Where only the day is known, the view goes to noon.').trim(), cite)
    return [foldOf('moments', [tr('Moments of its flight'), node('span', '', String(list.length))], ...rows, note)]
  }

  /** All speeds at once, and from Earth also how a real probe would go. */
  function speedsPart() {
    const refs = new References()
    const paces = PACES.map((pace) => {
      const time = node('time')
      const el = button('', () => setPace(pace), 'pick')
      el.ariaPressed = String(pace === trip.pace)
      el.append(node('b', '', pace.name, node('small', '', pace.speed)), time)
      return { pace, el, time }
    })
    const ends = node('p', 'kind')
    const low = nearGround(trip, system) !== null
    const note = node('p', 'more', low ? tr('In a straight line, from the ground up, as if everything stood still. Only light really goes straight.') : tr('In a straight line, from middle to middle, as if everything stood still. Only light really goes straight.'), refs.cite(PACES.map(({ source }) => source)))
    const flight = trip.from === 'earth' && isGoal(trip.to) ? flightPart(trip.to, refs) : null
    const update = () => {
      const [km, digits] = [wayKm(trip, t, system), digitsOfWay(trip, t, system)]
      for (const { pace, time } of paces) set(time, takesFor(km, digits, pace))
      set(ends, Math.abs(t - now()) < 1 ? tr`From ${called(trip.from)} to ${called(trip.to)}` : tr`From ${called(trip.from)} to ${called(trip.to)} on ${shortDay(t)}`)
      flight?.update()
    }
    const fold = foldOf('speeds', [tr('Compare all speeds')], ends, ...paces.map(({ el }) => el), note)
    return { fold, content: [fold, ...(flight?.content ?? []), ...endOf(refs)], update }
  }

  function flightPart(id: BodyId, refs: References) {
    const row = (label: string) => {
      const [name, value] = [node('dt', '', label), node('dd')]
      return { name, value, el: node('div', '', name, value) }
    }
    const flightNow = () => voyage?.flight ?? nextFlight(id, t, system)
    const [leaves, arrives, takes, speed] = [row(tr('Next good launch')), row(tr('Arrives')), row(tr('Flight')), row(tr('Leaves Earth at'))]
    const list = node('dl', '', ...[leaves, arrives, takes, speed].map((r) => r.el))
    const none = node('p', 'more', tr('After this date, no good launch arrives before 2100, where the data ends.'))
    const watchButton = button(tr('Watch this flight'), () => depart(flightNow()!), 'plain')
    return {
      content: [
        node('h2', '', tr('As a probe would fly')),
        node('p', 'more', tr`One push at Earth, then around the Sun without engines, to where ${called(id)} will be. Unless it brakes there, it flies past.`),
        list, none, watchButton,
        node('p', 'more', tr('Our own calculation, from JPL’s positions and the pull of the Sun alone.'), refs.cite(['horizons', 'lambert']), tr(' Many real missions swing past other planets to save fuel.')),
      ],
      update() {
        const flight = flightNow()
        list.hidden = watchButton.hidden = !flight
        none.hidden = flight !== null
        if (!flight) return
        const { leave, arrive, away } = flight
        const under = voyage && t > leave && t < arrive
        set(leaves.name, voyage ? tr('Launch') : tr('Next good launch'))
        set(leaves.value, shortDay(leave))
        set(arrives.value, shortDay(arrive))
        set(takes.value, under ? tr`Day ${Math.ceil(t - leave).toLocaleString(locale)} of ${(arrive - leave).toLocaleString(locale)}` : roughly((arrive - leave) * DAY))
        set(speed.value, formatSpeed(away, 3))
      },
    }
  }

  /**
   * One button for what is out among the stars. All of it is first seen up close, so it leads one step further out, and from
   * the last one back in. The keyboard stays on it.
   */
  function visitOf(id: BodyId) {
    const steps = [
      { text: tr('Zoom out to the Sun'), go: () => select(id, false, mapKm(id)) },
      ...(groupKm(id) ? [{ text: pairOf(id) ? tr('Both stars') : info(id).parent ? tr('Show its orbit') : tr('Surrounding stars'), go: () => select(id, false, groupKm(id)) }] : []),
      ...(isPoint(id) ? [] : [{ text: tr('Up close'), go: () => select(id, false, closeKm(id)) }]),
    ]
    const next = () => steps[(Math.min(stageOf(id), steps.length - 1) + steps.length - 1) % steps.length]
    const el = button(next().text, () => next().go(), 'go')
    return { all: steps.length > 1 ? [el] : [], update: () => set(el, next().text) }
  }

  /** From a spacecraft to its path, and back. */
  function craftButton(id: BodyId) {
    const near = () => stageOf(id) === 2
    const el = mainButton('craft', '', () => select(id, false, near() ? pathKm(id) : closeKm(id)), 'path')
    // Both words take their room at all times. Otherwise, another button could slip under the finger.
    const [there, back] = [node('span', '', tr('Up close')), node('span')]
    const words = el.querySelector('span')!
    words.className = 'either'
    words.append(there, back)
    return {
      el,
      update() {
        there.classList.toggle('off', near())
        back.classList.toggle('off', !near())
        // Most only pass planets, and have no orbit to show.
        set(back, isLow(id) || system.around(id, t) ? tr('Show its orbit') : tr('Show its path'))
      },
    }
  }

  /** Where there is more about it. Nearly no star with a number and no satellite has an article. */
  function aboutLink(id: BodyId) {
    const b = info(id)
    if (!b.record) return link(b.wikipedia, tr`${titleOf(b)} on Wikipedia`)
    return link(b.record, isStar(id) ? tr`${b.name} in SIMBAD` : tr`${b.name} in the catalog of CelesTrak`)
  }

  /** What is known about it, and the two values that come first. */
  function bodyPart(id: BodyId, between: (refs: References) => HTMLElement[] = () => []) {
    const b = info(id)
    const refs = new References(id)
    // At another time, the card still says what is known, and that is about today.
    const list = (all = settings.details) => facts(id, day(), system, all)
    const more = list(true).length > list(false).length
    const split = (all: Fact[]) => ages ? [[], all] : [all.filter((f) => f.lead !== undefined), all.filter((f) => f.lead === undefined)]
    const [first, others] = split(list())
    const lead = first.length ? leadOf(first, refs) : null
    const rows = rowsOf(others, refs)
    const moments = [...between(refs), ...momentList(id, refs)]
    const update = () => {
      const [first, others] = split(list())
      // A probe that arrives at a planet gets other rows.
      if (others.length !== rows.length || others.some((f, i) => f.label !== rows[i].label)) return renderCard()
      lead?.write(first)
      others.forEach((f, i) => set(rows[i].value, f.value))
    }
    const nights = b.look !== 'spot' && b.look !== 'star' && b.look !== 'hole' && !isPoint(id) ? nightNotes(id, settings.night) : []
    const note = node('p', 'note', ...[...noteOf(id, system), ...nights].flatMap((n) => [n.text, refs.cite(n.source), ' ']))
    const part = (main: boolean) => rows.filter((r) => (r.main ?? false) === main).map((r) => r.el)
    const toggle = button(settings.details ? tr('Fewer values') : tr('More values'), () => menu.set('details', !settings.details), 'quiet')
    return {
      lead: lead ? [lead.el] : [], update,
      rest: [
        ...(ages ? [node('p', 'more', tr('All values are those of today.'))] : []), node('dl', 'key', ...part(true)),
        ...moments,
        foldOf('values', [isStar(id) ? tr('Brightness and speed') : isDeep(id) || emptyOf(id) ? tr('Place and motion') : isProbe(id) ? tr('Distances and launch') : tr('Orbit and rotation')], node('dl', '', ...part(false)), ...(more ? [toggle] : [])),
        foldOf('notes', [tr('What you see here')], note),
        ...endOf(refs, aboutLink(id)),
      ],
    }
  }

  /** For what is not there on the date shown: a button to a date when it is. */
  function backButton({ start, end }: { start: number; end: number }, id: LabelId, most = 30) {
    const margin = Math.min(most, (end - start) / 2)
    const when = t < start ? start + margin : end - margin
    return button(tr`Go to ${monthOf(when)}`, () => {
      jumpTo(when)
      choose(id)
    }, 'go')
  }

  /** For the weeks in which only its orbit is known. */
  function orbitPart(id: BodyId) {
    const b = info(id)
    const o = orbitOf(id)!
    const refs = new References(id)
    const factsNow = () => orbitFacts(ringOf(o, t, system)!)
    const rows = rowsOf(factsNow(), refs)
    return {
      update() { if (ringOf(o, t, system)) factsNow().forEach((f, i) => set(rows[i].value, f.value)) },
      rest: [
        node('dl', '', ...rows.map((r) => r.el)),
        node('p', 'note', ...orbitNotes(o, ringOf(o, t, system)!, system).flatMap((n) => [n.text, refs.cite(n.source), ' '])),
        ...endOf(refs, link(b.wikipedia, tr`${titleOf(b)} on Wikipedia`)),
      ],
    }
  }

  /** The link to the view on the screen. */
  const viewLink = () => {
    // Without its stop, a tour would only be a view for whoever opens the link: no text, and no way on.
    const stop = panel?.kind === 'guide' && ROUTES.some((r) => r.guide === guide!.of) ? `&stop=${guide!.step + 1}` : ''
    return `${location.origin}${location.pathname}#${writeView(viewNow())}${stop}`
  }
  /** How every card ends. */
  const endOf = (refs: References, article?: HTMLAnchorElement) => [refs.list(article), node('p', 'report', feedbackLink(tr('Report an error'), 'wrong-data', viewLink))]

  const toCenter = () => mainButton('hole', tr('To the center'), () => select('sgra'))

  /** All moments on the timeline. */
  function epochList() {
    const rows = epochs.map((e) => {
      const el = button('', () => {
        // On a phone, the list would cover what it leads to.
        if (boxed() && stand === 'whole') setStand('part')
        goToEpoch(e)
      }, 'pick')
      el.append(node('i', `moment ${e.kind}`), node('b', '', e.name || tr('A star without a name'), node('small', '', e.kind === 'pass' ? tr('passes the Sun') : tr('brightest star, at its peak'))), node('time', '', whenIs(e.years)))
      return el
    })
    return [foldOf('moments', [tr('Moments'), node('span', '', String(rows.length))], ...rows)]
  }

  /** What is known about everything that is no single object. */
  function plainPart(id: Thing['id']) {
    const { name, kind, facts, more, notes, wikipedia } = aboutOf(id, day(), system, table)
    const refs = new References()
    const list = (all: Fact[]) => node('dl', '', ...rowsOf(all, refs).map((r) => r.el))
    return {
      name, kind,
      rest: [
        list(facts), ...(id === 'ages' ? epochList() : []),
        ...(more ? [node('h2', '', more.title), list(more.facts)] : []),
        ...notes.map((parts, i) => node('p', i ? 'more' : 'note', ...parts.flatMap((n) => [n.text, ...(n.source.length ? [refs.cite(n.source)] : []), ' ']))),
        ...endOf(refs, wikipedia ? link(wikipedia, tr`${titleOf({ wikipedia })} on Wikipedia`) : undefined),
      ],
    }
  }

  function sourcesCard(): Content {
    const list = node('ol', 'refs')
    for (const s of Object.values(SOURCES)) list.append(node('li', '', link(s.url, s.label)))
    return { head: [heading(tr('Sources')), node('p', 'kind', tr('Every number and image here comes from one of these.'))], update() {}, first: [
      list,
      node('p', 'note', tr('Star data adapted from the HYG catalog by astronexus and shared under '), link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0'),
        tr('. Everyone whose data is used here, with licenses and what was changed: '), link(`${import.meta.env.BASE_URL}credits.txt`, tr('credits')),
        tr('. Drawn with '), link(`${import.meta.env.BASE_URL}licenses.txt`, 'three.js'), tr(', set in '), language === 'vi' ? link(`${import.meta.env.BASE_URL}saira-license.txt`, 'Saira của Omnibus-Type') : link(`${import.meta.env.BASE_URL}oxanium-license.txt`, 'Oxanium by Severin Meyer'),
        tr('. NASA, JPL, and ESA do not endorse this site.')),
    ] }
  }

  function lightCard(): Content {
    const refs = new References()
    const goals = BODIES.filter((b) => (b.kind === 'Planet' || b.leaving) && system.exists(b.id, day())).map((b) => goButton(b.id, b.name))
    return {
      head: [heading(tr('Ride the light')), node('p', 'kind', tr`Leave the Sun’s surface at ${formatSize(C_KM_S, 9)} every second.`, refs.cite(['light']), tr(' Where to?'))],
      first: goals.map((g) => g.el),
      update: () => goals.forEach((g) => g.update()),
    }
  }

  function flashPart() {
    const f = flash!
    const refs = new References()
    const [distance, last, next] = [node('dd'), node('dd'), node('dd')]
    const row = (label: string, value: HTMLElement, cite?: HTMLElement) => node('div', '', node('dt', '', label, ...(cite ? [cite] : [])), value)
    return {
      update() {
        const s = (t - f.t0) * DAY
        const km = radiusAt(f, t)
        const [before, after] = [f.arrivals[met - 1], f.arrivals[met]]
        set(distance, km < 1e7 ? formatKm(km) : `${formatKm(km)} (${formatAu(km)})`)
        set(last, before ? tr`${info(before.id).name}, ${met} of ${f.arrivals.length}` : tr('Nothing yet'))
        set(next, after ? tr`${info(after.id).name} in ${formatDuration(Math.max(0, Math.ceil(after.seconds - s)))}` : '')
      },
      rest: [
        node('dl', '', row(tr('Radius'), distance, refs.cite(['light'])), row(tr('Last met'), last), row(tr('Next'), next, refs.cite(['horizons']))),
        node('p', 'note', tr('Light spreads as a sphere, and nobody could see it from the side. The circle marks where it is in the plane of Earth’s orbit, or in one parallel to it. Objects above or below that plane are met after the circle has passed them, far out by minutes or even hours. What stands in the way of the light is ignored.')),
        ...endOf(refs),
      ],
    }
  }

  const status = $('#status')
  let statusTimer = 0
  function say(text: string, busy = false) {
    status.textContent = text
    status.classList.add('on')
    status.classList.toggle('busy', busy)
    clearTimeout(statusTimer)
    // What is on its way says so until it is there.
    if (!busy) statusTimer = window.setTimeout(fade, 6000)
  }
  function fade() {
    status.classList.remove('on')
    clearTimeout(statusTimer)
    // Once it has faded, a screen reader should not come across it either.
    statusTimer = window.setTimeout(() => (status.textContent = ''), 500)
  }
  status.addEventListener('click', fade)
  const spoken = $('#spoken')
  /** For what can be seen anyway, but not heard. Each has a line of its own, so that none cuts off another, and goes again, so that nobody comes across it later. */
  function speak(text: string) {
    const line = node('span', '', `${text} `)
    spoken.append(line)
    setTimeout(() => line.remove(), 6000)
    return line
  }
  /** Nobody waits any more: for this, or for anything. Something else may have been said since. */
  function unsay(text = status.textContent) {
    if (status.classList.contains('busy') && status.textContent === text) fade()
  }

  // ---- satellites -------------------------------------------------------------------------
  /** Why there are none to see, although somebody wants to. */
  const missing = () => (!satellites.near || row ? 'away' : !satellites.here ? 'file' : t < SPUTNIK ? 'none' : t < satellites.start ? 'past' : t > satellites.end ? 'later' : Math.abs(rate()) >= FAST ? 'pace' : '')
  /** On this day, there was the first one. */
  const SPUTNIK = fromUnix(Date.UTC(1957, 9, 4) / 1000)
  /** What was said last about them. */
  let why = ''
  function tellSatellites() {
    if (!settings.satellites) return
    why = missing()
    if (why === 'away') return say(tr('The satellites can be seen around Earth.'))
    if (why === 'file') return say(tr('Loading the satellites'))
    if (why === 'pace') return say(tr('The satellites are hidden, because time runs too fast to follow them.'))
    const n = (x: number) => x.toLocaleString(locale)
    if (why === 'none') return say(tr('There were no satellites yet.'))
    if (why === 'later') return say(tr`The places of the satellites are only known here until ${dayOf(satellites.end)}.`)
    if (why === '') return say(coarse.matches ? tr`${n(satellites.count)} active satellites. The dots show where they are, not how large. Tap one for its name.` : tr`${n(satellites.count)} active satellites. The dots show where they are, not how large. Point at one for its name.`)
    const there = orbitersAt(toUnix(t))
    say(there ? tr`Where each satellite was then is not known here, only how many objects were tracked around Earth: ${n(there.all)}.` : tr('There is no list of satellites for this date.'))
  }
  function tellSwarm() {
    const button = panelBox.querySelector<HTMLButtonElement>('.swarm')
    if (button) button.ariaPressed = String(settings.satellites)
  }
  function switchSatellites() {
    satellites.lost = false
    tellSatellites()
  }
  /** Says so once when they go away or come back while somebody looks at Earth. */
  function watchSatellites() {
    if (settings.satellites && satellites.here && satellites.near && missing() !== why && !row && !ride && tour === null) tellSatellites()
  }
  /** Whoever asks for dots wants more than names. */
  function askForSatellites() {
    menu.set('onlyNames', false)
    menu.set('satellites', true)
  }
  function satellitesButton() {
    const el = mainButton('satellites', tr('Satellites'), () => (settings.satellites ? menu.set('satellites', false) : askForSatellites()), 'swarm')
    el.ariaPressed = String(settings.satellites)
    return el
  }

  function refuse(text: string) {
    say(text)
    sound.play('no')
  }

  // ---- controls ---------------------------------------------------------------------------
  const HINTS: Record<Exclude<Mode, 'row'>, [string, string]> = {
    top: [tr('Drag to move, scroll to zoom.'), tr('Drag to move, pinch to zoom.')],
    iso: [tr('Drag to move, scroll to zoom, Q and E to turn.'), tr('Drag to move, pinch to zoom.')],
    free: [tr('Drag to turn around what you hold, scroll to zoom, right button to slide, W A S D to fly.'), tr('Drag to turn around the object, pinch to zoom, two fingers to slide.')],
  }
  function setMode(mode: Mode) {
    // Pressed again, the button leads back. After zooming or moving, it first shows the whole row again.
    if (mode === 'row') {
      if (row) return fitted ? overview() : lineUp()
      const stop = guide?.of.stops.findIndex((s) => s.mode === 'row') ?? -1
      return stop < 0 ? lineUp() : visit(stop)
    }
    if (row) {
      usual = mode
      overview()
      return hint(HINTS[mode][coarse.matches ? 1 : 0])
    }
    if (ride) overview()
    letGo()
    const landing = camera.mode === 'free' && mode !== 'free' && camera.flying
    const away = landing ? length(camera.eye) : 0
    camera.setMode(mode)
    // Back on the map: center on the body the eye was travelling with, at about the same distance.
    if (landing) camera.flyTo(Math.max(minHeight(target) * 4, Math.min(MAX_HEIGHT, away * 0.83)))
    // From beside the Sun, a map would show nothing but the Sun.
    if (ages && mode !== 'free' && (landing ? away : camera.height) < LY_KM) lookAround()
    if (planning()) aim()
    hint(HINTS[mode][coarse.matches ? 1 : 0])
  }
  const coarse = matchMedia('(pointer: coarse)')
  const WELCOME = coarse.matches ? tr('Pick a name. Drag to turn, pinch to zoom.') : tr('Pick a name. Drag to turn, scroll to zoom.')
  const hintBox = $('#hint')
  let hintTimer = 0
  function hint(...parts: (string | Node)[]) {
    hintBox.replaceChildren(...parts)
    hintBox.classList.add('on')
    fadeHint()
  }
  function fadeHint(ms = 8000) {
    clearTimeout(hintTimer)
    hintTimer = window.setTimeout(() => hintBox.classList.remove('on'), ms)
  }
  hintBox.addEventListener('click', () => fadeHint(0))

  // ---- what steps back --------------------------------------------------------------------
  const bar = $('#bar')
  let dozing = 0
  let due = 0
  /** Only of a mouse. After a tap, a phone goes on as if the finger were still there. */
  let hovers = false
  function rouse() {
    clearTimeout(dozing)
    due = 0
    bar.classList.add('awake')
  }
  /** The words of the bar go, unless somebody is there. At the start there is more time to read, and only a touch on space cuts that short. */
  function doze(ms = REST) {
    const at = performance.now() + ms
    if (ms && at < due) return
    clearTimeout(dozing)
    // Not a moment later, or the end of a quick tap would put it off.
    if (!ms) return rest()
    due = at
    dozing = window.setTimeout(rest, ms)
  }
  function rest() {
    due = 0
    if (!calendar.open && !menu.open && !hovers && !bar.matches(':has(:focus-visible, .here)')) bar.classList.remove('awake')
  }
  const [REST, READ] = [2500, 4200]
  /** At the start, everybody sees what there is. */
  function showBar() {
    rouse()
    doze(READ)
  }
  bar.addEventListener('pointerdown', rouse, true)
  bar.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return
    hovers = true
    rouse()
  })
  bar.addEventListener('pointerleave', () => {
    hovers = false
    doze(600)
  })
  bar.addEventListener('focusin', (e) => { if ((e.target as Element).matches(':focus-visible')) rouse() })
  bar.addEventListener('focusout', () => doze())
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { if (bar.matches('.awake')) doze() })
  $('#view').addEventListener('pointerdown', () => {
    gauge.fold(0)
    doze(0)
  })
  // ---- what a finger pulls up and down on a phone -------------------------------------------
  const hang = (by: number) => { for (const el of [$('#scale'), $('#ages'), $('#center')]) el.style.translate = by ? `0 ${by}px` : '' }
  /** A finger holds it, and until it lets go, nothing else moves. */
  const isHeld = () => panelBox.matches('.held')
  /** How high the card would be, px. */
  function heightAs(next: Stand) {
    const before = stand
    stand = next
    arrange()
    fitCard()
    const height = panelBox.offsetHeight
    stand = before
    arrange()
    fitCard()
    return height
  }
  /** At its full height a finger scrolls, until it is at the beginning and pulls further down. */
  const pullable = (on: Element, finger: boolean, body: HTMLElement, all: boolean) =>
    !boxed() || on.closest('input') ? false : !body.contains(on) || on.closest('#moment') ? true : !finger ? false : !all ? true : body.scrollTop <= 0 && 'down'
  pulls(panelBox, {
    can: (on, finger) => pullable(on, finger, cardBody, sheet !== null || stand === 'whole'),
    get up() {
      if (sheet || stand === 'whole' || !(stand === 'shut' || isPart())) return undefined
      // From the one line, a long pull leads all the way up.
      return (by: number) => setStand(stand === 'shut' && -by < heightAs('part') - panelBox.offsetHeight + ENOUGH ? 'part' : 'whole', by)
    },
    room: () => heightAs('whole') - panelBox.offsetHeight,
    down(by) {
      const before = panelBox.offsetHeight
      if (sheet) {
        showSheet(null)
        return sink(panelBox, panelBox.offsetHeight - before + by)
      }
      setStand(stand === 'whole' && before - by > heightAs('part') - ENOUGH ? 'part' : 'shut', by)
    },
    moved(by) {
      panelBox.classList.toggle('held', by !== 0)
      hang(by)
    },
  })
  // The same by a tap on the name, by a wheel, and by whoever gets to something below the edge with the keyboard.
  cardHead.addEventListener('click', (e) => { if (boxed() && !(e.target as Element).closest('button, a') && (stand === 'shut' || isPart())) upward() })
  cardBody.addEventListener('wheel', ({ deltaY }) => { if (deltaY > 0 && isPart()) setStand('whole') }, { passive: true })
  cardBody.addEventListener('scroll', () => { if (cardBody.scrollTop > 0 && isPart()) setStand('whole') })
  // What unfolds would stay out of sight.
  cardBody.addEventListener('click', (e) => { if ((e.target as Element).closest('summary') && isPart()) setStand('whole') })
  /** What has opened comes up from where the card was. */
  function raise(box: HTMLElement) {
    if (boxed()) sink(box, box.offsetHeight - (stand === 'shut' ? panelBox.offsetHeight : 0))
  }
  /** What opens in the place of the card begins at half the height of the screen, apart from the menu, and has no line that is left of it. */
  function pullsToo(box: HTMLElement, body: () => HTMLElement, close: () => void) {
    const isAll = () => box.matches('.whole') || body().scrollHeight <= body().clientHeight + 1
    const setAll = (on: boolean, by = 0) => {
      const before = box.offsetHeight
      box.classList.toggle('whole', on)
      if (!on) body().scrollTop = 0
      if (boxed()) sink(box, box.offsetHeight - before + by)
    }
    pulls(box, {
      can: (on, finger) => pullable(on, finger, body(), isAll()),
      get up() { return isAll() ? undefined : (by: number) => setAll(true, by) },
      room() {
        const before = box.offsetHeight
        box.classList.add('whole')
        const all = box.offsetHeight
        box.classList.remove('whole')
        return all - before
      },
      down(by) {
        const before = box.offsetHeight
        if (box.matches('.whole:not(.high)') && before - by > innerHeight / 2 - ENOUGH) return setAll(false, by)
        close()
        sink(panelBox, panelBox.offsetHeight - before + by)
      },
    })
    box.addEventListener('scroll', ({ target }) => { if (boxed() && target === body() && body().scrollTop > 0 && !isAll()) setAll(true) }, true)
    box.addEventListener('wheel', ({ deltaY }) => { if (boxed() && deltaY > 0 && !isAll()) setAll(true) }, { passive: true })
    box.addEventListener('click', (e) => {
      const on = e.target as Element
      if (boxed() && !isAll() && (on.closest('summary') || (on.closest('header, .grip') && !on.closest('button')))) setAll(true)
    })
  }

  // ---- menu and search --------------------------------------------------------------------
  let settings: Settings
  const menu = new Menu({
    settings(s, changed) {
      settings = s
      music.setMuted(!s.music)
      music.setVolume(s.volume)
      if (changed === 'music') {
        wanted = true
        music.start()
      }
      scene.brightNights = s.night
      scene.brightRings = s.rings
      sound.on = s.sound
      if (changed) tellSwarm()
      if (changed === 'satellites') switchSatellites()
      document.body.classList.toggle('only-names', s.onlyNames)
      if (changed) showStates()
      if (panel?.kind === 'body') render()
    },
    sources: () => showSheet('sources'),
    flight: startTour,
    guide: startGuide,
    view: viewLink,
    share,
    views: () => (ride ? null : looks),
    ages: () => ages,
    light: () => showSheet('light'),
    sizes: () => lineUp(),
    route: () => plan(),
    travel: () => openAges(),
    hide: () => setClean(true),
    playing: () => played,
    silent: () => !wanted,
    opened(before) {
      // The layers show what they change, so they leave half of a phone's screen to it. The menu has the height of the search.
      const high = menu.section !== 'Layers'
      $('#menu').classList.toggle('high', high)
      $('#menu').classList.toggle('whole', high)
      // Some settings load the page again.
      save(1)
      held.clear()
      hideTip()
      sound.play('open')
      makeRoom('menu')
      showStates()
      cover()
      watchBack()
      if (!before) raise($('#menu'))
    },
    // The focus goes back to where it was, and that has to be there again.
    closes: () => cover(false, false),
    closed(more) {
      if (!more) sound.play('close')
      showStates()
      cover()
      watchBack()
      // On a phone, the button that opened it can be gone with the card.
      if (!more && boxed() && (document.activeElement === document.body || !document.activeElement?.checkVisibility())) grip.focus({ preventScroll: true })
      doze()
    },
  })
  const [menuButton, layersButton] = [$('#menu-button'), $('#layers-button')]
  /** The same button closes what it has opened. What the other one has opened gives way to it. */
  function toggleMenu(section: 'Layers' | null) {
    if (menu.open && (menu.section === 'Layers') === (section === 'Layers')) menu.close()
    else menu.show(section)
    showStates()
  }
  menuButton.addEventListener('click', () => toggleMenu(null))
  showButton.addEventListener('click', () => setClean(false))
  layersButton.addEventListener('click', () => toggleMenu('Layers'))

  // ---- music ------------------------------------------------------------------------------
  let toldLost = false
  let played = ''
  /** The settings say what is playing, and have all tracks and their makers. */
  function nowPlaying(track: Track | null, zone: Zone) {
    played = track ? tr`${track.title} by ${ALBUMS[zone].by}` : ''
    menu.tellPlaying(played)
    if (!music.lost || toldLost) return
    toldLost = true
    say(tr('The music could not be loaded.'))
  }
  function toggleMusic() {
    // It is on from the start, but silent until the first press. If this is the first one, somebody wants to hear it.
    menu.set('music', !settings.music || !music.playing)
  }
  $('#music').addEventListener('click', toggleMusic)
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
    addEventListener(type, (e) => {
      const own = (e.target instanceof Element && e.target.closest('#music')) || (e instanceof KeyboardEvent && e.key.toLowerCase() === 'm')
      if (!own && wanted) music.start()
    }, { capture: true, passive: true })
  }
  /** How far the view reaches, or will after the trip that is under way, in AU: as far from the Sun as it is, or as wide as it is. */
  function reach() {
    const { height, offset } = camera.goal
    return Math.max(length(add(targetPosition(), offset)), height / tallness()) / AU_KM
  }
  const zones = new Zones()
  function followMusic() {
    const au = reach()
    const zone = zones.at(au, performance.now())
    music.setZone(zone)
    if (zones.near(au)) music.prepare(zone === 'system' ? 'beyond' : 'system')
  }

  /** Tours have a name, too, and so do the whole system and the row of planets. */
  const TRIPS: Goal[] = [
    { id: 'home', name: tr('Solar System'), key: 'Solar System', kind: 'Whole system', rank: 3, go: () => overview() },
    { id: 'tour-first', name: tr('From the Sun to Pluto'), go: startTour },
    ...[BASICS, ...GUIDES].map((g) => ({ id: `tour-${g.id}`, name: g.name, go: () => startGuide(g) })),
    { id: 'pass-710', name: 'Gliese 710', kind: 'A star that will pass close to the Sun', go: toPass },
    { id: 'tour-row', name: ROUTES[0].name, kind: 'Side by side', go: () => lineUp() },
    { id: 'route', name: tr('Route planner'), key: 'Route planner', kind: 'How long it takes to go anywhere', also: 'Directions Distance Travel Walk Drive Fly', go: () => plan() },
    { id: 'date', name: tr('Go to a date'), key: 'Go to a date', kind: '1950 to 2100', also: 'Birthday Calendar Year Day', go: () => calendar.show(typed) },
    { id: 'sign', name: tr('Your real star sign'), key: 'Your real star sign', kind: 'What the Sun stood in front of', also: 'Zodiac Horoscope Birthday', go: () => calendar.show(typed, true) },
    { ...ENTERPRISE, id: 'enterprise', go: () => seeEnterprise() },
    { id: 'teapot', name: tr('Russell’s teapot'), key: 'Russell’s teapot', kind: 'Only calculated', also: 'China tea pot', go: () => { select('sun-l2'); letFall('sun-l2', 'teapot') } },
    { id: 'swarm', name: tr('Satellites around Earth'), key: 'Satellites around Earth', kind: 'Option', go: () => { select('earth'); askForSatellites() } },
  ].map((trip) => ({ kind: 'Tour', key: trip.name, rank: 0.9, ...trip }))
  /** A date that somebody has typed into the search. */
  let typed: number | null = null
  const search = new Search($('#search'), $('#find-button'), [...THINGS, ...TRIPS], {
    choose: (id) => choose(id as Thing['id']),
    moved: () => sound.play('notch'),
    toggled(open) {
      if (open) makeRoom('search')
      // Once more, if they could not be loaded.
      if (open) loadRest()
      cover()
      watchBack()
    },
    stays: () => layout === 'tall',
    touches: () => coarse.matches,
    moment: () => ({ t: day(), system }),
    at() {
      const about = topic()
      return 'id' in about ? about.id : null
    },
    wants: loadLists,
    others(query) {
      typed = dateIn(query, now())
      const date = typed === null ? [] : [{ id: 'date', name: tr('Go to a date'), kind: dayText(typed), first: true }]
      if (!catalog) {
        // Once more, if they could not be loaded.
        loadCatalog()
        return date.length ? date : null
      }
      const hits = [...date, ...catalog.find(query), ...satellites.find(query)]
      if (!hits.length) return faint.find(query, () => search.refresh())
      faint.stop()
      return [...hits, ...faint.hostsBy(query)]
    },
  })
  /** Whether a globe can be on the screen, or its edge. */
  function facing(id: BodyId) {
    const away = sub(system.position(id, t), eyeInSpace())
    const [km, corner] = [length(away), Math.atan(camera.tan * Math.hypot(1, innerWidth / innerHeight))]
    // Straight ahead, the digits can add up to a little more than 1.
    return Math.acos(Math.min(1, dot(away, camera.basis().forward) / km)) < corner + Math.asin(Math.min(1, radiusOf(id) / km))
  }
  /** What the camera is with. Every overview centers on the Sun, so that counts only when chosen, or from close up. In the free view, what lies behind somebody does not count. */
  function inFocus() {
    if (selected()) return selected()
    if (ages) return null
    if (target === 'photon') return ride!.to
    if (target !== 'sun') return !camera.flying || facing(target) ? target : null
    const [km, away] = camera.perspective ? [length(camera.eye), 0] : [camera.height, length(camera.offset)]
    return camera.mode !== 'row' && km < 40 * radiusOf('sun') && away < km ? 'sun' : null
  }

  const iconButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-icon]')]
  for (const b of iconButtons) setIcon(b, b.dataset.icon as IconName)
  /** The ways to look at space, for the list of layers. The tilted one has no button, only its key and its links. */
  const modeButtons = ([['free', 'free', tr('3D'), '3'], ['top', 'top', tr('From above'), '1']] as const).map(([mode, name, words, key]) => {
    const b = mainButton(name, words, () => setMode(mode), '')
    Object.assign(b.dataset, { mode, key })
    return b
  })
  const looks = node('div', 'looks', ...modeButtons)
  looks.role = 'group'
  looks.ariaLabel = tr('Look from')
  // A tap on space does nothing else while something from the bar is open. On a wide screen it closes that. On a phone it is beside the sheet too easily. With a mouse, a drag ends in a click as well.
  let closes: { x: number; y: number } | null = null
  addEventListener('pointerdown', ({ target: on, x, y }) => { closes = (calendar.open || menu.open) && on instanceof Element && on.closest('#view, #labels') ? { x, y } : null }, true)
  addEventListener('click', (e) => {
    if (closes && e.detail && Math.hypot(e.x - closes.x, e.y - closes.y) <= CLICK_PX) {
      e.stopPropagation()
      if (layout !== 'tall') menu.open ? menu.close() : when.hidePopover()
    }
    closes = null
  }, true)
  const [clock, when, timeButton] = [$('#clock'), $('#when'), $('#time-button')]
  const calendar = new Calendar(when, {
    now: day,
    behind(date) {
      const of = FIGURES.find((f) => { const [from, to] = sunIn(f, date, system) ?? []; return from !== undefined && to !== undefined && from <= date && date < to })
      return of ?? null
    },
    go(date, constellation) {
      if (constellation) {
        leave()
        today()
        letGoAt(date)
      }
      if (guide) guide.dated = true
      goToDate(date)
      sound.play('go')
      sayTime()
      if (constellation) {
        seeFigure(constellation as FigureId)
        say(tr('This is where the Sun really was. The signs of horoscopes no longer match the constellations.'))
      }
      showStates()
    },
    slide(date) {
      if (guide) guide.dated = true
      goToDate(date)
      tellTime()
    },
    today() {
      goNow()
      sound.play('go')
      sayTime()
      showStates()
    },
  })
  // The keyboard has gone on, to something that the form could cover. Its buttons close it by themselves, and would only open it again.
  when.addEventListener('focusout', ({ relatedTarget: next }) => { if (next instanceof Node && !when.contains(next) && ![clock, timeButton].some((b) => b.contains(next))) when.hidePopover() })
  /** Where the keyboard was before it opened. */
  let timer: HTMLElement | null = null
  when.addEventListener('beforetoggle', (e) => {
    const opens = (e as ToggleEvent).newState === 'open'
    if (opens) {
      makeRoom('time')
      timer = document.activeElement?.matches(':focus-visible') ? (document.activeElement as HTMLElement) : null
    }
    for (const b of [clock, timeButton]) b.ariaExpanded = String(opens)
    sound.play(opens ? 'open' : 'close')
    if (opens) return
    doze()
    // The focus goes back to where it was, and that has to be there again.
    cover(false, false)
  })
  when.addEventListener('toggle', () => {
    cover()
    watchBack()
    if (calendar.open) raise(when)
    else if (document.activeElement === document.body) timer?.focus({ preventScroll: true })
  })
  const toggleLight = () => {
    if (ride) return exits.ride()
    showSheet(sheet === 'light' ? null : 'light')
  }
  const togglePause = () => {
    // On the way to a moment, the years run. The first press stops them.
    if (passage) {
      endPassage()
      heard.pace = ''
    } else if (thrown && paused && t >= thrown.stone.end) {
      // At its end, there is nothing left to play but all of it once more.
      const { stone: { id, start }, what } = thrown
      return letFall(id, what, start, false)
    } else {
      paused = !paused
      leaveStop()
    }
    sound.play(paused ? 'pause' : 'play')
    showStates()
  }
  $('#slower').addEventListener('click', () => shift(-1))
  $('#faster').addEventListener('click', () => shift(1))
  $('#play').addEventListener('click', togglePause)
  /** For a button that goes away when it is pressed, so that the keyboard does not start all over. */
  const passOn = (from: HTMLElement, to: HTMLElement) => { if (document.activeElement === from) to.focus({ preventScroll: true }) }
  $('#now').addEventListener('click', () => {
    goNow()
    sayTime()
    passOn($('#now'), timeButton)
  })
  $('#center').addEventListener('click', () => {
    recenter()
    passOn($('#center'), landing())
  })

  /** What the buttons show about the view and the time. */
  function nameSpeed(b: HTMLElement, word: string, name: string) {
    if (b.ariaLabel === name) return
    b.ariaLabel = name
    const small = b.querySelector('small')
    if (small) small.textContent = word
  }
  function showStates() {
    const still = paused && !passage
    const state = still ? 'play' : 'pause'
    for (const play of [$('#play'), runs.play, plays.play]) {
      if (play.dataset.icon === state) continue
      setIcon(play, state)
      play.ariaLabel = still ? tr('Play') : tr('Pause')
      const word = play.querySelector('small')
      if (word) word.textContent = play.ariaLabel
    }
    // They keep the focus, so they are not switched off for real.
    for (const b of [$('#slower'), runs.slower]) b.ariaDisabled = shifts(-1) ? null : 'true'
    for (const b of [$('#faster'), runs.faster]) b.ariaDisabled = shifts(1) ? null : 'true'
    // Light only goes one way.
    for (const b of [$('#slower'), runs.slower]) nameSpeed(b, ride ? tr('Slower') : tr('Backward'), ride ? tr('Slower') : tr('Backward, or slower'))
    for (const b of [$('#faster'), runs.faster]) nameSpeed(b, ride ? tr('Faster') : tr('Forward'), ride ? tr('Faster') : tr('Forward, or faster'))
    if (ages) {
      // Not disabled, or the keyboard would lose its place at the last one.
      plays.before.ariaDisabled = String(!timeline.next(-1))
      plays.next.ariaDisabled = String(!timeline.next(1))
    }
    for (const b of modeButtons) b.ariaPressed = String(!ride && b.dataset.mode === camera.mode)
    menuButton.ariaExpanded = String(menu.open && menu.section !== 'Layers')
    layersButton.ariaExpanded = String(menu.open && menu.section === 'Layers')
    const note = $('#music')
    const heard = settings.music && wanted ? 'music' : 'mute'
    if (note.dataset.icon !== heard) {
      setIcon(note, heard)
      note.ariaPressed = String(heard === 'music')
    }
  }

  // The name and key of an icon, on hover and on keyboard focus.
  const tip = node('div')
  tip.id = 'tip'
  tip.hidden = true
  document.body.append(tip)
  const iconAt = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-icon], .stop[data-key]')
  const wordsOf = (b: HTMLElement) => b.ariaLabel ?? b.textContent
  function showTip(b: HTMLElement) {
    tip.replaceChildren(wordsOf(b), ...(b.dataset.key && settings.keys ? [node('kbd', '', tr(b.dataset.key))] : []))
    tip.hidden = false
    hint()
    const r = b.getBoundingClientRect()
    // On a phone, that of the menu may not cover the button below it.
    const end = boxed() && b === menuButton ? layersButton.getBoundingClientRect().left : innerWidth
    const x = Math.max(8, Math.min(end - tip.offsetWidth - 8, r.left + r.width / 2 - tip.offsetWidth / 2))
    // Above a button of the search is its field.
    const above = b.closest('#search') ? 0 : r.top - tip.offsetHeight - 8
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(above > 0 ? above : r.bottom + 8)}px)`
  }
  function hideTip() {
    tip.hidden = true
  }
  /** Pressed just now. Its name stays away until the pointer has been somewhere else, also when the button is made anew. */
  let pressed: string | null = null
  document.addEventListener('pointerover', (e) => {
    const b = e.pointerType === 'mouse' ? iconAt(e) : null
    // A button that slides below a resting pointer was not pointed at.
    if (rests(e)) return b ? undefined : hideTip()
    if (!b || wordsOf(b) !== pressed) pressed = null
    if (b && pressed === null) showTip(b)
    else hideTip()
  })
  document.addEventListener('click', (e) => { const b = iconAt(e); pressed = b && wordsOf(b) })
  document.addEventListener('focusin', (e) => {
    const b = iconAt(e)
    if (b?.matches(':focus-visible')) showTip(b)
    else hideTip()
  })
  for (const type of ['focusout', 'click', 'pointerleave']) document.addEventListener(type, hideTip)

  /** The button on the screen that does the same as a key. */
  const buttonOf = (key: string) => [...document.querySelectorAll<HTMLElement>('button[data-key]')].find((b) => b.offsetWidth > 0 && b.dataset.key?.toLowerCase() === key.toLowerCase()) ?? null
  const held = new Set<string>()
  /** Shift changes what the plus and minus keys report, and may be let go before them. */
  const keyOf = (e: KeyboardEvent) => ({ '=': '+', '*': '+', _: '-' })[e.key] ?? e.key.toLowerCase()
  addEventListener('keydown', (e) => {
    const key = keyOf(e)
    // As in many other apps. It works from everywhere, and also without the shortcuts below.
    if (key === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      e.preventDefault()
      if (tour !== null) endTour()
      if (search.open) search.close()
      else if (menu.open) menu.close(() => search.show())
      else search.show()
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (key === 'escape' && (menu.open || calendar.open)) {
      // Otherwise the browser takes the same key as a wish to go back once more.
      e.preventDefault()
      goBack()
      return
    }
    // What a key has opened, the same key closes, also from within.
    if (settings.keys && !e.repeat && ((key === 'v' && menu.open && menu.section === 'Layers') || (key === 't' && calendar.open))) {
      e.preventDefault()
      return key === 'v' ? menu.close() : when.hidePopover()
    }
    // In the menu, the keys belong to its lists. A slider only needs those that move it.
    const field = e.target instanceof HTMLInputElement && (e.target.type !== 'range' || /^(arrow|page|home|end|tab)/.test(key))
    if (menu.has(e.target) || field) return
    if (tour !== null) {
      if (key === 'escape') {
        e.preventDefault()
        endTour()
      } else if (!/^(tab|shift|control|alt|meta)$/.test(key) && !document.activeElement?.matches('button')) pointToSkip()
      return
    }
    // Somebody looks for the controls, and there is only one.
    if (clean && key === 'tab' && document.activeElement !== showButton) {
      e.preventDefault()
      return showButton.focus()
    }
    // Signs, letters and digits can be switched off: they get in the way of controlling a computer by voice.
    if (!settings.keys && key.length === 1 && key !== ' ') return
    const focused = document.activeElement
    const onButton = focused?.matches('button, summary')
    if (key.startsWith('arrow')) {
      // Within a panel they scroll it. A panel that has just opened leaves them to the view.
      if (focused !== cardBody && panelBox.contains(focused) && focused !== panelBox) return
      e.preventDefault()
    }
    if (e.repeat) return
    // What does nothing makes no sound either.
    if ((key === ',' && !shifts(-1)) || (key === '.' && !shifts(1))) return
    held.add(key)
    const actions: Record<string, () => void> = {
      '1': () => setMode('top'), '2': () => setMode('iso'), '3': () => setMode('free'), '4': () => setMode('row'),
      q: () => camera.mode === 'iso' && camera.turn(-1), e: () => camera.mode === 'iso' && camera.turn(1),
      ',': () => shift(-1), '.': () => shift(1), n: () => {
        // The line goes, and the keyboard goes on beside it.
        const inside = $('#ages').contains(document.activeElement)
        goNow()
        sayTime()
        if (inside) timeButton.focus({ preventScroll: true })
      }, h: overview, g: toGalaxy, l: toggleLight, m: toggleMusic, c: share, r: () => strayed() && recenter(), t: () => (calendar.open ? when.hidePopover() : calendar.show()), v: () => toggleMenu('Layers'), u: () => setClean(!clean), f: () => startFlash(inFocus() ?? 'sun'),
      escape: () => {
        // Otherwise the browser takes the same key press as a wish to close the menu again, or to go back once more.
        e.preventDefault()
        if (!goBack()) menu.show()
      },
    }
    if (key === '/') {
      e.preventDefault()
      search.show()
    } else if (key === ' ' && !onButton) {
      e.preventDefault()
      togglePause()
      press(buttonOf('Space'))
    } else if (actions[key]) {
      actions[key]()
      press(buttonOf(e.key))
    }
  })
  addEventListener('keyup', (e) => held.delete(keyOf(e)))
  addEventListener('blur', () => held.clear())
  // Pressed with a mouse or finger, a button gives the focus back. Otherwise Space would press it again instead of pausing. Not in the search, where all keys stay.
  addEventListener('click', (e) => {
    const focused = document.activeElement
    if (e.detail && focused instanceof HTMLElement && focused.matches('button, summary') && !focused.closest('#search, #menu')) focused.blur()
  })

  let places: Placement[] = []
  /** How wide the look at the chosen constellation is from Earth. */
  let wide = FOV
  /** Screen position of the focus. It moves aside when something opens. */
  const center = { x: innerWidth / 2, y: innerHeight / 2 }
  /** How high the flag stands on its ruler, and on the box of a phone with the line of a ride or of the years below it, px. */
  const [FLAG, LINE] = [43, 95]
  /** Less height than this is too little for anything, px. */
  const LEAST = 170
  /** The height of what stands on the edge of the box of a phone, px. */
  const TAB = 44
  /** The part of the screen that no words and no controls cover for long. */
  function freeArea() {
    // The stylesheet decides where the card goes.
    layout = getComputedStyle(document.documentElement).getPropertyValue('--layout')
    const part = (left: number, top: number, right: number, bottom: number) => ({ left, top, width: right - left, height: Math.max(80, bottom - top) })
    if (tour !== null || clean) return part(0, 0, innerWidth, innerHeight)
    const box = (el: HTMLElement) => el.getBoundingClientRect()
    const [floor, top] = [box($('#scale')).top, box(bar).bottom]
    // In the row every planet has to be seen, so nothing may cover it.
    const inRow = camera.mode === 'row'
    // Below each other, the planets have their names beside them.
    const edge = innerWidth - (inRow && tall() ? namesWide() : 0)
    if (layout === 'tall') {
      // The planets side by side have to be seen as a whole, above the card.
      if (inRow) {
        const all = part(0, top, edge, innerHeight - boxHeight() - 8)
        if (!row?.down) return all
        // To stand in the middle of the screen, they may be a little smaller. Where the names are too long for that, as in Vietnamese, they only go as far toward it as they can.
        const across = Math.min(edge, 2 * NAME_GAP + (row.wide * all.height) / row.long)
        const inMiddle = 2 * edge - innerWidth
        const width = inMiddle > 0.8 * across ? inMiddle : across
        return { ...all, left: edge - width, width }
      }
      // Everything else stands in the middle of what the box leaves free, and moves there when that opens or closes. What covers nearly all leaves it where it is.
      const free = innerHeight - top - boxHeight() - (ages || ride ? LINE : 0)
      // Both ends of a route have to be seen, even if there is little room for them, and not behind the tab on the edge of the box.
      const [least, tab] = planning() ? [LEAST / 2, TAB] : [LEAST, 0]
      if (free >= least || !spare || spare.width !== innerWidth) spare = part(0, top, innerWidth, top + Math.max(least, free - tab))
      return spare
    }
    // Shut, it takes no room. Behind the menu, it keeps its own.
    const card = panelBox.offsetWidth ? { left: innerWidth - panelBox.offsetWidth, bottom: panelBox.offsetTop + panelBox.offsetHeight } : { left: innerWidth, bottom: top }
    const low = floor - FLAG
    if (inRow) {
      // In a low window, the card is a strip below them.
      if (layout === 'flat' && !sheet) return part(0, top, edge, panelBox.offsetTop - 4)
      // Beside the card or below it, wherever they are larger.
      const beside = part(0, top, card.left - (edge < innerWidth ? innerWidth - edge : 0), low)
      const under = part(0, card.bottom + 8, edge, low)
      return rowSize(under) > rowSize(beside) ? under : beside
    }
    // A constellation and a route are as wide as they can be, so they stay above the flag.
    if (layout === 'flat' || figure() || planning()) return part(0, top, card.left, low)
    return part(0, (innerHeight - floor) / 2, card.left, (innerHeight + floor) / 2)
  }
  /** The room above the box of a phone, as long as that leaves enough. */
  let spare: { left: number; top: number; width: number; height: number } | null = null
  /** What the box shows, and how high it was when that began, px. A line of text that comes or goes is no reason to move the view. */
  const standing = { on: '', high: 0 }
  function boxHeight() {
    // The menu and lists lie on everything else, which waits where it is.
    const box = [$('#menu'), when].find((el) => el.offsetHeight > 0) ?? panelBox
    if (isHeld() || sheet || !scrim.hidden) return standing.high
    const on = `${box.id} ${stand} ${named} ${posed}`
    // Without its slide, which only moves what is drawn.
    const high = box.offsetHeight
    if (on !== standing.on || Math.abs(high - standing.high) > ROWS) Object.assign(standing, { on, high })
    return standing.high
  }
  /** More than two lines of text, and less than a row of buttons, px. */
  const ROWS = 46
  /** How high the box of a phone mostly is while it shows all about a name, px. */
  const BOX = 210
  /**
   * How many km high the window is for each km on the shorter side of the free part. Links and the browser's history
   * count on it, so on a phone it must not change while the box goes up and down.
   */
  const tallness = () => {
    const { width, height } = freeArea()
    const free = layout === 'tall' && tour === null ? innerHeight - bar.offsetHeight - BOX - (ages || ride ? LINE : 0) : height
    return innerHeight / Math.min(width, Math.max(LEAST, free))
  }
  // ---- the ruler --------------------------------------------------------------------------
  /** What fits into the height of the screen. All but the way to a star are diameters. The first ones get their place first. */
  const STOPS: Stop[] = [
    { name: tr('System'), km: 2 * orbitKm('neptune'), icon: 'overview', key: 'H', go: overview },
    { name: tr('Galaxy'), km: 100_000 * LY_KM, icon: 'galaxy', key: 'G', go: toGalaxy },
    { name: tr('Earth'), km: 2 * radiusOf('earth'), go: () => select('earth') },
    { name: tr('Moon’s orbit'), km: 2 * orbitKm('moon'), go: () => around(2.6 * orbitKm('moon'), { kind: 'body', id: 'earth' }, 'earth') },
    { name: tr('Nearest star'), km: starsAway[0] * LY_KM, go: () => around(2.6 * starsAway[0] * LY_KM) },
    { name: tr('Stars we see'), km: 2 * starsAway[starsAway.length >> 1] * LY_KM, go: () => overlook(vistaOf('stars')!, { kind: 'vista', id: 'stars' }) },
    { name: tr('Earth’s orbit'), km: 2 * orbitKm('earth'), go: () => around(2.6 * orbitKm('earth')) },
  ]
  /** Which of them the view is at. */
  function stopNow() {
    const about = topic()
    if (about.kind === 'near') return tr('Nearest star')
    if (about.kind === 'far') return tr('Stars we see')
    if (about.kind === 'vista') return vistaOf(about.id)!.wide ? tr('Galaxy') : tr('Stars we see')
    if (about.kind === 'body') return about.id === 'earth' ? tr('Earth') : ''
    return about.kind === 'system' && Math.abs(Math.log(gauge.km / (OVERVIEW_KM * tallness()))) < 1 ? tr('System') : ''
  }
  /** In perspective, sizes only hold at one distance: that of the edge of what is in focus. Its center would count the ground in front of it too large, close to Earth by 20 times. */
  const measured = () => selected() ?? (target as BodyId)
  /** Between the panels and booms of a spacecraft one looks through, so its middle counts. */
  const rimOf = (id: BodyId) => (info(id).model ? 0 : outlineOf(id))
  const shownAt = (id: BodyId, far: number) => 2 * camera.tan * depthOf(far, rimOf(id), camera.tan)
  const farFor = (id: BodyId, km: number) => centerAt(km / (2 * camera.tan), rimOf(id), camera.tan)
  const awayFrom = (id: BodyId) => length(sub(eyeInSpace(), system.position(id, t)))
  const gauge = new Scale($('#scale'), STOPS, (km) => {
    fitted = null
    if (posed === 'route') posed = null
    if (camera.mode !== 'free') return camera.trip ? camera.flyTo(km, true) : camera.rezoom(Math.log(km / camera.height))
    const id = measured()
    const height = 2 * TAN * farFor(id, km)
    // A trip still ends where it was going, but at this size. So does the change to the free view.
    if (camera.trip || !camera.perspective) return camera.flyTo(height, true)
    // What lies behind the eye comes back into view. Away from it, there would never be anything to see.
    if (!facing(id)) return camera.flyTo(height, true, sub(system.position(id, t), targetPosition()))
    const above = (far: number) => Math.max(1e-3, far - outlineOf(id))
    posed = null
    hand.zoom = { base: id, offset: [0, 0, 0], radius: outlineOf(id), ray: unit(sub(system.position(id, t), eyeInSpace())) }
    camera.rezoom(Math.log(above(farFor(id, km)) / above(awayFrom(id))))
    // What is larger is deeper.
  }, (power) => sound.play('notch', 7 - power), () => measure())
  function moveScale() {
    if (strip) return gauge.update(trip.at, 0, 0)
    if (ride) return gauge.update(ride.startKm + (t - ride.t0) * DAY * C_KM_S, 0, 0)
    if (!camera.perspective) return gauge.update(camera.height, camera.minHeight, camera.maxHeight)
    const id = measured()
    gauge.update(shownAt(id, awayFrom(id)), shownAt(id, isPoint(id) ? 100 : reachOf(id) * 1.05), 2 * camera.tan * MAX_HEIGHT)
  }
  function tellScale() {
    if (strip) return gauge.say('', trip.at ? placeOnWay() : '', '', trip.at ? takesFor(wayKm(trip, t, system) * trip.at, digitsOfWay(trip, t, system)) : tr('Start'))
    if (ride) return gauge.say('', tr('from the Sun'))
    // Who looks at a constellation from Earth would take the width at Earth for a width in the sky.
    gauge.quiet = figure() !== null && fromHome()
    const away = camera.perspective ? tr`at ${called(measured())}` : ''
    gauge.say(away, away ? tr('top to bottom') : tr('from top to bottom'), stopNow())
  }

  /** What labels keep clear of: the screen edge, all words and all controls. */
  let screen: Box = { l: 0, r: 0, t: 0, b: 0 }
  let blocked: Box[] = []
  /** Where the card of a phone begins, px from the top. */
  let edgeOf = innerHeight
  let area = freeArea()
  const solid = ['#panel', '#center', '#away', '#menu', '#when', '#bar', '#layers-button', '#search', '#status', '#hint', '#tour'].map((s) => $(s))
  // Both can be pulled, too. The time has only one height.
  pullsToo($('#menu'), () => $('#menu .body'), () => menu.close())
  const form = when.querySelector('form')!
  pulls(when, {
    can: (on, finger) => pullable(on, finger, form, true),
    down(by) {
      const before = when.offsetHeight
      when.hidePopover()
      sink(panelBox, panelBox.offsetHeight - before + by)
    },
  })
  /** What a small screen leaves for space, and how high the card can be there, px. */
  const [SPACE, MOST] = [220, 430]
  /** On a phone: how high the card is until somebody pulls it up. That is down to the buttons, but no more than half of the screen as long as there is more below. On a small screen, half of it has no room for the distance and the buttons, so there it can be more. */
  function fitCard() {
    if (!boxed() || sheet || (stand === 'shut' && !isHeld())) return
    const first = cardBody.firstElementChild as HTMLElement | null
    if (!first) return
    const below = panelBox.offsetHeight - cardBody.offsetTop - cardBody.offsetHeight
    const all = first.offsetTop + first.offsetHeight + below
    const rest = `${Math.ceil(first.nextElementSibling ? Math.min(all + EDGE, Math.max(innerHeight / 2, Math.min(innerHeight - SPACE, MOST))) : innerHeight)}px`
    if (panelBox.style.getPropertyValue('--rest') !== rest) panelBox.style.setProperty('--rest', rest)
  }
  /** Gives the card its height, and its handle the word for what that does then. */
  function settle() {
    fitCard()
    const words = (stand === 'shut' && !sheet) || isPart() ? tr('Show more') : tr('Show less')
    if (grip.ariaLabel !== words) grip.ariaLabel = words
  }
  /** So much of what comes next says that there is more, px. */
  const EDGE = 10
  /** `fits` unless the height of the card is only looked at, not set. */
  function measure(fits = true) {
    if (fits && !isHeld()) settle()
    screen = { l: 0, r: innerWidth, t: 0, b: innerHeight }
    area = freeArea()
    setStrip()
    gauge.measure()
    scene.show(0, innerHeight)
    // What hangs on the upper edge of the box goes along with it.
    const high = `${boxed() ? panelBox.offsetHeight : 0}px`
    if (!isHeld() && document.body.style.getPropertyValue('--drawer') !== high) document.body.style.setProperty('--drawer', high)
    cover()
    const chart = figure()
    wide = chart ? fovFor(chart, area) : FOV
    timeline.measure()
    const boxOf = (el: Element): Box => {
      const { left, right, top, bottom } = el.getBoundingClientRect()
      return { l: left, r: right, t: top, b: bottom }
    }
    // An empty or faded hint takes no room.
    blocked = [...solid, ...gauge.parts, ...timeline.parts].filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(boxOf)
    // On a phone, nothing stands beside the card or below it.
    edgeOf = boxed() ? innerHeight - panelBox.offsetHeight : innerHeight
    if (boxed()) blocked.push({ l: 0, r: innerWidth, t: edgeOf, b: innerHeight })
    signs.measure()
  }
  const middle = () => {
    // Side by side, the last name has words below it, so the row stands a little higher where it can.
    const spare = row && !row.down ? area.height - 4 * NAME_ROOM - (row.wide * innerHeight) / rowHeight(row) : 0
    return { x: area.left + area.width / 2, y: area.top + area.height / 2 - Math.max(0, Math.min(16, spare)) }
  }
  /** How fast the middle of the view moves, px per second. */
  const drift = { x: 0, y: 0 }
  /** It gains speed and slows down like something with a weight, so that nobody sees where it starts. */
  function moveCenter(dt: number) {
    const to = middle()
    for (const axis of ['x', 'y'] as const) {
      if (calm()) {
        center[axis] = to[axis]
        drift[axis] = 0
        continue
      }
      const away = center[axis] - to[axis]
      const pull = (drift[axis] + STIFF * away) * dt
      const fade = Math.exp(-STIFF * dt)
      center[axis] = to[axis] + (away + pull) * fade
      drift[axis] = (drift[axis] - STIFF * pull) * fade
    }
  }
  /** It is there in about half a second. */
  const STIFF = 9
  /** The body at a point of the screen, or the nearest within `reach` pixels. A moon wins over the planet behind it. */
  function nearest(x: number, y: number, reach: number, counts = (id: BodyId) => labels.shows(id)) {
    const DISK = 10 // px that a marker may be away and still count more than a disk under the pointer
    let best = camera.perspective ? globeOn(camera.rayAt(...pointAt(x, y)), eyeInSpace()) : undefined
    let least = best ? DISK : reach
    for (const p of places) {
      if (!counts(p.id)) continue
      const d = Math.hypot(p.x - x, p.y - y) - p.radius
      const far = d > 0 ? d : Math.min(DISK, p.radius)
      if (far < least) [best, least] = [p.id, far]
    }
    return best
  }

  /** The single ring at a point. A planet or a moon there comes first, except that its planet can be behind a dense ring. */
  function ringAt(x: number, y: number, reach: number, found?: LabelId) {
    if (!camera.perspective || row || ride || ages || tour !== null || amongStars() > 0.05) return
    const ring = ringMarks.at(t, eyeInSpace(), (dx, dy) => camera.rayAt(...pointAt(x + dx, y + dy)), reach, found as BodyId | undefined)
    return !found || found === ringPartOf(ring ?? '')?.planet ? ring : undefined
  }
  const dotAt = (x: number, y: number, reach: number) => {
    const at = [...pointAt(x, y), reach / (innerHeight / 2)] as const
    return row ? undefined : smallMoons?.nearest(...at) ?? satellites.nearest(...at)
  }
  /** What is at a point of the screen. Satellites are in front of Earth, so its globe comes after them. */
  const thingAtPoint = (x: number, y: number, reach: number, dots = reach, counts?: (id: BodyId) => boolean) => {
    const found = nearest(x, y, reach, counts)
    return found && found !== 'earth' ? found : dotAt(x, y, dots) ?? found
  }
  /** Any star that shines there. The same rules as for their names: among the planets there are none, but for those of the constellation in view. */
  function starAt(x: number, y: number, finger: boolean) {
    const chart = figure()
    if (!catalog || row || ride || tour !== null || amongStars() >= GALAXY_LY || (!chart && surroundings().kind === 'system')) return
    // Each has this many px² of the screen, so that there is room for a tap beside them. A mouse needs less.
    const [reach, room] = finger ? [12, 5000] : [8, 1500]
    const most = (innerWidth * innerHeight) / room
    // Whatever its light, a star that has a label can be meant.
    const said = chart ? undefined : scout.nearest(...pointAt(x, y), reach / (innerHeight / 2), (star) => labels.reads(strangerId(star.at, star.sign)))
    return said ?? sky.nearest(...pointAt(x, y), reach / (innerHeight / 2), most, (star) => !chart || chart.stars.includes(star))
  }
  const pointedAt = (x: number, y: number) => {
    const at = starAt(x, y, false)
    return at === undefined ? undefined : meetAt(at)
  }
  /** Enters a star that nobody has met yet, as soon as it is known. */
  function enterStranger(place: number) {
    tapped = () => enter(faint.at(place)!)
    wait(tapped, tr('Loading this star'), () => faint.bring(place).then(() => {}, () => {}), () => faint.at(place) !== undefined, () => NO_FAINT)
  }
  /** The star at a place in the sky's counting as an object with a card, if it is known already. If not, it is on its way from then on. */
  function meetAt(at: number) {
    const place = sky.faintAt(at)
    return place === undefined ? catalog!.at(at) : faint.at(place)
  }
  const pointAt = (x: number, y: number) => [(x - center.x) / (innerHeight / 2), (center.y - y) / (innerHeight / 2)] as const
  const LOOK = 0.8 // radians for a drag over half the screen height, in place
  const TURN = Math.PI / 2 // and around something

  const dragView: InputHandlers['drag'] = (dx, dy, how) => {
    fitted = posed = null
    if (camera.mode !== 'free') return camera.pan(dx, dy, innerHeight)
    const [x, y] = [dx / (innerHeight / 2), dy / (innerHeight / 2)]
    const grip = alive(hand.turn)
    if (how === 'slide') {
      if (!camera.perspective) return camera.pan(dx, dy, innerHeight)
      const eye = eyeInSpace()
      const depth = grip ? dot(sub(placeOf(grip), eye), camera.basis().forward) - grip.radius : 0
      return camera.slide(x, y, depth > 0 ? depth : nearestSurface(eye).km)
    }
    // With nothing to hold on to, the head turns to where the hand goes, as in games.
    if (ride || how === 'look' || !grip) return turn(-x * LOOK, y * LOOK, null)
    // Close to a surface, turn just enough that the ground sticks to the hand. A spacecraft has no ground.
    const above = length(sub(placeOf(grip), eyeInSpace())) - grip.radius
    const speed = grip.radius && !info(grip.base).model && camera.perspective ? Math.min(TURN, (above * TAN) / grip.radius) : TURN
    turn(-x * speed, y * speed, grip)
  }

  /** Where the mouse rests. */
  let pointed: [x: number, y: number] | null = null
  const hands: InputHandlers = {
    grab(x, y, finger) {
      hand.finger = finger
      hand.goal = finger ? goalAt(x, y) : undefined
      moveOn()
      if (camera.mode !== 'free' || ride) return
      hand.turn = gripAt(x, y, 'turn')
      hand.zoom = gripAt(x, y, 'zoom')
    },
    drag(dx, dy, how) {
      const turns = camera.mode === 'free' && how !== 'slide'
      dragView(turns && settings.reverseX ? -dx : dx, turns && settings.reverseY ? -dy : dy, how)
    },
    twists: () => camera.mode === 'free' && !ride && alive(hand.turn) !== null,
    twist(angle) {
      const grip = alive(hand.turn)
      // Seen from below, everything turns the other way.
      if (grip) turn(camera.pitch < 0 ? -angle : angle, 0, grip)
    },
    zoom(factor, x, y) {
      if (ride) return
      fitted = posed = null
      const id = hand.finger ? hand.goal : nearest(x, y, 36)
      const [px, py] = pointAt(x, y)
      if (camera.mode === 'free') {
        camera.dolly(factor)
        return
      }
      // One of many dots does not take the place of Earth.
      const goal = row || (id && satelliteOf(id) && id !== target) ? undefined : id
      if (goal) follow(goal)
      camera.zoom(factor, { x: px, y: py, body: goal !== undefined })
    },
    tap(x, y, finger) {
      if (clean) return
      // With nothing but names, whoever taps on empty space means just that, and not a probe that only we know of.
      const seen = (id: BodyId) => labels.shows(id) && (!settings.onlyNames || places.some((p) => p.id === id && labels.sees(p)))
      // A finger may miss a name by more than a dot, of which there can be hundreds.
      const thing = finger && row?.down ? planetAt(x, y) : thingAtPoint(x, y, 14, 14, seen) ?? (finger ? nearest(x, y, 24, (id) => labels.reads(id)) : undefined)
      // On a wide ring, a finger has to come closer to a moon.
      const near = finger && thing && !ringsOf(thing).length ? thingAtPoint(x, y, 10, 10, seen) : thing
      const ring = ringAt(x, y, finger ? 12 : 5, near) ?? undefined
      const onRing = ring && (near === thing || ringAt(x, y, 0, ringPartOf(ring)!.planet)) ? ring : undefined
      if (onRing && !isChosen(onRing)) {
        moveOn()
        return void tellOf({ kind: 'ring', id: onRing })
      }
      const star = thing || onRing ? undefined : starAt(x, y, finger)
      const id = onRing ?? (star === undefined ? thing : meetAt(star))
      const place = star === undefined ? undefined : sky.faintAt(star)
      moveOn()
      if (!id && place !== undefined) return void enterStranger(place)
      const chosen = panel
      if (id && (row || !isChosen(id))) enter(id)
      // Whoever reads on a phone has only missed something.
      else if (drawn()) return
      else if (id && stand === 'shut') return void setStand('part')
      // On what is chosen, or beside everything, a tap closes its card, and another one beside it lets go of it. What runs goes on.
      else if (ages && !sheet && (!chosen || chosen.kind === 'vista')) return
      else if (sheet || (chosen ? 'id' in chosen || chosen.kind === 'enterprise' : !row && (stand !== 'shut' || isWith()))) return () => { if (panel === chosen) goBack() }
    },
    again(x, y) {
      // The first tap has started a trip if there was something below it.
      if (ride || camera.travels) return
      hands.grab(x, y, true)
      hands.zoom(-1.2, x, y)
    },
    hover(x, y) {
      pointed = x === null ? null : [x, y]
      const thing = x === null || clean ? undefined : thingAtPoint(x, y, 12, 8)
      const id = x === null || clean ? undefined : ringAt(x, y, 5, thing) ?? thing ?? pointedAt(x, y)
      labels.hovered = id ?? null
      canvas.classList.toggle('over', id !== undefined)
    },
  }
  listen(canvas, hands)

  const labels = new Labels($('#labels'), (id) => {
    const dot = strangerOf(id)
    if (dot) meetStranger(dot.at)
    else if (isChosen(id)) stand === 'shut' ? setStand('part') : goBack()
    else choose(id)
  }, calm)
  for (const { id } of ROW) {
    const kind = kindInRow(id)
    if (kind) labels.explain(id, tr(kind))
  }
  /** Enters a star by the words that stand instead of its name. */
  function meetStranger(at: number) {
    moveOn()
    const id = meetAt(at)
    if (id) enter(id)
    else enterStranger(sky.faintAt(at)!)
  }
  // As long as nobody knows what stands on their labels, there is nothing to look for.
  const scout = new Scout(sky, () => (!nakedSigns ? 0 : faint.signs ? sky.count : table.count), (at) => (at < table.count ? nakedSigns?.[at] : faint.signs?.[at - table.count]) ?? 0)
  const spotMarks = new SpotMarks(scene, system, $('#labels'))
  const brackets = new Brackets($('#labels'))
  /** What its brackets are around. */
  let framed: BodyId | null = null
  /** The two that everybody knows. A tap zooms out until both are in view, the one in focus and the one pointed at. */
  const LANDMARKS: BodyId[] = ['sun', 'earth']
  const signs = new Signs($('#labels'), LANDMARKS, (id, out) => {
    letGo()
    sound.play('go')
    // The sign goes away now. The keyboard goes on where the chosen body is described.
    if (document.activeElement?.matches('.sign')) landing().focus({ preventScroll: true })
    // In the free view, something else can lead the camera than what is chosen.
    follow(selected() ?? (target === 'photon' ? 'sun' : target))
    // The Sun can be in focus and out of view, when somebody dragged it away.
    // Where the sign stood nothing covers the view, so no farther out than that.
    const wide = Math.max(2.5 * tallness(), innerHeight / out)
    camera.flyTo(Math.max(camera.height, wide * length(sub(system.position(id, t), targetPosition()))))
  })
  const resize = () => {
    scene.resize(innerWidth, innerHeight)
    const before = layout
    measure()
    // What runs has no controls anywhere else.
    if (before === 'tall' && layout !== 'tall' && stand !== 'part') setStand(stand === 'shut' && !holds() ? 'shut' : 'part')
    if (before && before !== layout) {
      refreshCard()
      measure()
    }
    // What the way back closes depends on it.
    watchBack()
    // These two open in another place.
    if ((before === 'tall') !== (layout === 'tall')) {
      if (menu.open) menu.close()
      search.close()
    }
    // A phone that was turned has another side to put the stars along.
    if (posed === 'route' && planning()) aim()
    else if (posed && posed === figure()?.id) stepAside(posed, 1)
  }
  addEventListener('resize', resize)
  resize()
  // Words come and go while time runs, and what stands on the box of a phone has to go along.
  let tallest = panelBox.offsetHeight
  new ResizeObserver(() => {
    const now = panelBox.offsetHeight
    if (boxed() && !isHeld() && now !== tallest) measure(false)
    tallest = now
  }).observe(panelBox)
  // In the next picture, because the card would change again after its own observer was told.
  const fits = new ResizeObserver(() => requestAnimationFrame(() => { if (boxed() && !isHeld()) settle() }))
  for (const el of [cardHead, cardBody]) fits.observe(el)

  /** Moons get their markers when their orbit is this wide on the screen, px. */
  const APART = 8
  /** Empty spots get theirs when there is room for all of them. */
  const SPREAD = 90
  /** While this is about them, their names come right after those of the planets. */
  const FIVE_FIRST = 3.9
  /** At high speed some bodies circle faster than the eye can follow. Then only their lines stay. */
  const blurred = (id: BodyId, speed = rate()) => Math.abs(speed) / DAY / (physical(id)?.orbitDays ?? Infinity) > (info(id).parent || isLow(id) ? 0.45 : 3)

  /** From this speed on, seconds per second, the orbits around Earth would flicker: they turn once in about two months. Their cards say so. */
  const STROBE = 100 * DAY

  // ---- every frame ------------------------------------------------------------------------
  /** The date stands in the sheet about the time, and in the sign beside the view while it is not the present. */
  const [clockTimes, clockSpeeds] = [[$('#moment time'), $('#clock time')], [$('#moment span'), $('#clock span')]]
  /** For whoever only listens, when they go to another date. */
  const sayTime = () => {
    tellTime()
    speak(clockTimes[0].textContent!)
  }
  const tellTime = () => { for (const el of clockTimes) set(el, ages ? yearText() : dates[settings.clock].format(dateAt(t))) }
  /** In the time of the place where the visitor is. */
  const written = (hourCycle: Settings['clock']) => new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: hourCycle === 'h12' ? 'numeric' : '2-digit', minute: '2-digit', hourCycle })
  const dates = { h12: written('h12'), h23: written('h23') }
  /** A long date of every month. The clock keeps room for the longest, or everything beside it would jump as time runs. */
  const room = (of: Intl.DateTimeFormat) => Array.from({ length: 12 }, (_, month) => of.format(new Date(2048, month, 28, 22, 48))).join('\n')
  const rooms = { h12: room(dates.h12), h23: room(dates.h23) }
  /** The year, as well as it is known. */
  function yearText() {
    const years = yearsNow()
    if (Math.abs(years) < SOON) return tr('Today')
    const step = Math.abs(years) < 1000 ? 1 : Math.abs(years) < 10_000 ? 100 : 1000
    const year = Math.round((2000 + t / 365.25) / step) * step
    return year > 0 ? tr`Year ${year < 3000 ? year : year.toLocaleString(locale)}` : tr`${Math.max(1, -year).toLocaleString(locale)} BC`
  }
  const pivot = $('#pivot')
  const northSign = $('#north')
  northSign.textContent = tr('North')
  /** How much room the word takes, px. */
  const NORTH_BOX = [northSign.offsetWidth, northSign.offsetHeight]
  document.fonts.ready.then(() => NORTH_BOX.splice(0, 2, northSign.offsetWidth, northSign.offsetHeight))
  const axis = new PathLine('#fff')
  axis.mesh.visible = false
  scene.add(axis)
  /** Both ends of the line, km from the center of the globe. */
  const poles = new Float64Array(6)
  const STILL = new Float64Array(2)
  /** The two parts of a route, each from where it begins, and how bright the first one is. An even line has a third of that. */
  const [doneLine, aheadLine, ROUTE] = [new Float64Array(6), new Float64Array(6), 3.3]
  const craft = $('#craft')

  /** How far the lines of the chosen constellation have come out, 0 to 1. */
  let line = 0

  /** Everything where it is. */
  function drawSpace(f: Frame, dt: number) {
    const { focus, basis } = f
    /** For everything that is only there today. */
    const solar = day()
    // The map views look from so far away that all lines of sight are parallel.
    const k = Math.max(camera.k, Math.min(1e-15, 1e-5 / camera.height))
    const eye = sub(focus, scale(basis.forward, 1 / k))
    const pxPerKm = innerHeight / camera.height
    /** Width of an orbit on screen, by the distance of its center from the eye. */
    const orbitPx = (id: BodyId) =>
      id === 'sun' ? Infinity : (2 * system.reachKm(id, t) * pxPerKm) / (k * length(sub(system.anchor(id, t), eye)))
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
    const routed = routeEnds()
    const base = routed.length ? baseOf(trip, t, system) : null
    const chosen = (id: BodyId) => id === selected() || routed.includes(id) || id === target || id === labels.hovered || id === hero
    // The first flight is about the planets: the Sun, Pluto, and the Moon are the only others in it. So is the sky with a constellation.
    const chart = figure()
    const plain = tour !== null || chart !== null
    /** A stop of a tour shows only what its text is about. */
    const stop = panel?.kind === 'guide' ? guide!.of.stops[guide!.step] : null
    if (chart) line = Math.min(1, line + dt * 1.5)
    else line = 0
    // From out here, the Sun and all of its planets are one point, and one name is enough.
    const far = amongStars() > 0.3 || length(focus) > LY_KM
    /** A star on the screen that is more than a dot: a globe, or on an orbit that is wide enough. What others circle marks the center of the galaxy as soon as that shows. */
    const isWide = (id: BodyId) => {
      if (moonsOf(id).length) return sky.galaxy.shown >= 0.9
      if (isPoint(id) && !system.reachKm(id, t)) return false
      const p = system.position(id, t)
      return (radiusOf(id) * pxPerKm > 0.25 * k * length(sub(p, eye)) || orbitPx(id) > APART) && inView(toView(p, focus, basis), radiusOf(id) + 2 * system.reachKm(id, t))
    }
    /** How much of the Sun is left for a spacecraft beside a planet. */
    const daylight = (p: Vec3) => {
      const { id } = nearestPlanet(p)
      return length(sub(system.position(id, t), p)) < 300 * radiusOf(id) ? system.sunlit(p, id, bodyAxes(id, t)[2], t) : 1
    }
    /** Something around Earth has its marker once one can see that it is not on the ground. */
    const isUp = (id: BodyId) => {
      const sets = setsOf(id, system)
      return !sets || ((sets.reach(t).far - radiusOf('earth')) * pxPerKm) / (k * length(sub(system.anchor(id, t), eye))) > 5
    }
    // Who comes close to a star without a name sees more than a dot. Even the largest is one from half a light-year away.
    const beside = far && !ages ? sky.closest(t, camera.perspective ? eye : focus, 0.5) : undefined
    if (beside !== undefined && catalog) meetAt(beside)
    // Constellations and tours are about the stars that the eye sees.
    const binoculars = (settings.faint || ages) && (ages || panel?.kind !== 'guide') && !chart
    if (far && binoculars && !saveData) faint.need()
    else if (binoculars && amongStars() > 0.01) faint.expect()
    if (faint.table) faintGlow = calm() ? Number(binoculars) : Math.max(0, Math.min(1, faintGlow + (binoculars ? dt : -dt)))
    const isWanted = (id: BodyId) => settings.probes || !isProbe(id) || chosen(id) || guide !== null || tour !== null
    const isCast = (b: Body) => isWanted(b.id) && ((!plain && !stop?.level) || b.rank >= 4 || (chart && b.deep && b.id === labels.hovered)) && (chosen(b.id) || b.id === 'sun' || (b.deep ? far && !ages && isWide(b.id) : !far && !b.dot)) && (!ages || b.id === 'sun' || (isStar(b.id) && !isLost(b.id))) && system.exists(b.id, t) && (chosen(b.id) || !system.around(b.id, t) || (orbitPx(b.id) > APART && isUp(b.id)))
    cast = BODIES.filter(isCast)
    for (const b of MET) if (isCast(b)) cast.push(b)
    /** All five of a pair while this is about one of them, and with the layer those of the pair that fits the view. Both would be ten names, and each of them twice. An empty spot that somebody has let go of leaves no mark. */
    const five = fiveNow()
    const pair = ages || routed.length || stop ? null : five?.of ?? (settings.spots && !far ? (['moon', 'sun'] as const).find((of) => orbitPx(`${of}-l1`) > SPREAD) : null)
    for (const b of SPOTS) if (!plain && !ride && !clean && system.exists(b.id, t) && (b.of === pair || (chosen(b.id) && (b.id !== dropped || routed.includes(b.id))))) cast.push(b)
    /** Asteroids and most probes wait until the camera is among them: seen from far out, their names would hide the planets. Arrokoth circles outside of the planets, so its name comes as early as theirs. A route is only about its two ends. */
    const early = ({ id, minor, leaving }: Body) => (minor || isProbe(id)) &&
      (routed.length ? !chosen(id) : stop && !leaving ? !chosen(id) && id !== guide!.of.probe : !system.around(id, t) && orbitPx(id) < 250)
    /** What is chosen, with everything around it and what it circles. The rest steps back. */
    const headOf = (id: BodyId) => { const { parent } = info(id); return emptyOf(id) ? 'earth' : parent && parent !== 'sun' ? parent : system.around(id, t) ?? id }
    const family = selected() && !isDeep(selected()!) && tour === null ? headOf(selected()!) : null
    const isAside = (id: BodyId) => family !== null && family !== 'sun' && id !== 'sun' && headOf(id) !== family
    const casted = new Set(cast.map((b) => b.id))
    for (const [id, solid] of scene.solids) if (!casted.has(id)) solid.show(0)
    const seen = cast.map((b) => {
      const p = system.position(b.id, t)
      // What the camera follows is counted from it. Far from the Sun, the digits of the places end at a few millimeters, and a spacecraft would tremble.
      const v = b.id === target ? toView(scale(camera.offset, -1), [0, 0, 0], basis) : toView(p, focus, basis)
      const w = 1 + v[2] * camera.k
      // A star that somebody only points at from far away needs no globe.
      const solid = b.deep && !isWide(b.id) ? scene.solids.get(b.id) : scene.solid(b.id)
      if (solid) {
        // Behind the eye nothing is drawn, except what is close enough to reach around it.
        solid.show(!inView(v, solid.reachKm) ? 0 : w > 0 ? pxPerKm / w : length(sub(p, eye)) < radiusOf(b.id) * 20 ? Infinity : 0)
        if (solid.mesh.visible) scene.need(b.id, w > 0 ? screenPx((radiusOf(b.id) * pxPerKm) / w) : Infinity)
        if (solid.mesh.visible) {
          const axes = axesOf(b.id, t, system)
          solid.place(v, axes, b.id === 'sun' ? [0, 0, 1] : scale(p, -1 / length(p)), basis, t, bendOf(b.id, t, axes, system), b.model ? daylight(p) : 1)
          for (const faint of solid.faint ?? []) faint.turn(axes, t)
        }
      }
      // Until its model is there, a spacecraft keeps its marker.
      const radius = w > 0 && !(b.model && !solid?.mesh.visible) ? (outlineOf(b.id) * pxPerKm) / w : 0
      const marked = target === b.id || selected() === b.id || routed.includes(b.id) || (!blurred(b.id) && !early(b))
      return { id: b.id, x: center.x + (v[0] * pxPerKm) / w, y: center.y - (v[1] * pxPerKm) / w, radius, visible: w > 1e-6 && marked, aside: routed.length ? !routed.includes(b.id) : isAside(b.id), ...(five && emptyOf(b.id) ? { rank: FIVE_FIRST, kept: true } : {}) }
    })
    // A marker behind a globe is hidden, like the object itself. Measured on the line of sight and not on the
    // screen, because close to the ground the center of the globe can lie beside or behind the eye.
    const big = cast.filter(({ id }) => !isPoint(id) && !blurred(id) && radiusOf(id) * pxPerKm > 6 * k * length(sub(system.position(id, t), eye)))
      .map(({ id }) => ({ id, p: system.position(id, t), r: outlineOf(id) }))
    const hidden = (id: BodyId) => isBehind(system.position(id, t), id)
    const isBehind = (p: Vec3, id?: BodyId) => big.some((o) => o.id !== id && covers(o.p, o.r, p))
    const covers = (ball: Vec3, r: number, p: Vec3) => {
      const away = sub(eye, p)
      const km = length(away)
      const v = sub(ball, p)
      const along = dot(v, away) / km
      return along > 0 && along < km && length(sub(v, scale(away, along / km))) < r
    }
    places = seen.map((p) => ({ ...p, visible: p.visible && !hidden(p.id) }))
    const fade = calm() ? 1 : 1 - Math.exp(-dt * 10)
    const arrows = drawSpots()
    const north = drawNorth()
    labels.names = settings.names
    labels.dots = settings.dots
    // The words of a tour can be about something gray.
    labels.main = settings.mainNames && !stop
    // Where a sign has no room beside a spacecraft, the view of that comes first.
    const close = places.filter((p) => p.radius > SEEN && isProbe(p.id as BodyId)).map(({ x, y, radius: r }): Box => ({ l: x - r, r: x + r, t: y - r, b: y + r }))
    const taken = signs.update(lost() ? LANDMARKS.filter((id) => casted.has(id) && !inMiddle(id)).map(wayTo) : [], center, screen, [...blocked, ...close, ...north])
    // Stars get the room that is left.
    const atHome = length(eye) < 0.1 * LY_KM
    // Neighbors are few and faint, so they are marked like planets. Farther out, the stars show themselves.
    const bare = atHome || amongStars() >= 100 ? { bare: true as const } : {}
    const wanted = (s: (typeof STARS)[number]) => !casted.has(s.id) && (!chart || chart.stars.includes(s.at)) && (!stop?.part || stop.stars!.includes(s.id))
    const spoken = stop?.stars
    // Among the planets they have no name, or a finger that misses a moon would land light-years away. Only a constellation
    // names its own there. In the whole galaxy, all of them stand in one spot.
    const starry = chart || surroundings().kind !== 'system'
    if (settings.names && tour === null && starry && amongStars() < GALAXY_LY) places.push(...sky.brightest(t, f, 30, wanted).filter(({ id }) => !hidden(id)).map(({ id, x, y }, i) => (
      { id, x: center.x + (x * innerHeight) / 2, y: center.y - (y * innerHeight) / 2, radius: 0, visible: true, rank: (spoken?.includes(id) ? 2 : 1) - i / 100, first: spoken?.includes(id), aside: routed.length > 0, ...bare })))
    pointOut()
    const picked = selected() ?? (orbit() && orbitOf(orbit()!)!.id) ?? border() ?? ringNow()?.id ?? armNow() ?? clusterOf(vista() ?? '')?.id
    labels.update([...places, ...drawLoops(), ...drawBorders(), ...drawRings(), ...nameSky(), ...nameTraces(), ...nameClusters(), ...describeStars()], picked ? [picked] : routed, titled(), screen, [...taken, ...arrows, ...brackets.boxes], dt)

    /** A short line through the poles of the globe that the card names, with a word at its north end. Gives back the room that the word takes. */
    function drawNorth(): Box[] {
      const about = topic()
      const id = about.kind === 'body' ? about.id : stop ? selected() : null
      const wanted = id !== null && (settings.poles || stop?.level) && !ages && !plain && !clean && hasPoles(id) && system.exists(id, t)
      axis.mesh.visible = false
      if (wanted) {
        const p = system.position(id, t)
        const v = toView(p, focus, basis)
        const px = pxPerKm / (1 + v[2] * camera.k)
        const radius = outlineOf(id) * px
        // Long enough to be seen on both sides of a dot, and not much longer than a large globe.
        const reach = scale(axesOf(id, t, system)[2], Math.max(1.2 * radius, radius + 28) / px)
        const end = toView(add(p, reach), focus, basis)
        const w = 1 + end[2] * camera.k
        if (px > 0 && Number.isFinite(px) && w > 1e-6) {
          reach.forEach((x, i) => { poles[i] = -x; poles[i + 3] = x })
          axis.mesh.visible = true
          axis.set({ count: 2, points: poles, days: STILL, center: p, back: 0 }, 2.6, 0, true, f)
          const [x, y] = [center.x + (end[0] * pxPerKm) / w, center.y - (end[1] * pxPerKm) / w]
          const [dx, dy] = [x - (center.x + v[0] * px), y - (center.y - v[1] * px)]
          const far = Math.hypot(dx, dy) || 1
          // Beyond the end of the line, in its direction.
          const [l, t0] = [x + ((dx / far) * (NORTH_BOX[0] + 8)) / 2 - NORTH_BOX[0] / 2, y + ((dy / far) * (NORTH_BOX[1] + 8)) / 2 - NORTH_BOX[1] / 2]
          // A long asteroid hides less than a ball around it would.
          if (!isBehind(add(p, reach), id) && !covers(p, Math.min(...physical(id)!.radii!), add(p, reach))) {
            northSign.style.transform = `translate(${l.toFixed(1)}px, ${t0.toFixed(1)}px)`
            northSign.classList.add('on')
            return [{ l, r: l + NORTH_BOX[0], t: t0, b: t0 + NORTH_BOX[1] }]
          }
        }
      }
      northSign.classList.remove('on')
      return []
    }

    /** Marks what the card is about. The whole system and the stars have the Sun, the galaxy has its center. */
    /** The body that the card names. Borders and orbits keep their small names. */
    function titled() {
      const about = topic()
      // Without the card, the small name is the only one. The first flight goes without the card.
      // Without marks around it, its small name says where it is, also beside the same name on the line of a phone.
      return tour === null && about.kind === 'body' && reads() && (panel || stand !== 'shut') && !settings.onlyNames ? about.id : null
    }

    function pointOut() {
      const about = topic()
      // What is only in view has marks as long as the card says what they are about. What somebody has chosen keeps them.
      const id = !panel && stand === 'shut' && !ages ? null : about.kind === 'body' ? about.id : ages && (about.kind === 'vista' || (about.kind === 'guide' && !chart)) ? hero ?? (fromHome() ? null : 'sun') : about.kind === 'vista' && about.id === 'galaxy' ? 'sgra' : about.kind === 'flash' ? flash!.from
        : ['system', 'near', 'far'].includes(about.kind) || about.kind === 'vista' && about.id === 'stars' ? 'sun' : selected()
      framed = null
      const spots = (routed.length ? routed : id && !ride && tour === null ? [id] : []).flatMap((each) => {
        const spot = spotOf(each)
        return spot ? [spot] : []
      })
      if (spots.length && !routed.length) framed = id
      brackets.draw(...spots)
    }

    /** Where something is on the screen and how far it reaches there, if all of it can be seen. */
    function spotOf(id: BodyId): Spot | null {
      const v = toView(system.position(id, t), focus, basis)
      const w = 1 + v[2] * camera.k
      if (w < 1e-6) return null
      const [x, y] = [center.x + (v[0] * pxPerKm) / w, center.y - (v[1] * pxPerKm) / w]
      const { rings } = info(id)
      const pole = rings && axesOf(id, t, system)[2]
      /** How far it reaches in a direction of the screen. Rings are seen at an angle. */
      const reach = (way: Vec3) => (Math.max(wholeOf(id), pole ? rings.outer * Math.sqrt(1 - dot(pole, way) ** 2) : 0) * pxPerKm) / w
      const spot = { x, y, w: reach(basis.right), h: reach(basis.up) }
      // On a phone, the ruler is only a flag in the corner, and a route needs the space beside it.
      const covered = routed.length && boxed() ? y > edgeOf : blocked.some((b) => x > b.l && x < b.r && y > b.t && y < b.b)
      const inSight = x - spot.w > 0 && x + spot.w < innerWidth && y - spot.h > 0 && y + spot.h < innerHeight && !covered
      return inSight ? spot : null
    }

    /** Whether nothing is on the screen but the marker of what is in focus, or not even that. */
    function lost() {
      if (plain || ride || camera.travels) return false
      const seen = ({ visible, x, y, radius: r }: Placement) => visible && x + r > 0 && x - r < innerWidth && y + r > 0 && y - r < innerHeight &&
        (r > SEEN || !blocked.some((b) => x > b.l && x < b.r && y > b.t && y < b.b))
      // Up close to a spacecraft, too: they show what its antenna points to.
      return !places.some((p) => seen(p) && ((p.radius > SEEN && !isProbe(p.id as BodyId)) || LANDMARKS.includes(p.id) || (p.id !== target && p.id !== selected())))
    }
    /** With the distance from what is chosen, as on its card. Without that, from where one is. */
    /** On a small phone, the flag of the ruler can cover the middle. There is no way to what stands there. */
    function inMiddle(id: BodyId) {
      return places.some((p) => p.id === id && p.visible && Math.hypot(p.x - center.x, p.y - center.y) < NEAR)
    }
    function wayTo(id: BodyId) {
      const p = system.position(id, t)
      const [x, y] = toView(p, focus, basis)
      const near = selected() ?? (!camera.perspective && target !== 'photon' && isDeep(target) ? target : id)
      const from = near !== id ? system.position(near, t) : camera.perspective ? eye : focus
      const km = length(sub(p, from))
      return { id, x, y: -y, lines: [`${info(id).name}, ${isDeep(near) ? formatFar(km, near, system) : formatKm(km)}`] }
    }

    /** Outlines of what nobody can see, each with its name on it. */
    function drawBorders() {
      const wanted = !ages && (!stop || [stop.about, stop.passes].some((id) => id && borderOf(id)))
      return outlines.draw(solar, settings.borders && !plain && !clean && wanted, {
        eye, center, area, pxPerKm, inView, frame: f, fade,
        strong: (id) => id === border() || id === labels.hovered,
        hasRoom: (id) => labels.hasRoom(id),
      })
    }

    /** Lines between both bodies of a pair and its empty spots, and the pulls at the one that is chosen. Gives back the room that those take. */
    function drawSpots(): Box[] {
      const onScreen = (p: Vec3) => {
        const v = toView(p, focus, basis)
        const w = 1 + v[2] * camera.k
        return w > 1e-6 ? { x: center.x + (v[0] * pxPerKm) / w, y: center.y - (v[1] * pxPerKm) / w } : null
      }
      const view: Around = { frame: f, onScreen, pxAt: (p) => pxPerKm / (k * length(sub(p, eye))) }
      for (const { of } of FIVES) {
        const shown = !clean && !settings.onlyNames && system.exists(`${of}-l1`, t) && of === pair && casted.has(`${of}-l4`)
        spotMarks.draw(of, t, shown ? (five?.of === of ? 0.75 : 0.35) * aids : 0, fade, view)
      }
      const spot = emptyOf(selected() ?? '')
      return spotMarks.pulls(pulling && spot && !thrown && !clean && casted.has(spot.id) ? spot.id : null, t, view)
    }

    /** The names of the rings, if this is about their planet, and lines around the one that is chosen or pointed at. */
    function drawRings(): Placement<LabelId>[] {
      const view = { frame: f, k, eye, center, pxPerKm, hides: (p: Vec3) => isBehind(p) }
      const pointed = ringPartOf(labels.hovered ?? '')
      const part = pointed ?? ringNow()
      const shown = !ages && !plain && !clean && !ride
      ringMarks.mark(shown && part ? part.id : null, t, view)
      if (!shown || stop) return []
      const own = ringNow()?.planet ?? selected()
      const planet = own && ringsOf(own).length ? own : pointed?.planet ?? null
      return ringMarks.names(planet, t, view, part?.id).filter(({ id }) => settings.names || id === part?.id)
    }

    /** Names of the constellations as seen from here, where they have their lines. The Milky Way has none in the sky: a tap on it would lead out of the solar system. */
    function nameSky(): Placement<LabelId>[] {
      if (!settings.names || !settings.figures || plain || !fromHome()) return []
      return FIGURES.flatMap((of) => {
        // Somewhere between its stars is enough for a name, and quick enough for all 88 while the years run.
        const toward = ages ? unit(of.stars.map((star) => unit(sky.positionOf(star, t))).reduce(add)) : shapeOf(of, table).toward
        const v = toView(toward, [0, 0, 0], basis)
        // Behind the edge of the screen, or behind a globe.
        if (v[2] < 0.2 || globeOn(toward, eye)) return []
        const px = innerHeight / (2 * camera.tan * v[2])
        return { id: of.id, x: center.x + v[0] * px, y: center.y - v[1] * px, radius: 0, visible: true, bare: true, rank: 1.2 }
      })
    }

    /** The lines in the galaxy have their names once most of it shows. */
    function nameTraces(): Placement<LabelId>[] {
      if (!settings.names || ages || !traced() || sky.galaxy.shown < 0.9) return []
      return TRACES.map(({ id, at }) => {
        const v = toView(scale(at, LY_KM), focus, basis)
        const w = 1 + v[2] * camera.k
        return { id, x: center.x + (v[0] * pxPerKm) / w, y: center.y - (v[1] * pxPerKm) / w, radius: 0, visible: w > 1e-6, bare: true }
      })
    }

    /** Star clusters have their names among the stars. From the planets they would be names in the sky, and in the whole galaxy they stand in one spot. */
    function nameClusters(): Placement<LabelId>[] {
      if (!settings.names || plain || chart || ages || tour !== null || surroundings().kind === 'system' || amongStars() < 30 || amongStars() >= GALAXY_LY) return []
      return CLUSTERS.flatMap(({ id, at, half }) => {
        const v = toView(scale(at, LY_KM), focus, basis)
        const w = 1 + v[2] * camera.k
        const [x, y] = [center.x + (v[0] * pxPerKm) / w, center.y - (v[1] * pxPerKm) / w]
        return w > 1e-6 && x > 0 && y > 0 && x < innerWidth && y < innerHeight ? [{ id, x, y, wide: half / w }] : []
        // Where there is little room, they take turns with the brightest stars: one after three of those, and what looks largest first.
      }).sort((a, b) => b.wide - a.wide).map(({ id, x, y }, i) => ({ id, x, y, radius: 0, visible: true, bare: true, rank: 1 - (3 * i + 2.5) / 100 }))
    }

    /** Most stars have no name. What some of them are stands beside them, or nobody would think that there is something to read about. */
    function describeStars(): Placement<LabelId>[] {
      if (!settings.names || settings.mainNames || plain || stop || surroundings().kind === 'system' || amongStars() >= GALAXY_LY) return scout.rest(), []
      const place = (x: number, y: number) => ({ x: center.x + (x * innerHeight) / 2, y: center.y - (y * innerHeight) / 2 })
      const free = (x: number, y: number) => {
        const p = place(x, y)
        return p.x > screen.l && p.x < screen.r && p.y > screen.t && p.y < screen.b && !blocked.some((b) => p.x > b.l && p.x < b.r && p.y > b.t && p.y < b.b)
      }
      const met = new Set(cast.flatMap(({ id }) => (isMet(id) ? [starOf(id)!.at + (faint.spotOf(id) ? table.count : 0)] : [])))
      const dot = labels.hovered && strangerOf(labels.hovered)
      // Whoever points at it probably wants to go there.
      if (dot) meetAt(dot.at)
      return scout.update(t, f, performance.now() / 1000, labels.wanted(screen), free, (at) => met.has(at) || (big.length > 0 && isBehind(sky.positionOf(at, t))))
        .map(({ at, sign, x, y }, i) => {
          const id = strangerId(at, sign)
          // What can be read stays, before others get their place.
          return { id, ...place(x, y), radius: 0, visible: true, bare: true, rank: -i / 1000 - (labels.reads(id) ? 0 : 1) }
        })
    }

    /** Orbits without a place on them. The name goes to the point that stands out furthest beside Earth, which is never behind it. */
    function drawLoops() {
      const earth = system.position('earth', solar)
      const away = sub(earth, eye)
      const pxHere = pxPerKm / (k * length(away))
      const seenFrom = toView(earth, focus, basis)
      // None of them rises as much as 1,000 km above the ground.
      const near = settings.orbits && !ages && !plain && Math.abs(rate()) < STROBE && 1000 * pxHere > 1 && inView(seenFrom, radiusOf('earth') + 1000)
      const named: Placement<LabelId>[] = []
      for (const loop of loops) {
        const { of, drawn } = loop
        const whole = orbit() === of.of || labels.hovered === of.id
        const ring = near ? ringOf(of, t, system) : null
        drawn.mesh.visible = ring !== null && (ring.km - radiusOf('earth')) * pxHere > (whole ? 1 : 5)
        if (!ring || !drawn.mesh.visible) {
          loop.full = 0
          continue
        }
        loop.full += (Number(whole) - loop.full) * fade
        drawn.set(circle(earth, ring.km, focus, camera.height, ring.axes), 1.3 + 2 * loop.full, 0, true, f)
        const side = cross(cross(...ring.axes), away)
        const long = length(side)
        const out = long > 1e-6 * length(away) ? scale(side, ring.km / long) : scale(ring.axes[0], ring.km)
        const up = dot(out, basis.right) + dot(out, basis.up) < 0 ? -1 : 1
        const v = toView(add(earth, scale(out, up)), focus, basis)
        const w = 1 + v[2] * camera.k
        named.push({ id: of.id, x: center.x + (v[0] * pxPerKm) / w, y: center.y - (v[1] * pxPerKm) / w, radius: 0, visible: w > 1e-6, bare: true })
      }
      return named
    }

    // While turning, a small cross marks the point that stays in place, unless it is a body in plain sight.
    const fixed = performance.now() - turning.seen < 500 ? alive(turning.around) : null
    const [hx, hy, hz] = fixed ? toView(placeOf(fixed), focus, basis) : [0, 0, 0]
    const hw = 1 + hz * camera.k
    const marked = fixed !== null && hw > 1e-6 && (fixed.radius * pxPerKm) / hw < 20
    pivot.classList.toggle('on', marked)
    if (marked) pivot.style.transform = `translate(${(center.x + (hx * pxPerKm) / hw).toFixed(1)}px, ${(center.y - (hy * pxPerKm) / hw).toFixed(1)}px)`

    // A calculated flight, with a dot where the probe would be.
    if (voyage && (t < voyage.flight.leave - 1 || t > voyage.flight.arrive + 1)) voyage = null
    wake.mesh.visible = (voyage !== null || thrown !== null) && !clean
    const { leave = 0, arrive = 0 } = voyage?.flight ?? {}
    const underway = drawRoute()
    const probe = thrown ? thrown.stone.place(t) : voyage ? t >= leave && t < arrive ? voyage.path.place(t) : null : underway
    const [cx, cy, cz] = probe ? toView(probe, focus, basis) : [0, 0, 0]
    const cw = 1 + cz * camera.k
    craft.classList.toggle('teapot', thrown?.what === 'teapot')
    craft.classList.toggle('on', probe !== null && cw > 1e-6)
    if (probe) craft.style.transform = `translate(${(center.x + (cx * pxPerKm) / cw).toFixed(1)}px, ${(center.y - (cy * pxPerKm) / cw).toFixed(1)}px)`
    if (thrown) {
      const { stone, way, days } = thrown
      const count = stone.trail(t, way, days)
      wake.set({ count, points: way, days, center: system.position(stone.id, t), back: Math.max(1e-3, t - stone.start) }, 1, 1, false, f)
    } else if (voyage) wake.set(voyage.path.at(t, [0, 0, 0], focus, camera.height), 1, 1, false, f)

    /** The straight line of a route. Gives back where somebody is on it, once they have left. */
    function drawRoute(): Vec3 | null {
      const shown = routed.length > 0 && !voyage && !clean
      done.mesh.visible = shown
      ahead.mesh.visible = shown && along() > 0 && along() < 1
      if (!shown) return null
      const [from, to] = routed.map((id) => system.position(id, t))
      const way = sub(to, from)
      // Before somebody sets off, all of it stands out.
      const here = add(from, scale(way, along() || 1))
      stretch(done, from, scale(way, along() || 1), doneLine, ROUTE)
      if (ahead.mesh.visible) stretch(ahead, here, sub(to, here), aheadLine, ROUTE / 2)
      return along() ? here : null
    }
    /** A straight piece from a point. */
    function stretch(line: PathLine, from: Vec3, way: Vec3, points: Float64Array, strength: number) {
      way.forEach((x, i) => (points[i + 3] = x))
      line.set({ count: 2, points, days: STILL, center: from, back: 0 }, strength, 0, true, f)
    }

    // paths: colored behind the body, and all of it for what is chosen
    for (const line of lines.values()) line.drawn.mesh.visible = false
    // The first look at a path takes a while. When many are new, some follow in the next frames.
    const patience = performance.now() + 6
    const trace = (b: Body, i: number, partner?: { moon: BodyId; share: number }) => {
      const { id, kind } = b
      /** Whose orbit it is. */
      const of = partner?.moon ?? id
      // What both ends of a route go along with is not what it is about.
      const whole = chosen(id) && (id !== dropped || id === labels.hovered) && !(routed.includes(id) && id === base)
      // Even the longest orbit stays within twice its middle distance.
      const near = () => inView(toView(system.anchor(of, t), focus, basis), 2 * system.reachKm(of, t))
      // Up close, the path of a spacecraft would only be a stroke through the middle of it.
      const shown = aids > 0 && settings.orbits && !ages && !chart && !(b.model && stageOf(id) === 2) && orbitPx(of) * (partner?.share ?? 1) > 24 && (whole || (!b.minor && !early(b))) && near()
      if (!shown || (!whole && !lines.has(lineName(id, partner)) && performance.now() > patience)) return
      const line = lineOf(id, partner)
      const { path, drawn } = line
      line.full += (Number(whole) - line.full) * fade
      if (Math.abs(whole ? 1 - line.full : line.full) < 0.01) line.full = Number(whole)
      drawn.mesh.visible = true
      const rest = ((b.look === 'planet' && kind !== 'Planet' && !partner) || (isProbe(id) && !b.leaving) ? 0.25 : 0.4) * (isAside(of) || (routed.length && !whole) ? 0.5 : 1)
      const strength = (rest + (1 - rest) * line.full) * aids
      const center = path.center(t)
      if ((info(of).parent || isLow(of)) && blurred(of)) {
        // Too fast to follow: an even ring, renewed five times a second, each at another moment.
        const step = Math.abs(rate()) / DAY / 5
        const when = Math.max(RANGE.start, Math.min(RANGE.end, (Math.round(t / step + i / 5) - i / 5) * step))
        drawn.set(path.at(when, center, focus, camera.height, true), strength, line.full, true, f)
      } else drawn.set(path.at(t, center, focus, camera.height, line.full > 0), strength, line.full, false, f)
    }
    cast.forEach((b, i) => {
      // Nothing flies along there. The lines between both bodies say more.
      if (b.id === 'sun' || emptyOf(b.id)) return
      trace(b, i)
      const partner = system.partner(b.id)
      if (partner) trace(b, i, partner)
    })
    for (const [name, line] of lines) {
      if (line.drawn.mesh.visible) continue
      line.full = 0
      // There are thousands, and each that the pointer passes gets one.
      if (isListed(name)) dropLine(name)
    }

    if (!ages) belts.draw(t, settings.belts && !chart, group(), aids, camera.height, Math.max(1, Math.abs(1 + toView([0, 0, 0], focus, basis)[2] * camera.k)) / pxPerKm, fade, f)

    if (!ages) smallMoons?.draw(t, settings.belts && !plain && !clean, rate() / DAY, (planet, km) => (km * pxPerKm) / (k * length(sub(system.position(planet, t), eye))), fade, f)

    const earth = system.position('earth', solar)
    if (!ages) satellites.draw(t, settings.satellites && !chart && !plain && tour === null ? aids : 0, rate(), camera.height, Math.max(0.1, 1 + toView(earth, focus, basis)[2] * camera.k) / pxPerKm, fade, f, earth)
    watchSatellites()

    front.mesh.visible = flash !== null && !clean
    if (flash) front.set(circle(flash.center, radiusAt(flash, t), focus, camera.height), 1, 0, false, f)

    // On the way from one planet to another, the first is what somebody sees shrink.
    const eyeHere = eyeInSpace()
    const near = camera.perspective ? Math.min(camera.away, length(sub(eyeHere, system.position(nearestSurface(eyeHere).id, t)))) : camera.away
    dust.draw(camera.moved(), near, camera.away, dt, settings.dust && !calm(), f)

    sky.trail = ages && settings.trails && !clean ? 1 : 0
    sky.draw(t, f, settings.figures && tour === null && !clean ? 1 : 0, chart?.id ?? null, clean ? 0 : line, stop?.part ? 1 : 0, settings.band, !plain && !ages, !clean && !settings.onlyNames, (settings.onlyNames ? armNow() !== null : traced()) && !clean, [armNow() ?? '', labels.hovered ?? ''], faintGlow, plain ? null : faint.spotOf(selected() ?? (target as BodyId)))
    // A phone shows so little that none of it is darker.
    scene.corners = settings.corners && layout !== 'tall'
    scene.render(f)
  }

  /** A drag ends where the row ends: some of it always stays in view. */
  function keepRow({ down, long, wide }: Row) {
    if (camera.travels) return
    const [across, high] = [camera.height * (innerWidth / innerHeight), camera.height]
    const within = (at: number, size: number, view: number) => {
      const most = Math.max(0, (size - view) / 2) + view / 4
      return Math.max(-most, Math.min(most, at))
    }
    const { right, up } = ROW_BASIS
    const [x, y] = [dot(camera.offset, right), dot(camera.offset, up)]
    const [nx, ny] = [within(x, down ? wide : long, across), within(y, down ? long : wide, high)]
    if (nx !== x || ny !== y) camera.offset = add(scale(right, nx), scale(up, ny))
  }

  /** The names in their column, for a finger beside them. */
  let column: Placement[] = []
  /** Every point of the screen belongs to a planet, to its name, or to the line between them, whichever is closest above or below. */
  function planetAt(x: number, y: number) {
    if (y < area.top || y > area.top + area.height) return undefined
    const off = ({ id, from, name }: Placement) => {
      const globe = places.find((p) => p.id === id)!
      if (Math.hypot(globe.x - x, globe.y - y) < globe.radius) return -1
      const along = Math.max(0, Math.min(1, (x - from!.x) / (name!.x - 14 - from!.x)))
      return along ? Math.abs(from!.y + (name!.y - from!.y) * along - y) : Math.abs(globe.y - y) - globe.radius
    }
    let best: BodyId | undefined
    let least = Infinity
    for (const p of column) if (off(p) < least) [best, least] = [p.id as BodyId, off(p)]
    return best
  }

  /** The planets side by side, and nothing else. */
  function drawRow({ down, places: spots, light }: Row, f: Frame, dt: number) {
    craft.classList.remove('on')
    northSign.classList.remove('on')
    spotMarks.hide()
    wake.mesh.visible = false
    axis.mesh.visible = done.mesh.visible = ahead.mesh.visible = false
    const pxPerKm = innerHeight / f.height
    opening.seconds += dt
    /** The share of the way that is still to go, for whoever set off so many seconds later than the first. */
    const togo = (later: number) => Math.max(0, Math.min(1, 1 - (opening.seconds - later) / BRAKES)) ** 4
    const left = togo(0)
    const seen = basisOf({ yaw: POSES.row.yaw + opening.yaw * left, pitch: POSES.row.pitch + opening.pitch * left })
    const toSun = add(add(scale(seen.right, light[0]), scale(seen.up, light[1])), scale(seen.forward, light[2]))
    for (const [id, solid] of scene.solids) if (!spots.has(id)) solid.show(0)
    const first = ROW.findIndex(({ id }) => id === opening.from)
    const [aside, long] = [down ? scale(ROW_BASIS.up, -1) : ROW_BASIS.right, row!.long]
    places = [...spots].map(([id, spot], i) => {
      // They race in from both ends, the closest first. The planet that was in view stays where it is.
      const away = i - Math.max(0, first)
      const still = i === first ? 0 : togo(Math.abs(away) * LATER)
      const at = still ? add(spot, scale(aside, (i && away > 0 ? 1.5 : -1.5) * long * still)) : spot
      const v = toView(at, f.focus, f.basis)
      const px = pxPerKm / Math.max(1e-6, 1 + v[2] * f.k)
      const globe = scene.globes.get(id)!
      const radius = outlineOf(id) * px
      globe.show(px)
      const axes = axesOf(id, t, system)
      globe.place(v, axes, id === 'sun' ? [0, 0, 1] : toSun, seen)
      for (const faint of globe.faint) faint.turn(axes, t, true)
      // The corona and the thin red layer below it: around so large a Sun, their glow would cover all of the row.
      if (id === 'sun') globe.halo!.visible = false
      scene.need(id, screenPx(radius))
      return { id, x: center.x + v[0] * px, y: center.y - v[1] * px, radius, visible: true }
    })
    labels.names = settings.names
    labels.main = false
    const named = nameRow(down, spots.size)
    column = down ? named : []
    labels.update(named, [], null, screen, blocked, dt)
    signs.update([], center, screen, blocked)
    brackets.draw()
    sky.draw(t, f, 0, null, 0, 0, false, false, false, false)
    scene.render(f, false)
  }

  const widestName = () => Math.max(...ROW.map(({ id }) => labels.widthOf(id)))
  /** Room for the names of the planets on the right side, px. The words below the last one have room beside so small a dot. */
  const namesWide = () => widestName() + 12
  /** The planets below each other have their names in a column beside them, with room for a finger on each. Lines lead there. */
  function nameColumn(arrived: (i: number) => boolean): Placement[] {
    const all = places.map((p, i) => {
      // Most of the Sun is off the screen, so its line begins at the edge.
      const x = p.id === 'sun' ? p.x + 70 : p.x + p.radius + 6
      return { ...p, i, from: { x, y: p.id === 'sun' ? p.y + Math.sqrt(Math.max(0, p.radius ** 2 - 70 ** 2)) - 4 : p.y } }
    }).filter(({ from }) => from.y > 0 && from.y < innerHeight)
    for (const { id } of all) if (kindInRow(id)) labels.moveBelow(id, Math.min(0, widestName() - labels.reachOf(id)))
    const ys = nameHeights(all.map(({ from, radius }) => ({ y: from.y, radius })), area.top, area.top + area.height)
    return all.map(({ i, ...p }, at) => ({ ...p, ...p.from, radius: 0, visible: arrived(i), bare: true, name: { x: area.left + area.width, y: ys[at] } }))
  }

  /** The names of the planets stand in a line of their own, each next to its planet, as soon as that has arrived. */
  function nameRow(down: boolean, all: number): Placement[] {
    const stands = camera.height < 1.02 * (fitted ?? Infinity)
    const first = ROW.findIndex(({ id }) => id === opening.from)
    const arrived = (i: number) => stands && opening.seconds > Math.min(all, Math.abs(i - Math.max(0, first))) * LATER + 0.7 * BRAKES
    if (down) return nameColumn(arrived)
    const half = ((row!.wide / 2) * innerHeight) / camera.height
    /** Where a line has no room left, a name goes into the next one: first below the row, and then above. */
    const linesIn = (px: number, most: number) => Math.max(0, Math.min(most, Math.round(px / NAME_ROOM)))
    const below = Math.max(1, linesIn(area.top + area.height - center.y - half, 3))
    const lines = below + linesIn(center.y - half - area.top, 2)
    const heightOf = (line: number) => (line < below ? center.y + half + (line + 0.5) * NAME_ROOM : center.y - half - (line - below + 0.5) * NAME_ROOM)
    /** From the last one to the first, because Pluto needs the most room. It begins in line `start`. */
    const arrange = (start: number) => {
      const ends = Array<number>(lines).fill(Infinity)
      let cost = 0
      const names = [...places].reverse().map((p, k): Placement => {
        const visible = arrived(places.length - 1 - k)
        const width = labels.widthOf(p.id)
        if (p.id === 'sun') {
          // Most of it is off the screen, so its name goes next to its edge, away from Mercury. That is the first line above the row.
          const aside = -half - NAME_ROOM / 2
          const [x, y] = [p.x + Math.sqrt(Math.max(0, p.radius ** 2 - aside ** 2)) + NAME_GAP, p.y + aside]
          return { id: p.id, x, y, radius: 0, visible, bare: true, name: { x, y } }
        }
        /** Close to the edge of the screen, both move away from it, and the words below a name farther than the name. */
        const onScreen = (wide: number) => Math.max(2 + wide / 2, Math.min(innerWidth - 2 - wide / 2, p.x))
        const [middle, reach, kind] = [onScreen(width), labels.reachOf(p.id), Boolean(kindInRow(p.id))]
        const [from, to, under] = [middle - width / 2 - 1, middle + width / 2 + 1, onScreen(reach) - reach / 2]
        const isFree = (l: number, r: number, t: number, b: number) => !blocked.some((box) => box.l < r && box.r > l && box.t < b && box.b > t)
        const line = ends.findIndex((end, at) => {
          const y = heightOf(at)
          return (!kind || (at >= start && isFree(under, under + reach, y + 8, y + 26))) && to <= end && !(at === below && from < sunEnd) && isFree(from, to, y - 8, y + 8)
        })
        if (line < 0) {
          cost += 10
          return { ...p, visible: false }
        }
        cost += line
        ends[line] = from
        // The words below a name take the room of the next line.
        if (kind && line !== below) ends[line < below ? line + 1 : line - 1] = under
        if (kind) labels.moveBelow(p.id, Math.round(onScreen(reach) - middle))
        return { ...p, name: { x: middle - width / 2, y: heightOf(line) }, visible }
      })
      return { names: names.reverse(), cost }
    }
    const sun = places.find(({ id }) => id === 'sun')
    const sunEnd = sun ? sun.x + Math.sqrt(Math.max(0, sun.radius ** 2 - (half + NAME_ROOM / 2) ** 2)) + NAME_GAP + labels.widthOf('sun') + 3 : -Infinity
    const best = arrange(0)
    // Where Pluto stands so close to Neptune that there is no room for both, it goes a line down.
    const other = best.cost ? arrange(1) : best
    return (other.cost <= best.cost ? other : best).names
  }

  // Loading takes time, too.
  if (t === loaded) t = now()
  let last = performance.now()
  let lastClock = Date.now()
  let sinceText = 1
  function tick(ms: number) {
    requestAnimationFrame(tick)
    // The timer of the frames can stand still while a device sleeps, the clock does not.
    const slept = (Date.now() - lastClock) / 1000
    const passed = slept > 1 ? slept : Math.max(0, ms - last) / 1000
    const dt = Math.min(0.1, passed)
    // The first frame afterwards can still carry a time from before.
    last = slept > 1 ? performance.now() : ms
    lastClock = Date.now()

    // Real time stays true through a pause in the background. Faster time would jump, so it waits.
    if (waiting && !camera.travels) waiting = false
    const speed = waiting ? 0 : ride ? (paused ? 0 : ride.speed) : rate()
    const step = ((Math.abs(speed) === 1 ? passed : dt) * speed) / DAY
    // Added up, the pictures of a slow device would leave the present behind.
    const was = t
    if (isNow()) t = now()
    else t += step
    // Whoever watches something fall stays within its time. It stands at both ends, and only another date ends it.
    if (thrown && was >= thrown.stone.start && was <= thrown.stone.end && (t < thrown.stone.start || t > thrown.stone.end)) {
      t = t < was ? thrown.stone.start : thrown.stone.end
      paused = true
    }
    if (passage) {
      const { from, to } = passage
      const share = Math.min(1, (passage.seconds += dt) / PASSAGE_SECONDS)
      t = dateOf(yearsAt(from + (to - from) * share * share * (3 - 2 * share)))
      if (share === 1) endPassage()
    }
    if (slowdown && t >= slowdown.t) {
      t = slowdown.t
      paused = slowdown.pause
      gear = 1
      slowdown = null
    }
    const whole = ages ? AGES : RANGE
    if (t < whole.start || t > whole.end) {
      t = Math.max(whole.start, Math.min(whole.end, t))
      if (!paused) say(ages ? tr('The timeline ends here. Farther away, the places of the stars are too uncertain.') : amongStars() >= 3 ? tr('The dates of the planets run from 1950 to 2100. For the stars, “Stars over time” goes much farther.') : t === RANGE.start ? tr('The simulation starts in 1950.') : tr('The simulation ends in 2100.'))
      paused = true
    }
    if (ride && (t - ride.t0) * DAY >= ride.seconds) {
      t = ride.t0 + ride.seconds / DAY
      arrive()
    }
    followFlash()
    // A route ends with the data for one of its ends, and time stands there.
    const without = routeEnds().find((id) => !system.exists(id, t))
    if (without) {
      const why = absence(without, t, system).text
      const there = (at: number) => routeEnds().every((id) => system.exists(id, at))
      for (let i = 0; i < 50; i++) {
        const half = (lastT + t) / 2
        if (there(half)) lastT = half
        else t = half
      }
      t = lastT
      paused = true
      gear = 1
      slowdown = null
      say(why)
    }
    lastT = t
    if (thrown && (t < thrown.stone.start || t > thrown.stone.end)) {
      dropStone()
      render()
    }
    // Outside a probe's data: let go of it instead of inventing a place for it.
    const gone = [target, selected()].find((id): id is BodyId => id !== null && id !== 'photon' && !system.exists(id, t))
    if (gone) {
      if (gone === target) {
        // The view stays where it was last, and goes on with the planet there.
        const { start, end } = system.span(gone)
        const asked = t
        t = t < start ? start : end
        follow(system.around(gone, t) ?? 'sun')
        t = asked
      }
      // An open card stays and says why.
      const chosen = selected() === gone
      if (chosen) open(cardOf(gone), false)
      if (!chosen || stand === 'shut') say(absence(gone, t, system).text)
    } else if (panel?.kind === 'absent' || panel?.kind === 'orbit') {
      const next = cardOf(panel.id)
      if (next.kind !== panel.kind) open(next, false)
    }

    if (tour !== null) fly(dt)
    if (clean || (tour !== null && !calm())) aids = 0
    else if (aids || !camera.travels || camera.height > AIDS_KM) aids = Math.min(1, aids + dt / AIDS_SECONDS)
    labelBox.style.opacity = aids < 1 ? aids.toFixed(3) : ''
    if (tour === null) {
      steer(dt)
      if (camera.mode === 'free') glide(dt)
      if (camera.mode === 'free' && !ride) freeFlight(dt)
    }
    camera.minHeight = row ? 4000 : minHeight(target)
    // Far enough out to see the whole Sun beside its planets.
    camera.maxHeight = row ? rowHeight(row) * 6 : farthest()
    // The whole sky needs a wider look than one of its constellations.
    if (tour === null) camera.fovTo = figure() && fromHome() ? wide : ages && fromHome() ? SKY_FOV : FOV
    keepHome()
    turnAlong()
    camera.update(dt)
    if (row) keepRow(row)
    keepMap()
    moveCenter(dt)
    const f: Frame = { focus: add(targetPosition(), camera.offset), basis: camera.basis(), height: camera.height, k: camera.k, aspect: innerWidth / innerHeight,
      shift: [(center.x / innerWidth) * 2 - 1, 1 - (center.y / innerHeight) * 2] }

    if (row) drawRow(row, f, dt)
    else drawSpace(f, dt)
    moveScale()
    if (ages) timeline.update(yearsNow())
    if (planning()) {
      travel(dt)
      seek(4)
    }

    // text, ten times a second
    sinceText += dt
    if (sinceText > 0.1) {
      sinceText = 0
      tellTime()
      if (clockTimes[1].dataset.room !== rooms[settings.clock]) clockTimes[1].dataset.room = rooms[settings.clock]
      calendar.follow()
      if (ages) {
        meetHero()
        timeline.say()
      }
      const pace = passage ? '' : paceNow()
      set(clockSpeeds[0], pace || tr('Real time'))
      // Beside the ruler of a phone, there is no room for more.
      set(clockSpeeds[1], gear < -1 && !paused ? `−${inLowerCase(speeds()[-gear - 1][1])}` : pace)
      // The button with the clock is silent, or it would never stop.
      if (!passage && pace !== heard.pace) {
        heard.pace = pace
        heard.line?.remove()
        heard.line = speak(pace || tr('Real time'))
      }
      showStates()
      outgrow()
      $('#center').hidden = !strayed()
      // Beside a light, only another date has to be said. Its own clock runs in the card, and the way to today would end it.
      const light = ride ?? flash
      $('#away').hidden = ages || (light ? Math.abs(light.t0 - now()) < 1 : isNow())
      $('#now').hidden = light !== null
      // Another date would end them, and nobody expects that from a line of years.
      when.classList.toggle('runs-light', ['ride', 'flash'].includes(topic().kind))
      calendar.tellNow(isNow())
      sayTruth()
      refreshCard()
      if (!camera.travels) left = null
      search.tick()
      tellScale()
      measure()
      fitRow()
      keepRoute()
      followMusic()
    }
    save(dt)
  }

  const before = history.state as Entry | null
  const asked = readView(before?.view ?? location.hash)
  if (asked && needsRest(asked)) await loadRest()
  if (needsNames(before?.view ?? location.hash)) await loadNames(before?.view ?? location.hash)
  render()
  measure()
  Object.assign(center, middle())
  seeAll()
  /** Whether the address asked for a view of its own. */
  function readAddress({ hash, pathname }: { hash: string; pathname: string }): boolean {
    awaited = null
    if (needsNames(hash)) {
      awaited = {}
      addressed = ''
      whenNamed(hash, () => readAddress({ hash, pathname }))
      return true
    }
    const view = readView(hash)
    const path = hash.length > 1 ? hash.slice(1) : pathname
    const [thing, route] = [thingAt(path), routeAt(path)]
    // The list changes every day. Where it was, there is still Earth.
    if (satellites.here && isListed(hash) && !satellites.known(/sat-\d+/.exec(hash)![0])) {
      readAddress({ hash: hash.replace(/sat-\d+/g, 'earth'), pathname })
      say(tr('The satellite in this link is not in the list of active ones.'))
      return true
    }
    addressed = ''
    if ((view ? view.years !== null : thing?.id === 'ages' || route?.guide?.ages) && !isReady()) {
      awaited = {}
      loadAges(() => readAddress({ hash, pathname }))
      return true
    }
    quietly(() => {
      if (view) {
        const [of, step] = [routeAt(pathname)?.guide, stopIn(hash)]
        if (of && step !== null && of.stops[step]) goTo({ entry, view: hash, guide: { id: of.id, step, open: true } })
        else show(view)
        // Loading the page again leads back here.
        return history.replaceState(history.state, '', location.pathname + hash)
      }
      if (tour !== null) endTour()
      if (thing) choose(thing.id)
      else if (route) route.guide ? startGuide(route.guide) : route.address === 'route' ? plan() : lineUp()
      else if (hash.length > 1) say(outOfRange(hash) ? /\byears=/.test(hash) ? tr('This link leads more than five million years away. Here is the whole system today.') : tr('The date in this link is outside the years 1950 to 2100. Here is the whole system today.') : tr('Damaged link. Here is the whole system.'))
    })
    return Boolean(view || thing || route)
  }
  /** Somebody has opened a link while the page runs. */
  function readLink() {
    keep()
    began = {}
    history.replaceState({ entry: ++entry }, '')
    kept.delete(entry)
    // Whoever goes somewhere wants to see what it is.
    stand = 'part'
    readAddress(location)
  }
  // Going back can change this part of the address, too.
  addEventListener('hashchange', () => { if (!history.state) readLink() })
  Promise.all([loadRest(), loadCatalog()]).then(() => {
    // Keeps the site on the device.
    if (import.meta.env.PROD && !saveData) navigator.serviceWorker?.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  })
  // The first hint waits until somebody does something.
  if (before?.view) {
    addressed = ''
    const { href } = location
    goTo(before)
    // The view comes from the browser's history, and the address may say more about it than its title.
    history.replaceState(history.state, '', href)
    if (!panel) hint(WELCOME)
  } else if (!readAddress(location)) {
    if (settings!.intro && location.hash.length < 2) startTour()
    else hint(WELCOME)
  }
  clearTimeout(hintTimer)
  showBar()
  for (const type of ['pointerdown', 'keydown', 'wheel']) addEventListener(type, () => fadeHint(), { once: true })
  requestAnimationFrame((ms) => {
    tick(ms)
    // Not removed: search engines start the app, too, and read what is in the page afterward.
    $('#text').hidden = true
    const loading = $('#loading')
    loading.classList.add('done')
    setTimeout(() => loading.remove(), 700)
  })

  if (import.meta.env.DEV) {
    Object.assign(window, { app: { get played() { return played }, get chosen() { return selected() }, camera, system, belts, satellites, sky, faint, radius: radiusOf, select, startRide, eye: eyeInSpace, setTime: (x: number) => (t = x), get t() { return t }, get places() { return places }, get complete() { return smallMoons !== null }, get lines() { return [...lines.keys()] }, get met() { return catalog && MET } } })
  }
}

start().catch((error: unknown) => {
  console.error(error)
  document.querySelector('#loading')?.remove()
  document.body.classList.add('words-only')
  const status = $('#status')
  status.textContent = error instanceof LoadError
    ? tr('The data could not be loaded. Please check your connection and reload the page.')
    : tr('The 3D view needs WebGL 2 and could not start here. Below is what it shows, as text.')
  status.classList.add('on')
})
