import sharp from 'sharp'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { BODIES, info, isProbe, type BodyId, type ModelId } from '../src/bodies.ts'
import models from '../src/data/craft.json'
import type { Vec3 } from '../src/ephemeris.ts'
import { facts, noteOf } from '../src/facts.ts'
import { UV_STEPS, bent, movable, partsAt, readHull, type HullInfo } from '../src/hull.ts'
import { setsOf } from '../src/orbits.ts'
import { axesOf, bendOf } from '../src/rotation.ts'
import { readView, writeView } from '../src/share.ts'
import { cross } from '../src/elements.ts'
import { add, dot, isPoint, length, scale, sub, tallOf, unit, wholeOf } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const MODELS = models as unknown as Record<ModelId, HullInfo>
const ids = Object.keys(MODELS) as ModelId[]
const hulls = Object.fromEntries(ids.map((id) => [id, readHull(Uint8Array.from(gunzipSync(readFileSync(`src/data/craft-${id}.bin`))).buffer, MODELS[id])])) as Record<ModelId, ReturnType<typeof readHull>>
const at = (date: string) => fromUnix(Date.parse(date) / 1000)
/** The corners of some triangles, in meters. */
const cornersOf = (id: ModelId, pick: (part: number, look: number, p: Vec3) => boolean = () => true) => {
  const { position, look, nets } = hulls[id]
  const out: Vec3[] = []
  nets.forEach((net, part) => net.forEach((c) => {
    const p = [0, 1, 2].map((k) => position[c * 3 + k] * MODELS[id].step * 1000) as Vec3
    if (pick(part, look[c], p)) out.push(p)
  }))
  return out
}
const wide = (points: Vec3[], axis: number) => points.reduce((m, p) => Math.max(m, p[axis]), -Infinity) - points.reduce((m, p) => Math.min(m, p[axis]), Infinity)
/** Which look has this color, to two digits. */
const lookOf = (id: ModelId, ...color: number[]) => MODELS[id].looks.findIndex((l) => color.every((c, i) => Math.abs(l[i] - c) < 0.006))

