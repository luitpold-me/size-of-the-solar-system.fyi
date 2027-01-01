import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { json2satrec, sgp4 } from 'satellite.js'
import { describe, expect, test } from 'vitest'
import { listOf, liveOf, rowsOf, setOf } from '../scripts/build-satellites.ts'
import near from '../src/data/near.json'
import orbiters from '../src/data/orbiters.json'
import { orbitersAt } from '../src/orbiters.ts'
import { COARSE, KEYS, LIVE, packColumn, packSwarm, readColumn, readSwarm, type ElementSet } from '../src/set-files.ts'
import type { BodyId } from '../src/bodies.ts'
import { absence, facts, noteOf } from '../src/facts.ts'
import { Satellites, isListed } from '../src/satellites.ts'
import type { SolarScene } from '../src/scene.ts'
import { lastsFor, recordOf, stateAt, toEcliptic } from '../src/sets.ts'
import { system } from './data.ts'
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
    expect(orbiters.active).toBe(sets.length)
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

test('rounding the shape and direction of an orbit moves a satellite by less than 100 m', () => {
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

describe('a satellite with a card', () => {
  const all = new Satellites({ add() {} } as unknown as SolarScene, system, () => {})
  ;(all as unknown as { arrived(file: ArrayBuffer): void }).arrived(file)
  const known = (number: number) => all.known(`sat-${number}`)!
  const value = (id: BodyId, label: string, t = all.made) => facts(id, t, system, true).find((f) => f.label === label)?.value

  test('has a place for as long as it says, also if it burns up before two weeks are over', () => {
    const low = swarm.sets.flatMap((set, i) => (lastsFor(set) < 14 ? [swarm.numbers[i]] : []))
    console.log(`${low.length} of them come down within two weeks`)
    expect(low.length).toBeGreaterThan(5)
    for (const number of [...low, ...swarm.numbers.filter((_, i) => i % 400 === 0)]) {
      const id = known(number)
      const { start, end } = system.span(id)
      expect(end - start, id).toBeGreaterThan(0)
      // About eight times per turn, and at both ends.
      const steps = Math.min(2000, Math.ceil((end - start) * 125))
      // One check for all of them, because each of these takes longer than the place itself.
      expect(Array.from({ length: steps + 1 }, (_, i) => start + ((end - start) * i) / steps).filter((t) => !(length(system.position(id, t)) > 0)), id).toEqual([])
      expect(system.exists(id, end + 0.001), id).toBe(false)
      for (const f of facts(id, end, system, true)) expect(f.value, `${id}, ${f.label}`).not.toMatch(/NaN|undefined|Infinity/)
      expect(noteOf(id, system).length, id).toBeGreaterThan(1)
      expect(absence(id, end + 1, system).text, id).toContain('only known here from')
    }
  })

  test('says where it was launched, or what let go of it, and stands above a place only if it does', () => {
    // AO-7, from November 1974, and one of the small ones that came out of the ISS.
    expect(value(known(7530), 'Launched')).toBe('1974, launch 89 of that year')
    const small = swarm.launches.findIndex((x) => /^1998-067/.test(x))
    expect(value(known(swarm.numbers[small]), 'Launched')).toBeUndefined()
    expect(value(known(swarm.numbers[small]), 'Set free from')).toBe('ISS')
    // Once around in a day, but tilted by 60°: its place on the ground draws an eight.
    const tilted = swarm.sets.findIndex(({ turns, tilt }) => Math.abs(turns - 1.0027) < 0.001 && tilt > 20)
    expect(value(known(swarm.numbers[tilted]), 'Stays above the equator at')).toBeUndefined()
    const still = swarm.sets.findIndex(({ turns, tilt }) => Math.abs(turns - 1.00274) < 0.0001 && tilt < 0.1)
    expect(value(known(swarm.numbers[still]), 'Stays above the equator at')).toMatch(/^\d+° (west|east)$/)
  })
  test('is not found by a number that is not in the list', () => {
    for (const link of ['sat-1', 'sat-', 'sat-99999999999', 'hip-7530', 'sat-7530x']) expect(all.known(link)).toBeUndefined()
    expect(['#sat-900', 'sat-900', '#at=sat-900&view=top'].map(isListed)).toEqual([true, true, true])
    expect(['#at=saturn', '#hip-900', 'satellites'].map(isListed)).toEqual([false, false, false])
  })
})

describe('the list from CelesTrak', () => {
  const HEAD = 'OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT'
  // Three lines as they come, for a low, a round, and a long orbit.
  const LINES = [
    'HST,1990-037B,2026-12-27T21:50:09.801024,15.32702628,.00023055,28.4712,194.5596,131.9974,228.0819,0,U,20580,999,81830,.8802766E-4,.3096E-4,0',
    'ISS (ZARYA),1998-067A,2026-12-27T15:16:57.428256,15.50019224,.00065181,51.6323,62.5970,173.8499,186.2571,0,U,25544,999,60174,.99677441E-4,.5241E-4,0',
    'CXO,1999-040B,2026-12-28T10:09:06.327360,0.37806511,.75369086,58.8271,111.6796,308.2154,0.1476,0,U,25867,999,1806,0,.625E-5,0',
  ]
  const made = Date.parse('2026-12-28T12:00:00Z') / 1000
  /** As many satellites as the script asks for, each a little farther along the orbit of the ISS. */
  const many = (count: number) => Array.from({ length: count }, (_, i) => {
    const cells = LINES[1].split(',')
    return [`SAT ${i}`, `2020-${String(i % 900 + 1).padStart(3, '0')}A`, ...cells.slice(2, 8), String((i * 0.03 + 1) % 360), ...cells.slice(9, 11), String(100000 + i), ...cells.slice(12)].join()
  })
  const list = (...lines: string[]) => [HEAD, ...LINES, ...many(10_500), ...lines].join('\r\n')

  test('is read as satellite.js itself reads it', () => {
    for (const row of rowsOf([HEAD, ...LINES].join('\n'))) {
      const own = json2satrec(Object.fromEntries(Object.entries(row).map(([key, x]) => [key, /^[-+.\dE]+$/.test(x) ? Number(x) : x])) as unknown as Parameters<typeof json2satrec>[0])
      const set = setOf(row)
      // Their clock runs in UTC.
      const start = Date.parse(`${row.EPOCH}Z`) / 1000
      for (const hours of [0, 5, 100]) {
        const { x, y, z } = sgp4(own, hours * 60)!.position
        const mine = stateAt(recordOf(set), (fromUnix(start + hours * 3600) - set.epoch) * 1440)!.place
        expect(length(sub(mine, [x, y, z])), `${row.OBJECT_NAME} after ${hours} hours`).toBeLessThan(0.02)
      }
    }
  })

  test('goes on without odd lines, but not with many of them', () => {
    const [clean] = [listOf(list(), made)]
    expect(clean.near.map(([id]) => id).sort()).toEqual(['chandra', 'hubble', 'iss'])
    expect(clean.swarm.sets.length).toBe(10_500)
    const [name, , ...rest] = many(1)[0].split(',')
    const through = many(1)[0].replace(LINES[1].split(',')[4], '.3')
    const odd = listOf(list('"A, B",2020-001A,x', ['', '', ...rest].join().replace('100000', '200000'), through, `${name},2020-001A,soon,${rest.slice(1).join()}`), made).swarm
    expect(odd.sets.length).toBe(10_501)
    const last = odd.numbers.indexOf(200000)
    expect([odd.names[last], odd.launches[last]]).toEqual(['No. 200000', 'unknown'])
    expect(readSwarm(packSwarm(odd).buffer).names).toEqual(odd.names)
    expect(() => listOf(list(...Array.from({ length: 200 }, () => through)), made)).toThrow('make no sense')
    expect(() => listOf([HEAD, ...LINES, ...many(500)].join('\n'), made)).toThrow('Only')
    expect(() => listOf(list(), made + 20 * 86400)).toThrow('days ago')
    // What is docked has the orbit of the station, and is no dot of its own.
    expect(listOf(list(LINES[1].replace('ISS (ZARYA)', 'ISS (UNITY)').replace('25544', '25575')), made).swarm.sets.length).toBe(10_500)
  })

  test('the workflow gets the file that the script reads, and copies the folder that it writes', () => {
    const workflow = readFileSync('.github/workflows/satellites.yml', 'utf8')
    const [, wanted] = /--include='\/([^']+)' --exclude='\*'/.exec(workflow)!
    expect(LIVE.near).toMatch(new RegExp(`^${wanted.replaceAll('.', '\\.').replace('*', '[^/]*')}$`))
    expect(workflow).toContain('--live out --before "$RUNNER_TEMP/there"')
    expect(workflow).toMatch(/ out\/live "/)
    for (const name of Object.values(LIVE)) expect(name).toMatch(/^live\/[^/]+$/)
  })

  test('a damaged file on the server counts as missing', () => {
    const set = setOf(rowsOf([HEAD, LINES[1]].join('\n'))[0])
    const file = { made: made - 86400, sets: { iss: [set] } }
    expect(liveOf(JSON.stringify(file), made)).toEqual(file)
    for (const text of ['', '{"made":', '[]', '{"made":5}', JSON.stringify({ ...file, made: made + 1e6 })]) expect(liveOf(text, made), text).toBeNull()
    expect(liveOf(JSON.stringify({ ...file, sets: { iss: [{ ...set, drag: null }, set], hubble: 5 } }), made)!.sets).toEqual({ iss: [set], hubble: [] })
  })
})
