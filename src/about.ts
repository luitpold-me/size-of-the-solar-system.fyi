/** What is known about everything that has a card. The cards and the pages for search engines both say this. */
import { SEEN_LY } from './arms.ts'
import type { Thing } from './addresses.ts'
import { STARS, info, type BodyId } from './bodies.ts'
import { borderOf } from './borders.ts'
import { borderFacts, borderNotes, facts, formatKm, monthDay, noteOf, orbitFacts, orbitNotes, sig, type Fact, type Note, type SourceId } from './facts.ts'
import { figureOf, meaning, shapeOf, sunIn, type Figure } from './figures.ts'
import { CENTER_LY, ROUND_YEARS } from './galactic.ts'
import { KINDS, countOf } from './galaxy.ts'
import { groupOf, type Group } from './groups.ts'
import { orbitOf } from './orbits.ts'
import { SOURCES as SURVEYS } from './star-files.ts'
import { distances, faintOnes, type StarTable } from './stars.ts'
import { AU_KM, LY_KM, type SolarSystem } from './system.ts'
import { vistaOf, type VistaId } from './vistas.ts'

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

const count = new Intl.NumberFormat('en-US')
const fact = (label: string, value: string, ...source: SourceId[]): Fact => ({ label, value, source })
const note = (text: string, ...source: SourceId[]): Note => ({ text, source })

function groupAbout(g: Group): About {
  const [near, far] = g.au.map((x) => formatKm(Number((x * AU_KM).toPrecision(3))))
  const unit = far.replace(/^\S+/, '')
  const asked = new Date(g.asOf).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' })
  return {
    name: g.name, kind: g.where, wikipedia: g.wikipedia,
    facts: [
      fact('Shown here', count.format(g.shown), 'sbdbQuery'), fact(`Known in ${asked}`, count.format(g.known), 'sbdbQuery'),
      fact('From the Sun', `${near.endsWith(unit) ? near.slice(0, -unit.length) : near} to ${far}`, 'sbdbQuery'),
      fact('One orbit', `${count.format(g.years[0])} to ${count.format(g.years[1])} years`, 'sbdbQuery'), fact('From dot to dot', `About ${formatKm(g.gapKm)}`, 'sbdbQuery'),
    ],
    notes: [
      [note(`Each dot marks a real object, but not its size or brightness. At true size, you would see nothing here. ${g.choice}`, 'sbdbQuery', ...(g.cites ?? [])), note('Ranges hold for nine in ten of those shown.')],
      [note('Their motion is calculated here from JPL’s orbits, with the pull of the Sun and all planets.', 'wisdom'), note(`From 1950 to 2100 it stays within ${formatKm(g.missKm)} of a finer calculation.`)],
    ],
  }
}

function figureAbout(f: Figure, t: number, system: SolarSystem, table: StarTable): About {
  const { away, order } = shapeOf(f, table)
  const pass = sunIn(f, t, system)
  const far = (i: number) => [`${sig(away[i], 2)} light-years`, SURVEYS[table.source[order[i]]]] as const
  const unknown = f.stars.length - away.length
  return {
    name: f.name, kind: ['Constellation', meaning(f).replace('The', 'the')].filter((x) => x).join(', '), wikipedia: f.wikipedia,
    facts: [
      fact('Stars in the figure', String(f.stars.length), 'figures'), fact('Nearest', ...far(0)), fact('Farthest', ...far(away.length - 1)),
      ...(unknown ? [fact('Distance not well known', `${unknown} star${unknown > 1 ? 's' : ''}`, 'hipparcos')] : []),
      ...(pass ? [fact('The Sun is in front of it', `${monthDay(pass[0])} to ${monthDay(pass[1])}`, 'constellationBorders', 'horizons')] : []),
    ],
    more: {
      title: 'Its stars with a name',
      facts: order.flatMap((at, i) => {
        const star = STARS.find((s) => s.at === at)
        return star ? [{ ...fact(star.name, ...far(i)), to: star.id }] : []
      }),
    },
    notes: [[note('The lines are a custom of star charts, and other peoples have drawn other figures.', 'figures')]],
  }
}

