/** The center of the Milky Way: the black hole, and the stars around it whose orbits are known well enough. */
import { writeFile } from 'node:fs/promises'
import { cross } from '../src/elements.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { CENTER, CENTER_PARSECS, GALACTIC } from '../src/galactic.ts'
import { AU_KM, C_KM_S, add, length, scale, sub, unit } from '../src/system.ts'
import { paper } from './download.ts'
import { apart, ellipse, skyAt, type Entry } from './pairs.ts'

/** GRAVITY collaboration 2024, https://arxiv.org/abs/2409.12261, table B.1. Solar masses. */
const MASS = 4.2996e6
const GM_SUN = 132712440041.279
/** From there too: parsecs that its distance may be off by. The other 33 are what the instrument adds, from table 1 of Event Horizon Telescope 2022. */
const OFF = Math.hypot(8.6, 33)
/** Event Horizon Telescope 2022, https://arxiv.org/abs/2311.08680, table 1: a ring this many millionths of an arcsecond wide. */
const RING = 51.8
/** How the gas around it turns, from flares that circle in it: tilt and node in degrees, like those of the stars. GRAVITY 2023, https://arxiv.org/abs/2307.11821, table 2. They give or take 4.6 and 24. */
const GAS = [154.9, 177.3] as const
/** Reid & Brunthaler 2020, https://arxiv.org/abs/2001.04386: thousandths of an arcsecond each year, along the galaxy and north. */
const DRIFT = [-6.411, -0.219]
/** Reid et al. 2019, https://arxiv.org/abs/1910.03357: the Sun comes closer to the center by this many km/s. */
const INWARD = 10.6
/** Where it is in the sky of J2000, degrees, from Reid & Brunthaler 2020. */
const SKY = [266.416837, -29.007811] as const
const YEAR = 365.25
/** Two papers may place a star this far apart at any time between 1950 and 2100, as a share of half the length of its orbit. */
const AGREE = 0.25

type Orbit = Entry['orbit']
const arcseconds = (parsecs: number) => (AU_KM * parsecs)
const gm = MASS * GM_SUN
/** Years for one orbit, from half its length in arcseconds, by Kepler's third law. */
const yearsOf = (size: number) => (2 * Math.PI * Math.sqrt((size * arcseconds(CENTER_PARSECS)) ** 3 / gm)) / 86400 / YEAR
const sizeOf = (years: number) => yearsOf(1) ** (-2 / 3) * years ** (2 / 3)
const orbit = (size: number, e: number, tilt: number, node: number, angle: number, closest: number, years = yearsOf(size)): Orbit => [years, size, tilt, node, closest, e, angle]

/** Half the length in arcseconds, e, tilt, node, angle of the closest point, and the year when it is there: GRAVITY 2024, table B.1, then GRAVITY 2022, https://arxiv.org/abs/2112.07478, table B.1. The last number is the year for which these angles hold. */
const FOUR: Record<string, [newer: Orbit, older: Orbit, year: number]> = {
  S2: [orbit(0.12502, 0.88444, 134.67, 228.21, 66.279, 2018.3789), orbit(0.12495, 0.88441, 134.7, 228.19, 66.25, 2018.3789), 2010.35],
  S29: [orbit(0.39025, 0.9688, 144.24, 4.9259, 203.68, 2021.4102), orbit(0.3975, 0.9693, 144.37, 7, 205.79, 2021.4104), 1977],
  S38: [orbit(0.14249, 0.81807, 168.69, 122.43, 40.065, 2022.6843), orbit(0.14254, 0.8145, 166.65, 109.45, 27.17, 2022.7044), 2000],
  S55: [orbit(0.10424, 0.7298, 159.59, 319.43, 327.77, 2009.4738), orbit(0.1044, 0.7267, 158.52, 314.94, 322.78, 2021.694), 2012],
}
/** The names of these four at the Keck telescope. */
const NAMES: Record<string, string> = { S2: 'S0-2', S38: 'S0-38', S55: 'S0-102' }
const COLUMNS = ['a', 'e', 'i', 'Omega', 'w']
const read = ([a, e, i, node, angle, years, closest]: string[]) => orbit(+a, +e, +i, +node, +angle, +closest, +years)
/** von Fellenberg et al. 2022, https://arxiv.org/abs/2205.07595, whose table rounds the sizes so much that they are up to 4% off. The periods say them better. And Gillessen et al. 2017, https://arxiv.org/abs/1611.09144. */
const newer = new Map((await paper('J/ApJ/932/L6/table4', ['MPE', 'UCLA', ...COLUMNS, 'Per', 't0'])).map(([name, also, , ...row]) => [name, { also, orbit: read([String(sizeOf(+row[4])), ...row]) }]))
const older = new Map((await paper('J/ApJ/837/30/table3', ['Star', ...COLUMNS, 'Per', 'Tp'])).filter((row) => row[6]).map(([name, ...row]) => [name, read(row)]))