describe('spacecraft up close', () => {
  test.each(ids)('the file of %s is whole', (id) => {
    const { corners, parts, looks, reach, step } = MODELS[id]
    const { position, normal, look, nets } = hulls[id]
    nets.forEach((net, i) => {
      expect(net.length).toBe(parts[i].triangles * 3)
      expect(net.reduce((m, c) => Math.max(m, c), 0)).toBeLessThan(corners)
    })
    expect(look.reduce((m, l) => Math.max(m, l), 0)).toBeLessThan(looks.length)
    // Two numbers each go to the graphics chip, and some have no room for more than 256.
    expect(looks.length).toBeLessThan(100)
    let [far, crooked] = [0, 0]
    for (let i = 0; i < corners * 3; i += 3) {
      far = Math.max(far, Math.hypot(position[i], position[i + 1], position[i + 2]) * step)
      if (Math.abs(Math.hypot(normal[i], normal[i + 1], normal[i + 2]) / 127 - 1) > 0.02) crooked++
    }
    expect(far / reach).toBeCloseTo(1, 3)
    // A few triangles of the models have no area, and so no direction.
    expect(crooked / corners).toBeLessThan(0.002)
  })

  // None of these lengths was used to bring the models to their size. Artists made them, and most are off by up to 7%, see docs/known-limits.md.
  test('other lengths agree with published ones, too', () => {
    const near = (ratio: number) => expect(Math.abs(ratio - 1)).toBeLessThan(0.07)
    // The boom of Voyager has sensors 7 and 13 m from its foot, https://ntrs.nasa.gov/citations/19790013187. The first sticks out to one side.
    const boom = cornersOf('voyager', (part, _, [x, y]) => part === 0 && x > 6 && Math.abs(y) < 0.3)
    const tip = boom.reduce((a, b) => (b[0] > a[0] ? b : a))
    const inner = boom.reduce((a, b) => (Math.abs(b[1]) > Math.abs(a[1]) ? b : a))
    near(Math.hypot(tip[0] - inner[0], tip[2] - inner[2]) / 6)
    // The heat shield of Huygens: 2.7 m, https://www.esa.int/Science_Exploration/Space_Science/Cassini-Huygens/Huygens_spacecraft
    const dated = MODELS.cassini.parts.map((p) => p.until !== undefined)
    near(wide(cornersOf('cassini', (part) => dated[part]), 2) / 2.7)
    // Webb's main mirror: 6.5 m across. Its sunshield: 21.197 m long, from corner to corner.
    const [gold, silver] = [lookOf('webb', 0.77, 0.63, 0.06), lookOf('webb', 0.08, 0.08, 0.08)]
    near(wide(cornersOf('webb', (_, look) => look === gold), 2) / 6.5)
    const shield = cornersOf('webb', (_, look) => look === silver)
    const [bow, stern] = [1, -1].map((sign) => shield.reduce((a, b) => (b[0] * sign > a[0] * sign ? b : a)))
    near(length(sub(bow, stern)) / 21.197)
    const farthest = (id: ModelId, along: (p: Vec3) => number) => cornersOf(id).reduce((m, p) => Math.max(m, along(p)), 0)
    // From the middle of Pioneer to its magnetometer: https://www.nasa.gov/wp-content/uploads/static/history/SP-349/ch3.htm
    near(farthest('pioneer', (p) => length(p)) / 6.6)
    // The body of New Horizons at its widest: https://www.nasa.gov/pdf/139889main_PressKit12_05.pdf
    near(wide(cornersOf('newhorizons'), 1) / 2.7)
    // The farther magnetometer of Juno, from its middle: https://www.jpl.nasa.gov/news/press_kits/JunoLaunch.pdf
    near(farthest('juno', ([x, y]) => Math.hypot(x, y)) / 12)
    // The probe of Galileo: https://science.nasa.gov/mission/galileo/. Nothing else leaves with it, and it is the last thing at that end of the body.
    const dropped = MODELS.galileo.parts.map((p) => p.until! > at('1995-01-01'))
    const probe = cornersOf('galileo', (part) => dropped[part])
    near(wide(probe, 0) / 1.27)
    expect(probe.reduce((m, p) => Math.max(m, Math.hypot(p[0], p[1])), 0)).toBeLessThan(0.65)
    const nose = probe.reduce((m, p) => Math.min(m, p[2]), 0)
    expect(cornersOf('galileo', (part, _, p) => !dropped[part] && Math.hypot(p[0], p[1]) < 0.65).reduce((m, p) => Math.min(m, p[2]), 0)).toBeGreaterThan(nose + 0.3)
    // One panel of DART, 8.6 m from its root to its tip: https://ntrs.nasa.gov/citations/20220006875
    near((farthest('dart', ([, y]) => y) - cornersOf('dart', (part, _, p) => MODELS.dart.parts[part].hinge !== undefined && p[1] > 0).reduce((m, p) => Math.min(m, p[1]), 9) - 0.35) / 8.6)
    // The files of ESA have their true size. Juice is 27 m wide, and its boom 10.6 m long: https://www.esa.int/Science_Exploration/Space_Science/Juice/Juice_spacecraft_specs
    near(wide(cornersOf('juice'), 1) / 27)
    // The parts of Solar Orbiter that ESA has at their true size, https://spiftp.esac.esa.int/data/SPICE/SOLAR-ORBITER/misc/models/: the shield, 3.09 m tall, and the farthest antenna, 8.67 m up.
    const front = cornersOf('solarorbiter', (part, _, p) => !MODELS.solarorbiter.parts[part].hinge && p[2] > 1.5 && Math.abs(p[0]) < 1.4 && Math.abs(p[1]) < 1.7)
    near(wide(front, 1) / 3.09)
    near(cornersOf('solarorbiter').reduce((m, p) => Math.max(m, -p[1]), 0) / 8.67)
    // Where its kernel solo_ANC_soc-sc-fk_V10.tf has the two sensors at the end of the boom. Its X, Y, and Z are z, -x, and -y here, and the middle is 1 m along X.
    for (const [x, y, z] of [[-3.989, 0.062, -0.128], [-3.977, -0.113, -0.128]]) {
      const ends = cornersOf('solarorbiter', (_, __, p) => p[2] + 1 < -3.88 && Math.abs(p[0] + y) < 0.09)
      expect(Math.abs((Math.max(...ends.map((p) => p[2])) + Math.min(...ends.map((p) => p[2]))) / 2 + 1 - x)).toBeLessThan(0.03)
      expect(Math.abs((Math.max(...ends.map((p) => p[1])) + Math.min(...ends.map((p) => p[1]))) / 2 + z)).toBeLessThan(0.05)
    }
    // The panels of Hera reach 11.5 m: https://www.esa.int/articles/about-us/directorates/operations/space-safety/hera/the-hera-spacecraft. Its antenna is 1.13 m wide, in front of the rest:
    // https://media.esa.int/global/public/common/misc/2026/11/hera-media-kit-november-2026-updated-1795619216.pdf.
    near(wide(cornersOf('hera'), 1) / 11.5)
    const dish = cornersOf('hera', (part, _, p) => !MODELS.hera.parts[part].hinge && p[2] > 1.1)
    near(wide(dish, 1) / 1.13)
    // BepiColombo is 30 m wide and 6.3 m tall: https://www.esa.int/Science_Exploration/Space_Science/BepiColombo/BepiColombo_factsheet
    near(wide(cornersOf('bepicolombo'), 1) / 30)
    near(wide(cornersOf('bepicolombo'), 0) / 6.3)
    // The boom of Europa Clipper, 8.5 m, and its antenna, 3 m: https://www.jpl.nasa.gov/press-kits/europa-clipper/mission/spacecraft/
    const mast = cornersOf('clipper', (part) => MODELS.clipper.parts[part].from !== undefined && !MODELS.clipper.parts[part].hinge)
    near(length(sub(mast.reduce((a, b) => (b[2] > a[2] ? b : a)), mast.reduce((a, b) => (b[2] < a[2] ? b : a)))) / 8.5)
    // The heat shield of Parker, 2.3 m: https://www.nasa.gov/wp-content/uploads/2018/02/parkersolarprobe_presskit_august2018_final.pdf
    near(wide(cornersOf('parker', (_, __, p) => p[2] > 1.55), 0) / 2.3)
    // The sunshade of MESSENGER, 2.5 m tall, and one of its panels, 1.5 m wide: https://www.jhuapl.edu/sites/default/files/2023-03/MESSENGER_Launch_Press_Kit.pdf
    expect(wide(cornersOf('messenger', (part) => part === 0), 0) / 2.5).toBeGreaterThan(5 / 6)
    near((3 - cornersOf('messenger', (part, _, p) => MODELS.messenger.parts[part].hinge !== undefined && p[1] > 1 && Math.abs(p[0]) > 0.5).reduce((m, p) => Math.min(m, p[1]), 9)) / 1.5)
    // The wires of Ulysses are brought to their length on their own, and so is the boom behind it: https://sci.esa.int/web/ulysses/31016-engineering
    expect(wide(cornersOf('ulysses'), 1)).toBeCloseTo(72.5, 1)
    // The antennas of Voyager for radio waves, brought to their 10 m on their own: https://ntrs.nasa.gov/citations/19830056890
    for (const side of [1, -1]) {
      const rod = cornersOf('voyager', (part, _, [, y]) => part === 1 && y * side > 0)
      const [foot, end] = [1, -1].map((sign) => rod.reduce((a, b) => (length(b) * sign < length(a) * sign ? b : a)))
      expect(length(sub(foot, end))).toBeCloseTo(10, 1)
    }
  })

  test('what flies around Earth agrees with other published lengths', () => {
    const near = (ratio: number) => expect(Math.abs(ratio - 1)).toBeLessThan(0.05)
    // Hubble is 13.2 m long, https://science.nasa.gov/mission/hubble/observatory/design/, with its door closed. The open one stands beyond the tube, toward the Sun.
    const tube = cornersOf('hubble', (part, _, [, y, z]) => !MODELS.hubble.parts[part].hinge && Math.hypot(y, z) < 2.3)
    near(wide(tube.filter(([, , z]) => z < 1.3), 0) / 13.2)
    // Its panels are 7.1 by 2.6 m, https://science.nasa.gov/mission/hubble/observatory/design/electrical-power/, and the tube 10 and 14 feet wide:
    // https://lhea.gsfc.nasa.gov/archive/sm3b/art/pdf/media-guide/sec5.pdf. All four were brought to that on their own.
    const cells = lookOf('hubble', 1, 1, 1, 1, 0.1)
    const wing = cornersOf('hubble', (part, look, [, y]) => MODELS.hubble.parts[part].hinge !== undefined && look === cells && y > 0)
    expect(wide(wing, 0)).toBeCloseTo(7.1, 1)
    expect(wide(wing, 1)).toBeCloseTo(2.6, 1)
    const [end, foil] = [MODELS.hubble.parts.findIndex((p) => p.picture === 'craft-hubble-5'), MODELS.hubble.parts.findIndex((p) => p.dents && !p.hinge)]
    expect(wide(cornersOf('hubble', (part) => part === end), 1)).toBeCloseTo(4.27, 1)
    expect(wide(cornersOf('hubble', (part, _, [x, y, z]) => part === foil && x > 2 && Math.hypot(y, z) < 1.55), 1)).toBeCloseTo(3.05, 1)
    // GOES-19 is 6.1 m tall when its boom is folded, https://www.nesdis.noaa.gov/our-satellites/currently-flying/goes-east-west/goes-r-series-spacecraft-instruments.
    // That is from its engine to the tip of an antenna on the side of Earth.
    const goes = MODELS.goes.parts.map((p) => p.hinge !== undefined)
    near(wide(cornersOf('goes', (part, _, [x]) => !goes[part] && Math.abs(x) < 1.1), 2) / 6.1)
    // The farther sensor on its boom is 8.56 m from it: https://www.ospo.noaa.gov/resources/documents/GOES-RSeriesDataBook.pdf, section 6.
    const boom = cornersOf('goes', (part, _, [x, , z]) => !goes[part] && z < -1.2 && x > 1.2)
    const [foot, tip] = [-1, 1].map((sign) => boom.reduce((a, b) => (b[2] * sign < a[2] * sign ? b : a)))
    near(length(sub(foot, tip)) / 8.56)
    const sheet = lookOf('goes', 1, 1, 1, 1, 0.15)
    const cornersOfPanel = cornersOf('goes', (_, look) => look === sheet)
    expect(Math.hypot(wide(cornersOfPanel, 0), wide(cornersOfPanel, 2))).toBeCloseTo(3.923, 1)
    // Chandra is 13.8 m long, and its largest mirror 1.2 m wide: https://chandra.harvard.edu/about/specs.html
    near(wide(cornersOf('chandra'), 0) / 13.8)
    near(wide(cornersOf('chandra', (part, look, [x, y, z]) => !MODELS.chandra.parts[part].picture && look === 0 && x < 4.4 && x > 3.4 && Math.hypot(y, z) < 0.62), 1) / 1.2)
    // The core of Mir, 13.13 m: https://ntrs.nasa.gov/citations/19950016829, section 2.9.1. A dish in front of it reaches a little farther.
    near(wide(cornersOf('mir', (part, _, p) => MODELS.mir.parts[part].from === undefined && Math.hypot(p[1], p[2]) < 1), 0) / 13.13)
    const came = (date: string) => MODELS.mir.parts.map((p) => p.from !== undefined && Math.abs(p.from - at(date)) < 1 && p.until === undefined)
    // With all of its modules, Mir was "about 27 meters in width": https://ntrs.nasa.gov/citations/19980237010, section 3.1
    const [second, spektr] = [came('1989-12-08'), came('1995-06-02')]
    near(wide(cornersOf('mir', (part, _, [, y, z]) => (second[part] || spektr[part]) && Math.abs(z) < 2.2 && y > -14), 1) / 27)
    // The docking module is brought to its 4.7 by 2.2 m on its own: https://www.nasa.gov/wp-content/uploads/static/history/SP-4225/documentation/mmc/mirfinal.pdf
    const dock = came('1995-11-15')
    expect(wide(cornersOf('mir', (part) => dock[part]), 2)).toBeCloseTo(4.7, 0)
  })

  test('the panels around Earth follow the Sun the right way around, and the telescopes of GOES-19 as well', () => {
    const RAD = Math.PI / 180
    const toSun = (angle: number, south = 0): Vec3 => [Math.sin(angle * RAD) * Math.cos(south * RAD), Math.sin(south * RAD), Math.cos(angle * RAD) * Math.cos(south * RAD)]
    /** Places and directions of some corners, in meters, with everything turned. */
    const turned = (id: ModelId, bend: number | number[], pick: (part: HullInfo['parts'][number], look: number) => boolean) => {
      const { look, nets } = hulls[id]
      const { position, normal } = bent(hulls[id], nets, MODELS[id], bend)
      const all = nets.flatMap((net, i) => [...new Set(net)].filter((c) => pick(MODELS[id].parts[i], look[c])))
      return all.map((c) => [position, normal].map((from, k) => [0, 1, 2].map((a) => from[c * 3 + a] * [MODELS[id].step * 1000, 1 / 127][k]) as Vec3))
    }
    const mean = (all: Vec3[][], way: Vec3) => all.reduce((sum, [p]) => sum + dot(p, way), 0) / all.length
    // The cells have a look of their own. What else looks the same way or the opposite one is behind them.
    for (const [id, gloss] of [['hubble', 0.1], ['goes', 0.15]] as const) for (const angle of [0, 45, 90, -70, 170]) {
      const [bend, way, look] = [id === 'goes' ? [angle, 0, 0] : angle, toSun(angle), lookOf(id, 1, 1, 1, 1, gloss)]
      const flat = (own: boolean) => turned(id, bend, (part, l) => part.hinge !== undefined && !part.hinge.on && (l === look) === own).filter(([, n]) => Math.abs(dot(n, way)) > 0.99)
      expect(flat(true).length).toBe(turned(id, bend, (part, l) => part.hinge !== undefined && l === look).length)
      expect(mean(flat(true), way), `${id} ${angle}`).toBeGreaterThan(mean(flat(false), way))
    }
    // Everything on Chandra looks the same, so this is only about the sheets themselves. Their fronts have the cells in the file.
    for (const angle of [0, 45, -80]) {
      const sheets = turned('chandra', angle, (part) => part.hinge !== undefined && part.triangles > 1000).filter(([, n]) => Math.abs(dot(n, toSun(angle))) > 0.99)
      expect(sheets.length).toBeGreaterThan(100)
    }
    // A thin plate on the platform with SUVI and EXIS stands on edge to the Sun, also to one that is 23° south, which is along the y axis.
    const plate = (bend: number[]) => turned('goes', bend, (part) => part.hinge?.turn === 2 && part.dents !== undefined)
    const upright = plate([0, 0, 0]).flatMap(([, n], i) => (Math.hypot(n[0], n[2]) < 0.01 ? [i] : []))
    expect(upright.length).toBeGreaterThan(20)
    const late = plate([60, 23, 0])
    for (const i of upright) {
      expect(Math.abs(dot(late[i][1], toSun(60, 23)))).toBeLessThan(0.02)
      expect(Math.abs(late[i][1][1])).toBeCloseTo(Math.cos(23 * RAD), 1)
    }
  })

  test('Mir grows module by module, and Kristall moves to another side in 1995', () => {
    const shown = (date: string) => partsAt(MODELS.mir, at(date))
    const reach = (date: string, along: (p: Vec3) => number) => { const there = shown(date); return cornersOf('mir', (part) => there[part]).reduce((m, p) => Math.max(m, along(p)), 0) }
    const triangles = (date: string) => shown(date).reduce((sum, there, i) => sum + (there ? MODELS.mir.parts[i].triangles : 0), 0)
    const DATES = ['1986-03-01', '1987-05-01', '1987-07-01', '1990-01-01', '1990-07-01', '1991-02-01', '1991-08-01', '1992-10-01', '1993-10-01']
    DATES.slice(1).forEach((date, i) => expect(triangles(date), date).toBeGreaterThan(triangles(DATES[i])))
    // Kvant is behind the core, and the front port ahead.
    expect(reach('1986-03-01', ([x]) => -x)).toBeLessThan(6.5)
    expect(reach('1987-05-01', ([x]) => -x)).toBeGreaterThan(11)
    // Kvant-2 sticks out to one side, Kristall to the other and later down, Spektr where that had been, and Priroda up.
    const [kvant2, across, down, up] = [([, y]: Vec3) => -y, ([, y]: Vec3) => y, ([, , z]: Vec3) => -z, ([x, , z]: Vec3) => (Math.abs(x) > 4 && x < 8 ? z : 0)]
    expect(reach('1989-12-01', kvant2)).toBeLessThan(13)
    expect(reach('1990-01-01', kvant2)).toBeGreaterThan(13.5)
    expect(reach('1990-01-01', across)).toBeLessThan(3)
    expect(reach('1991-01-01', across)).toBeCloseTo(13.7, 0)
    // On both sides, its panels made 36 m, and those of the core 29.73 m: https://ntrs.nasa.gov/citations/19950016829
    expect(reach('1986-03-01', down)).toBeCloseTo(29.73 / 2, 0)
    expect(reach('1991-01-01', down)).toBeCloseTo(18, 0)
    expect(reach('1995-05-28', across)).toBeLessThan(3)
    expect(reach('1995-06-05', across)).toBeGreaterThan(14)
    const module = (date: string, along: (p: Vec3) => number) => { const there = shown(date); return cornersOf('mir', (part, _, p) => there[part] && Math.abs(p[1]) < 1.2 && p[0] > 4 && p[0] < 7.5).reduce((m, p) => Math.max(m, along(p)), 0) }
    expect(module('1995-05-01', down)).toBeLessThan(3)
    expect(module('1995-08-01', down)).toBeCloseTo(13.7, 0)
    expect(module('1996-01-01', down)).toBeCloseTo(18.4, 0)
    expect(module('1996-04-01', up)).toBeLessThan(3)
    expect(module('1996-05-01', up)).toBeCloseTo(12, 0)
    expect(triangles('2000-01-01')).toBe(triangles('1996-06-01'))
  })

  test('the antenna of Galileo is folded until April 1991, and its probe is there until July 1995', () => {
    const triangles = (date: string) => partsAt(MODELS.galileo, at(date)).reduce((sum, there, i) => sum + (there ? MODELS.galileo.parts[i].triangles : 0), 0)
    const { parts } = MODELS.galileo
    const [folded, stuck, probe] = [parts.findIndex((p) => p.until! < at('1992-01-01')), parts.findIndex((p) => p.from), parts.findIndex((p) => p.until! > at('1995-01-01'))]
    const there = (date: string) => [folded, stuck, probe].map((i) => partsAt(MODELS.galileo, at(date))[i])
    expect(there('1990-01-01')).toEqual([true, false, true])
    expect(there('1994-01-01')).toEqual([false, true, true])
    expect(there('1996-01-01')).toEqual([false, true, false])
    expect(triangles('1996-01-01')).toBeLessThan(triangles('1994-01-01'))
    // Folded, it is as wide on one side as on the other. Stuck, one side stands out farther: the rib across from the stuck ones, at about 35°.
    const farthest = (along: (p: Vec3) => number) => cornersOf('galileo').reduce((m, p) => Math.max(m, along(p)), 0)
    const reach = (part: number) => [1, -1].map((sign) => cornersOf('galileo', (p) => p === part).reduce((m, p) => Math.max(m, p[0] * sign), 0))
    expect(reach(folded)[0]).toBeCloseTo(reach(folded)[1], 1)
    expect(reach(stuck)[1]).toBeGreaterThan(2 * reach(stuck)[0])
    // On the side away from the boom with the small antenna, as in both files.
    expect(farthest(([x, , z]) => (z < -0.5 && z > -2 ? x : 0))).toBeGreaterThan(3)
  })

  test('what came out later is not there from the start', () => {
    const later = (id: ModelId, before: string, after: string) => [before, after].map((date) => partsAt(MODELS[id], at(date)).filter(Boolean).length)
    for (const [id, before, after] of [['clipper', '2024-11-05', '2024-11-07'], ['clipper', '2024-11-07', '2024-11-26'], ['parker', '2018-08-12', '2018-08-14'], ['parker', '2018-08-20', '2018-09-03'], ['messenger', '2005-03-01', '2005-03-10'],
      ['juice', '2023-04-15', '2023-04-22'], ['juice', '2023-04-22', '2023-05-13'], ['juice', '2023-05-13', '2023-05-27'], ['bepicolombo', '2018-10-24', '2018-10-26'], ['bepicolombo', '2026-09-04', '2026-09-02'], ['bepicolombo', '2026-12-11', '2026-12-08']] as const) {
      const [few, more] = later(id, before, after)
      expect(more, `${id} ${after}`).toBeGreaterThan(few)
    }
    // Solar Orbiter's first antenna, its boom, the other two antennas, and its dish. Before that, nothing is more than 1.6 m from its shaft but the panels.
    const { solarorbiter: craft } = MODELS
    expect(['2020-02-10T12:00Z', '2020-02-12T12:00Z', '2020-02-12T20:00Z', '2020-02-13T00:30Z', '2020-02-13T06:00Z', '2020-02-14'].map((date) => partsAt(craft, at(date)).filter(Boolean).length)).toEqual([2, 3, 4, 5, 6, 7])
    const early = cornersOf('solarorbiter', (part) => partsAt(craft, at('2020-02-10T12:00Z'))[part] && !craft.parts[part].hinge)
    expect(Math.max(...early.map((p) => Math.hypot(p[0], p[1])))).toBeLessThan(2.1)
    expect(Math.min(...early.map((p) => p[2]))).toBeGreaterThan(-1.3)
  })

  test('Cassini has its boom from August 1999, and Huygens until Christmas 2004', () => {
    const there = (date: string) => {
      const shown = partsAt(MODELS.cassini, at(date))
      return MODELS.cassini.parts.filter((_, i) => shown[i])
    }
    const boom = (date: string) => there(date).some((p) => p.from)
    const lander = (date: string) => there(date).some((p) => p.until)
    expect([boom('1999-08-01'), lander('1999-08-01')]).toEqual([false, true])
    expect([boom('2004-12-24'), lander('2004-12-24')]).toEqual([true, true])
    expect([boom('2004-12-26'), lander('2004-12-26')]).toEqual([true, false])
  })
})

