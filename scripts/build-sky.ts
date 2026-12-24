/** The band of the Milky Way in the sky: NASA's map of all stars that Gaia saw and that are too faint to be drawn one by one. */
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { download } from './download.ts'
import { readExr } from './exr.ts'

/** Along the Milky Way, with its center in the middle and longitude growing to the left. */
const MAP = 'https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_4k_gal.exr'

const { width, height, light } = readExr(await download(MAP))
await mkdir('src/textures', { recursive: true })
for (const times of [2, 1]) {
  const [w, h] = [width / times, height / times]
  // Averages the light, not the encoded values.
  const pixels = Buffer.alloc(w * h * 3)
  for (let i = 0; i < pixels.length; i++) {
    const [x, y] = [Math.floor(i / 3) % w, Math.floor(i / 3 / w)]
    // Toward the poles, more and more columns share the same angle. Left apart, their grain would draw rays around the poles.
    const more = Math.round((times * (1 / Math.sin(((y + 0.5) / h) * Math.PI) - 1)) / 2)
    let sum = 0
    for (let dy = 0; dy < times; dy++) {
      for (let dx = -more; dx < times + more; dx++) sum += light[((y * times + dy) * width + ((x * times + dx + width) % width)) * 3 + (i % 3)]
    }
    const v = sum / times / (times + 2 * more)
    pixels[i] = Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055))
  }
  const { size } = await sharp(pixels, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 80 }).toFile(`src/textures/milkyway-${w}.webp`)
  console.log(`${w} × ${h}: ${(size / 1024).toFixed(0)} KB`)
}
