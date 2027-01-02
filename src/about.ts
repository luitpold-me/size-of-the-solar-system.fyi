/** What is known about everything that has a card. The cards and the pages for search engines both say this. */
import { SEEN_LY, armOf, type Arm } from './arms.ts'
import type { Thing } from './addresses.ts'
import { STARS, info, spotOf, type BodyId, type SpotId } from './bodies.ts'
import { borderOf } from './borders.ts'
import { clusterOf, type Cluster } from './clusters.ts'
import { ringFacts, ringMoons, ringNotes, ringPartOf, type RingPart } from './ring-parts.ts'
import { borderFacts, borderNotes, facts, monthDay, noteOf, sharedUnit, type Fact, type Note, type SourceId } from './facts.ts'
import estimates from './data/estimates.json' with { type: 'json' }
import faintStars from './data/faint-stars.json' with { type: 'json' }
import moments from './data/moments.json' with { type: 'json' }
import { figureOf, meaning, shapeOf, sunIn, type Figure } from './figures.ts'
import { CENTER_LY, ROUND_YEARS } from './galactic.ts'
import { KINDS, countOf } from './galaxy.ts'
import { groupOf, type Group } from './groups.ts'
import { WHY_FROM, aboutSpot, fiveFacts, fiveNotes, fiveOf } from './spots.ts'
import { PARSEC_LY, SOURCES as SURVEYS } from './star-files.ts'
import { distances, distancesSeen, type StarTable } from './stars.ts'
import { AU_KM, LY_KM, physical, type SolarSystem } from './system.ts'
import { vistaOf, type VistaId } from './vistas.ts'
import { formatKm, sig } from './units.ts'
import { dateIn, language, locale, tr } from './words.ts'

export interface About {
  name: string
  /** The line below the name. */
  kind: string
  facts: Fact[]
  /** A second list with a title of its own. */
  more?: { title: string; facts: Fact[] }
  /** Paragraphs, each of parts with their sources. */
  notes: Note[][]
  wikipedia?: string
}

const count = new Intl.NumberFormat(locale)
const fact = (label: string, value: string, ...source: SourceId[]): Fact => ({ label, value, source })
const note = (text: string, ...source: SourceId[]): Note => ({ text, source })

function ringAbout(r: RingPart): About {
  const moons = ringMoons(r)
  return {
    name: r.name, kind: tr(r.kind), wikipedia: r.wikipedia, facts: ringFacts(r), notes: ringNotes(r).map((n) => [n]),
    ...(moons.length && { more: { title: moons.length > 1 ? tr('Moons at work') : tr('Moon at work'), facts: moons } }),
  }
}

function groupAbout(g: Group): About {
  const [near, far] = g.au.map((x) => formatKm(x * AU_KM, 3))
  const asked = dateIn(new Date(g.asOf), { month: 'long', year: 'numeric' })
  return {
    name: g.name, kind: g.where, wikipedia: g.wikipedia,
    facts: [
      fact(tr('Shown here'), count.format(g.shown), 'sbdbQuery'), fact(tr`Known in ${asked}`, count.format(g.known), 'sbdbQuery'),
      fact(tr('From the Sun'), tr`${sharedUnit(near, far)} to ${far}`, 'sbdbQuery'),
      fact(tr('One orbit'), tr`${count.format(g.years[0])} to ${count.format(g.years[1])} years`, 'sbdbQuery'), fact(tr('From dot to dot'), tr`About ${formatKm(g.gapKm)}`, 'sbdbQuery'),
    ],
    notes: [
      [note(tr`Each dot marks a real object, but not its size or brightness. At true size, you would see nothing here. ${g.choice}`, 'sbdbQuery', ...(g.cites ?? [])), note(tr('Ranges cover nine in ten of those shown.'))],
      [note(tr('Their motion is calculated here from JPL’s orbits, with the pull of the Sun and all planets.'), 'wisdom'), note(tr`From 1950 to 2100 it stays within ${formatKm(g.missKm)} of a finer calculation.`)],
    ],
  }
}

