/** Resizes NASA maps to web textures. Colors are not touched. Earth is the map without painted-in sea floor. */
import sharp from 'sharp'

const CDN = 'https://assets.science.nasa.gov/content/dam/science'
const maps = {
  earth: `${CDN}/esd/eo/images/bmng/bmng-base/december/world.200412.3x5400x2700.jpg`,
  moon: `${CDN}/cds/svs/a000000/a004700/a004720/lroc_color_16bit_srgb_4k.tif`,
}
await Promise.all(Object.entries(maps).map(async ([id, url]) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  const input = Buffer.from(await res.arrayBuffer())
  for (const width of [2048, 4096]) {
    const info = await sharp(input).resize(width, width / 2).toColourspace('srgb').webp({ quality: 84 })
      .toFile(`public/textures/${id}-${width}.webp`)
    console.log(id, width, `${(info.size / 1024).toFixed(0)} KB`)
  }
}))
