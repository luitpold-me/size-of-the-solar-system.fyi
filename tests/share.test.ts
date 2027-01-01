import { expect, test } from 'vitest'
import { outOfRange, readView, stopIn, writeView, type View } from '../src/share.ts'
import { RANGE, fromUnix } from '../src/time.ts'

const view: View = {
  mode: 'free', at: 'saturn', card: 'titan', km: 812345.678, offset: [-1234567.89, 0.4, 98765.4321], yaw: -2.123456, pitch: 0.654321,
  t: fromUnix(Date.UTC(2026, 11, 24, 18, 30, 15, 250) / 1000), speed: -86400, paused: false, light: null, years: null, route: null,
}

test('a link brings back the view, finer than a pixel', () => {
  const views: View[] = [
    view,
    { ...view, mode: 'top', at: 'sun', card: null, km: 1.16e10, offset: [0, 0, 0], t: null, speed: 1 },
    { ...view, mode: 'iso', paused: true, km: 0.00123, offset: [0.001, 0, -0.002] },
    { ...view, at: 'mars', card: null, speed: 60, light: { kind: 'ride', body: 'mars', after: 512.345, back: false } },
    { ...view, at: 'earth', card: 'iss' },
    { ...view, mode: 'row', at: 'sun', card: null, km: 4.1e5 },
    { ...view, mode: 'top', at: 'sun', card: 'oort', km: 3.4e13, offset: [0, 0, 0] },
    { ...view, at: 'earth', card: 'earthfield' },
    { ...view, mode: 'top', at: 'star-sirius', card: 'star-sirius', km: 2e14, offset: [0, 0, 0] },
    { ...view, at: 'earth', card: 'figure-leo', km: 80000, offset: [-76000, 1000, 9000] },
    { ...view, at: 'sun', card: 'galaxy', km: 1.1e18, offset: [2e17, -1e17, 3e16] },
    { ...view, mode: 'top', at: 'sun', card: 'stars', km: 2.4e16, offset: [0, 0, 0] },
    { ...view, at: 'sgra-s2', card: 'sgra-s2', km: 7.3e11 },
    { ...view, at: 'sun', card: 'figure-ori', km: 5e16, offset: [2e16, 1e16, -3e15] },
    { ...view, card: null, light: { kind: 'flash', body: 'sun', after: 0, back: true } },
    { ...view, card: null, route: { from: 'earth', to: 'uranus', pace: 'foot', at: 0, whole: true } },
    { ...view, card: null, route: { from: 'star-sirius', to: 'titan', pace: 'light', at: 0.25, whole: false } },
  ]
  for (const v of views) {
    const back = readView(`#${writeView(v)}`)!
    expect(back).toMatchObject({ mode: v.mode, at: v.at, card: v.card, speed: v.speed, paused: v.paused, light: v.light, route: v.route })
    if (v.t === null) expect(back.t).toBeNull()
    else expect(Math.abs(back.t! - v.t) * 86400).toBeLessThan(0.002)
    expect(Math.abs(back.km / v.km - 1)).toBeLessThan(1e-4)
    back.offset.forEach((x, i) => expect(Math.abs(x - v.offset[i])).toBeLessThan(v.km * 1e-4))
    expect(Math.abs(back.yaw - v.yaw)).toBeLessThan(2e-5)
    expect(Math.abs(back.pitch - v.pitch)).toBeLessThan(2e-5)
  }
})

test('what is not a view is refused', () => {
  const good = 'at=earth&view=top&km=5000&turn=0,90'
  expect(readView(good)).not.toBeNull()
  for (const bad of ['', '#', '#top', 'at=earth', good.replace('earth', 'planet9'), good.replace('earth', '__proto__'), good.replace('top', 'constructor'),
    good.replace('5000', '-1'), good.replace('5000', '0'), good.replace('5000', 'NaN'), good.replace('5000', 'Infinity'), good.replace('5000', '1e300'), good.replace('5000', '1e-300'), good.replace('5000', ''),
    good.replace('0,90', '0'), good.replace('0,90', '0,'), good.replace('0,90', '0,90,1'), `${good}&time=1949-12-31T00:00:00Z`, `${good}&time=2100-01-02T00:00:00Z`]) {
    expect(readView(bad), bad).toBeNull()
  }
})