describe('where they point', () => {
  const toward = (id: BodyId, to: BodyId, t: number) => unit(sub(system.position(to, t), system.position(id, t)))
  const ANTENNA: [BodyId, string, BodyId][] = [
    ['voyager1', '1990-02-14', 'earth'], ['voyager2', '1989-08-25', 'earth'], ['voyager1', '2026-12-28', 'earth'],
    ['voyager1', '1977-10-20', 'sun'], ['voyager2', '1977-11-02', 'earth'], ['cassini', '1998-06-01', 'sun'], ['cassini', '1999-01-05', 'earth'], ['cassini', '1999-08-18', 'sun'], ['cassini', '2000-01-31', 'sun'], ['cassini', '2000-02-02', 'earth'], ['cassini', '2009-08-11', 'earth'],
    ['pioneer10', '1973-12-04', 'earth'], ['pioneer11', '1979-09-01', 'earth'], ['newhorizons', '2010-01-01', 'earth'], ['ulysses', '1995-03-13', 'earth'],
    ['galileo', '1990-02-10', 'sun'], ['galileo', '1991-10-01', 'earth'], ['galileo', '1992-10-01', 'sun'], ['galileo', '1995-12-08', 'earth'],
    ['clipper', '2025-04-01', 'sun'], ['clipper', '2025-06-01', 'earth'], ['clipper', '2026-12-28', 'sun'], ['clipper', '2028-01-01', 'earth'],
    ['juice', '2024-08-20', 'sun'], ['juice', '2026-04-01', 'earth'], ['juice', '2026-12-28', 'sun'], ['bepicolombo', '2021-10-01', 'sun'], ['dart', '2022-03-04', 'sun'], ['solarorbiter', '2022-03-26', 'sun'], ['solarorbiter', '2029-01-01', 'sun'], ['hera', '2025-02-20', 'earth'], ['hera', '2025-08-10', 'earth'],
    ['parker', '2018-11-06', 'sun'], ['parker', '2024-12-24', 'sun'], ['messenger', '2005-04-01', 'sun'], ['messenger', '2008-01-14', 'sun'],
    ['junocraft', '2011-10-09', 'sun'], ['junocraft', '2011-10-11', 'earth'], ['junocraft', '2013-11-05', 'earth'], ['junocraft', '2011-09-01', 'sun'], ['junocraft', '2012-09-01', 'earth'], ['junocraft', '2013-10-09', 'sun'], ['junocraft', '2020-01-01', 'earth'],
  ]
  test.each(ANTENNA)('the antenna of %s on %s points to %s', (id, date, to) => {
    const t = at(date)
    expect(dot(axesOf(id, t, system)[2], toward(id, to, t))).toBeCloseTo(1, 12)
  })

  test('MESSENGER flew with its back to the Sun, and Parker leaned to the side far out', () => {
    for (const date of ['2004-10-01', '2005-07-01', '2006-04-01']) expect(dot(axesOf('messenger', at(date), system)[2], toward('messenger', 'sun', at(date)))).toBeCloseTo(-1, 9)
    const t = at('2019-01-20')
    const [x, , z] = axesOf('parker', t, system)
    const sun = toward('parker', 'sun', t)
    // The Sun stands 45° from the shield, on the side opposite its own x axis: "tilted … and is maintained in the X-Z plane", https://tfaws.nasa.gov/wp-content/uploads/TFAWS19-AT-07-Paper.pdf
    expect(dot(z, sun)).toBeCloseTo(Math.SQRT1_2, 6)
    expect(dot(x, sun)).toBeCloseTo(-Math.SQRT1_2, 6)
  })

  test('Parker leaned as recorded, and its wings turned back to the Sun', () => {
    // How far the shield was from the Sun, in degrees, from the files spp_*_att.bc in https://spdf.gsfc.nasa.gov/pub/data/psp/ephemeris/spice/PSP_Yearly_attitude/
    const RECORDED: [string, number][] = [
      ['2018-08-15', 45], ['2018-11-06', 0], ['2018-12-10', 23], ['2019-04-04', 0], ['2019-07-01', 45], ['2019-11-15', 45], ['2020-01-29', 0], ['2020-03-05', 28], ['2020-04-10', 45], ['2020-05-02', 18], ['2020-08-01', 45], ['2020-11-20', 45],
      ['2021-03-20', 29], ['2021-08-09', 0], ['2022-01-15', 26], ['2022-04-15', 15], ['2022-07-15', 0], ['2023-02-05', 38], ['2023-06-22', 0], ['2024-02-02', 40], ['2024-02-12', 15], ['2024-09-30', 0], ['2025-02-06', 15], ['2025-02-12', 43], ['2026-01-20', 33], ['2026-04-20', 15], ['2026-08-01', 0],
    ]
    for (const [date, degrees] of RECORDED) {
      const t = at(date)
      const axes = axesOf('parker', t, system)
      const sun = toward('parker', 'sun', t)
      expect(Math.abs((Math.acos(Math.min(1, dot(axes[2], sun))) * 180) / Math.PI - degrees), date).toBeLessThan(3)
      if (!degrees) continue
      // The front of its wings, which looks along the z axis while they are not turned.
      const { normal } = bent(hulls.parker, hulls.parker.nets, MODELS.parker, bendOf('parker', t, axes, system))
      const wing = MODELS.parker.parts.findIndex((p) => p.hinge && p.picture)
      const front = Array.from(hulls.parker.nets[wing]).find((c) => hulls.parker.normal[c * 3 + 2] > 125)!
      expect(dot([0, 1, 2].map((k) => scale(axes[k], normal[front * 3 + k] / 127)).reduce(add), sun), date).toBeGreaterThan(0.98)
    }
  })

  test('the panels of MESSENGER face the Sun also when it flies with its back to it', () => {
    const { normal, nets, position } = hulls.messenger
    const wing = MODELS.messenger.parts.flatMap((p, i) => (p.hinge && p.picture ? Array.from(nets[i]) : []))
    /** Its sheets, by the side on which they are while they are not turned: the cells are on the one toward the sunshade's axis. */
    const cells = wing.find((c) => normal[c * 3 + 2] > 125 && Math.abs(position[c * 3 + 1] * MODELS.messenger.step * 1000) > 2)!
    for (const date of ['2004-10-01', '2005-07-01', '2006-04-01', '2005-05-01', '2008-01-14']) {
      const axes = axesOf('messenger', at(date), system)
      const { normal } = bent(hulls.messenger, nets, MODELS.messenger, bendOf('messenger', at(date), axes, system))
      expect(dot([0, 1, 2].map((k) => scale(axes[k], normal[cells * 3 + k] / 127)).reduce(add), toward('messenger', 'sun', at(date))), date).toBeGreaterThan(0.98)
    }
  })

  test('DART looked at its goal, and BepiColombo turns another side to the Sun once it is alone', () => {
    // From JPL's file for the last day, dart_2022_269_2022_269_spc_v04.bc: along its own axes, the Sun stood at 0.855, 0.095, 0.51. Two of them count backward here.
    const last = at('2022-09-26T23:10:00Z')
    const sun = axesOf('dart', last, system).map((axis) => dot(axis, toward('dart', 'sun', last)))
    ;[-0.855, -0.095, 0.51].forEach((x, i) => expect(sun[i]).toBeCloseTo(x, 1))
    expect(dot(axesOf('dart', last, system)[2], toward('dart', 'didymos', last))).toBeCloseTo(-1, 9)
    const late = at('2026-10-01')
    const [x, y, z] = axesOf('bepicolombo', late, system)
    expect(dot(y, toward('bepicolombo', 'sun', late))).toBeCloseTo(1, 9)
    expect(length(sub(cross(x, y), z))).toBeLessThan(1e-9)
  })

  test('Hera is turned as measured, in all directions, and its cells look at the Sun', () => {
    // Its X, Y, and Z axis along those of the ecliptic, from the files hera_sc_meas_* that were made on or after September 14, 2026, in
    // https://spiftp.esac.esa.int/data/SPICE/HERA/kernels/ck/. Here they are z, y, and -x.
    const MEASURED: [string, Vec3, Vec3, Vec3, number][] = [
      // In the first week, its cameras looked at Earth.
      ['2024-10-12', [-0.8591, -0.5092, -0.0517], [-0.0873, 0.2453, -0.9655], [0.5043, -0.825, -0.2552], 1],
      ['2024-12-10', [0.3913, -0.8926, -0.2239], [-0.3587, 0.0762, -0.9303], [0.8475, 0.4443, -0.2904], 1],
      // The five weeks in which it flew half a turn around, and the days before and after.
      ['2025-02-11', [0.1954, -0.9762, -0.0936], [-0.0895, -0.1128, 0.9896], [-0.9766, -0.185, -0.1094], 1],
      ['2025-02-20', [0.2164, -0.9733, -0.0761], [0.0464, 0.0881, -0.995], [0.9752, 0.2118, 0.0642], 1],
      ['2025-03-18', [0.3389, -0.9394, -0.0517], [0, 0.055, -0.9985], [0.9408, 0.3383, 0.0187], 1],
      ['2025-03-22T12:00Z', [0.3705, -0.9272, -0.0551], [-0.0008, -0.0597, 0.9982], [-0.9288, -0.3698, -0.0229], 1],
      ['2025-08-10', [0.9891, -0.1439, -0.0316], [0.036, 0.0283, 0.9989], [-0.1429, -0.9892, 0.0332], 1],
      ['2026-07-15', [0.4588, 0.8881, 0.0275], [-0.0308, -0.015, 0.9994], [0.888, -0.4594, 0.0204], 1],
      ['2026-03-05', [0.2275, 0.9736, -0.0205], [-0.0106, -0.0186, -0.9998], [-0.9737, 0.2277, 0.0061], 1],
      ['2026-03-20', [0.1631, 0.9864, -0.0189], [-0.0049, -0.0183, -0.9998], [-0.9866, 0.1632, 0.0018], 1],
      // Near Didymos. There, a path that is off by a few km is a direction that is off by degrees.
      ['2026-10-12T21:00Z', [-0.9366, 0.35, 0.0169], [-0.0114, -0.0787, 0.9968], [0.3502, 0.9334, 0.0777], 12],
    ]
    for (const [date, ahead, side, down, degrees] of MEASURED) {
      const axes = axesOf('hera', at(date), system)
      for (const [mine, real] of [[axes[2], ahead], [axes[1], side], [scale(axes[0], -1), down]] as const) expect((Math.acos(Math.min(1, dot(mine, real))) * 180) / Math.PI, date).toBeLessThan(degrees)
    }
    for (const date of ['2024-10-12', '2025-02-20', '2025-08-10', '2026-12-20']) {
      const t = at(date)
      const axes = axesOf('hera', t, system)
      const { normal } = bent(hulls.hera, hulls.hera.nets, MODELS.hera, bendOf('hera', t, axes, system))
      // The blue of the cells, on the side that looks along the z axis while nothing is turned.
      const blue = lookOf('hera', 0.001, 0, 0.047)
      const cells = MODELS.hera.parts.flatMap((p, i) => (p.hinge ? Array.from(hulls.hera.nets[i]) : [])).filter((c) => hulls.hera.look[c] === blue && hulls.hera.normal[c * 3 + 2] > 125)
      expect(cells.length).toBeGreaterThan(100)
      expect(dot([0, 1, 2].map((k) => scale(axes[k], normal[cells[0] * 3 + k] / 127)).reduce(add), toward('hera', 'sun', t)), date).toBeGreaterThan(0.99)
    }
  })

  test('Solar Orbiter spares its panels close to the Sun, and its dish follows Earth', () => {
    // How far the panels were turned, and where the dish looked along its own X, Y, and Z axis, from solo_ANC_soc-sa_*.bc and solo_ANC_soc-hga_*.bc in
    // https://spiftp.esac.esa.int/data/SPICE/SOLAR-ORBITER/kernels/ck/. Here they are z, -x, and -y.
    const MEASURED: [string, number, Vec3][] = [
      ['2020-09-01', 0, [0.9, 0.436, 0.006]], ['2021-03-01', 60, [0.871, -0.486, -0.072]], ['2022-01-10', 0, [0.078, -0.986, -0.146]], ['2022-03-26', 79, [-0.07, 0.996, -0.049]],
      ['2023-08-01', 0, [0.971, 0.238, 0.027]], ['2024-04-04', 79, [-0.133, 0.991, 0.03]], ['2025-03-31', 79, [0.005, 0.998, 0.065]], ['2026-05-01', 30, [0.961, -0.275, -0.02]],
    ]
    // The same for all of its steps, shortly before and after each.
    for (const [date, degrees] of [
      ['2022-03-24', 79], ['2022-03-21', 77], ['2022-03-15T12:00Z', 77], ['2022-03-14T12:00Z', 73], ['2022-03-11T12:00Z', 73], ['2022-03-10T12:00Z', 70], ['2020-06-01T12:00Z', 70], ['2020-05-30', 60], ['2020-05-07', 60],
      ['2020-05-05T12:00Z', 56], ['2020-04-29T12:00Z', 56], ['2020-04-27T12:00Z', 30], ['2020-04-01', 30], ['2020-03-29', 0], ['2026-08-25T12:00Z', 79], ['2026-09-04T12:00Z', 73], ['2026-09-12T12:00Z', 70], ['2026-12-27', 56],
    ] as [string, number][]) expect((bendOf('solarorbiter', at(date), axesOf('solarorbiter', at(date), system), system) as number[])[0], date).toBe(degrees)
    const dish = MODELS.solarorbiter.parts.findIndex((p) => p.hinge?.on)
    const wing = MODELS.solarorbiter.parts.findIndex((p) => p.hinge && !p.hinge.on)
    const { nets, normal: flat } = hulls.solarorbiter
    // Four thrusters on the same side as its arm stay on the body.
    const { position } = hulls.solarorbiter
    const thrusters = (part: number) => Array.from(nets[part]).filter((c) => { const [x, y] = [0, 1].map((k) => position[c * 3 + k] * MODELS.solarorbiter.step * 1000); return Math.abs(x) > 0.6 && y > 1.03 && y < 1.2 }).length
    expect(thrusters(dish)).toBe(0)
    expect(thrusters(MODELS.solarorbiter.parts.findIndex((p) => !p.hinge && p.from === undefined))).toBeGreaterThan(100)
    /** Something on the back of the dish, which is away from where it looks. In the file, that is along -z. */
    const back = Array.from(nets[dish]).find((c) => flat[c * 3 + 2] > 125)!
    const cell = Array.from(nets[wing]).find((c) => flat[c * 3 + 2] > 125)!
    for (const [date, degrees, [x, y, z]] of MEASURED) {
      const t = at(date)
      const bend = bendOf('solarorbiter', t, axesOf('solarorbiter', t, system), system) as number[]
      expect(bend[0], date).toBe(degrees)
      const { normal } = bent(hulls.solarorbiter, nets, MODELS.solarorbiter, bend)
      const looks = [0, 1, 2].map((k) => -normal[back * 3 + k] / 127)
      expect(looks[2] * x - looks[0] * y - looks[1] * z, date).toBeGreaterThan(0.97)
      // They turn toward its Z axis.
      expect(-normal[cell * 3 + 1] / 127, date).toBeCloseTo(Math.sin((degrees * Math.PI) / 180), 1)
    }
  })

  test('the picture of Solar Orbiter is the right way up, and its shield looks outward', async () => {
    const { nets: [net], uv, normal, position } = hulls.solarorbiter
    const { data, info } = await sharp('src/textures/craft-solarorbiter-1.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true })
    // Its shield is dark gray in ESA's picture. Upside down, most of it would get the black between the parts, and the rest what is nearly white.
    const ahead = (c: number) => position[c * 3 + 2] * MODELS.solarorbiter.step * 1000
    const front = Array.from({ length: net.length / 3 }, (_, i) => Array.from(net.subarray(i * 3, i * 3 + 3))).filter((c) => c.every((k) => ahead(k) > 1.585))
    const grays = front.map((c) => {
      const [u, v] = [0, 1].map((d) => c.reduce((sum, k) => sum + uv[k * 2 + d], 0) / 3 / UV_STEPS)
      return data[(Math.floor(v * info.height) * info.width + Math.floor(u * info.width)) * info.channels]
    })
    expect(front.length).toBeGreaterThan(50)
    expect(grays.filter((x) => x > 30 && x < 90).length / grays.length).toBeGreaterThan(0.9)
    const outermost = Array.from(net).filter((c) => ahead(c) > 1.615).map((c) => normal[c * 3 + 2] / 127)
    expect(outermost.filter((x) => x > 0.7).length).toBeGreaterThan(10 * Math.max(1, outermost.filter((x) => x < -0.7).length))
  })

  test('the panels of Juice and BepiColombo are turned away from the Sun as measured', () => {
    const bend = (id: BodyId, date: string) => bendOf(id, at(date), axesOf(id, at(date), system), system)
    /** How far the largest flat face of a panel stands from the Sun. */
    const off = (id: 'juice' | 'bepicolombo' | 'dart', date: string) => {
      const t = at(date)
      const axes = axesOf(id, t, system)
      const { normal } = bent(hulls[id], hulls[id].nets, MODELS[id], bend(id, date))
      const part = MODELS[id].parts.findIndex((p) => p.hinge)
      const { position } = hulls[id]
      let [most, face] = [0, 0]
      const net = hulls[id].nets[part]
      for (let i = 0; i < net.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((n) => position[net[i + k] * 3 + n]) as Vec3)
        const area = length(cross(sub(b, a), sub(c, a)))
        if (area > most) [most, face] = [area, net[i]]
      }
      const n = [0, 1, 2].map((k) => scale(axes[k], normal[face * 3 + k] / 127)).reduce(add)
      return (Math.acos(Math.min(1, Math.abs(dot(unit(n), toward(id, 'sun', t))))) * 180) / Math.PI
    }
    expect(off('juice', '2024-08-20')).toBeCloseTo(70, -0.5)
    // Facing Earth, "29 to 46°" from the Sun in the files of 2026.
    for (const date of ['2026-02-10', '2026-04-01', '2026-07-01']) {
      expect(off('juice', date), date).toBeGreaterThan(25)
      expect(off('juice', date), date).toBeLessThan(50)
    }
    expect(off('bepicolombo', '2018-10-23')).toBeLessThan(2)
    // "rotated to a position off-pointed by 54 degrees": https://www.esa.int/ESA_Multimedia/Images/2018/10/BepiColombo_rotates_solar_arrays_1
    expect(off('bepicolombo', '2018-10-28')).toBeCloseTo(54, -1)
    expect(off('dart', '2022-03-04')).toBeLessThan(3)
    for (const date of ['2027-06-01', '2028-08-01', '2030-01-01']) expect(off('juice', date), date).toBeLessThan(3)
    // Read from the files bc_mtm_sa_scm_*.bc in https://spiftp.esac.esa.int/data/SPICE/BEPICOLOMBO/kernels/ck/, in degrees from the z axis toward the x axis.
    for (const [date, degrees] of [['2018-10-23', 0], ['2018-11-10', 56], ['2019-06-01', 37], ['2019-10-10', -7], ['2020-03-01', 58], ['2021-08-10', 70], ['2021-10-01', 78], ['2023-01-01', 7], ['2023-08-20', 29], ['2024-06-15', 47], ['2025-01-08', 75], ['2025-08-01', 77]] as const) {
      expect(Math.abs(Number(bend('bepicolombo', date)) - degrees), date).toBeLessThan(5)
    }
    // Its cells look along the z axis while they are not turned, and turning leads them toward the x axis.
    const sheet = MODELS.bepicolombo.parts.findIndex((p) => p.hinge)
    const faces = (degrees: number) => bent(hulls.bepicolombo, hulls.bepicolombo.nets, MODELS.bepicolombo, degrees).normal
    const cell = Array.from(hulls.bepicolombo.nets[sheet]).find((c) => faces(0)[c * 3 + 2] > 125)!
    expect(faces(70)[cell * 3] / 127).toBeCloseTo(Math.sin((70 * Math.PI) / 180), 1)
  })

  test('the panels of Europa Clipper look at the Sun, and Parker folds its own back', () => {
    const wing = MODELS.clipper.parts.findIndex((p) => p.hinge && p.picture)
    /** How directly its cells look at the Sun: 1 is straight. */
    const lookAt = (date: string) => {
      const axes = axesOf('clipper', at(date), system)
      const { normal } = bent(hulls.clipper, hulls.clipper.nets, MODELS.clipper, bendOf('clipper', at(date), axes, system))
      const c = hulls.clipper.nets[wing][0] * 3
      return dot([0, 1, 2].map((k) => scale(axes[k], normal[c + k] / 127)).reduce(add), toward('clipper', 'sun', at(date)))
    }
    for (const date of ['2025-01-01', '2025-09-01', '2028-06-01']) expect(lookAt(date), date).toBeGreaterThan(0.99)
    expect(lookAt('2026-10-15')).toBeCloseTo(Math.cos((72 * Math.PI) / 180), 2)
    const turned = (degrees: number) => bent(hulls.clipper, hulls.clipper.nets, MODELS.clipper, degrees)
    // They were turned toward the end with the engines, as in JPL's files. The x axis points there.
    expect(bendOf('clipper', at('2026-10-15'), axesOf('clipper', at('2026-10-15'), system), system)).toBe(-72)
    expect(turned(-72).normal[hulls.clipper.nets[wing][0] * 3] / 127).toBeCloseTo(-Math.sin((72 * Math.PI) / 180), 1)
    // The radar antennas hang 0.41 m below the zero of its own axes, and 2.17 m below the axis of the panels: https://naif.jpl.nasa.gov/pub/naif/EUROPACLIPPER/kernels/spk/clipper_struct_v03.bsp
    const radar = MODELS.clipper.parts.findIndex((p) => p.hinge?.zero === -90)
    const { position: flat } = turned(0)
    const heights = Array.from(hulls.clipper.nets[radar], (c) => flat[c * 3] * MODELS.clipper.step * 1000 - MODELS.clipper.parts[radar].hinge!.at[0] * 1000)
    expect(heights.reduce((sum, x) => sum + x, 0) / heights.length).toBeCloseTo(2.17, 0)
    const folded = (date: string) => bendOf('parker', at(date), axesOf('parker', at(date), system), system)
    expect(folded('2022-07-20')).toBeCloseTo(1, 9)
    expect(folded('2024-12-24T11:53:00Z')).toBeGreaterThan(75)
    // From the plan, at 0.25 and 0.5 au: spp_2018_224_2025_243_RO5_00_nocontact.alp.bc
    expect(folded('2024-12-14')).toBeGreaterThan(55)
    // So close, nothing but the last quarter of a meter of each wing is in the light: "leaving only a small segment exposed", says the press kit.
    const tips = (bend: number) => {
      const { position } = bent(hulls.parker, hulls.parker.nets, MODELS.parker, bend)
      return MODELS.parker.parts.flatMap(({ hinge }, i) => (hinge ? [Math.max(...Array.from(hulls.parker.nets[i], (c) => Math.abs(position[c * 3 + 1])))] : [])).map((x) => x * MODELS.parker.step * 1000)
    }
    for (const tip of tips(1)) expect(tip).toBeCloseTo(2.24, 1)
    for (const tip of tips(75)) {
      expect(tip).toBeLessThan(1.15)
      expect(tip).toBeGreaterThan(0.85)
    }
  })

  test('the antenna is open toward where it points', () => {
    // Seen from there, one looks into a bowl, so its rim is closer than what lies further in. From behind, all else of the spacecraft would be closer than the rim.
    for (const [id, edge] of [['voyager', 1.83], ['cassini', 2], ['pioneer', 1.37], ['newhorizons', 1.05], ['ulysses', 0.825]] as const) {
      const { position, nets } = hulls[id]
      const corner = (c: number) => [0, 1, 2].map((k) => position[c * 3 + k] * MODELS[id].step * 1000) as Vec3
      /** How high the first thing is that somebody meets who comes down along the axis, at a place beside it. */
      const top = (x: number, y: number) => {
        let most = -Infinity
        for (const net of nets) for (let i = 0; i < net.length; i += 3) {
          const [a, b, c] = [corner(net[i]), corner(net[i + 1]), corner(net[i + 2])]
          const area = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
          const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / area
          const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / area
          if (area && u >= 0 && v >= 0 && u + v <= 1) most = Math.max(most, u * a[2] + v * b[2] + (1 - u - v) * c[2])
        }
        return most
      }
      // Halfway through the nine places around, or the struts in front of the bowl would count.
      const round = (r: number) => Array.from({ length: 9 }, (_, i) => top(r * Math.cos(i * 0.698 + 0.2), r * Math.sin(i * 0.698 + 0.2))).toSorted((a, b) => a - b)[4]
      expect(round(edge * 0.97), id).toBeGreaterThan(round(edge * 0.6) + edge * 0.05)
    }
    // That of Juno has a cover. It stands on the body, and nothing else reaches as far in front.
    const front = cornersOf('juno').reduce((a, b) => (b[2] > a[2] ? b : a))
    expect(Math.hypot(front[0], front[1])).toBeLessThan(0.3)
    expect(front[2]).toBeGreaterThan(-cornersOf('juno').reduce((m, p) => Math.min(m, p[2]), 0) * 0.7)
    expect(wide(cornersOf('juno', (_, __, p) => p[2] > front[2] - 0.4), 0)).toBeCloseTo(2.5, 0)
  })

  test('the sunshield of Webb stands between the Sun and the telescope', () => {
    const [gold, silver] = [lookOf('webb', 0.77, 0.63, 0.06), lookOf('webb', 0.08, 0.08, 0.08)]
    for (const date of ['2022-07-12', '2026-12-28']) {
      const t = at(date)
      const [x, , z] = axesOf('webb', t, system)
      const sun = toward('webb', 'sun', t)
      expect(dot(z, sun)).toBeCloseTo(-1, 12)
      // The telescope looks along x, between 85° and 135° from the Sun.
      expect(Math.abs(dot(x, sun))).toBeLessThan(1e-9)
    }
    const mean = (look: number, axis: number) => { const all = cornersOf('webb', (_, l) => l === look); return all.reduce((sum, p) => sum + p[axis], 0) / all.length }
    expect(mean(gold, 2)).toBeGreaterThan(mean(silver, 2) + 2)
    // Seen from the Sun, the shield reaches far beyond the mirror on all sides.
    const shield = cornersOf('webb', (_, look) => look === silver)
    const mirror = cornersOf('webb', (_, look) => look === gold)
    for (const axis of [0, 1]) for (const sign of [1, -1]) {
      const most = (points: Vec3[]) => points.reduce((m, p) => Math.max(m, p[axis] * sign), -Infinity)
      expect(most(shield)).toBeGreaterThan(most(mirror) + 2)
    }
  })

  test('their axes stand at right angles, and turn without a jump', () => {
    for (const { id, model } of BODIES) {
      if (!model) continue
      for (const date of ['2003-03-03', '2010-01-01', '2022-06-01', '2025-03-03', '2027-06-01']) {
        const t = at(date)
        if (!system.exists(id, t)) continue
        const [x, y, z] = axesOf(id, t, system)
        expect(length(sub(cross(x, y), z)), id).toBeLessThan(1e-9)
        // What keeps one side to Earth turns all the way around in an hour and a half.
        expect(dot(x, axesOf(id, t + (setsOf(id, system) ? 1e-5 : 0.01), system)[0]), id).toBeGreaterThan(0.9999)
      }
    }
  })
})

