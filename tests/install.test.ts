import { expect, test } from 'vitest'
import { wayFor } from '../src/install.ts'

const way = (userAgent: string, maxTouchPoints = 0, asked = false) => wayFor({ userAgent, maxTouchPoints }, asked)
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)'

test('every browser gets the way that it has', () => {
  expect(way(`${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`, 5)).toBe('iphone')
  expect(way(`${IPHONE} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, 5)).toBe('iphone')
  // An iPad pretends to be a Mac.
  expect(way(`${MAC} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15`, 5)).toBe('iphone')
  expect(way(`${MAC} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15`)).toBe('mac')
  expect(way(`${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36`, 5)).toBe('android')
  expect(way('Mozilla/5.0 (Android 16; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0', 5)).toBe('android')
  // Only once the browser has offered it.
  for (const name of [`${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36`, `${MAC} AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36`]) expect(way(name, 0, true)).toBe('button')
})

test('where it cannot be done, nothing is said', () => {
  const none: [string, number?][] = [
    // Within other apps
    [`${IPHONE} Mobile/15E148 Instagram 400.0.0`, 5], ['Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36', 5],
    [`${MAC} AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36`], [`${MAC} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15`],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0'], ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'],
  ]
  for (const [name, touches] of none) expect(way(name, touches), name).toBeNull()
})