test('a damaged part falls away and leaves the rest', () => {
  const good = 'at=earth&view=top&km=5000&turn=0,90'
  const plain = readView(good)
  for (const extra of ['card=<script>', 'from=1,2', 'from=1,2,1e99', 'speed=1e99', 'speed=0', 'time=yesterday', 'ride=mars&after=10', 'flash=sun&after=-5']) {
    expect(readView(`${good}&${extra}`), extra).toEqual(plain)
  }
  const dated = `${good}&time=2020-01-01T00:00:00Z`
  expect(readView(`${dated}&ride=sun&after=10`)!.light).toBeNull()
  // Not even in all of our dates would light get to another star.
  for (const light of ['ride', 'flash']) expect(readView(`${dated}&${light}=star-proximacentauri&after=10`)!.light, light).toBeNull()
  expect(readView(`${dated}&flash=sun&after=-5`)!.light).toBeNull()
  expect(readView(`${dated}&flash=sun&after=5`)!.light).toMatchObject({ kind: 'flash', after: 5 })
  // Light that left before our data begins.
  for (const kind of ['flash=earth', 'ride=mars']) expect(readView(`${good}&time=1950-01-02T00:00:00Z&${kind}&after=1e9`)!.light, kind).toBeNull()
})

test('a link to a route needs both ends and a speed', () => {
  const good = 'at=earth&view=top&km=5000&turn=0,90'
  expect(readView(`${good}&route=earth&goal=new-horizons&pace=car`)!.route).toEqual({ from: 'earth', to: 'newhorizons', pace: 'car', at: 0, whole: false })
  for (const along of [7, -0.5]) expect(readView(`${good}&route=earth&goal=mars&pace=car&along=${along}`)!.route!.at, String(along)).toBe(0)
  for (const bad of ['route=earth', 'route=earth&goal=mars', 'route=earth&goal=earth&pace=car', 'route=earth&goal=mars&pace=warp', 'route=earth&goal=orion&pace=car']) {
    expect(readView(`${good}&${bad}`)!.route, bad).toBeNull()
  }
  // It goes by the places of today, and is drawn instead of light.
  expect(readView(`${good}&years=500000&route=earth&goal=mars&pace=car`)!.route).toBeNull()
  expect(readView(`${good}&time=2020-01-01T00:00:00Z&flash=sun&after=5&route=earth&goal=mars&pace=car`)!.light).toBeNull()
})

test('the first and the last moment can be shared', () => {
  for (const t of [RANGE.start, RANGE.end]) {
    expect(readView(writeView({ ...view, at: 'earth', card: null, t }))?.t, String(t)).toBeCloseTo(t, 7)
  }
})

test('a link to a tour says at which stop', () => {
  const good = 'at=earth&view=top&km=5000&turn=0,90'
  expect(stopIn(`#${good}&stop=1`)).toBe(0)
  expect(stopIn(`${good}&stop=7`)).toBe(6)
  for (const bad of ['', '&stop=', '&stop=0', '&stop=-1', '&stop=1.5', '&stop=two', '&stop=Infinity']) expect(stopIn(good + bad), bad).toBeNull()
})

test('a link to another time among the stars has years, and nothing that only belongs to today', () => {
  const far: View = { ...view, at: 'star-vega', card: 'star-vega', t: null, years: 1_279_000, speed: 10_000 * 365.25 * 86400, paused: true }
  const link = writeView(far)
  expect(link).toContain('years=1279000')
  expect(link).not.toContain('time=')
  expect(readView(link)).toMatchObject({ years: 1_279_000, t: null, speed: far.speed, paused: true })
  // Today is a year, too: the timeline is open.
  expect(readView(writeView({ ...far, years: 0 }))!.years).toBe(0)
  for (const years of ['5000001', '-6e6', 'x', '']) expect(readView(link.replace('1279000', years))).toBe(null)
  expect(outOfRange('#years=6000000')).toBe(true)
  expect(outOfRange('#years=5000000')).toBe(false)
  expect(readView(`${link}&time=2026-12-24T00:00:00Z&flash=sun&after=5`)).toMatchObject({ t: null, light: null, years: 1_279_000 })
})