test('what circles Earth keeps the side to it that it should', () => {
  const t = at('2026-06-01')
  const down = (id: BodyId, when = t) => scale(unit(system.curve(id).position(when)), -1)
  const north = axesOf('earth', t, system)[2]
  for (const id of ['tiangong', 'goes'] as const) expect(dot(axesOf(id, t, system)[2], down(id)), id).toBeCloseTo(1, 9)
  const flight = unit(sub(system.curve('tiangong').position(t + 1e-6), system.curve('tiangong').position(t - 1e-6)))
  expect(dot(axesOf('tiangong', t, system)[0], flight)).toBeGreaterThan(0.99999)
  // The panel of GOES-19 points south, and its boom east, the way it flies.
  const [east, south] = axesOf('goes', t, system)
  expect(dot(south, north)).toBeLessThan(-0.9999)
  expect(dot(east, unit(sub(system.curve('goes').position(t + 1e-4), system.curve('goes').position(t))))).toBeGreaterThan(0.999)
  // Kristall is at -z, and the Shuttle came from below.
  const then = at('1995-11-15')
  expect(dot(axesOf('mir', then, system)[2], down('mir', then))).toBeCloseTo(-1, 9)
  for (const id of ['hubble', 'chandra'] as const) expect(dot(axesOf(id, t, system)[2], unit(scale(system.position(id, t), -1))), id).toBeCloseTo(1, 9)
  // At both ends of the data, there is still a way it flies.
  for (const id of ['tiangong', 'mir'] as const) for (const when of Object.values(system.span(id))) expect(axesOf(id, when, system).flat().every(Number.isFinite), id).toBe(true)
})

