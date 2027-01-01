import { SEEN_LY } from './arms.ts'
import moments from './data/moments.json' with { type: 'json' }
import { info, type BodyId } from './bodies.ts'
import { OORT, borderOf, type BorderId } from './borders.ts'
import { formatDuration, lightTime, monthDay, type SourceId } from './facts.ts'
import type { Mode } from './camera.ts'
import { DIPPER, figureOf, sunIn, type FigureId } from './figures.ts'
import { CENTER_LY } from './galactic.ts'
import { AU_KM, C_KM_S, LY_KM, length, physical, radiusOf, type SolarSystem } from './system.ts'
import { RANGE, fromUnix, now } from './time.ts'
import type { VistaId } from './vistas.ts'
import { formatHeat, formatKm, formatPush, formatRange, formatSize, sig } from './units.ts'
import { locale, tr } from './words.ts'

/** One stop of a guided tour. Its text is made for the date shown. */
export interface Stop {
  title: string
  /** What it is about. It has its name and its line on the screen. Missing: a way to look, or a control. */
  about?: BodyId | BorderId | FigureId | VistaId
  /** A constellation seen from the side, and not from Earth. */
  apart?: boolean
  /** The stars its text speaks of. Their names come first where not all have room. */
  stars?: BodyId[]
  /** It is about the part of the constellation that has a name of its own. The other lines step back, and only `stars` have names. */
  part?: boolean
  /** What the view turns around, and how many km it shows. Missing: `about` fills the view, or a moment of the flight brings its own. */
  view?: { center: BodyId; km(system: SolarSystem, t: number): number }
  /** On a tour through millions of years: how many years from now, whether it is about the sky of the Sun, and else how many light-years it shows. */
  years?: number
  sky?: boolean
  ly?: number
  /** On a tour with a probe, the moment of its flight: what it is near to. */
  passes?: BodyId | BorderId
  /** The way to look at space that it shows. */
  mode?: Mode
  /** Seen from the side, so that the orbits of the planets are almost lines, and with the line for north. */
  level?: boolean
  /** How fast time runs there, in seconds per second. */
  pace?: number
  /** The controls it is about, as a selector. They get a frame. */
  points?: string
  /** `touch`: for fingers instead of a mouse and keys. */
  text(system: SolarSystem, t: number, touch?: boolean): string
  source: SourceId[]
}

export interface Guide {
  id: string
  name: string
  /** For the list in the menu. */
  about: string
  mode: 'top' | 'free'
  /** The stops are moments of the flight of this probe. */
  probe?: BodyId
  /** Its stops are moments in millions of years, among the stars. */
  ages?: boolean
  stops: Stop[]
}

/** Through space, with a page of its own. */
interface Trip extends Guide {
  /** The last part of its address. */
  address: string
  stops: Place[]
}
type Place = Stop & Required<Pick<Stop, 'about'>>

const day = (date: string) => fromUnix(Date.parse(`${date}T00:00Z`) / 1000)
const years = (t: number, since: string) => Math.floor((t - day(since)) / 365.25)
/** What has not happened yet on the date shown is left out. */
const since = (t: number, date: string, text: string) => (t < day(date) ? '' : ` ${text}`)
/** What was never so may be so one day, so this is only said up to the present. */
const soFar = (t: number, text: string) => (t < now() + 1 ? ` ${text}` : '')
const sunlight = (id: BodyId, system: SolarSystem, t: number) => formatDuration(system.sunlight(id, t))

/** Around the Sun, with room for a circle through a body. */
const within = (id: BodyId, room = 2.4) => ({ center: 'sun' as const, km: (system: SolarSystem, t: number) => system.distance('sun', id, t) * room })
const border = (id: BorderId) => ({ center: 'sun' as const, km: () => borderOf(id)!.unit * borderOf(id)!.view })

/** How fast Voyager 2 was before and after a planet pulled it, km/s. Two months away, that pull hardly counts. */
function push(date: string, system: SolarSystem) {
  const at = (days: number) => system.speed('voyager2', day(date) + days)!
  return formatPush(at(-60), at(60), 2)
}

