/** Reads the one kind of OpenEXR file needed here: red, green and blue as 16-bit floats, in compressed blocks of 16 rows. */
import { inflateSync } from 'node:zlib'

const ROWS = 16
const half = (bits: number) => {
  const [exponent, fraction] = [(bits >> 10) & 31, (bits & 1023) / 1024]
  return (bits >> 15 ? -1 : 1) * (exponent ? 2 ** (exponent - 15) * (1 + fraction) : 2 ** -14 * fraction)
}

/** Linear light, three numbers for each pixel, from the upper left. */
export function readExr(file: Buffer) {
  const head = new Map<string, Buffer>()
  let at = 8
  while (file[at]) {
    const [name, type] = [file.indexOf(0, at), file.indexOf(0, file.indexOf(0, at) + 1)]
    const size = file.readInt32LE(type + 1)
    head.set(file.toString('latin1', at, name), file.subarray(type + 5, type + 5 + size))
    at = type + 5 + size
  }
  at++
  const channels = [...head.get('channels')!.toString('latin1').matchAll(/([A-Z]+)\0([\0-\x02])\0\0\0/g)].map(([, name, type]) => name + type.charCodeAt(0)).join()
  if (channels !== 'B1,G1,R1' || head.get('compression')![0] !== 3) throw new Error(`Another kind of OpenEXR file: ${channels}`)
  const [width, height] = [head.get('dataWindow')!.readInt32LE(8) + 1, head.get('dataWindow')!.readInt32LE(12) + 1]

  const light = new Float32Array(width * height * 3)
  for (let block = 0; block < Math.ceil(height / ROWS); block++) {
    const start = Number(file.readBigUInt64LE(at + block * 8))
    const [top, size] = [file.readInt32LE(start), file.readInt32LE(start + 4)]
    const rows = Math.min(ROWS, height - top)
    let bytes = file.subarray(start + 8, start + 8 + size)
    // A block that would not shrink is stored as it is. The others hold differences, and first all even bytes, then all odd ones.
    if (size < rows * width * 6) {
      const packed = inflateSync(bytes)
      for (let i = 1; i < packed.length; i++) packed[i] = packed[i - 1] + packed[i] - 128
      const middle = (packed.length + 1) >> 1
      bytes = Buffer.from(packed.map((_, i) => packed[i & 1 ? middle + (i >> 1) : i >> 1]))
    }
    for (let y = 0; y < rows; y++) for (let c = 0; c < 3; c++) for (let x = 0; x < width; x++) {
      light[((top + y) * width + x) * 3 + 2 - c] = half(bytes.readUInt16LE(((y * 3 + c) * width + x) * 2))
    }
  }
  return { width, height, light }
}