const sky = skyAt(...SKY)
/** The farthest that two orbits put a star apart, as a share of half the length of the first. Every other day, because S2 passes the black hole within weeks. */
function between(a: Orbit, b: Orbit) {
  let most = 0
  for (let year = 1950; year <= 2100; year += 0.005) most = Math.max(most, length(sub(apart(a, year), apart(b, year))))
  return most / a[1]
}
const all = [...Object.entries(FOUR).map(([name, [a, b, year]]) => ({ name, also: NAMES[name], a, b, year, from: ['centerOrbits', 'centerOrbits2022'] })),
  ...[...newer].filter(([name]) => !(name in FOUR) && older.has(name)).map(([name, { also, orbit: a }]) => ({ name, also, a, b: older.get(name)!, year: 2010, from: ['youngOrbits', 'olderOrbits'] }))]
const good = all.filter(({ a, b }) => between(a, b) < AGREE).sort((p, q) => p.a[0] - q.a[0])

const horizon = (2 * gm) / C_KM_S ** 2
const axis = unit(cross(...(ellipse([1, 1, ...GAS, 0, 0, 0], sky, CENTER_PARSECS) as [Vec3, Vec3])))
const wide = arcseconds(CENTER_PARSECS) * RING * 1e-6
const across = (arcseconds(CENTER_PARSECS) / 1000) / (YEAR * 86400)
const pace: Vec3 = add(add(scale(GALACTIC[1], DRIFT[0] * across), scale(GALACTIC[2], DRIFT[1] * across)), scale(unit(CENTER), -INWARD))
const whole = (x: number, digits: number) => Number(x.toPrecision(digits))
await writeFile('src/data/center.json', `${JSON.stringify({
  place: CENTER.map((x) => whole(x, 12)), pace: pace.map((x) => whole(x, 5)), error: whole(OFF / CENTER_PARSECS, 2), suns: MASS, gm: whole(gm, 6), horizonKm: whole(horizon, 5), ringKm: whole(wide / 2, 4), axis: axis.map((x) => whole(x, 5)),
  stars: [],
}).replace('"stars":[]', `"stars":[\n${good.map(({ name, also, a, b, year, from }) => {
  const [close, ahead] = ellipse(a, sky, CENTER_PARSECS)
  const days = a[0] * YEAR
  // By the theory of relativity, the ellipse turns a little with every round. GRAVITY has measured that for S2.
  const turn = (6 * Math.PI * gm) / (C_KM_S ** 2 * a[1] * arcseconds(CENTER_PARSECS) * (1 - a[5] ** 2)) / days
  return JSON.stringify({ id: name.toLowerCase(), name, ...(also && { also }), close, ahead, e: a[5], days: whole(days, 7), start: whole((a[4] - 2000) * YEAR, 8), turn: whole(turn, 4), since: whole((year - 2000) * YEAR, 6), off: whole(between(a, b) * a[1] * arcseconds(CENTER_PARSECS), 2), from })
}).join(',\n')}\n]`)}\n`)
console.log(`${good.length} of ${all.length}:`, good.map(({ name, a, b }) => `${name} ${a[0].toFixed(1)} years ${(between(a, b) * 100).toFixed(0)}%`).join(', '))
console.log('left out:', all.filter((x) => !good.includes(x)).map(({ name, a, b }) => `${name} ${(between(a, b) * 100).toFixed(0)}%`).join(', '))
console.log({ horizon, ring: wide / 2, speed: length(pace) })