/** How many times heavier Jupiter is than all other planets together. */
const lead = () => physical('jupiter')!.gm! / (['mercury', 'venus', 'earth', 'mars', 'saturn', 'uranus', 'neptune'] as const).reduce((sum, id) => sum + physical(id)!.gm!, 0)

/** How many times larger the disk inside the orbit of a planet is than the disks of the Sun and all planets together. */
function emptiness(id: BodyId, system: SolarSystem, t: number) {
  const disks = (['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const).reduce((sum, b) => sum + radiusOf(b) ** 2, 0)
  return system.distance('sun', id, t) ** 2 / disks
}

const wide = (id: BodyId) => formatKm(2 * physical(id)!.radii![0], 3)

const away = (id: BodyId, system: SolarSystem, t: number) => system.distance(id, 'sun', t) / LY_KM
/** Without the year. */

/** A moon as large as the view allows. */
const moon = (id: BodyId, title: string, text: string | ((t: number) => string), ...source: SourceId[]): Place =>
  ({ title, about: id, text: typeof text === 'string' ? () => text : (_, t) => text(t), source: ['wikipedia', ...source] })

/** A planet as large as the view allows, and how long sunlight has been on its way there. */
const planet = (id: BodyId, title: string, text: (light: string, t: number, system: SolarSystem) => string, ...source: SourceId[]): Place =>
  ({ title, about: id, text: (system, t) => text(sunlight(id, system, t), t, system), source: ['horizons', 'light', 'wikipedia', ...source] })

/** Neptune's orbit with some margin. */
export const OVERVIEW_KM = 1.16e10
const overview = { center: 'sun' as const, km: () => OVERVIEW_KM }

/** Shows the ways to look at space and the controls. After the first flight, a button leads to it. */
export const BASICS: Guide = {
  id: 'basics', name: tr('Views and controls'), about: tr('What you can do here, in about a minute'), mode: 'free',
  stops: [
    {
      title: tr('Names and dots'), mode: 'free', view: overview, source: [],
      text: (_, __, touch) => `${tr('They only mark where something is. At true size, nearly everything is too small to see. Pick a name to go there. ')}${touch ? tr('Drag to turn, pinch to zoom.') : tr('Drag to turn, scroll to zoom.')}`,
    },
    {
      title: tr('Moving around'), mode: 'free', view: { center: 'earth', km: () => 3.75 * radiusOf('earth') }, source: [],
      text: (_, __, touch) => `${touch ? tr('Drag to turn around Earth, pinch to get closer, and slide with two fingers.') : tr('Drag to turn around Earth, scroll to get closer, and fly with W, A, S, and D.')} ${tr('The dust that passes by is only an effect.')}`,
    },
    {
      title: tr('Layers'), mode: 'top', view: overview, points: '#layers-button', source: [],
      text: () => tr('From above, space is like a map. Layers leads here, and has a switch for names, orbits, constellations, and all else that is drawn into space.'),
    },
    {
      title: tr('Sizes'), mode: 'row', points: '#menu-button', source: [],
      text: () => tr('The planets and Pluto side by side, with true sizes and tilts. Distances and light are not true here. In every other view, distances are. The menu leads to it.'),
    },
    {
      title: tr('The scale'), mode: 'free', view: overview, points: '#scale .flag p', source: [],
      text: (_, __, touch) => `${tr('The number says how long the line below it is.')} ${touch ? tr('Touch it and slide to zoom, all the way out to the galaxy.') : tr('Drag the ruler to zoom, all the way out to the galaxy.')}`,
    },
    {
      title: tr('Time'), mode: 'free', view: within('mars'), pace: 86400, points: '#time-button', source: [],
      text: () => tr('You start in the present. Here you make time run faster, stop it, or go to any date from 1950 to 2100. Among the stars, there are millions of years.'),
    },
    {
      title: tr('Light'), mode: 'free', view: overview, source: ['horizons', 'light'],
      text: (system, t) => tr`Ride along with sunlight, at its true speed. The menu and every planet lead to it. It needs ${sunlight('earth', system, t)} to reach Earth, and ${sunlight('neptune', system, t)} to reach Neptune.`,
    },
    {
      title: tr('Search and menu'), mode: 'free', view: overview, points: '#find-button, #menu-button', source: [],
      text: () => tr('The search takes you to anything by its name, and shows all there is. The menu has tours, settings, and a list of all controls.'),
    },
  ],
}

/** When Gliese 710 passes the Sun: the closest of all. */
const PASS_710 = moments.passes.reduce((a, b) => (b[2] < a[2] ? b : a))
const n0 = (x: number) => x.toLocaleString(locale)

export const GUIDES: Trip[] = [
  {
    id: 'planets', address: 'eight-planets-and-pluto', name: tr('Eight planets and Pluto'), about: tr('A visit to each, beginning at the Sun'), mode: 'free',
    stops: [
      {
        title: tr('The Sun'), about: 'sun', source: ['wikipedia', 'pck', 'horizons', 'light'],
        text: (system, t) => tr`The Sun has more than 99.8% of all the mass in the solar system and is as wide as ${sig(radiusOf('sun') / radiusOf('earth'), 3)} Earths. From here, this tour goes the way of its light, all the way to Pluto. Nothing is faster than light, and still it needs ${sunlight('pluto', system, t)} to get there.`,
      },
      planet('mercury', tr('Mercury'), (light) => tr`After ${light}, sunlight reaches the smallest of the eight planets. From one sunrise to the next, 176 Earth days go by there. In that time, Mercury circles the Sun twice.`, 'pck'),
      planet('venus', tr('Venus'), (light) => tr`Sunlight needs ${light} to get here. Mercury is closer to the Sun, but no planet has hotter ground than Venus, at about ${formatHeat(737)}. Its dense air of carbon dioxide holds the heat, and its clouds hide everything below.`),
      planet('earth', tr('Earth'), (light, t) => tr`Home. The light here left the Sun ${light} ago. No other world in the solar system has liquid water on its surface, and here it covers 71% of it.${soFar(t, tr('Nowhere else has anyone found life so far.'))}`),
      planet('mars', tr('Mars'), (light) => tr`Sunlight needs ${light} to get here. Rust gives the ground its color. Mars is only about half as wide as Earth, but its volcano Olympus Mons is more than ${formatKm(21, 2)} high, over twice as high as Mount Everest.`, 'pck'),
      planet('jupiter', tr('Jupiter'), (light) => tr`After ${light}, sunlight reaches the largest planet. Jupiter has ${sig(lead(), 2)} times as much mass as all other planets together, but no solid ground to stand on. It turns once in less than ten hours, faster than any other planet.`, 'gm', 'pck'),
      planet('saturn', tr('Saturn'), (light) => tr`Sunlight needs ${light} to get here. The bright rings are ${formatSize(info('saturn').rings!.outer * 2, 3)} wide, but only about ${formatRange(0.005, 0.03, 2)} thick. They are countless pieces of ice, and each circles Saturn on its own.`, 'ringNames', 'ringThickness'),
      planet('uranus', tr('Uranus'), (light) => tr`After ${light}, sunlight reaches a planet that lies on its side. It needs 84 years to circle the Sun. In that time, each of its poles has about 42 years of light, and then 42 years of night.`),
      planet('neptune', tr('Neptune'), (light, t) => tr`Sunlight needs ${light} to get here. Something was pulling at Uranus, so astronomers calculated where another planet had to be. In 1846, they found Neptune there.${since(t, '2011-07-13', tr('Since then, it has been around the Sun only once.'))}`),
      planet('pluto', tr('Pluto'), (light, t, system) => {
        const was = t < day('2006-08-24') ? tr('Since 1930, it has counted as the ninth planet, although it is smaller than our Moon.') : tr('From 1930 to 2006, it counted as the ninth planet. Now it is a dwarf planet, smaller than our Moon.')
        // From 1979 to 1999.
        const inside = system.distance('pluto', 'sun', t) < system.distance('neptune', 'sun', t) ? ` ${tr('At the moment, it is closer to the Sun than Neptune.')}` : ''
        return tr`After ${light}, sunlight reaches Pluto. ${was}${inside}${since(t, '2015-07-15', tr('New Horizons flew past in July 2015.') + soFar(t, tr('No other spacecraft has been here so far.')))}`
      }, 'pck', 'plutoFlyby'),
    ],
  },
  {
    id: 'size', address: 'how-big-is-it', name: tr('How big is it?'), about: tr('From the Moon to where the Sun’s reach may end'), mode: 'top',
    stops: [
      {
        title: tr('Earth and the Moon'), about: 'moon', view: { center: 'earth', km: (system, t) => system.distance('earth', 'moon', t) * 2.4 },
        text: (system, t) => {
          const km = system.distance('earth', 'moon', t)
          return tr`The Moon is ${formatKm(km)} away. About ${sig((km - radiusOf('earth') - radiusOf('moon')) / (2 * radiusOf('earth')), 2)} Earths would fit in between.${since(t, '2026-04-07', tr`In April 2026, four people flew around it and were ${formatKm(406771)} from Earth, farther than anyone before them.`)}`
        },
        source: ['horizons', 'pck', 'artemis'],
      },
      {
        title: tr('The Sun'), about: 'sun', view: within('earth', 2.6),
        text: (system, t) => {
          const km = system.distance('earth', 'sun', t)
          return tr`The Sun is ${sig(km / system.distance('earth', 'moon', t), 2)} times as far away as the Moon. Its light needs ${sunlight('earth', system, t)} to reach us. It is as wide as ${sig(radiusOf('sun') / radiusOf('earth'), 3)} Earths, and still only a dot from here.`
        },
        source: ['horizons', 'light', 'pck'],
      },
      {
        title: tr('Jupiter'), about: 'jupiter', view: within('jupiter'),
        text: (system, t) => tr`The first four planets stay close to the Sun. Jupiter is ${sig(system.distance('jupiter', 'sun', t) / system.distance('earth', 'sun', t), 2)} times as far away from it as Earth, and sunlight needs ${sunlight('jupiter', system, t)} to get there. In between lie the asteroids, more than a million of them. At true size, you would not see a single one from here.`,
        source: ['horizons', 'light', 'sbdbQuery'],
      },
      {
        title: tr('Neptune'), about: 'neptune', view: within('neptune'),
        text: (system, t) => tr`Neptune is the outermost planet. Sunlight needs ${sunlight('neptune', system, t)} to reach it. Seen from above, the Sun and all planets together cover one part in ${sig(emptiness('neptune', system, t) / 1e6, 2)} million of the disk inside its orbit. Almost all the rest is empty.`,
        source: ['horizons', 'light', 'pck'],
      },
      {
        title: tr('Up and down'), about: 'sun', view: within('neptune'), mode: 'free', level: true,
        text: () => tr('In space, nothing is up or down. People agreed on a north: seen from there, the planets go counterclockwise. From the side, all of their orbits lie in nearly the same plane, because they formed in a flat disk around the Sun. The one that stands out is that of Pluto, tilted by 17°. The line goes through the poles of the Sun.'),
        source: ['horizons', 'north', 'flatDisk', 'pck'],
      },
      {
        title: 'Voyager 1', about: 'voyager1', view: within('voyager1'),
        text: (system, t) => {
          // Pioneer 10 was ahead until February 17, 1998, and nobody knows what will be launched one day.
          const first = t > day('1998-02-18') && t < now() + 1
          const flown = years(t, '1977-09-05')
          return tr`${first ? tr('Since 1998, nothing people have built has been farther from the Sun than Voyager 1. ') : ''}${flown > 1 ? tr`After ${flown} years of flight, ${first ? tr('it') : 'Voyager 1'}` : 'Voyager 1'} is ${formatKm(system.distance('voyager1', 'sun', t))} away from the Sun. Light needs ${lightTime(system.distance('voyager1', 'earth', t))} from there to Earth.`
        },
        source: ['voyager1', 'horizons', 'light'],
      },
      {
        title: tr('The heliosphere'), about: 'heliosphere', view: border('heliosphere'),
        text: (_, t) => tr`The Sun blows a bubble into space with its solar wind. Outside of this heliosphere begins the space between the stars.${since(t, '2012-08-26', tr('It took Voyager 1 almost 35 years to get out.'))}`,
        source: ['interstellar', 'ibex'],
      },
      {
        title: tr('The Oort cloud'), about: 'oort', view: border('oort'),
        text: (system, t) => {
          // In the last of its data, 122 years after its launch, a year more or less does not matter.
          const at = Math.min(Math.max(t, day('2012-08-25')), RANGE.end - 400)
          const [now, later] = [at, at + 365.25].map((when) => length(system.position('voyager1', when)) / AU_KM)
          const wait = tr`Voyager 1 needs at least ${Math.floor((OORT[0] - now) / (later - now) / 100) * 100} more years to reach its inner edge. `
          return tr`Far outside, there may be a shell of icy bodies, the Oort cloud. Nobody has ever seen one of them there. ${wait}Even light may need more than a year to get to its outer edge.`
        },
        source: ['oort', 'horizons', 'light'],
      },
    ],
  },
  {
    id: 'voyager', address: 'four-planets-in-twelve-years', name: tr('Four planets in twelve years'), about: tr('The flight of Voyager 2, from 1977 to the space between the stars'), mode: 'top', probe: 'voyager2',
    stops: [
      {
        title: tr('Leaving Earth'), about: 'voyager2', passes: 'earth',
        text: () => tr('On August 20, 1977, Voyager 2 left Earth. Jupiter, Saturn, Uranus, and Neptune stood so that one spacecraft could fly past all of them. That happens only once in 175 years.'),
        source: ['voyager', 'grandTour'],
      },
      {
        title: tr('Jupiter'), about: 'voyager2', passes: 'jupiter',
        text: (system) => tr`A planet can give a spacecraft a push with its gravity. Jupiter bent the path of Voyager 2 toward Saturn and changed its speed around the Sun ${push('1979-07-09', system)}. On the way past, it saw volcanoes erupting on the moon Io.`,
        source: ['horizons', 'voyagerFlybys'],
      },
      {
        title: tr('Saturn'), about: 'voyager2', passes: 'saturn',
        text: (system) => tr`Voyager 1 had been here nine months earlier. Its close look at the moon Titan threw it out of the plane of the planets. Voyager 2 went on alone, with another push ${push('1981-08-26', system)}.`,
        source: ['horizons', 'voyager1'],
      },
      {
        title: tr('Uranus'), about: 'voyager2', passes: 'uranus',
        text: () => tr('No other spacecraft has visited Uranus so far. The pictures of Voyager 2 showed eleven moons and two rings that nobody had known before.'),
        source: ['voyagerFlybys'],
      },
      {
        title: tr('Neptune'), about: 'voyager2', passes: 'neptune',
        text: () => tr`After twelve years, Voyager 2 reached its last planet and flew over the north pole, ${formatKm(4950, 3)} above the clouds. That sent it down and out of the plane of the planets, straight to the moon Triton.`,
        source: ['voyagerFlybys'],
      },
      {
        title: tr('Triton'), about: 'voyager2', passes: 'triton',
        text: () => tr('Five hours later, it passed Triton, the last world on its way. Nobody has been back to Neptune or Triton since.'),
        source: ['voyagerFlybys', 'horizons'],
      },
      {
        title: tr('Between the stars'), about: 'voyager2', passes: 'heliosphere',
        text: () => tr('On November 5, 2018, after 41 years, Voyager 2 left the bubble of the solar wind. Seen from above, it still seems to be inside, but it left far below the plane of the planets.'),
        source: ['voyager2Edge', 'voyagerFlybys'],
      },
    ],
  },
  {
    id: 'moons', address: 'moons-worth-a-visit', name: tr('Moons worth a visit'), about: tr('Volcanoes, hidden oceans, and lakes that are not water'), mode: 'free',
    stops: [
      moon('phobos', tr('Phobos, moon of Mars'), () => tr`Phobos is only ${wide('phobos')} long. It circles Mars faster than Mars turns, so from the ground it rises in the west. Every hundred years, it comes about ${formatKm(0.0018, 1)} closer. In some 30 to 50 million years, Mars will probably tear it apart.`),
      moon('io', tr('Io, moon of Jupiter'), tr('Io has more than 400 active volcanoes. No other place in the solar system is as restless. Jupiter and two of its other large moons knead it, and the friction keeps it hot inside.')),
      moon('europa', tr('Europa, moon of Jupiter'), (t) => tr`Under its ice, there is probably an ocean with two to three times as much water as all oceans on Earth.${since(t, '2024-10-15', tr('In 2024, the probe Europa Clipper was launched to fly past it 49 times from 2031 on, and to find out whether life could exist there.'))}`, 'clipper'),
      moon('ganymede', tr('Ganymede, moon of Jupiter'), () => tr`Ganymede is the largest moon of all. At ${wide('ganymede')}, it is wider than the planet Mercury. It is also the only moon known to make its own magnetic field.`),
      moon('enceladus', tr('Enceladus, moon of Saturn'), (t) => tr`Enceladus is just ${wide('enceladus')} wide and covered in fresh snow. Near its south pole, more than 100 geysers blow water vapor and ice into space.${since(t, '2008-03-13', tr('Cassini flew right through them.'))}`, 'cassini'),
      moon('titan', tr('Titan, moon of Saturn'), (t) => tr`Titan is the only moon with a dense atmosphere, denser than that of Earth. It is also the only other place known to have lakes that last, but they are filled with liquid methane and ethane.${since(t, '2005-01-15', tr('In 2005, the lander Huygens came down there.'))}`, 'cassini'),
      moon('triton', tr('Triton, moon of Neptune'), tr('Triton is the only large moon that circles its planet the wrong way around. It was probably a dwarf planet once, until Neptune caught it.')),
      moon('charon', tr('Charon, moon of Pluto'), tr('Charon is half as wide as Pluto. Both always show each other the same side, and they circle a point that lies between them.')),
    ],
  },
  {
    id: 'constellations', address: 'what-constellations-really-are', name: tr('What constellations really are'), about: tr('How far away their stars are, from Leo to the whole Milky Way'), mode: 'free',
    stops: [
      {
        title: tr('Leo'), about: 'figure-leo', stars: ['star-regulus', 'star-etaleonis'], source: ['figures', 'dr4', 'hipparcos'],
        text: (system, t) => tr`The Lion, seen from Earth. Regulus and Eta Leonis look like neighbors. But Regulus is ${sig(away('star-regulus', system, t), 2)} light-years away, and Eta Leonis ${sig(away('star-etaleonis', system, t), 2)}.`,
      },
      {
        title: tr('Leo from the side'), about: 'figure-leo', apart: true, source: ['figures', 'dr4', 'hipparcos'],
        text: () => tr('Now the lion falls apart. The warm lines lead from the Sun to each of its stars. Only from near the Sun do they line up, so nobody out there would see a lion.'),
      },
      {
        title: tr('The Big Dipper'), about: 'figure-uma', stars: DIPPER, part: true, source: ['dr4', 'hipparcos', 'ursaMajorGroup'],
        text: (system, t) => tr`Not every pattern is by chance. The Big Dipper has seven stars and is part of Ursa Major. All but Dubhe and Alkaid, at its two ends, travel together, about ${sig(away('star-merak', system, t), 1)} light-years from us. They were probably born together, some 400 million years ago.`,
      },
      {
        title: tr('Orion'), about: 'figure-ori', stars: ['star-betelgeuse', 'star-rigel', 'star-alnitak', 'star-alnilam', 'star-mintaka'], source: ['figures', 'orion'],
        text: () => tr('The Hunter, seen from Earth. Betelgeuse marks one of his shoulders and Rigel a foot. The three stars in a row between them are his belt. All of them look equally far away.'),
      },
      {
        title: tr('Orion from the side'), about: 'figure-ori', apart: true, stars: ['star-betelgeuse', 'star-rigel', 'star-siguai'], source: ['figures', 'dr4', 'hipparcos', 'harper'],
        text: (system, t) => tr`Betelgeuse is about ${sig(away('star-betelgeuse', system, t), 2)} light-years away, Rigel ${sig(away('star-rigel', system, t), 2)}, and Siguai, in the raised club, about ${sig(away('star-siguai', system, t), 2)}. From the side, nothing is left of the Hunter. One star is left out, because its distance is not well known.`,
      },
      {
        title: tr('Ophiuchus'), about: 'figure-oph', source: ['constellationBorders', 'ophiuchus', 'horizons'],
        text: (system, t) => {
          const [from, to] = sunIn(figureOf('figure-oph')!, t, system) ?? []
          return tr`The Sun passes in front of 13 constellations each year, not only the 12 of the horoscopes. Ophiuchus, the Serpent Bearer, is the one they leave out.${from && to ? tr` The Sun is there from ${monthDay(from)} to ${monthDay(to)}.` : ''}`
        },
      },
      {
        title: tr('All the stars we see'), about: 'stars', source: ['hyg', 'dr4', 'hipparcos'],
        text: () => tr`All constellations are made of stars that the naked eye can see. About 97 in 100 of those are less than ${sig(SEEN_LY, 1)} light-years away.`,
      },
      {
        title: tr('The galaxy around them'), about: 'galaxy', source: ['milkyWay', 'centerOrbits', 'horizons'],
        text(system, t) {
          const speed = system.speed('voyager1', t)
          const years = speed && t > day('1981-01-01') ? tr` At the speed of Voyager 1, it would take ${sig((CENTER_LY * C_KM_S) / speed / 1e6, 2)} million years to get there.` : ''
          return tr`The small circle holds nearly all the stars we can see. The Milky Way has around 100 billion and is about 100,000 light-years wide. Light from its center needs about ${sig(CENTER_LY, 2)} years to reach us.${years}`
        },
      },
    ],
  },
  {
    id: 'ages', address: 'the-sky-in-a-million-years', name: tr('The sky in a million years'), about: tr('Constellations fall apart, and a star comes very close'), mode: 'free', ages: true,
    stops: [
      {
        title: tr('The Big Dipper today'), about: 'figure-uma', years: 0, stars: DIPPER, part: true, source: ['dr4', 'hipparcos'],
        text: () => tr('The stars seem to stand still. In truth, each of them races through space, as the Sun does. They are only so far away that nobody sees it in a lifetime. So let us wait a little longer.'),
      },
      {
        title: tr('In 36,000 years'), about: 'ages', years: 36_000, ly: 12, source: ['dr4', 'groundSpeeds', 'gaiaFlybys'],
        text: () => tr('A small red star comes by. Ross 248 is about 10 light-years away today. By then, it will only be 3, closer than Proxima Centauri, and for some thousand years it will be the closest star to the Sun.'),
      },
      {
        title: tr('In 100,000 years'), about: 'figure-uma', years: 100_000, stars: DIPPER, part: true, source: ['dr4', 'hipparcos', 'ursaMajorGroup'],
        text: () => tr('The Big Dipper has lost its shape. Dubhe and Alkaid, at its two ends, go their own ways. The five between them travel together, because they were probably born together. The lines stay tied to their stars, so you can see where each of them went.'),
      },
      {
        title: tr('In 1.28 million years'), about: 'ages', years: PASS_710[1], ly: 1.5, source: ['dr4', 'starFlybys', 'oort'],
        text: () => tr`Gliese 710 is an orange star, too faint for the naked eye today. It comes almost straight toward us. At ${sig(PASS_710[2], 2)} light-years, it will pass through the Oort cloud of icy bodies around the Sun, and for a while no other star in the sky will be as bright.`,
      },
      {
        title: tr('820,000 years ago'), about: 'ages', years: -820_000, sky: true, source: ['dr4', 'groundSpeeds'],
        text: (system) => tr`Darlugal is an ordinary star in the constellation Lepus, ${sig(away('star-darlugal', system, 0), 2)} light-years away. Back then, it was only about ${sig(length(system.position('star-darlugal', -820_000 * 365.25)) / LY_KM, 1)} light-years from the Sun, and shone three times as bright as Sirius today.`,
      },
      {
        title: tr('In five million years'), about: 'ages', years: 5_000_000, ly: 160, source: ['dr4', 'turnOfGalaxy'],
        text: () => tr`Of the ${n0(moments.near[0])} stars that this map has within 100 light-years of the Sun, only about ${sig(moments.near[1], 1)} are still here. Others have come, but most of them are too faint and too far away today to be known. So it looks emptier than it will be.`,
      },
    ],
  },
]