function vistaAbout(id: VistaId, table: StarTable): About {
  const { name, kind } = vistaOf(id)!
  if (id === 'stars') {
    const away = distances(table)
    return {
      name, kind,
      facts: [
        fact('Shown here', count.format(away.length), 'hyg'), fact('Nearest', formatKm(away[0] * LY_KM), 'dr4'),
        fact('Half of them within', `${sig(away[away.length >> 1], 2)} light-years`, 'dr4', 'hipparcos'),
      ],
      notes: [
        [note('Each star stands where it was measured, and moves as measured. Its dot is as bright as the star would look from here. The farther out you go, the fewer of them the eye would see, so more than 100 light-years away from the Sun all are brightened.', 'hyg', 'dr4', 'hipparcos')],
        [note('The band of the Milky Way behind them is the light of 1.7 billion stars that only telescopes see one by one, brighter than the eye sees it. It is a picture of the sky here, so it fades out on the way to other stars.', 'deepStars')],
        [note(`The map views show a cube around the middle, as deep as it is high. ${count.format(table.count - away.length)} stars are only in the sky near the Sun, because nobody has measured their distance to within 30%. Shown all the same are ${count.format(faintOnes(table))} stars within 33 light-years that are too faint for the eye. The nearest of all, Proxima Centauri, is one of them.`)],
      ],
    }
  }
  return {
    name, kind, wikipedia: 'https://en.wikipedia.org/wiki/Milky_Way',
    facts: [
      fact('Stars', 'About 100 billion', 'milkyWay'), fact('Width of its disk', 'About 100,000 light-years', 'milkyWay'),
      fact('From the Sun to its center', `${sig(CENTER_LY, 2)} light-years`, 'centerOrbits'),
      fact('One round of the Sun', `About ${sig(ROUND_YEARS / 1e6, 1)} million years`, 'galaxyTurn'),
    ],
    more: { title: 'Measured one by one', facts: KINDS.map(({ id, name, mark, source }) => ({ ...fact(name, count.format(countOf(id)), source), mark })) },
    notes: [
      [note('Each of these dots stands where it was measured. Colors and shapes only tell them apart. Most are on our side, because beyond the center, dust and distance hide almost everything.', 'cepheids')],
      [
        note('Nobody has seen the Milky Way from outside. The glow is a model of where the mass of its stars is, made from star counts and from how stars and gas move. Dust and spiral arms are not in it.', 'galaxyModel', 'galaxyBar'),
        note('It is far brighter than an eye would see it, and has the color of the galaxy as a whole everywhere.', 'galaxyColor'),
      ],
      [
        note('The lines are spiral arms, drawn only as far as they were traced.', 'arms'), note('Other studies draw them differently.'),
        note('The top view looks down on Earth’s orbit. Out here, it turns until it looks down on the disk of the Milky Way.'),
        note(`The circle around the Sun is ${count.format(2 * SEEN_LY)} light-years wide. Of the stars that the naked eye sees from Earth, 97 in 100 are inside.`, 'hyg', 'dr4', 'hipparcos'),
      ],
    ],
  }
}

/** For a moment at which it exists. */
export function aboutOf(id: Thing['id'], t: number, system: SolarSystem, table: StarTable): About {
  const [group, orbit, border, figure] = [groupOf(id), orbitOf(id), borderOf(id), figureOf(id)]
  if (group) return groupAbout(group)
  if (orbit) return { ...orbit, facts: orbitFacts(orbit, t), notes: orbitNotes(orbit, t).map((n) => [n]) }
  if (border) return { ...border, kind: border.where, facts: borderFacts(border, system), notes: borderNotes(border).map((n) => [n]) }
  if (figure) return figureAbout(figure, t, system, table)
  if (vistaOf(id)) return vistaAbout(id as VistaId, table)
  return { ...info(id as BodyId), facts: facts(id as BodyId, t, system), notes: noteOf(id as BodyId, system).map((n) => [n]) }
}
