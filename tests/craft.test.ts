import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { BODIES, isProbe, type BodyId, type ModelId } from '../src/bodies.ts'
import models from '../src/data/craft.json'
import type { Vec3 } from '../src/ephemeris.ts'
import { facts, noteOf } from '../src/facts.ts'
import { bent, partsAt, readHull, type HullInfo } from '../src/hull.ts'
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
    ['juice', '2024-08-20', 'sun'], ['juice', '2026-04-01', 'earth'], ['juice', '2026-12-28', 'sun'], ['bepicolombo', '2021-10-01', 'sun'], ['dart', '2022-03-04', 'sun'],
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
        expect(dot(x, axesOf(id, t + 0.01, system)[0]), id).toBeGreaterThan(0.9999)
      }
    }
  })
})

test('a card says what is a model, and what is only a point', () => {
  for (const { id, model } of BODIES) {
    if (!isProbe(id)) continue
    const text = noteOf(id, system).map((n) => n.text).join(' ')
    expect(isPoint(id), id).toBe(!model)
    expect(text.includes('far too small to see'), id).toBe(!model)
    expect(/chosen by artists|has no colors/.test(text), id).toBe(Boolean(model))
    if (!model) continue
    expect(text, id).toMatch(/not real here|is real here, not how|not shown|is not known here/)
    expect(facts(id, (system.span(id).start + system.span(id).end) / 2, system).some((f) => f.source.length && /antenna|Sunshield|boom|wires|shield|panel/.test(f.label)), id).toBe(true)
    expect(wholeOf(id)).toBeLessThan(0.02)
  }
})

test('the first view shows all panels, and comes closer once they are gone', () => {
  expect(tallOf('clipper', at('2026-12-28')) * 1000).toBeCloseTo(15.2, 0)
  expect(tallOf('juice', at('2026-12-28')) * 1000).toBeGreaterThan(13)
  expect(tallOf('bepicolombo', at('2021-10-01')) * 1000).toBeGreaterThan(14)
  expect(tallOf('bepicolombo', at('2026-12-28')) * 1000).toBeLessThan(5)
  expect(tallOf('mars', 0)).toBe(0)
})

test('a link can lead to a view of a few meters', () => {
  const view = { mode: 'free' as const, at: 'voyager1' as BodyId, card: 'voyager1' as BodyId, km: 0.0212345, offset: [0.001, -0.002, 0.0005] as Vec3, yaw: 1, pitch: 0.2, t: null, speed: 1, paused: false, light: null }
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
