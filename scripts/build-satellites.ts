/**
 * The orbits of all active satellites, from CelesTrak. It has two uses, and asks for that list once each time:
 *
 * `node scripts/build-satellites.ts` writes what comes with the site: src/data/satellites.bin, and how many objects circled Earth in
 * every month since 1957, src/data/orbiters.json.
 *
 * `node scripts/build-satellites.ts --live out` is for the workflow "Satellites", which runs it every day and copies the folder to the
 * server. It needs no packages. If the server has a file from today, it asks for nothing and writes nothing.
 *
 * CelesTrak renews its lists every two hours, wants each of them asked for only once, and no more questions after an error:
 * https://celestrak.org/usage-policy.php. So nothing is tried again here.
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import ways from '../src/data/near.json' with { type: 'json' }
import { KEYS, LIVE, STEPS, packSwarm, readSwarm, type ElementSet, type NearFile, type Swarm } from '../src/set-files.ts'
import { fromUnix } from '../src/time.ts'

const ORIGIN = 'https://size-of-the-solar-system.fyi/'
const LIST = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv'
const CATALOG = 'https://celestrak.org/pub/satcat.csv'
/** Jonathan McDowell's General Catalog of Artificial Space Objects, CC BY 4.0. */
const PIECES = 'https://planet4589.org/space/gcat/tsv/cat/satcat.tsv'
/** From this day on, new numbers have six digits, and that catalog does not have them. Fragments with such a number count from then on. */
const NEW = '2026-07-11'
/** What has a card, by its number in the catalog. */
const NAMED: Record<string, string> = { 25544: 'iss', 20580: 'hubble', 48274: 'tiangong', 60133: 'goes', 25867: 'chandra' }
/** After so many days, nobody can say where a satellite is, see sets.ts. */
const AHEAD = 14
/** With fewer, something is wrong with the list: there are 17,000 at the end of 2026. */
const LEAST = 10_000
/** For somebody who still has the version before open, the orbits go back so many days more. */
const OVERLAP = 60
/** A file that is younger than this, in hours, is from today. */
const YOUNG = 16

type Row = Record<string, string>
/** One odd line among thousands is left out. With more of them, the whole file is not what it should be. */
const ODD = 0.01
function good<T, U>(all: T[], read: (one: T) => U) {
  const [kept, odd]: [U[], string[]] = [[], []]
  for (const one of all) {
    try {
      kept.push(read(one))
    } catch (error) {
      odd.push(String(error))
    }
  }
  if (odd.length) console.log(`Left out: ${odd.length}, like this: ${odd[0].slice(0, 300)}`)
  if (odd.length > all.length * ODD) throw new Error(`${odd.length} of ${all.length} lines make no sense`)
  return kept
}
export function rowsOf(csv: string): Row[] {
  const [head, ...lines] = csv.trim().split(/\r?\n/).map((line) => line.split(','))
  return good(lines, (cells) => {
    if (cells.length !== head.length) throw new Error(`A line with ${cells.length} instead of ${head.length} values: ${cells.join()}`)
    return Object.fromEntries(head.map((name, i) => [name, cells[i]]))
  })
}

