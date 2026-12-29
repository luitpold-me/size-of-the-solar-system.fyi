/**
 * Finds the stars without a name that get a label: those with planets first, then the closest. There are hundreds of thousands, so in
 * each picture it only goes through some of them. Whoever has a label keeps it until the star leaves the view.
 */
import type { Frame } from './scene.ts'
import { isStill, type Sight, type Sky } from './sky.ts'
import { hasPlanets } from './sorts.ts'

/** So many in one picture. All of them take less than half a second. */
const SLICE = 10_000
/** So many of each sort stay in the running. */
const KEPT = 12
/** Most of what is bright enough to be seen from far away is a red giant. Each with the same label makes the next one count as this much farther away. */
const AGAIN = 1
/** Halves of the screen's height per second. What is faster, nobody can read or tap. */
const FAST = 0.5
/** Seconds. Whoever leaves the view earlier gets no label, or it would only flash. */
const STAYS = 2
/** Seconds until it looks again for who else could have a label, and how fast they go by. */
const MARK = 0.15
/** Halves of the screen's height, to the side and up. Closer to each other, two labels would have no room. */
const [BESIDE, ABOVE] = [0.3, 0.08]

interface Candidate { at: number; sign: number; away: number }
interface Mark { sight: Sight; now: number }
/** `x` and `y` are in halves of the screen's height, from the middle of the view. */
export interface Stranger { at: number; sign: number; x: number; y: number }

/** Which come first, of the closest of each sort. */
export function inOrder(sorts: Candidate[][]) {
  const [hosts, ...rest] = [sorts.flat().filter(({ sign }) => hasPlanets(sign)), ...sorts.map((some) => some.filter(({ sign }) => !hasPlanets(sign)))]
  const out = hosts.sort((a, b) => a.away - b.away)
  const next = rest.map(() => 0)
  for (;;) {
    let best = -1
    let least = Infinity
    for (const [i, some] of rest.entries()) {
      const away = next[i] < some.length ? some[next[i]].away * (1 + AGAIN * next[i]) : Infinity
      if (away < least) [best, least] = [i, away]
    }
    if (best < 0) return out
    out.push(rest[best][next[best]++])
  }
}

export class Scout {
  private readonly sky: Sky
  private readonly count: () => number
  /** What stands on the label of a star. 0: none. */
  private readonly signOf: (at: number) => number
  private next = 0
  /** The picture in which the last search began, and how many stars there were. */
  private begun: { t: number; f: Frame; count: number } | null = null
  /** The closest of each sort so far. */
  private found: Candidate[][] = []
  private order: Candidate[] = []
  private mark: Mark | null = null
  private shown: Stranger[] = []

  /** `count` is how many stars there are to search. */
  constructor(sky: Sky, count: () => number, signOf: (at: number) => number) {
    this.sky = sky
    this.count = count
    this.signOf = signOf
  }

  /** Nobody wants to see them now. */
  rest() {
    if (this.begun) [this.begun, this.next, this.found, this.order, this.mark, this.shown] = [null, 0, [], [], null, []]
  }

  /** The closest one with a label to a point, if it is within `reach`. */
  nearest(x: number, y: number, reach: number, reads: (star: Stranger) => boolean) {
    let best: number | undefined
    for (const star of this.shown) {
      const away = Math.hypot(star.x - x, star.y - y)
      if (away < reach && reads(star)) [best, reach] = [star.at, away]
    }
    return best
  }

  /** Up to `most`, those first that have been there the longest. `free` is whether there can be a label for something at that place, and `barred` whether it has a name by now. */
  update(t: number, f: Frame, now: number, most: number, free: (x: number, y: number) => boolean, barred: (at: number) => boolean) {
    const sight = this.sky.sightOf(t, f)
    this.search(t, f, sight, free)
    this.shown = this.shown.flatMap(({ at, sign }) => {
      const spot = barred(at) ? null : this.sky.spot(at, sight)
      return spot && Math.abs(spot.x) < f.aspect && Math.abs(spot.y) < 1 ? [{ at, sign, ...spot }] : []
    })
    const { mark } = this
    if (mark && now - mark.now < MARK) return this.shown
    this.mark = { sight, now }
    if (!mark) return this.shown
    for (const { at, sign } of this.order) {
      if (this.shown.length >= most) break
      if (this.shown.some((s) => s.at === at) || barred(at)) continue
      const spot = this.sky.spot(at, sight)
      if (!spot || !free(spot.x, spot.y) || this.shown.some((s) => Math.abs(s.x - spot.x) < BESIDE && Math.abs(s.y - spot.y) < ABOVE)) continue
      const before = this.sky.spot(at, mark.sight)
      if (!before) continue
      const [dx, dy] = [(spot.x - before.x) / (now - mark.now), (spot.y - before.y) / (now - mark.now)]
      if (Math.hypot(dx, dy) < FAST && free(spot.x + dx * STAYS, spot.y + dy * STAYS)) this.shown.push({ at, sign, ...spot })
    }
    return this.shown
  }

  private search(t: number, f: Frame, sight: Sight, free: (x: number, y: number) => boolean) {
    const { sky, begun } = this
    const count = this.count()
    if (!this.next) {
      if (begun && begun.count === count && isStill(begun, { t, f })) return
      this.begun = { t, f, count }
      this.found = []
    }
    const to = Math.min(count, this.next + SLICE)
    sky.survey(sight, this.next, to, (at, x, y, away) => {
      const sign = this.signOf(at)
      if (!sign || !free(x, y)) return
      const some = this.found[hasPlanets(sign) ? 0 : sign] ??= []
      if (some.length === KEPT && away >= some[KEPT - 1].away) return
      const i = some.findIndex((c) => c.away > away)
      some.splice(i < 0 ? some.length : i, 0, { at, sign, away })
      if (some.length > KEPT) some.pop()
    })
    this.next = to
    if (to < count) return
    this.next = 0
    this.order = inOrder(this.found.filter(Boolean))
  }
}
