import leapSeconds from './data/leap-seconds.json' with { type: 'json' } // also read by the build scripts

/** Simulation time is TDB days since J2000. The screen shows UTC. */
const UNIX_J2000 = Date.UTC(2000, 0, 1, 12) / 1000
const TT_MINUS_TAI = 32.184
const LEAPS = leapSeconds.map((l) => ({ unix: Date.parse(l.utc) / 1000, offset: l.taiMinusUtc }))

/**
 * TDB minus UTC in seconds. Like JPL's SPICE, the first and last known offsets are held
 * outside the leap-second table. TT and TDB differ by under 2 ms, which we ignore.
 */
function offsetAt(unix: number) {
  let offset = LEAPS[0].offset
  for (const l of LEAPS) if (unix >= l.unix) offset = l.offset
  return offset + TT_MINUS_TAI
}

export const fromUnix = (unix: number) => (unix + offsetAt(unix) - UNIX_J2000) / 86400

export function toUnix(t: number) {
  const tdb = t * 86400 + UNIX_J2000
  return tdb - offsetAt(tdb - offsetAt(tdb))
}

/** The moment as the browser counts it. Rounded, because the way there and back can lose a millionth of a second, and with it a whole minute on the clock. */
export const dateAt = (t: number) => new Date(Math.round(toUnix(t) * 1000))

export const now = () => fromUnix(Date.now() / 1000)
export const RANGE = { start: fromUnix(Date.UTC(1950, 0, 1) / 1000), end: fromUnix(Date.UTC(2100, 0, 1) / 1000) }
