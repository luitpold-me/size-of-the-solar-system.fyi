import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import near from '../src/data/near.json'
import orbiters from '../src/data/orbiters.json'
import { orbitersAt } from '../src/orbiters.ts'
import { COARSE, KEYS, packColumn, packSwarm, readColumn, readSwarm, type ElementSet } from '../src/set-files.ts'
import { recordOf, stateAt, toEcliptic } from '../src/sets.ts'
import { drift } from '../src/swarm.ts'
import { AU_KM, length, physical, sub } from '../src/system.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { fromUnix } from '../src/time.ts'

const file = new Uint8Array(gunzipSync(readFileSync('src/data/satellites.bin'))).buffer
const swarm = readSwarm(file)

test('whole numbers come back from their packed form, however far apart they are', () => {
  const values = [0, -1, 1, 2 ** 31 - 1, -(2 ** 31) + 1, 0, 12345678, -987654321]
  expect([...readColumn(packColumn(values), values.length)]).toEqual(values)
  expect(() => packColumn([2 ** 31])).toThrow()
  expect(() => packColumn([NaN])).toThrow()
})

describe('the list of satellites', () => {
  test('has thousands of them, each with a number, a name, and an orbit that can be', () => {
    const { numbers, names, launches, sets } = swarm
    expect(sets.length).toBeGreaterThan(10000)
    expect(orbiters.active).toBe(sets.length + near.filter(({ id }) => id !== 'mir@earth').length)
    expect(new Set(numbers).size).toBe(sets.length)
    for (const list of [numbers, names, launches]) expect(list.length).toBe(sets.length)
    names.forEach((name, i) => expect(name.trim(), String(numbers[i])).not.toBe(''))
    expect(launches.filter((x) => !/^\d{4}-\d{3}[A-Z]+$/.test(x)).length / launches.length).toBeLessThan(0.01)
    // Those with a card are not in it, or they would be there twice.
    for (const number of [25544, 20580, 48274, 60133, 25867]) expect(numbers).not.toContain(number)
    // One of the oldest that still work: AO-7, up since 1974.
    expect(names[numbers.indexOf(7530)]).toMatch(/OSCAR 7|AO-7/)
    expect(launches[numbers.indexOf(7530)]).toBe('1974-089B')
  })

  test('comes back from its packed form', () => {
    const some = { ...swarm, numbers: swarm.numbers.slice(0, 50), names: swarm.names.slice(0, 50), launches: swarm.launches.slice(0, 50), sets: swarm.sets.slice(0, 50) }
    const back = readSwarm(packSwarm(some).buffer)
    expect(back).toEqual(some)
    expect(() => readSwarm(packSwarm({ ...some, names: some.names.slice(1) }).buffer)).toThrow()
  })

  test('almost all of them are above the ground, and no farther than they should be', () => {
    const t = fromUnix(swarm.made)
    const [wide] = physical('earth')!.radii!
    let [low, high, lost] = [0, 0, 0]
    for (const set of swarm.sets) {
      const state = stateAt(recordOf(set), (t - set.epoch) * 1440)
      if (!state) { lost++; continue }
      const km = length(state.place) - wide
      if (km < 120) lost++
      else if (km < 2000) low++
      else high++
    }
    console.log(`${low} below 2,000 km, ${high} above, ${lost} lost`)
    expect(lost / swarm.sets.length).toBeLessThan(0.002)
    expect(low).toBeGreaterThan(high * 5)
    // In 2023, the Union of Concerned Scientists counted 792 up there, https://www.ucs.org/resources/satellite-database
    expect(Math.abs(high - 792)).toBeLessThan(100)
  })
})

test('between two steps, an ellipse keeps every satellite where the model has it', () => {
  // Half a step of five minutes, in the units of the dots. The limit is far less than a pixel of any view in which they show.
  const HALF = 150 / 86400
  const gm = (physical('earth')!.gm! * 86400 ** 2) / AU_KM ** 3
  const t = fromUnix(swarm.made)
  let worst = 0
  for (const set of swarm.sets.filter((_, i) => i % 20 === 0)) {
    const at = (when: number) => {
      const state = stateAt(recordOf(set), (when - set.epoch) * 1440)
      return state && { place: toEcliptic(state.place, t), speed: toEcliptic(state.speed, t) }
    }
    const [now, then] = [at(t), at(t + HALF)]
    if (!now || !then) continue
    const s = Float64Array.from([...now.place.map((x) => x / AU_KM), ...now.speed.map((x) => (x * 86400) / AU_KM)])
    drift(s, 0, HALF, gm)
    worst = Math.max(worst, length(sub([...s.subarray(0, 3)].map((x) => x * AU_KM) as Vec3, then.place)))
  }
  console.log(`off by up to ${worst.toFixed(2)} km`)
  expect(worst).toBeLessThan(0.3)
})

test('coarser steps move a satellite by less than 100 m', () => {
  const t = fromUnix(swarm.made)
  const [fine] = near.map(() => swarm.sets[0])
  for (const key of KEYS.filter((k) => !['from', 'epoch', 'turns'].includes(k))) {
    const moved: ElementSet = { ...fine, [key]: fine[key] + 0.5 / COARSE[key] }
    const [a, b] = [fine, moved].map((set) => stateAt(recordOf(set), (t - set.epoch) * 1440)!.place)
    expect(length(sub(a, b)), key).toBeLessThan(0.1)
  }
})

test('counts what is tracked by date, and says nothing before the first month and after the last', () => {
  const at = (date: string) => orbitersAt(Date.parse(date) / 1000)
  expect(at('1957-10-31')).toBeNull()
  // Sputnik 1 and the stage of its rocket.
  expect(at('1957-11-02')).toEqual({ all: 2, satellites: 1 })
  expect(at('2100-01-01')).toBeNull()
  // In January 2007, a Chinese test left "the most severe orbital debris cloud in history": https://orbitaldebris.jsc.nasa.gov/quarterly-news/
  expect(at('2008-01-01')!.all - at('2007-01-01')!.all).toBeGreaterThan(3000)
  const [all, satellites] = orbiters.months.at(-1)!
  expect(all).toBeGreaterThan(30000)
  expect(satellites).toBeGreaterThan(orbiters.active)
})
