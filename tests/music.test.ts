import { existsSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ALBUMS, MUSIC_LICENSE, Zones, musicConfig } from '../src/albums.ts'
import { Fader, shuffled } from '../src/music.ts'

const albums = Object.values(ALBUMS)

describe('which album', () => {
  test('changes past the border, and back a bit before it', () => {
    const zones = new Zones()
    let ms = 0
    /** Long enough at one place. */
    const stay = (au: number) => { zones.at(au, (ms += 10_000)); return zones.at(au, (ms += musicConfig.zoneDwellMs)) }
    expect([1e-6, 1, 78, 119, 121, 101, 99, 119].map(stay)).toEqual(['system', 'system', 'system', 'system', 'beyond', 'beyond', 'system', 'system'])
  })

  test('nothing happens when somebody only passes by', () => {
    const zones = new Zones()
    zones.at(78, 0)
    const { zoneDwellMs } = musicConfig
    expect(zones.at(500, 100)).toBe('system')
    expect(zones.at(500, 100 + zoneDwellMs - 1)).toBe('system')
    // Back for a moment, and the time starts anew.
    zones.at(80, 100 + zoneDwellMs)
    expect(zones.at(500, 200 + zoneDwellMs)).toBe('system')
    expect(zones.at(500, 200 + 2 * zoneDwellMs - 1)).toBe('system')
    expect(zones.at(500, 200 + 2 * zoneDwellMs)).toBe('beyond')
  })

  test('whoever begins among the stars hears that album at once', () => {
    expect(new Zones().at(6e5, 0)).toBe('beyond')
    expect(new Zones().at(110, 0)).toBe('system')
  })
})

describe('fading', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  /** A clock, and what the browser would make of the ramps. */
  function setup() {
    const clock = { s: 0 }
    const make = (level: number) => {
      let points: [number, number][] = []
      const param = {
        cancelScheduledValues: (from: number) => { points = points.filter(([at]) => at < from); return param as unknown as AudioParam },
        setValueAtTime: (value: number, at: number) => { points.push([at, value]); return param as unknown as AudioParam },
        linearRampToValueAtTime: (value: number, at: number) => { points.push([at, value]); return param as unknown as AudioParam },
      }
      const gain = () => {
        const after = points.findIndex(([at]) => at > clock.s)
        if (after < 1) return points.at(-1)![1]
        const [[t0, v0], [t1, v1]] = [points[after - 1], points[after]]
        return v0 + ((v1 - v0) * (clock.s - t0)) / (t1 - t0)
      }
      return { fader: new Fader(param, () => clock.s, level), gain }
    }
    const [a, b] = [make(1), make(0)]
    const pass = (s: number) => { clock.s += s; vi.advanceTimersByTime(s * 1000) }
    return { a, b, pass }
  }

  test('both sides together stay equally loud, also when it turns around midway', () => {
    const { a, b, pass } = setup()
    const power = () => a.gain() ** 2 + b.gain() ** 2
    a.fader.go(0, 6000)
    b.fader.go(1, 6000)
    let before = a.gain()
    for (let i = 0; i < 20; i++) {
      pass(0.1)
      expect(power()).toBeCloseTo(1, 2)
      // No step that anybody could hear as a click.
      expect(Math.abs(a.gain() - before)).toBeLessThan(0.04)
      before = a.gain()
    }
    a.fader.go(1, 6000)
    b.fader.go(0, 6000)
    expect(a.gain()).toBeCloseTo(before, 3)
    // The way back takes as long as the way there did.
    for (let i = 0; i < 19; i++) {
      pass(0.1)
      expect(power()).toBeCloseTo(1, 2)
    }
    expect(a.gain()).toBeLessThan(1)
    pass(0.11)
    expect([a.gain(), b.gain()].map((x) => Math.round(x * 1e6) / 1e6)).toEqual([1, 0])
  })

  test('without time, it is there at once', () => {
    const { b } = setup()
    b.fader.go(1, 0)
    expect([b.gain(), b.fader.level]).toEqual([1, 1])
  })

  test('what waits for the end of a fade does not happen after a turn', () => {
    const { a, pass } = setup()
    const silent = vi.fn()
    a.fader.go(0, 6000, silent)
    pass(3)
    a.fader.go(1, 6000)
    pass(10)
    expect(silent).not.toHaveBeenCalled()
    a.fader.go(0, 6000, silent)
    pass(6.1)
    expect(silent).toHaveBeenCalledOnce()
  })
})

describe('the order', () => {
  test('has every track once, and none twice in a row across two rounds', () => {
    let last = -1
    for (let i = 0; i < 500; i++) {
      const order = shuffled(8, last)
      expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
      expect(order[0]).not.toBe(last)
      last = order.at(-1)!
    }
  })

  test('begins with each of them about equally often', () => {
    const first = Array<number>(8).fill(0)
    for (let i = 0; i < 8000; i++) first[shuffled(8)[0]]++
    // By chance, one of 1,000 would be off by more than 200 about once in ten billion runs.
    for (const times of first) expect(Math.abs(times - 1000)).toBeLessThan(200)
  })
})

describe('the albums', () => {
  test('leave out only the two with the text of a book', () => {
    expect(albums.map(({ tracks }) => tracks.map(({ no }) => no))).toEqual([[1, 2, 4, 5, 6, 7, 8, 10], [1, 2, 3, 4, 5, 6, 7]])
    for (const { title, tracks } of albums) expect(tracks.map((t) => t.title)).toContain(title)
    const minutes = albums.map(({ tracks }) => tracks.reduce((sum, { seconds }) => sum + seconds, 0) / 60)
    expect(minutes[0]).toBeCloseTo(34 + 45 / 60, 5)
    expect(minutes[1]).toBeCloseTo(52 + 34 / 60, 5)
  })

  test('everybody who made them is named in the repository', () => {
    const [credits, license] = ['CREDITS.md', 'public/music/LICENSE.md'].map((file) => readFileSync(file, 'utf8'))
    for (const { title, by, year, url, site, tracks } of albums) {
      for (const word of [title, by, String(year), url, site, MUSIC_LICENSE.url]) for (const text of [credits, license]) expect(text).toContain(word)
      for (const t of tracks) expect(credits).toContain(`- ${t.title}\n`)
    }
  })

  test.runIf(existsSync('public/music/system'))('the files are the right ones, ready to stream', () => {
    for (const { seconds, file } of albums.flatMap(({ tracks }) => tracks)) {
      const data = readFileSync(`public/music/${file}`)
      const [head, sound] = [data.indexOf('mvhd'), data.indexOf('mdat')]
      // A player that finds the head at the start does not have to look for it at the end.
      expect(head, file).toBeLessThan(sound)
      const [scale, length] = [data.readUInt32BE(head + 16), data.readUInt32BE(head + 20)]
      expect(Math.abs(length / scale - seconds), file).toBeLessThan(2)
    }
  })
})
