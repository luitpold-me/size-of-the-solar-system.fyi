import orbiters from './data/orbiters.json'

/** How many objects of the catalog circled Earth on the first day of a month, and how many of them were satellites, working or not. Null before the first and after the last count. */
export function orbitersAt(unix: number) {
  const date = new Date(unix * 1000)
  const [year, month] = orbiters.from
  const at = (date.getUTCFullYear() - year) * 12 + date.getUTCMonth() + 1 - month
  const found = orbiters.months[at]
  return found ? { all: found[0], satellites: found[1] } : null
}
