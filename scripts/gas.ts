/**
 * The hot gas around the black hole, as radio telescopes on Earth would see it from any side. Lengths are in radii of the
 * horizon, and z is the axis that the gas turns around.
 *
 * The gas is the model of Broderick et al. 2011, https://arxiv.org/abs/1011.2770, equations 2 to 4, after Yuan et al. 2003:
 * thin, hot, as thick as it is wide, and on circular orbits. How dense, hot, and magnetic it is at 2.5 radii comes from
 * the uniform ball that the Event Horizon Telescope matches to its own measurements, https://arxiv.org/abs/2311.09478,
 * section 2.2. The hole does not spin here, because nobody knows how fast it does.
 */
const AT = 2.5
/** The temperature there, as a multiple of the rest energy of an electron, and the magnetic field in gauss. */
const HOT = 10
const FIELD = 29
/** How much of the light from behind it the gas there holds back, per radius of the horizon. From the same ball, which has a radius of 2.5 and an optical depth of 0.4. */
const THICK = 0.16
/** What the telescope listens to, GHz. */
const RADIO = 230
/** Turns of an electron in a field of one gauss, GHz. */
const GYRO = 0.0027992
/** Beyond this, the gas adds nothing that could be seen. */
const REACH = 30
/** Where light starts to be followed, far outside of everything. */
const FAR = 1000
/** Closer than this, light falls in. */
const IN = 1.005

/** How brightly hot electrons shine at a frequency, compared with the one that they prefer. Mahadevan et al. 1996, https://arxiv.org/abs/astro-ph/9601073. */
const spectrum = (x: number) => x ** (-1 / 6) * (1 + 0.4 * x ** -0.25 + 0.5316 * x ** -0.5) * Math.exp(-1.8899 * Math.cbrt(x))
/** Light from gas of some density, in units of that at 2.5 radii, at a frequency that its own electrons see. */
function shine(density: number, hot: number, field: number, nu: number) {
  const x = (2 * nu) / (3 * GYRO * field * hot * hot)
  return (density * nu * spectrum(x)) / (hot * hot)
}
const UNIT = shine(1, HOT, FIELD, RADIO)

/**
 * How much bluer light was where the gas sent it. The gas circles, and inside of 3 radii, where no circle is stable, it
 * falls in from there. `along` is the way of the light, followed backward, so from the eye to the gas.
 */
function shift(x: number, y: number, ax: number, ay: number, az: number, z: number, r: number) {
  const flat = Math.hypot(x, y) || 1e-9
  const round = (ay * x - ax * y) / flat
  const out = (ax * x + ay * y + az * z) / r
  const slow = 1 - 1 / r
  if (r > 3) {
    const u = 1 / Math.sqrt(1 - 1.5 / r)
    return u * (1 + Math.sqrt(0.5 / r) * round)
  }
  const [energy, spin] = [Math.sqrt(8 / 9), Math.sqrt(3)]
  const fall = -Math.sqrt(Math.max(0, energy ** 2 - slow * (1 + (spin / r) ** 2)))
  return energy / slow + (spin / r) * round + (fall / slow) * out
}

/** Brightness where a line of sight ends up that would pass the hole at `right` and `up`, for somebody who looks from so far off the axis, in radians. */
export function brightness(tilt: number, right: number, up: number) {
  const [s, c] = [Math.sin(tilt), Math.cos(tilt)]
  const back = Math.sqrt(FAR ** 2 - right ** 2 - up ** 2)
  // Toward the eye is [s, 0, c], to the right [0, 1, 0], and up [-c, 0, s].
  let [x, y, z] = [back * s - up * c, right, back * c + up * s]
  let [vx, vy, vz] = [-s, 0, -c]
  const turn = (y * vz - z * vy) ** 2 + (z * vx - x * vz) ** 2 + (x * vy - y * vx) ** 2
  let [light, clear] = [0, 1]
  for (;;) {
    const r = Math.sqrt(x * x + y * y + z * z)
    if (r < IN || (r > REACH && x * vx + y * vy + z * vz > 0)) return light
    const step = r > REACH ? 0.1 * r : 0.02 * r
    // The path of light around a mass without spin, in half steps.
    const pull = (-1.5 * turn) / r ** 5
    const [hx, hy, hz] = [vx + 0.5 * step * pull * x, vy + 0.5 * step * pull * y, vz + 0.5 * step * pull * z]
    const [nx, ny, nz] = [x + step * hx, y + step * hy, z + step * hz]
    const [mx, my, mz] = [(x + nx) / 2, (y + ny) / 2, (z + nz) / 2]
    const m = Math.sqrt(mx * mx + my * my + mz * mz)
    if (m < REACH && m > IN) {
      const density = (m / AT) ** -1.1 * Math.exp((-mz * mz) / (2 * (mx * mx + my * my) + 1e-9))
      if (density > 1e-5) {
        const hot = HOT * (m / AT) ** -0.84
        const bluer = shift(mx, my, hx, hy, hz, mz, m)
        const nu = RADIO * bluer
        const thick = (THICK * (shine(density, hot, FIELD * Math.sqrt((density * AT) / m), nu) / UNIT) * RADIO ** 2 * HOT) / (nu * nu * hot)
        const held = 1 - Math.exp(-thick * bluer * step)
        light += (clear * held * nu * nu * hot) / (RADIO ** 2 * HOT) / bluer ** 3
        clear *= 1 - held
      }
    }
    const n = Math.sqrt(nx * nx + ny * ny + nz * nz)
    const later = (-1.5 * turn) / n ** 5
    ;[x, y, z] = [nx, ny, nz]
    ;[vx, vy, vz] = [hx + 0.5 * step * later * nx, hy + 0.5 * step * later * ny, hz + 0.5 * step * later * nz]
  }
}

/** Finest detail that is calculated, before the telescope blurs it. */
const FINE = 0.125
/**
 * A square picture that reaches so far from the middle to each side, rows from the top. `blur` is how wide the telescope
 * makes a point, from half to half of its brightness.
 */
export function picture(tilt: number, size: number, reach: number, blur: number) {
  const sigma = blur / (2 * Math.sqrt(2 * Math.log(2)))
  const half = Math.ceil((reach + 3.5 * sigma) / FINE)
  const wide = 2 * half
  const at = (i: number) => (i + 0.5 - half) * FINE
  const sharp = new Float64Array(wide * wide)
  for (let row = 0; row < wide; row++) for (let i = 0; i < wide; i++) sharp[row * wide + i] = brightness(tilt, at(i), -at(row))
  /** The share of each fine point in one of the picture, along one side of it. */
  const shares = Array.from({ length: size }, (_, k) => {
    const middle = ((k + 0.5) / size) * 2 * reach - reach
    const all = Array.from({ length: wide }, (_, i) => Math.exp(-0.5 * ((at(i) - middle) / sigma) ** 2))
    const sum = all.reduce((a, b) => a + b)
    return all.map((v) => v / sum)
  })
  const rows = shares.map((share) => Array.from({ length: wide }, (_, i) => share.reduce((sum, v, row) => sum + v * sharp[row * wide + i], 0)))
  return Float64Array.from({ length: size * size }, (_, i) => shares[i % size].reduce((sum, v, k) => sum + v * rows[Math.floor(i / size)][k], 0))
}
