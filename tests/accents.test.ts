import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { MADE, PLAIN, SIGNAL, accentOf } from '../src/accents.ts'

test('guides are neutral, and only what people built is told apart', () => {
  for (const id of ['sun', 'mars', 'deimos', 'asteroids', 'galaxy', 'sirius']) expect(accentOf(id), id).toBe(PLAIN)
  for (const id of ['voyager1', 'cassini', 'iss', 'hubble']) expect(accentOf(id), id).toBe(MADE)
})

test('light has one color, on the page and on the canvas', () => {
  expect(readFileSync('src/base.css', 'utf8')).toContain(`--signal: ${SIGNAL};`)
})