function figureAbout(f: Figure, t: number, system: SolarSystem, table: StarTable): About {
  const { away, order } = shapeOf(f, table)
  const pass = sunIn(f, t, system)
  const far = (i: number) => [tr`${sig(away[i], 2)} light-years`, SURVEYS[table.source[order[i]]]] as const
  const unknown = f.stars.length - away.length
  return {
    name: f.name, kind: [tr('Constellation'), language === 'en' ? meaning(f).replace('The', 'the') : f.key].filter((x) => x).join(', '), wikipedia: f.wikipedia,
    facts: [
      fact(tr('Stars in the figure'), String(f.stars.length), 'figures'), fact(tr('Nearest'), ...far(0)), fact(tr('Farthest'), ...far(away.length - 1)),
      ...(unknown ? [fact(tr('Distance not well known'), unknown > 1 ? tr`${unknown} stars` : tr`${unknown} star`, 'hipparcos')] : []),
      ...(pass ? [fact(tr('The Sun is in front of it'), tr`${monthDay(pass[0])} to ${monthDay(pass[1])}`, 'constellationBorders', 'horizons')] : []),
    ],
    more: {
      title: tr('Its stars with a name'),
      facts: order.flatMap((at, i) => {
        const star = STARS.find((s) => s.at === at)
        return star ? [{ ...fact(info(star.id).name, ...far(i)), to: star.id }] : []
      }),
    },
    notes: [
      ...(f.sun ? [[note(tr('The signs of horoscopes are something else: twelve equal parts of the Sun’s way, counted from where it is at the March equinox. That was in Aries once, and is in Pisces today, because the direction of Earth’s axis slowly changes.'), 'zodiac')]] : []),
      [note(tr('The lines are a custom of star charts, and other peoples have drawn other figures.'), 'figures')],
    ],
  }
}

function armAbout({ name, article, text, places, long, away, near, wide, steep, known }: Arm): About {
  const span = ([from, to]: readonly [number, number], digits: number) => (sig(from, digits) === sig(to, digits) ? tr`About ${sig(from, digits)}` : tr`${sig(from, digits)} to ${sig(to, digits)}`)
  return {
    name, kind: tr('Spiral arm of the Milky Way'), wikipedia: `https://en.wikipedia.org/wiki/${article}`,
    facts: [
      fact(tr('Traced for'), tr`${sig(long, 2)} light-years`, 'arms'), fact(tr('Width'), tr`About ${sig(wide, 2)} light-years`, 'arms'),
      fact(tr('From the center'), tr`${span(away, 2)} light-years`, 'arms'),
      fact(tr('From the Sun'), near < wide / 2 ? tr('The Sun is in it') : tr`${sig(near, 2)} light-years to its middle`, 'arms'),
      fact(tr('How steeply it winds'), `${span(steep, 3)}°`.replace('-', '−'), 'arms'), fact(tr('Measured places in it'), String(places), 'arms'),
    ],
    ...(known.length ? { more: { title: tr('Some places in it, from the Sun'), facts: known.map(([place, ly]) => fact(place, tr`${sig(ly, 2)} light-years`, 'arms')) } } : {}),
    notes: [
      [note(text, 'arms')],
      [
        note(tr('Massive stars live only for a short time, so they mark where stars are born now. Radio telescopes measured how far such places are away, and those line up in arms. The line runs through their middle, and the width given here should hold nine in ten of them.'), 'arms'),
        note(tr('An arm that winds by 0° would be a circle. Below that, it winds the other way.')),
      ],
      [note(tr('The line ends where the measured places do. Most arms probably go on from there.'), 'arms'), note(tr('Other studies draw them differently.'))],
    ],
  }
}

/** The usual error of a parallax among the stars shown, turned into light-years at a distance. */
const blur = (ly: number) => (ly * ly * faintStars.off) / 1000 / PARSEC_LY

function clusterAbout({ name, article, ly, half, stars, age: [least, most] }: Cluster): About {
  const away = blur(ly)
  return {
    name, kind: tr('Star cluster'), wikipedia: `https://en.wikipedia.org/wiki/${article}`,
    facts: [
      fact(tr('From the Sun'), tr`${count.format(Number(ly.toPrecision(3)))} light-years`, 'openClusters'), fact(tr('Half of its stars are within'), tr`${sig(half, 2)} light-years`, 'openClusters'),
      fact(tr('Stars found in it'), count.format(stars), 'openClusters'), fact(tr('Age'), tr`${sig(least / 1e6, 2)} to ${sig(most / 1e6, 2)} million years`, 'openClusters'),
    ],
    notes: [
      [note(tr('Its stars were born together from one cloud of gas, and still move through space together. This is how they were told apart from others in the same direction.'), 'openClusters')],
      [note(tr('The age follows from their colors and brightness, because heavy stars burn out first. The true one is between these two with a chance of about two in three.'), 'openClusters')],
      [
        note(tr('This map has only the brightest of its stars, those that the eye or binoculars can see from Earth.'), 'dr4'),
        ...(away > half / 4 ? [note(tr`Each stands at its own measured distance. At this one, those are usually off by about ${sig(away, 1)} light-years, so the cluster looks stretched along the line to the Sun. That is not its real shape.`, 'dr4')] : []),
      ],
    ],
  }
}

