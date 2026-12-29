import { expect, test } from 'vitest'
import { STARS } from '../src/bodies.ts'
import { TAN, basisOf, toView } from '../src/camera.ts'
import { DIPPER, FARTHEST, FIGURES, figureOf, linksOf, meaning, shapeOf, sideOf } from '../src/figures.ts'
import { NOWHERE } from '../src/stars.ts'
import { LY_KM, add, dot, length, scale } from '../src/system.ts'
import { stars } from './data.ts'

const at = (id: string) => STARS.find((s) => s.id === `star-${id}`)!.at

test('there are 88 constellations, each with lines between stars that everybody can see', () => {
  expect(FIGURES).toHaveLength(88)
  expect(new Set(FIGURES.map((f) => f.id)).size).toBe(88)
  for (const f of FIGURES) {
    expect(f.lines.length, f.name).toBeGreaterThan(0)
    for (const i of f.stars) expect(stars.look[i * 2], `${f.name}, ${i}`).toBeLessThan(6500)
    for (const line of f.lines) expect(line.length, f.name).toBeGreaterThan(1)
    expect(meaning(f), f.name).toMatch(/^$|^The [A-Z]/)
  }
})

test('the best known stars are in the right ones', () => {
  const homes: Record<string, string[]> = {
    ori: ['betelgeuse', 'rigel', 'bellatrix', 'saiph', 'alnitak', 'alnilam', 'mintaka'], leo: ['regulus', 'denebola', 'algieba'], tau: ['aldebaran'], sco: ['antares'],
    uma: ['dubhe', 'merak', 'phecda', 'megrez', 'alioth', 'mizar', 'alkaid'], cma: ['sirius'], cyg: ['deneb'], lyr: ['vega'], cru: ['acrux'], umi: ['polaris'],
  }
  for (const [id, names] of Object.entries(homes)) for (const name of names) expect(figureOf(`figure-${id}`)!.stars, name).toContain(at(name))
})

test('the Big Dipper is a bowl with a handle, drawn with seven lines between its seven stars', () => {
  const dipper = DIPPER.map((id) => STARS.find((s) => s.id === id)!.at)
  const drawn = linksOf(figureOf('figure-uma')!).filter((ends) => ends.every((i) => dipper.includes(i)))
  const pairs = [['alkaid', 'mizar'], ['mizar', 'alioth'], ['alioth', 'megrez'], ['megrez', 'phecda'], ['phecda', 'merak'], ['merak', 'dubhe'], ['dubhe', 'megrez']]
  const sorted = (list: number[][]) => list.map((ends) => [...ends].sort((a, b) => a - b).join()).sort()
  expect(sorted(drawn)).toEqual(sorted(pairs.map((ends) => ends.map(at))))
})

test('no line is drawn twice, and none is lost', () => {
  const key = (a: number, b: number) => [a, b].sort((x, y) => x - y).join()
  for (const f of FIGURES) {
    const drawn = linksOf(f).map(([a, b]) => key(a, b))
    expect(new Set(drawn).size, f.name).toBe(drawn.length)
    expect(new Set(drawn), f.name).toEqual(new Set(f.lines.flatMap((line) => line.slice(1).map((to, i) => key(line[i], to)))))
  }
})

test('a figure knows where it is, how large, and how deep', () => {
  for (const f of FIGURES) {
    const { toward, reach, away } = shapeOf(f, stars)
    expect(Math.hypot(...toward), f.name).toBeCloseTo(1, 9)
    // The longest, Hydra and Eridanus, span about 100 degrees.
    expect(reach, f.name).toBeLessThan(1)
    expect(away.length, f.name).toBeGreaterThan(0)
    expect(away.at(-1)!, f.name).toBeLessThan(NOWHERE / 2)
    expect(away, f.name).toEqual([...away].sort((a, b) => a - b))
  }
  // Denebola is the nearest star of Leo: 35.9 light-years.
  expect(shapeOf(figureOf('figure-leo')!, stars).away[0]).toBeCloseTo(35.9, 0)
})

test('from the side, every star with a place is in the free part of the screen, on any screen', () => {
  // Width and height of the free part, and the height of the screen, px.
  const screens = { desktop: [1440, 580, 900], laptop: [1200, 480, 800], phone: [310, 430, 844], 'small phone': [280, 235, 640], 'phone on its side': [520, 316, 390] }
  for (const [name, [width, height, screen]] of Object.entries(screens)) {
    for (const f of FIGURES) {
      const what = `${f.name} on a ${name}`
      const view = sideOf(f, stars, width / screen, height / screen)
      const basis = basisOf(view)
      const eye = add(view.at, scale(basis.forward, -view.height / (2 * TAN)))
      expect(length(eye), what).toBeLessThan(FARTHEST)
      for (const i of f.stars) {
        const p = scale([stars.place[i * 3], stars.place[i * 3 + 1], stars.place[i * 3 + 2]], LY_KM)
        if (length(p) > (NOWHERE / 2) * LY_KM) continue
        const v = toView(p, eye, basis)
        expect(v[2], what).toBeGreaterThan(0)
        for (const [side, room] of [[0, width], [1, height]]) expect(Math.abs((v[side] / v[2] / TAN) * screen), what).toBeLessThan(room)
      }
      // And it is a view from the side: within 30 degrees of a right angle.
      expect(Math.abs(dot(shapeOf(f, stars).toward, basis.forward)), what).toBeLessThan(0.5)
    }
  }
})