test('a card says what is a model, and what is only a point', () => {
  for (const { id, model } of BODIES) {
    if (!isProbe(id)) continue
    const text = noteOf(id, system).map((n) => n.text).join(' ')
    expect(isPoint(id), id).toBe(!model)
    expect(text.includes('far too small to see'), id).toBe(!model)
    expect(/chosen by artists|has no colors|grays are chosen/.test(text), id).toBe(Boolean(model))
    if (!model) continue
    expect(text, id).toMatch(/not real here|is real here, not how|not shown|is not known here/)
    expect(facts(id, (system.span(id).start + system.span(id).end) / 2, system).some((f) => f.source.length && /antenna|Sunshield|boom|wires|shield|panel|mirror/.test(f.label)), id).toBe(true)
    expect(wholeOf(id)).toBeLessThan(info(id).kind.includes('tation') ? 0.07 : 0.02)
  }
})

test('the first view shows all panels, and comes closer once they are gone', () => {
  expect(tallOf('clipper', at('2026-12-28')) * 1000).toBeCloseTo(15.2, 0)
  expect(tallOf('juice', at('2026-12-28')) * 1000).toBeGreaterThan(13)
  expect(tallOf('bepicolombo', at('2021-10-01')) * 1000).toBeGreaterThan(14)
  expect(tallOf('bepicolombo', at('2026-12-28')) * 1000).toBeLessThan(5)
  // Its panels lie across that view.
  expect(tallOf('solarorbiter', at('2026-12-28')) * 1000).toBeCloseTo(8.9, 0)
  expect(tallOf('hera', at('2026-12-28')) * 1000).toBeCloseTo(5.7, 0)
  expect(tallOf('mars', 0)).toBe(0)
})

