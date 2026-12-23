/**
 * Earth's air (see sources: air, ozone). Scattering and absorption per km at 680, 550 and
 * 440 nm, with air thinning out over 8 km, haze over 1.2 km, and ozone around 25 km.
 */
export const AIR = {
  topKm: 100,
  rayleigh: [5.802e-3, 13.558e-3, 33.1e-3],
  ozone: [0.65e-3, 1.881e-3, 0.085e-3],
  haze: 3.996e-3,
  hazeLoss: 4.44e-3,
  airKm: 8,
  hazeKm: 1.2,
  ozoneKm: 25,
  ozoneHalfWidthKm: 15,
}

/**
 * Share of sunlight that reaches a point `h` km up, for a Sun at zenith angle acos(mu),
 * by adding up what the air takes along the way out.
 */
export function sunlight(h: number, mu: number, radius: number, steps = 64) {
  const r = radius + h
  const way = -r * mu + Math.sqrt((radius + AIR.topKm) ** 2 - r * r * (1 - mu * mu))
  const sum = [0, 0, 0]
  let a = 0
  for (let i = 1; i <= steps; i++) {
    const b = way * (i / steps) ** 2 // steps grow, because the air is densest at the start
    const m = (a + b) / 2
    const up = Math.max(0, Math.sqrt(r * r + m * m + 2 * r * mu * m) - radius)
    const air = Math.exp(-up / AIR.airKm) * (b - a)
    const haze = Math.exp(-up / AIR.hazeKm) * (b - a)
    const ozone = Math.max(0, 1 - Math.abs(up - AIR.ozoneKm) / AIR.ozoneHalfWidthKm) * (b - a)
    for (let c = 0; c < 3; c++) sum[c] += AIR.rayleigh[c] * air + AIR.hazeLoss * haze + AIR.ozone[c] * ozone
    a = b
  }
  return sum.map((s) => Math.exp(-s))
}

/** Cosine of the zenith angle at which the ground starts to hide the Sun. */
export const horizon = (h: number, radius: number) => -Math.sqrt(1 - (radius / (radius + h)) ** 2)

export const TABLE = { width: 128, height: 48 }

/** All of `sunlight` as RGBA rows: from the horizon to the zenith, from the ground to the top. */
export function sunlightTable(radius: number) {
  const { width, height } = TABLE
  const out = new Float32Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const h = AIR.topKm * (y / (height - 1)) ** 2
    const low = horizon(h, radius)
    for (let x = 0; x < width; x++) {
      const mu = low + (1 - low) * (x / (width - 1)) ** 2
      out.set([...sunlight(h, mu, radius), 1], (y * width + x) * 4)
    }
  }
  return out
}