async function ask(url: string, file?: string) {
  if (file) return readFile(file, 'utf8')
  const answer = await fetch(url, { signal: AbortSignal.timeout(120_000) })
  // They ask for every error to be read by somebody.
  if (!answer.ok) throw new Error(`${answer.status} ${answer.statusText} for ${url}: ${(await answer.text()).slice(0, 500)}`)
  return answer.text()
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** From "2007 Jan 11 2226" to "2007-01-11". Some have only a month or a year. */
function dayOf(text: string) {
  const [, year, month, day] = /^(\d{4})(?: ([A-Z][a-z]{2})(?: +(\d{1,2}))?)?/.exec(text) ?? []
  return year && `${year}-${String(month ? MONTHS.indexOf(month) + 1 : 1).padStart(2, '0')}-${(day ?? '1').padStart(2, '0')}`
}

const DEG = Math.PI / 180
/** Half the length of an orbit with one turn a day, km, and the radius of Earth. */
const [DAILY_KM, EARTH_KM] = [42241, 6378]
export function setOf(row: Row): ElementSet {
  const [turns, e, tilt, node, low, mean, drag] = ['MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY', 'BSTAR'].map((key) => Number(row[key]))
  const measured = fromUnix(Date.parse(`${row.EPOCH}Z`) / 1000)
  // As it will be stored. A second is 8 km on a low orbit, so its place moves along by what the moment does.
  const epoch = Math.round(measured * STEPS.epoch) / STEPS.epoch
  if ([turns, e, tilt, node, low, mean, drag, epoch].some((x) => !Number.isFinite(x))) throw new Error(`No orbit in ${JSON.stringify(row)}`)
  if (!(turns > 0.01 && turns < 17.5 && e >= 0 && e < 1 && tilt >= 0 && tilt <= 180)) throw new Error(`An orbit that cannot be: ${JSON.stringify(row)}`)
  // The lowest that anything stays up for days is about 120 km.
  if (DAILY_KM * turns ** (-2 / 3) * (1 - e) < EARTH_KM + 100) throw new Error(`An orbit through the ground: ${JSON.stringify(row)}`)
  return { from: epoch, epoch, turns, ex: e * Math.cos(low * DEG), ey: e * Math.sin(low * DEG), tilt, node, along: (mean + low + (epoch - measured) * turns * 360) % 360, drag }
}

/** Reads and checks the list. Whatever is wrong with it stops here, and the site keeps what it has. */
export function listOf(csv: string, made: number) {
  const rows = rowsOf(csv).sort((a, b) => Number(a.NORAD_CAT_ID) - Number(b.NORAD_CAT_ID))
  if (rows.length < LEAST) throw new Error(`Only ${rows.length} satellites`)
  const today = fromUnix(made)
  const all = good(rows, (row) => ({ row: { ...row, OBJECT_NAME: row.OBJECT_NAME.trim() || `No. ${row.NORAD_CAT_ID}`, OBJECT_ID: row.OBJECT_ID.trim() || 'unknown' } as Row, set: setOf(row) }))
  const late = all.map(({ set }) => today - set.epoch).sort((a, b) => a - b)[all.length >> 1]
  if (!(late > -1 && late < 5)) throw new Error(`Half of them were last measured more than ${late.toFixed(1)} days ago`)
  // Each of them can stop working one day. The others go on.
  const near = Object.entries(NAMED).flatMap(([number, id]) => {
    const found = all.find(({ row }) => row.NORAD_CAT_ID === number)
    if (!found) console.log(`::warning::Without ${id}`)
    return found ? [[id, found.set] as const] : []
  })
  // Between 340 and 460 km, or it is not the ISS, and the list is not what it should be.
  const iss = near.find(([id]) => id === 'iss')?.[1]
  if (iss && !(iss.turns > 15.3 && iss.turns < 15.8)) throw new Error(`The ISS with ${iss.turns} turns a day`)
  // The modules of a station and the ships that are docked to it have its orbit, to the last digit.
  const placeOf = (row: Row) => [row.EPOCH, row.RA_OF_ASC_NODE, row.MEAN_ANOMALY].join()
  const named = new Set(all.filter(({ row }) => NAMED[row.NORAD_CAT_ID]).map(({ row }) => placeOf(row)))
  const rest = all.filter(({ row, set }) => !named.has(placeOf(row)) && today - set.epoch < AHEAD)
  return {
    near,
    swarm: {
      made, numbers: Int32Array.from(rest, ({ row }) => Number(row.NORAD_CAT_ID)), sets: rest.map(({ set }) => set),
      // Line breaks part them, so there can be none in them.
      names: rest.map(({ row }) => row.OBJECT_NAME.replace(/\s+/g, ' ').trim()), launches: rest.map(({ row }) => row.OBJECT_ID.trim()),
    },
  }
}

const option = (name: string) => {
  const at = process.argv.indexOf(name)
  return at < 0 ? undefined : process.argv[at + 1]
}
/** What the server has now. Whatever is damaged there counts as missing, so that it gets replaced. */
export function liveOf(text: string, now: number): NearFile | null {
  try {
    const { made, sets } = JSON.parse(text) as NearFile
    if (!(made <= now)) return null
    const whole = (set: ElementSet) => KEYS.every((key) => Number.isFinite(set?.[key]))
    return { made, sets: Object.fromEntries(Object.entries(sets).map(([id, all]) => [id, Array.isArray(all) ? all.filter(whole) : []])) }
  } catch {
    return null
  }
}
/** The packed list, read again as a browser will do it. */
function packed(swarm: Swarm) {
  const file = packSwarm(swarm)
  const { sets, names } = readSwarm(file.buffer)
  if (sets.length !== swarm.sets.length || names.some((name, i) => name !== swarm.names[i])) throw new Error('The file does not hold what went into it')
  return gzipSync(file, { level: 9 })
}

async function live(out: string, made: number) {
  const before = await fetch(ORIGIN + LIVE.near, { cache: 'no-store', signal: AbortSignal.timeout(60_000) }).then(async (answer) => {
    if (answer.status === 404) return null
    if (!answer.ok) throw new Error(`${answer.status} from the site itself`)
    return liveOf(await answer.text(), made)
  })
  const hours = before ? (made - before.made) / 3600 : Infinity
  if (hours < YOUNG) {
    console.log(`The site has a list from ${hours.toFixed(1)} hours ago. Nothing to do.`)
  } else {
    const { near, swarm } = listOf(await ask(LIST, option('--from')), made)
    // This version of the site has their ways up to its own last measurement. From there on, every day adds one orbit.
    // What is not in the list anymore keeps what it had.
    const today = Object.fromEntries(near)
    const sets = Object.fromEntries(Object.values(NAMED).map((id) => {
      const set = today[id] as ElementSet | undefined
      const { measured, end } = ways.find((way) => way.id === `${id}@earth`)!
      const old = (before?.sets[id] ?? []).filter(({ epoch }) => epoch > (measured ?? end) - OVERLAP && (!set || epoch < set.epoch - 0.01))
      return [id, set ? [...old, set] : old]
    }))
    const file = packed(swarm)
    await mkdir(`${out}/live`, { recursive: true })
    await writeFile(`${out}/${LIVE.satellites}`, file)
    await writeFile(`${out}/${LIVE.near}`, JSON.stringify({ made, sets } satisfies NearFile))
    console.log(`${swarm.sets.length} satellites in ${(file.length / 1024).toFixed(0)} KB, and ${Object.entries(sets).map(([id, all]) => `${id} ${all.length}`).join(', ')}`)
  }
}

async function bundled(made: number) {
  const { swarm } = listOf(await ask(LIST, option('--from')), made)
  const file = packed(swarm)
  await writeFile(new URL('../src/data/satellites.bin', import.meta.url), file)
  // Everything that has ever been cataloged, with the days on which it came and went. For a fragment, CelesTrak has the launch of what it
  // was once a part of, so the thousands from a test in 2007 would have been there since 1999. The other catalog knows when it came off.
  const began = new Map((await ask(PIECES, option('--pieces'))).split('\n').filter((line) => line && !line.startsWith('#')).map((line) => {
    const cells = line.split('\t')
    return [Number(cells[1]), dayOf(cells[9])]
  }))
  const catalog = rowsOf(await ask(CATALOG, option('--catalog'))).filter((row) => row.ORBIT_CENTER === 'EA' && row.LAUNCH_DATE).map((row) => {
    const loose = row.OBJECT_TYPE === 'DEB' || row.LAUNCH_DATE < '2015'
    return { type: row.OBJECT_TYPE, from: began.get(Number(row.NORAD_CAT_ID)) ?? (loose && row.LAUNCH_DATE < NEW ? NEW : row.LAUNCH_DATE), until: row.DECAY_DATE }
  })
  const months: [all: number, satellites: number][] = []
  const last = new Date(made * 1000)
  for (let year = 1957, month = 10; year < last.getUTCFullYear() || (year === last.getUTCFullYear() && month <= last.getUTCMonth()); month === 11 ? (year++, month = 0) : month++) {
    // On the first day of each month. The first is November 1957.
    const day = `${year}-${String(month + 1).padStart(2, '0')}-01`
    const there = catalog.filter(({ from, until }) => from < day && (!until || until >= day))
    months.push([there.length, there.filter(({ type }) => type === 'PAY').length])
  }
  // By now, everything that is up there has begun, so CelesTrak alone has to come to the same number.
  const [day] = last.toISOString().split('T')
  const alone = catalog.filter(({ until }) => !until || until >= day).length
  if (Math.abs(months.at(-1)![0] / alone - 1) > 0.03) throw new Error(`${months.at(-1)![0]} objects, but CelesTrak has ${alone}`)
  await writeFile(new URL('../src/data/orbiters.json', import.meta.url), `${JSON.stringify({ made, from: [1957, 11], active: swarm.sets.length, months })}\n`)
  console.log(`${swarm.sets.length} satellites in ${(file.length / 1024).toFixed(0)} KB, ${months.length} months, now ${months.at(-1)!.join(' objects, ')} satellites`)
}

if (import.meta.main ?? process.argv[1]?.endsWith('build-satellites.ts')) {
  const from = option('--from')
  // A list that was downloaded before is as old as its file.
  const now = Math.floor((from ? (await stat(from)).mtimeMs : Date.now()) / 1000)
  const out = option('--live')
  await (out ? live(out, now) : bundled(now))
}
