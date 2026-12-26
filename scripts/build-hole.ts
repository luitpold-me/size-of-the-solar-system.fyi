/** The light around the black hole as telescopes would see it from anywhere: one picture for every few degrees off the axis of its gas, side by side. */
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { GLOW, HOLE } from '../src/center.ts'
import { CENTER_PARSECS } from '../src/galactic.ts'
import { AU_KM } from '../src/system.ts'
import { picture } from './gas.ts'

/** How wide the Event Horizon Telescope makes a point, in millionths of an arcsecond: https://arxiv.org/abs/2311.08680, figure 3. */
const BLUR = 20
/** How it is exposed. A choice: from Earth it looks neither dim nor burnt out. */
const EXPOSURE = 5.1

const { size, tilts, reach } = GLOW
const blur = (BLUR * 1e-6 * AU_KM * CENTER_PARSECS) / HOLE.horizonKm
const pixels = Buffer.alloc(size * tilts * size * 3)
for (let n = 0; n < tilts; n++) {
  const light = picture(((n / (tilts - 1)) * Math.PI) / 2, size, reach, blur)
  light.forEach((l, i) => {
    const v = 1 - Math.exp(-EXPOSURE * l)
    // From black through red and orange to yellow and white, much like the colors that the telescope’s own pictures have.
    const color = [2 * v, 2 * v - 0.5, 2 * v - 1]
    const at = (Math.floor(i / size) * size * tilts + n * size + (i % size)) * 3
    color.forEach((c, k) => (pixels[at + k] = Math.round(255 * Math.max(0, Math.min(1, c)))))
  })
}
await mkdir('src/textures', { recursive: true })
const { size: bytes } = await sharp(pixels, { raw: { width: size * tilts, height: size, channels: 3 } }).webp({ lossless: true }).toFile(`src/textures/glow-${size * tilts}.webp`)
console.log(`${size * tilts} × ${size}: ${(bytes / 1024).toFixed(0)} KB`)
