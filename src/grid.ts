/** Finds which of very many points in space is close to a place without looking at all of them: space is cut into cubes. */
export interface Grid {
  /** Where the points of each drawer begin in `stars`. A cube goes into a drawer by its place, and some share one. */
  start: Uint32Array<ArrayBuffer>
  stars: Uint32Array<ArrayBuffer>
}
/** Edge of a cube in light-years. Nobody asks farther than that. */
export const CUBE = 4
const DRAWERS = 2 ** 17
const drawerOf = (x: number, y: number, z: number) => ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0) % DRAWERS

export function gridOf(place: Float32Array): Grid {
  const n = place.length / 3
  const drawers = new Uint32Array(n)
  const start = new Uint32Array(DRAWERS + 1)
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [Math.floor(place[i * 3] / CUBE), Math.floor(place[i * 3 + 1] / CUBE), Math.floor(place[i * 3 + 2] / CUBE)]
    start[(drawers[i] = drawerOf(x, y, z)) + 1]++
  }
  for (let i = 0; i < DRAWERS; i++) start[i + 1] += start[i]
  const [next, stars] = [start.slice(), new Uint32Array(n)]
  for (let i = 0; i < n; i++) stars[next[drawers[i]]++] = i
  return { start, stars }
}

/** The closest point within `reach`, at most a cube away, and how far it is. */
export function closestIn({ start, stars }: Grid, place: Float32Array, [x, y, z]: readonly number[], reach: number) {
  let [best, least] = [-1, reach * reach]
  for (let i = Math.floor((x - reach) / CUBE); i <= Math.floor((x + reach) / CUBE); i++) {
    for (let j = Math.floor((y - reach) / CUBE); j <= Math.floor((y + reach) / CUBE); j++) {
      for (let k = Math.floor((z - reach) / CUBE); k <= Math.floor((z + reach) / CUBE); k++) {
        const drawer = drawerOf(i, j, k)
        for (let at = start[drawer]; at < start[drawer + 1]; at++) {
          const p = stars[at] * 3
          const [dx, dy, dz] = [place[p] - x, place[p + 1] - y, place[p + 2] - z]
          const far = dx * dx + dy * dy + dz * dz
          if (far < least) [best, least] = [stars[at], far]
        }
      }
    }
  }
  return best < 0 ? null : { at: best, away: Math.sqrt(least) }
}