test('a link can lead to a view of a few meters', () => {
  const view = { mode: 'free' as const, at: 'voyager1' as BodyId, card: 'voyager1' as BodyId, km: 0.0212345, offset: [0.001, -0.002, 0.0005] as Vec3, yaw: 1, pitch: 0.2, t: null, years: null, speed: 1, paused: false, light: null, route: null }
  const back = readView(writeView(view))!
  expect(back.km).toBeCloseTo(view.km, 6)
  back.offset.forEach((x, i) => expect(x).toBeCloseTo(view.offset[i], 6))
})

describe('Tiangong, made from measurements', () => {
  const { parts } = MODELS.tiangong
  const MONTHS = { alone: at('2021-06-01'), ahead: at('2022-08-15'), corner: at('2022-10-15'), both: at('2022-11-02'), whole: at('2023-06-01') }
  /** Corners of what is there at a moment, in meters from the middle of the ball where the modules meet. */
  const there = (t: number, pick: (hinge: HullInfo['parts'][number]['hinge'], look: number) => boolean = () => true) => {
    const shown = partsAt(MODELS.tiangong, t)
    return cornersOf('tiangong', (part, look) => shown[part] && pick(parts[part].hinge, look))
  }
  const ends = (points: Vec3[], axis: number) => [points.reduce((m, p) => Math.min(m, p[axis]), Infinity), points.reduce((m, p) => Math.max(m, p[axis]), -Infinity)]
  const CELLS = lookOf('tiangong', 0.03, 0.03, 0.03)

  test('its modules and wings are as long and wide as published', () => {
    // Lengths and the diameter: https://doi.org/10.34133/space.0035. The white shell stands out by 0.1 m.
    const core = there(MONTHS.alone, (hinge) => !hinge)
    expect(wide(core, 0)).toBeCloseTo(16.6, 1)
    expect(wide(core.filter((p) => p[0] < -12.5), 2)).toBeCloseTo(4.2, 1)
    expect(wide(core.filter((p) => p[0] < -7), 2)).toBeCloseTo(4.4, 1)
    for (const side of [1, -1]) {
      // Only what does not turn, or turns with the axis of the lab and not with its wings.
      const lab = there(MONTHS.whole, (hinge) => !hinge || (!hinge.turn && !hinge.on)).map((p) => p[1] * side).filter((y) => y > 1.4)
      expect(ends(lab.map((y) => [y, 0, 0]), 0)[1] - 1.47).toBeCloseTo(17.9, 1)
    }
    // "Over 55 meters" from tip to tip: https://news.cgtn.com/news/2022-08-17/China-Space-Station-Homegrown-solar-array-powers-nation-s-space-goal-1czLeC36wy4/index.html
    const wings = there(MONTHS.whole, (hinge) => hinge?.turn === 1)
    expect(wide(wings, 0)).toBeCloseTo(55, 1)
    // 110 square meters each there, which the two sheets have if their frames count. The cells alone have a little less.
    const cells = there(MONTHS.whole, (hinge, look) => hinge?.turn === 1 && look === CELLS).filter((p) => p[0] > 0 && p[1] > 0)
    const [near, far] = ends(cells, 0)
    const across = cells.map((p) => p[1] - 18.47)
    const sheet = ends(across.filter((y) => y > 0).map((y) => [y, 0, 0]), 0)
    expect(((far - near) * 2 * (sheet[1] - sheet[0])) / 110).toBeGreaterThan(0.9)
    expect(((far - near) * 2 * (sheet[1] - sheet[0])) / 110).toBeLessThan(1)
    // Those of Tianhe reach 12.6 m from their mount, which is 1.5 m from the axis.
    expect(ends(there(MONTHS.alone, (hinge) => hinge?.turn === 2), 1)[1] - 1.5).toBeCloseTo(12.6, 1)
  })

  test('Wentian came in July 2022 and Mengtian in October, and both moved from the front to a side', () => {
    const count = (t: number) => partsAt(MODELS.tiangong, t).filter(Boolean).length
    expect([MONTHS.alone, MONTHS.ahead, MONTHS.corner, MONTHS.both, MONTHS.whole].map(count)).toEqual([2, 5, 5, 8, 8])
    /** How far it reaches ahead, to port, and to starboard, without its wings. */
    const reach = (t: number) => { const hull = there(t, (hinge) => !hinge); return [ends(hull, 0)[1], -ends(hull, 1)[0], ends(hull, 1)[1]] }
    const long = [MONTHS.alone, MONTHS.ahead, MONTHS.corner, MONTHS.both, MONTHS.whole].map((t) => reach(t).map((m) => m > 10))
    expect(long).toEqual([[false, false, false], [true, false, false], [false, false, true], [true, false, true], [false, true, true]])
    // The door that only Mengtian has lies on the side where the station flies.
    expect(ends(there(MONTHS.whole, (hinge) => !hinge).filter((p) => p[1] < -5), 0)[1]).toBeCloseTo(3.2, 1)
    // The hours: 3:13 on July 25, 12:44 on September 30, 4:27 on November 1, and 9:32 on November 3, in Beijing.
    for (const hour of ['2022-07-24T19:13Z', '2022-09-30T04:44Z', '2022-10-31T20:27Z', '2022-11-03T01:32Z']) {
      const [before, after] = [-1, 1].map((minutes) => partsAt(MODELS.tiangong, at(hour) + minutes / 1440).join())
      expect(before, hour).not.toBe(after)
    }
  })

  test('its wings turn to the Sun', () => {
    const DEGREES = 180 / Math.PI
    /** The rule that scripts/tiangong.ts gives for its five joints. */
    const bend = ([x, y, z]: Vec3) => [Math.atan2(x, -z), Math.asin(y), Math.atan2(x, -z), Math.atan2(y, -z), Math.asin(x)].map((angle) => Math.round(angle * DEGREES))
    const { nets, look } = hulls.tiangong
    for (const way of [[0, 0, -1], [1, 0, 0], [-1, 0.2, 0.1], [0.3, 0.6, -0.5], [-0.4, -0.7, 0.9], [0.8, -0.3, 0.6], [0.1, 0.95, 0.2], [0, 0, 1]] as Vec3[]) {
      const sun = unit(way)
      const { normal } = bent(hulls.tiangong, nets, MODELS.tiangong, bend(sun))
      parts.forEach(({ hinge }, i) => {
        if (!hinge?.turn || hinge.turn === 3) return
        // The cells look out of one side of the sheets, and all of them the same way.
        const cells = Array.from(nets[i]).filter((c) => look[c] === CELLS)
        const facing = cells.map((c) => [0, 1, 2].map((k) => normal[c * 3 + k]) as Vec3)
        expect(facing.length).toBeGreaterThan(0)
        // Those of Tianhe have one axis, and come as close as it lets them.
        const best = hinge.turn === 2 ? Math.hypot(sun[0], sun[2]) : 1
        for (const n of facing) expect(dot(unit(n), sun), `${way} ${hinge.turn}`).toBeGreaterThan(best * Math.cos(2 / DEGREES))
      })
    }
    // The first joint turns them from space toward where the station flies, and the second toward starboard.
    const turned = (angles: number[], turn: number) => {
      const { normal } = bent(hulls.tiangong, nets, MODELS.tiangong, angles)
      const c = Array.from(nets[parts.findIndex((p) => p.hinge?.turn === turn)]).find((k) => look[k] === CELLS)!
      return [0, 1, 2].map((k) => Math.round(normal[c * 3 + k] / 127) + 0)
    }
    expect(turned([0, 0, 0, 0, 0], 1)).toEqual([0, 0, -1])
    expect(turned([90, 0, 0, 0, 0], 1)).toEqual([1, 0, 0])
    expect(turned([0, 90, 0, 0, 0], 1)).toEqual([0, 1, 0])
    expect(turned([0, 0, 90, 0, 0], 2)).toEqual([1, 0, 0])
    expect(turned([0, 0, 0, 90, 0], 4)).toEqual([0, 1, 0])
    expect(turned([0, 0, 0, 0, 90], 4)).toEqual([1, 0, 0])
  })
})

