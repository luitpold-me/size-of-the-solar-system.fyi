/** Reads what this project needs of FITS, the file format of astronomical images. */
export interface Unit {
  header: Record<string, string | number>
  start: number
}

export function readFits(file: Buffer): Unit[] {
  const units: Unit[] = []
  let at = 0
  while (at < file.length) {
    const header: Unit['header'] = {}
    for (let end = false; !end; at += 2880) {
      for (let i = at; i < at + 2880 && !end; i += 80) {
        const card = file.toString('latin1', i, i + 80)
        const key = card.slice(0, 8).trim()
        end = key === 'END'
        if (card[8] !== '=') continue
        const text = card.slice(10).trim()
        const value = text.startsWith("'") ? text.slice(1, text.indexOf("'", 1)) : text.split('/')[0]
        header[key] = text.startsWith("'") || Number.isNaN(Number(value)) ? value.trim() : Number(value)
      }
    }
    units.push({ header, start: at })
    const axes = Array.from({ length: Number(header.NAXIS) }, (_, i) => Number(header[`NAXIS${i + 1}`]))
    const bytes = axes.length ? (Math.abs(Number(header.BITPIX)) / 8) * axes.reduce((a, b) => a * b) + Number(header.PCOUNT ?? 0) : 0
    at += Math.ceil(bytes / 2880) * 2880
  }
  return units
}

/** Pixels of a 32-bit image, first row at the bottom. */
export function pixelsOf(file: Buffer, { header, start }: Unit) {
  const [width, height] = [Number(header.NAXIS1), Number(header.NAXIS2)]
  if (header.BITPIX !== -32) throw new Error(`Unexpected number format ${header.BITPIX}`)
  return { width, height, data: Float32Array.from({ length: width * height }, (_, i) => file.readFloatBE(start + i * 4)) }
}
