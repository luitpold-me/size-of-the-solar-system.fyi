import { describe, expect, test, vi } from 'vitest'
import { Supply } from '../src/supply.ts'

/** Pieces arrive when the test says so. */
function setUp(options: { keep?: number; sparing?: boolean } = {}) {
  const clock = { now: 0 }
  const started: string[] = []
  const doors = new Map<string, { there: () => void; lost: () => void }>()
  const events: string[] = []
  const supply = new Supply(options.sparing, () => clock.now)
  const shelf = supply.shelf<string>({
    load: (key) => new Promise((there, lost) => { started.push(key); doors.set(key, { there: () => there(`piece ${key}`), lost: () => lost(new Error(key)) }) }),
    came: (key) => events.push(`came ${key}`), went: (key) => events.push(`went ${key}`), failed: (key) => events.push(`failed ${key}`),
    ...(options.keep !== undefined && { keep: options.keep }),
  })
  const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
  const arrive = async (key: string) => { doors.get(key)!.there(); await settle() }
  const fail = async (key: string) => { doors.get(key)!.lost(); await settle() }
  return { clock, started, events, supply, shelf, settle, arrive, fail }
}
const letters = [...'abcdefghij']

describe('what is brought when it is needed', () => {
  test('six pieces come at once, those that matter most first', async () => {
    const { shelf, started, settle, arrive } = setUp()
    letters.forEach((key, i) => shelf.need(key, i))
    await settle()
    expect(started).toEqual(['j', 'i', 'h', 'g', 'f', 'e'])
    await arrive('h')
    expect(started.at(-1)).toBe('d')
    expect(shelf.need('h')).toBe('piece h')
    expect(shelf.look('d')).toBeUndefined()
  })

  test('each piece is sent for once, however often it is asked for', async () => {
    const { shelf, started, settle, arrive } = setUp()
    for (let i = 0; i < 5; i++) { shelf.need('a'); await settle() }
    const both = Promise.all([shelf.bring('a'), shelf.bring('a')])
    await arrive('a')
    expect(await both).toEqual(['piece a', 'piece a'])
    expect(started).toEqual(['a'])
  })

  test('what somebody waits for passes everything else, and what is no longer needed never comes', async () => {
    const { shelf, clock, started, settle, arrive } = setUp()
    letters.forEach((key) => shelf.need(key, 5))
    await settle()
    const waited = shelf.bring('z')
    clock.now = 1500
    shelf.need('h', 1)
    await arrive('a')
    expect(started.slice(6)).toEqual(['z'])
    await arrive('z')
    expect(await waited).toBe('piece z')
    await arrive('b')
    // Nobody has asked for g, i, and j for a second and a half.
    await arrive('c')
    expect(started.slice(6)).toEqual(['z', 'h'])
    // Whoever needs one of them again gets it.
    shelf.need('g', 1)
    await settle()
    expect(started.at(-1)).toBe('g')
  })

  test('whoever waits still does if somebody else only needs it in passing, and what was left out can be asked for again', async () => {
    const { shelf, clock, started, settle, arrive } = setUp()
    letters.slice(0, 6).forEach((key) => shelf.need(key))
    await settle()
    const waited = shelf.bring('z')
    shelf.need('z', 1)
    shelf.need('g', 1)
    clock.now = 5000
    await arrive('a')
    expect(started.at(-1)).toBe('z')
    await arrive('z')
    expect(await waited).toBe('piece z')
    // Its turn came too late. Who asks now gets a new answer and not the old one, for which nobody would come any more.
    expect(started).not.toContain('g')
    const again = shelf.bring('g')
    await settle()
    await arrive('g')
    expect(await again).toBe('piece g')
  })

  test('a guess comes last, and not at all if data has to be saved', async () => {
    const { shelf, started, settle } = setUp()
    shelf.guess('later')
    letters.slice(0, 6).forEach((key) => shelf.need(key))
    await settle()
    expect(started).not.toContain('later')
    const sparing = setUp({ sparing: true })
    sparing.shelf.guess('later')
    await sparing.settle()
    expect(sparing.started).toEqual([])
  })

  test('what failed is said once and tried again later, but at once if somebody waits', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { shelf, clock, started, events, settle, arrive, fail } = setUp()
    shelf.need('a')
    await settle()
    await fail('a')
    shelf.need('a')
    await settle()
    expect(started).toEqual(['a'])
    clock.now = 10_001
    shelf.need('a')
    await settle()
    await fail('a')
    expect(events).toEqual(['failed a'])
    const waited = shelf.bring('a')
    await settle()
    expect(started).toEqual(['a', 'a', 'a'])
    await arrive('a')
    expect(await waited).toBe('piece a')
    const lost = shelf.bring('b')
    await settle()
    await fail('b')
    await expect(lost).rejects.toThrow('b')
    quiet.mockRestore()
  })

  test('the piece that nobody has needed for the longest time goes first, and none that is still needed', async () => {
    const { shelf, clock, events, settle, arrive } = setUp({ keep: 2 })
    for (const key of ['a', 'b']) { shelf.need(key); await settle(); await arrive(key) }
    clock.now = 5000
    shelf.need('a')
    shelf.need('c')
    await settle()
    await arrive('c')
    expect(events).toEqual(['came a', 'came b', 'came c', 'went b'])
    // All three are needed at the same time, so all three stay.
    shelf.need('d')
    await settle()
    await arrive('d')
    expect(events.filter((e) => e.startsWith('went'))).toEqual(['went b'])
  })
})
