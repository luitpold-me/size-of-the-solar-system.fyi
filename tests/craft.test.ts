import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { BODIES, isProbe, type BodyId, type ModelId } from '../src/bodies.ts'
import models from '../src/data/craft.json'
import type { Vec3 } from '../src/ephemeris.ts'
import { facts, noteOf } from '../src/facts.ts'
import { partsAt, readHull, type HullInfo } from '../src/hull.ts'
import { axesOf } from '../src/rotation.ts'
import { readView, writeView } from '../src/share.ts'
import { cross } from '../src/elements.ts'
import { dot, isPoint, length, sub, unit, wholeOf } from '../src/system.ts'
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
    let [far, crooked] = [0, 0]
    for (let i = 0; i < corners * 3; i += 3) {
      far = Math.max(far, Math.hypot(position[i], position[i + 1], position[i + 2]) * step)
      if (Math.abs(Math.hypot(normal[i], normal[i + 1], normal[i + 2]) / 127 - 1) > 0.02) crooked++
    }
    expect(far / reach).toBeCloseTo(1, 3)
    // A few triangles of the models have no area, and so no direction.
    expect(crooked / corners).toBeLessThan(0.001)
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
    // The probe of Galileo: https://science.nasa.gov/mission/galileo/. This one is the farthest off.
    const dropped = MODELS.galileo.parts.map((p) => p.until! > at('1995-01-01'))
    expect(wide(cornersOf('galileo', (part) => dropped[part]), 0) / 1.27).toBeCloseTo(1.16, 1)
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
    const reach = (part: number) => [1, -1].map((sign) => cornersOf('galileo', (p) => p === part).reduce((m, p) => Math.max(m, p[0] * sign), 0))
    expect(reach(folded)[0]).toBeCloseTo(reach(folded)[1], 1)
    expect(reach(stuck)[0]).toBeGreaterThan(2 * reach(stuck)[1])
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
    ['junocraft', '2011-09-01', 'sun'], ['junocraft', '2012-09-01', 'earth'], ['junocraft', '2013-10-09', 'sun'], ['junocraft', '2020-01-01', 'earth'],
  ]
  test.each(ANTENNA)('the antenna of %s on %s points to %s', (id, date, to) => {
    const t = at(date)
    expect(dot(axesOf(id, t, system)[2], toward(id, to, t))).toBeCloseTo(1, 12)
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
      for (const date of ['2003-03-03', '2010-01-01', '2022-06-01']) {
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
    expect(text.includes('chosen by artists'), id).toBe(Boolean(model))
    if (!model) continue
    expect(text, id).toMatch(/Only the direction of the antenna is real|is looking at is not shown/)
    expect(facts(id, at('2003-03-03') < system.span(id).start ? at('2023-03-03') : at('2003-03-03'), system).some((f) => f.source.length && /antenna|Sunshield|boom|Wires/.test(f.label)), id).toBe(true)
    expect(wholeOf(id)).toBeLessThan(0.02)
  }
})

test('a link can lead to a view of a few meters', () => {
  const view = { mode: 'free' as const, at: 'voyager1' as BodyId, card: 'voyager1' as BodyId, km: 0.0212345, offset: [0.001, -0.002, 0.0005] as Vec3, yaw: 1, pitch: 0.2, t: null, speed: 1, paused: false, light: null }
  const back = readView(writeView(view))!
  expect(back.km).toBeCloseTo(view.km, 6)
  back.offset.forEach((x, i) => expect(x).toBeCloseTo(view.offset[i], 6))
})