describe('the International Space Station up close', () => {
  const iss = MODELS.iss
  const now = '2026-12-28'
  /** The corners of what is there on a day, in its own axes: x to where it flies, y starboard, z to Earth. In meters, from the middle of its truss. */
  const corners = (date: string, bend = [0, 0, 0], pick: (part: number) => boolean = () => true) => {
    const { position } = bent(hulls.iss, hulls.iss.nets, iss, bend)
    const there = partsAt(iss, at(date))
    return hulls.iss.nets.flatMap((net, i) => (there[i] && pick(i) ? Array.from(net, (c) => [0, 1, 2].map((k) => position[c * 3 + k] * iss.step * 1000 + [-4, 0, 3][k]) as Vec3) : []))
  }
  /** What came on a day, and is still in its first place. */
  const came = (day: string) => (part: number) => iss.parts[part].from !== undefined && Math.abs(iss.parts[part].from! - at(`${day}T12:00Z`)) < 1e-6
  /** Which part of the picture the first corner of a triangle shows, in pixels of 2048. */
  const spot = (c: number) => [0, 1].map((k) => hulls.iss.uv[c * 2 + k] / 2)
  /** The dark side of the cloths with the cells, and of the arrays that rolled out later. */
  const OLD = (c: number) => { const [u, v] = spot(c); return u < 225 && v > 515 && v < 1020 }
  const ROLLED = (c: number) => { const [u, v] = spot(c); return u > 1536 && u < 1705 && v > 1668 && v < 1793 }
  /** How the cells of a part face, on average. */
  const faces = (part: number, bend: number[], pick: (c: number) => boolean) => {
    const { position } = bent(hulls.iss, hulls.iss.nets, iss, bend)
    const net = hulls.iss.nets[part]
    let sum: Vec3 = [0, 0, 0]
    for (let i = 0; i < net.length; i += 3) {
      if (![0, 1, 2].every((k) => pick(net[i + k]))) continue
      const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((n) => position[net[i + k] * 3 + n]) as Vec3)
      sum = add(sum, cross(sub(b, a), sub(c, a)))
    }
    return sum
  }
  const wings = iss.parts.flatMap((p, i) => (p.hinge?.turn === 1 && p.until === undefined ? [i] : []))
  const old = wings.filter((i) => length(faces(i, [0, 0, 0], OLD)) > 0)
  const rolled = wings.filter((i) => length(faces(i, [0, 0, 0], ROLLED)) > 0)
  /** The angles for a direction to the Sun, as src/rotation.ts has to count them. */
  const angles = ([x, y, z]: Vec3) => [(Math.atan2(x, -z) * 180) / Math.PI, (Math.asin(y / length([x, y, z])) * 180) / Math.PI, 0]

  test('it has its true size, and so do its parts', () => {
    const near = (is: number, published: number, off = 0.03) => expect(Math.abs(is / published - 1), `${is} m, not ${published} m`).toBeLessThan(off)
    // From tip to tip, 109 m, and 73 m across two arrays: https://www.nasa.gov/international-space-station/space-station-facts-and-figures/
    near(wide(corners(now), 1), 109)
    near(wide(corners(now, [0, 0, 0], (i) => old.includes(i)), 0), 73)
    // One large array, 35.1 by 11.6 m: https://spacefacts.de/mission/english/sts-119.htm
    near(wide(corners(now, [0, 0, 0], (i) => i === old[0]), 0), 35.1)
    near(wide(corners(now, [0, 0, 0], (i) => i === old[0]), 1), 11.6)
    // The modules: https://www.nasa.gov/wp-content/uploads/2017/09/np-2015-05-022-jsc-iss-guide-2015-update-111015-508c.pdf
    near(wide(corners('1998-11-25').filter(([x]) => x < -9), 0), 12.99)
    near(wide(corners('2000-08-01', [0, 0, 0], came('2000-07-26')), 1), 29.7)
    near(wide(corners('2011-03-02', [0, 0, 0], came('2011-03-01')), 2), 6.67, 0.05)
    // The panels of Zarya are folded in the file, and unfolded here. They reached almost 24.4 m: https://www.space.com/4420-space-station-primed-unfold-radiators.html
    near(wide(corners('1998-11-25'), 1), 24.4)
    // The rigid part between two ports of Harmony and Tranquility, 4.3 m wide
    near(wide(corners('2010-02-13', [0, 0, 0], came('2010-02-12')).filter(([, y]) => y > -7 && y < -4), 0), 4.3, 0.07)
    // A white radiator, 23.3 m by 3.4 m, three on each side: https://www.nasa.gov/wp-content/uploads/2021/02/473486main_iss_atcs_overview.pdf
    near(wide(corners('2007-11-20', [0, 0, 0], came('2002-10-10')).filter(([x]) => x < 0), 0), 23.3)
  })

  test('its parts are on the right side', () => {
    const mean = (day: string, axis: number, date = now) => { const all = corners(date, [0, 0, 0], came(day)); return all.reduce((sum, p) => sum + p[axis], 0) / all.length }
    // Zvezda is behind, Harmony in front, Columbus starboard, Kibo port, Prichal toward Earth, and Poisk away from it.
    expect(mean('2000-07-26', 0)).toBeLessThan(-25)
    expect(mean('2007-11-14', 0)).toBeGreaterThan(8)
    expect(mean('2008-02-11', 1)).toBeGreaterThan(5)
    expect(mean('2008-06-03', 1)).toBeLessThan(-5)
    expect(mean('2021-11-26', 2)).toBeGreaterThan(18)
    expect(mean('2009-11-12', 2)).toBeLessThan(2)
  })

  test('all large arrays look at the Sun, wherever it is', () => {
    expect(old.length).toBe(8)
    expect(rolled.length).toBe(8)
    for (const sun of [[0, 0, -1], [1, 0, 0], [-1, 0, 0], [0.3, 0.5, -0.8], [-0.7, -0.6, 0.3], [0.2, 0.9, 0.1], [0.5, -0.4, 0.8], [-0.1, 0.02, 1]] as Vec3[]) {
      const to = unit(sun)
      for (const i of old) expect(dot(unit(faces(i, angles(to), OLD)), to), `${sun}, part ${i}`).toBeGreaterThan(Math.cos((2 * Math.PI) / 180))
      // Those stand 10° from the ones behind them: https://en.wikipedia.org/wiki/Roll_Out_Solar_Array
      for (const i of rolled) expect(dot(unit(faces(i, angles(to), ROLLED)), to), `${sun}, part ${i}`).toBeGreaterThan(Math.cos((12 * Math.PI) / 180))
    }
    // On top of the station, they could turn around one axis alone.
    const first = iss.parts.flatMap((p, i) => (p.hinge && !p.hinge.turn && p.until && length(faces(i, [0, 0, 0], OLD)) > 0 ? [i] : []))
    expect(first.length).toBe(2)
    for (const i of first) for (const sun of [[0, 0, -1], [1, 0, 0], [-0.6, 0, 0.8]] as Vec3[]) expect(dot(unit(faces(i, angles(sun), OLD)), sun)).toBeGreaterThan(Math.cos((2 * Math.PI) / 180))
  })

  test('its white radiators can stand with their edge to the Sun', () => {
    const panels = iss.parts.flatMap((p, i) => (p.hinge?.turn === 2 ? [i] : []))
    // The end of a radiator, from the joint. 0 is straight back, and more turns it away from Earth.
    const end = (gamma: number) => {
      const all = corners(now, [0, 0, gamma], (i) => panels.includes(i)).map((p) => sub(p, [-6.775, p[1], 0]))
      return unit(all.reduce((a, b) => (length(b) > length(a) ? b : a)))
    }
    for (const [gamma, x, z] of [[0, -1, 0], [90, 0, -1], [-90, 0, 1], [30, -0.866, -0.5]]) {
      expect(end(gamma)[0], `${gamma}`).toBeCloseTo(x, 1)
      expect(end(gamma)[2], `${gamma}`).toBeCloseTo(z, 1)
    }
  })

  test('it grows as it did', () => {
    const reach = (date: string, axis: number, sign: 1 | -1) => corners(date).reduce((m, p) => Math.max(m, p[axis] * sign), -Infinity)
    const count = (date: string) => corners(date).length / 3
    const days = ['1998-11-25', '1998-12-10', '2000-08-01', '2001-03-01', '2003-01-01', '2006-10-01', '2007-07-01', '2009-06-01', '2012-01-01', '2022-01-01', now]
    days.slice(1).forEach((day, i) => expect(count(day), day).toBeGreaterThan(count(days[i])))
    expect(count('1998-11-19')).toBe(0)
    // Zarya's panels were folded, which made room for the radiators.
    const zarya = (date: string) => corners(date, [0, 0, 0], (i) => iss.parts[i].from! < at('1998-11-21') || came('2007-09-28')(i)).reduce((m, p) => Math.max(m, p[1]), 0)
    expect(zarya('2007-09-01')).toBeGreaterThan(12)
    expect(zarya('2007-10-05')).toBeLessThan(6)
    // P6 stood on top with its arrays from December 2000 on. One was folded in December 2006, the other in June 2007, and since fall 2007 all of it is at the port end.
    const top = (date: string) => corners(date).filter(([, , z]) => z < -10)
    expect(top('2000-11-30').length).toBe(0)
    expect(Math.round(wide(top('2003-01-01'), 1))).toBeCloseTo(73, -1)
    expect(top('2007-03-01').reduce((m, p) => Math.min(m, p[1]), 0)).toBeGreaterThan(-6)
    expect(top('2007-03-01').reduce((m, p) => Math.max(m, p[1]), 0)).toBeGreaterThan(35)
    expect(wide(top('2007-08-01'), 1)).toBeLessThan(10)
    expect(top('2007-11-10').length).toBe(0)
    expect(reach('2007-10-01', 1, -1)).toBeLessThan(40)
    expect(reach('2007-11-10', 1, -1)).toBeGreaterThan(53)
    // The front was Unity, then Destiny, then Harmony, each with the same adapter on it.
    const front = (date: string) => corners(date, [0, 0, 0], (i) => !iss.parts[i].hinge).filter(([, y, z]) => Math.abs(y) < 1.5 && z > 3.4 && z < 6.6).reduce((m, p) => Math.max(m, p[0]), -Infinity)
    expect(front('2000-12-20')).toBeCloseTo(0.4, 0)
    expect(front('2001-02-20')).toBeCloseTo(9, 0)
    expect(front('2007-12-01')).toBeCloseTo(15.7, 0)
    // Leonardo hung below Unity until May 2015, and is in front of Tranquility since.
    expect(wide(corners('2015-05-01', [0, 0, 0], came('2011-03-01')), 2)).toBeGreaterThan(6)
    expect(wide(corners('2015-06-01', [0, 0, 0], came('2015-05-27')), 0)).toBeGreaterThan(6)
    expect(corners('2015-06-01', [0, 0, 0], came('2011-03-01')).length).toBe(0)
    // The arrays that rolled out.
    const out = (date: string) => rolled.filter((i) => partsAt(iss, at(date))[i]).length
    expect(['2021-06-01', '2021-07-01', '2022-12-10', '2023-01-01', '2023-07-01', '2026-11-01', now].map(out)).toEqual([0, 2, 3, 4, 6, 7, 8])
  })
})

