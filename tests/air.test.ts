import { expect, test } from 'vitest'
import { AIR, horizon, sunlight } from '../src/air.ts'

const R = 6378.1366

test('sunlight from overhead loses what the measured columns take', () => {
  // Straight down, a layer that thins out exponentially takes as much as its scale height at full density.
  const got = sunlight(0, 1, R)
  for (let c = 0; c < 3; c++) {
    const taken = AIR.rayleigh[c] * AIR.airKm + AIR.hazeLoss * AIR.hazeKm + AIR.ozone[c] * AIR.ozoneHalfWidthKm
    expect(got[c]).toBeCloseTo(Math.exp(-taken), 2)
  }
})

test('a low Sun is dimmer and redder, and above the air nothing is lost', () => {
  const [red, green, blue] = sunlight(0, 0.02, R)
  expect(red).toBeGreaterThan(green)
  expect(green).toBeGreaterThan(blue)
  expect(red).toBeLessThan(sunlight(0, 1, R)[0])
  for (const share of sunlight(AIR.topKm, 1, R)) expect(share).toBeCloseTo(1, 6)
})

test('the horizon drops with height', () => {
  expect(horizon(0, R)).toBeCloseTo(0, 12)
  expect((Math.asin(-horizon(100, R)) * 180) / Math.PI).toBeCloseTo(10.1, 0)
})
