/**
 * Brings what is only needed later, piece by piece. All kinds of pieces wait in one line, in which what matters most comes first,
 * so that one picture full of new things does not send for everything at once. Each kind has a shelf of its own, from which the
 * pieces go again that nobody has needed for the longest time. The stars that binoculars show are the first to use it.
 */

/** So many come at the same time. More would only share the same connection. */
const AT_ONCE = 6
/** What nobody has asked for again within this time does not have to come any more. */
const FORGOTTEN_MS = 1000
const RETRY_MS = 10_000

export interface Kind<T> {
  /** Fetches one piece and unpacks it. */
  load(key: string): Promise<T>
  /** So many stay, even if nobody needs them. Without a number, all do. */
  keep?: number
  /** One has arrived. */
  came?(key: string, piece: T): void
  /** One goes. */
  went?(key: string, piece: T): void
  /** One did not arrive. Said once, although it is tried again. */
  failed?(key: string): void
}

/** `worth` is how much it matters, Infinity if somebody waits for it. */
interface Order { shelf: Shelf<unknown>; key: string; worth: number; asked: number }

export class Supply {
  private readonly line = new Map<string, Order>()
  private coming = 0
  /** Whether nothing should be brought that may never be needed. */
  readonly sparing: boolean
  readonly now: () => number

  constructor(sparing = false, now = () => performance.now()) {
    this.sparing = sparing
    this.now = now
  }

  shelf<T>(kind: Kind<T>) {
    return new Shelf(this, kind)
  }

  /** Puts something in the line, or says again how much it matters. */
  order(name: string, order: Order) {
    // Whoever waits for it still does.
    if (this.line.get(name)?.worth === Infinity) return
    this.line.set(name, order)
    // After everything that is asked for now, or the first would always win.
    queueMicrotask(() => this.next())
  }

  private next() {
    while (this.coming < AT_ONCE) {
      let first: [string, Order] | undefined
      for (const entry of this.line) {
        const [name, { shelf, key, worth, asked }] = entry
        if (worth !== Infinity && this.now() - asked > FORGOTTEN_MS) {
          this.line.delete(name)
          shelf.forget(key)
        } else if (!first || worth > first[1].worth) first = entry
      }
      if (!first) return
      const [name, { shelf, key }] = first
      this.line.delete(name)
      this.coming++
      shelf.fetch(key).finally(() => {
        this.coming--
        this.next()
      })
    }
  }
}

let shelves = 0
export class Shelf<T> {
  private readonly supply: Supply
  private readonly kind: Kind<T>
  private readonly name = `${shelves++}`
  /** What is here, and when it was needed last. That comes last. */
  private readonly here = new Map<string, { piece: T; needed: number }>()
  /** Who waits for what is on its way. */
  private readonly waiting = new Map<string, { promise: Promise<T>; there: (piece: T) => void; lost: (why: unknown) => void }>()
  private readonly fetching = new Set<string>()
  /** What did not arrive, and when that was. */
  private readonly missing = new Map<string, number>()

  constructor(supply: Supply, kind: Kind<T>) {
    this.supply = supply
    this.kind = kind
  }

  /** What is here, without needing it. */
  look(key: string) {
    return this.here.get(key)?.piece
  }

  /** To be asked in every picture in which it is needed. The more it is worth, the sooner it comes. */
  need(key: string, worth = 0): T | undefined {
    const found = this.here.get(key)
    if (found) {
      found.needed = this.supply.now()
      this.here.delete(key)
      this.here.set(key, found)
      return found.piece
    }
    if (this.supply.now() - (this.missing.get(key) ?? -Infinity) > RETRY_MS) this.ask(key, worth)
    return undefined
  }

  /** Somebody waits for it, so it comes before everything else, and at once if the last try failed. */
  async bring(key: string): Promise<T> {
    return this.need(key, Infinity) ?? this.ask(key, Infinity)
  }

  /** It may be needed soon. Comes after everything that is, and not at all if data has to be saved. */
  guess(key: string) {
    if (!this.supply.sparing) this.need(key, -1)
  }

  private ask(key: string, worth: number) {
    let order = this.waiting.get(key)
    if (!order) {
      let [there, lost]: [(piece: T) => void, (why: unknown) => void] = [() => {}, () => {}]
      const promise = new Promise<T>((yes, no) => { [there, lost] = [yes, no] })
      // Mostly nobody listens, and then it is no error of the page.
      promise.catch(() => {})
      this.waiting.set(key, order = { promise, there, lost })
    }
    if (!this.fetching.has(key)) this.supply.order(`${this.name} ${key}`, { shelf: this as Shelf<unknown>, key, worth, asked: this.supply.now() })
    return order.promise
  }

  /** Nobody asked for it again before its turn came. */
  forget(key: string) {
    this.waiting.delete(key)
  }

  /** For the line only, when it is its turn. */
  async fetch(key: string) {
    this.fetching.add(key)
    const order = this.waiting.get(key)!
    try {
      const piece = await this.kind.load(key)
      this.missing.delete(key)
      this.here.set(key, { piece, needed: this.supply.now() })
      this.kind.came?.(key, piece)
      order.there(piece)
      this.tidy()
    } catch (error) {
      console.error(error)
      if (!this.missing.has(key)) this.kind.failed?.(key)
      this.missing.set(key, this.supply.now())
      order.lost(error)
    }
    this.waiting.delete(key)
    this.fetching.delete(key)
  }

  private tidy() {
    if (this.kind.keep === undefined) return
    for (const [key, { piece, needed }] of [...this.here].slice(0, -this.kind.keep)) {
      // While more are needed than have room, they would push each other out and come again without end.
      if (this.supply.now() - needed < FORGOTTEN_MS) return
      this.here.delete(key)
      this.kind.went?.(key, piece)
    }
  }
}