test('turning again writes only the corners of what can turn, and ends the same', () => {
  for (const id of ids) {
    const hull = hulls[id]
    const { parts } = MODELS[id]
    const bend = parts.some((p) => p.hinge?.turn !== undefined || p.hinge?.on) ? [20, -31, 47, 12, 5] : 20
    const fresh = bent(hull, hull.nets, MODELS[id], bend)
    const kept = bent(hull, hull.nets, MODELS[id], typeof bend === 'number' ? -70 : bend.map((x) => x - 90))
    const again = bent(hull, hull.nets, MODELS[id], bend, kept)
    expect(again.position, id).toBe(kept.position)
    expect(Buffer.compare(Buffer.from(again.position.buffer), Buffer.from(fresh.position.buffer)), id).toBe(0)
    expect(Buffer.compare(Buffer.from(again.normal.buffer), Buffer.from(fresh.normal.buffer)), id).toBe(0)
    // What is sent again holds every corner that has moved.
    const moved = new Set<number>()
    fresh.position.forEach((x, i) => { if (x !== hull.position[i]) moved.add(Math.floor(i / 3)) })
    const ranges = movable(hull.nets, MODELS[id])
    expect(ranges.length > 0, id).toBe(parts.some((p) => p.hinge))
    for (const c of moved) if (!ranges.some(([from, count]) => c >= from && c < from + count)) throw new Error(`${id}: corner ${c} is not sent`)
    expect(ranges.reduce((sum, [, count]) => sum + count, 0), id).toBeLessThan(hull.position.length / 3)
  }
})