/** Stars with a name whose size is measured or, if `guess` is set, estimated. */
const sized = (guess: boolean) => STARS.filter(({ id }) => physical(id)?.light && Boolean(physical(id)!.light!.guess) === guess).length

function vistaAbout(id: VistaId, table: StarTable): About {
  const arm = armOf(id)
  if (arm) return armAbout(arm)
  const cluster = clusterOf(id)
  if (cluster) return clusterAbout(cluster)
  const { name } = vistaOf(id)!
  const kind = tr(vistaOf(id)!.kind)
  if (id === 'stars') {
    const [away, seen] = [distances(table), distancesSeen(table)]
    return {
      name, kind,
      facts: [
        fact(tr('With the naked eye'), count.format(seen.length), 'hyg'), fact(tr('More with binoculars'), count.format(faintStars.count - faintStars.neighbors - faintStars.visitors), 'dr4'), fact(tr('Nearest'), formatKm(away[0] * LY_KM), 'dr4'),
        fact(tr('Half of those for the naked eye'), tr`Within ${sig(seen[seen.length >> 1], 2)} light-years`, 'dr4', 'hipparcos'),
        fact(tr('Half of the others'), tr`Within ${sig(faintStars.half, 2)} light-years`, 'dr4'),
      ],
      notes: [
        [note(tr('Each star stands where it was measured, and moves as measured. Its dot is as bright as the star would look from here. The farther out you go, the fewer of them the eye would see, so more than 100 light-years away from the Sun all are brightened.'), 'hyg', 'dr4', 'hipparcos')],
        [note(tr`Those for binoculars light up on the way out of the solar system. They are the stars down to magnitude 9.5 whose distance Gaia knows to within 10%, ${count.format(faintStars.neighbors)} fainter neighbors within 100 light-years, and ${count.format(faintStars.visitors)} from up to 650 light-years away that come close enough for the eye, or to within five light-years of the Sun, in the five million years before or after today. The settings can turn them off.`, 'dr4')],
        [note(tr`Up close, ${count.format(sized(false) + estimates.others.measured)} of all these are globes of their measured size, and ${count.format(sized(true) + estimates.others.estimated + faintStars.estimated)} of an estimated one. The others stay dots. Where there is room, a few of those without a name say what they are. Point at any bright one to see its name or its number.`, 'jmmc', 'dr4')],
        [note(tr('The band of the Milky Way behind them is the light of 1.7 billion stars that only telescopes see one by one, brighter than the eye sees it. It is a picture of the sky here, so it fades out on the way to other stars.'), 'deepStars')],
        [note(tr`The map views show a cube around the middle, as deep as it is high. ${count.format(table.count - away.length)} stars are only in the sky near the Sun, because nobody has measured their distance to within 30%. Shown all the same are ${count.format(away.length - seen.length)} stars within 33 light-years that are too faint for the eye. The nearest of all, Proxima Centauri, is one of them.`)],
      ],
    }
  }
  if (id === 'ages') {
    const [past, today, future] = moments.eye
    const [near, stay] = moments.near
    return {
      name, kind,
      facts: [
        fact(tr('Stars that move'), count.format(distances(table).length + faintStars.count), 'dr4', 'hipparcos'), fact(tr('Seen with the naked eye today'), tr`About ${sig(today, 2)}`, 'hyg', 'dr4'),
        fact(tr('And five million years ago'), tr`About ${sig(past, 2)}`, 'dr4', 'hipparcos', 'groundSpeeds'), fact(tr('And in five million years'), tr`About ${sig(future, 2)}`, 'dr4', 'hipparcos', 'groundSpeeds'),
      ],
      notes: [
        [
          note(tr('Nobody has seen any of this. It is calculated from where the stars are today and how fast they move, as far as telescopes can measure that.'), 'dr4', 'dr3', 'hipparcos', 'groundSpeeds', 'hyg'),
          note(tr('The pull of the Milky Way bends their ways, and that of the Sun with them.'), 'turnOfGalaxy', 'densityHere'),
          note(tr('Others who have calculated which stars pass the Sun come to the same results. Lists of the brightest stars of other times differ in part, because they rest on older measurements.'), 'starFlybys', 'brightestStars'),
        ],
        [
          note(tr('The farther away in time, the less certain a place is. A star fades out once it may be beside its way by more than 30% of its distance from the Sun. That it may come a little earlier or later does not count.')),
          note(tr('HD 7977 may have passed the Sun even closer than Gliese 710 will, more than two million years ago. It has no mark, because the measurements of it disagree.'), 'starFlybys', 'gaiaFlybys'),
        ],
        [note(tr`It looks emptier around the Sun at other times, but it is not. Of the ${count.format(near)} stars within 100 light-years that are here today, only about ${sig(stay, 1)} still are in five million years. Those that come instead are far away now, and most are too faint to be in this map.`, 'dr4')],
        [
          note(tr('All stars keep the light that they have today. In truth, they change over such a time.')),
          note(tr('Betelgeuse, for example, will probably explode in some 100,000 years.'), 'betelgeuseEnd'),
        ],
        [note(tr('The planets are not there, because this site has their places only from 1950 to 2100.'), 'horizons'), note(tr('The band of the Milky Way is a picture of today. It turns, because the Sun circles its center.'), 'deepStars', 'turnOfGalaxy')],
      ],
    }
  }
  return {
    name, kind, wikipedia: 'https://en.wikipedia.org/wiki/Milky_Way',
    facts: [
      fact(tr('Stars'), tr('About 100 billion'), 'milkyWay'), fact(tr('Width of its disk'), tr('About 100,000 light-years'), 'milkyWay'),
      fact(tr('From the Sun to its center'), tr`${sig(CENTER_LY, 2)} light-years`, 'centerOrbits'),
      fact(tr('One round of the Sun'), tr`About ${sig(ROUND_YEARS / 1e6, 1)} million years`, 'galaxyTurn'),
    ],
    more: { title: tr('Measured one by one'), facts: KINDS.map(({ id, name, mark, source }) => ({ ...fact(name, count.format(countOf(id)), source), mark })) },
    notes: [
      [note(tr('Each of these dots stands where it was measured. Colors and shapes only tell them apart. Most are on our side, because beyond the center, dust and distance hide almost everything.'), 'cepheids')],
      [
        note(tr('Nobody has seen the Milky Way from outside. The glow is a model of where the mass of its stars is, made from star counts and from how stars and gas move. Dust and spiral arms are not in it.'), 'galaxyModel', 'galaxyBar'),
        note(tr('It is far brighter than an eye would see it, and has the color of the galaxy as a whole everywhere.'), 'galaxyColor'),
      ],
      [
        note(tr('The lines are spiral arms, drawn only as far as they were traced.'), 'arms'), note(tr('Other studies draw them differently.')),
        note(tr('The top view looks down on Earth’s orbit. Out here, it turns until it looks down on the disk of the Milky Way.')),
        note(tr`The circle around the Sun is ${count.format(2 * SEEN_LY)} light-years wide. Of the stars that the naked eye sees from Earth, 97 in 100 are inside.`, 'hyg', 'dr4', 'hipparcos'),
      ],
    ],
  }
}

/** For a moment at which it exists. */
export function aboutOf(id: Thing['id'], t: number, system: SolarSystem, table: StarTable): About {
  const [group, border, figure, ring, five] = [groupOf(id), borderOf(id), figureOf(id), ringPartOf(id), fiveOf(id)]
  if (five) return { ...five, kind: tr(five.kind), facts: fiveFacts(five), notes: fiveNotes(five).map((n) => [n]) }
  if (ring) return ringAbout(ring)
  if (group) return groupAbout(group)
  if (border) return { ...border, kind: border.where, facts: borderFacts(border, system), notes: borderNotes(border).map((n) => [n]) }
  if (figure) return figureAbout(figure, t, system, table)
  if (vistaOf(id)) return vistaAbout(id as VistaId, table)
  const spot = spotOf(id) && aboutSpot(id as SpotId)
  const more: Note[] = spot ? [{ text: `${tr('Nothing is here.')} ${spot.why}`, source: WHY_FROM }, spot.who, spot.holds] : []
  return { ...info(id as BodyId), kind: tr(info(id as BodyId).kind), facts: facts(id as BodyId, t, system), notes: [...more, ...noteOf(id as BodyId, system)].map((n) => [n]) }
}
