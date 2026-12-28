import { seen, type Haze, type Scattered } from './scatter.ts'

/**
 * How bright the haze of Pluto is beside the globe, as the camera MVIC of New Horizons saw it in July 2015: figure 17 of Kutsop and
 * others 2021, https://doi.org/10.3847/PSJ/abdcaf (CC BY 4.0), corrected by Charon. A row for each 20 km from the ground up to
 * 180 km, a column for each angle between the Sun and the viewer. Less than zero is noise. 1 is a white surface facing the Sun.
 */
export const PLUTO_SEEN = {
  angles: [16, 17, 18, 39, 40, 166, 167, 170],
  /** At 0.62 micrometers. */
  red: [
    [0.005927, 0.019227, 0.0186, 0.016838, 0.019815, 0.107607, 0.146532, 0.192724],
    [0.009039, 0.014639, 0.015524, 0.011914, 0.013447, 0.091753, 0.119215, 0.137186],
    [0.008997, 0.012396, 0.013358, 0.007913, 0.009697, 0.064617, 0.082444, 0.094017],
    [0.008829, 0.01044, 0.011468, 0.006, 0.007049, 0.044304, 0.055607, 0.066536],
    [0.008904, 0.008924, 0.010383, 0.00509, 0.00519, 0.029606, 0.039037, 0.044273],
    [0.008341, 0.007851, 0.009339, 0.004225, 0.004246, 0.019005, 0.025303, 0.028924],
    [0.008157, 0.006814, 0.008231, 0.003314, 0.004241, 0.011139, 0.015887, 0.018458],
    [0.007608, 0.006099, 0.007452, 0.00242, 0.00334, 0.005967, 0.009628, 0.011675],
    [0.007296, 0.005569, 0.007058, 0.002378, 0.002418, 0.002383, 0.004877, 0.007845],
  ],
  /** At 0.475 micrometers. */
  blue: [
    [0.010961, 0.022631, 0.028331, 0.030089, 0.035596, 0.2638, 0.361231, 0.525643],
    [0.019047, 0.018883, 0.025253, 0.018376, 0.022347, 0.233165, 0.283356, 0.364229],
    [0.017848, 0.015626, 0.022311, 0.010552, 0.014455, 0.16847, 0.199371, 0.255988],
    [0.017121, 0.013235, 0.019772, 0.010507, 0.010521, 0.118328, 0.136512, 0.185048],
    [0.014906, 0.011271, 0.016559, 0.00659, 0.006579, 0.08411, 0.095228, 0.125188],
    [0.015012, 0.008248, 0.01307, 0.002547, 0.00258, 0.055749, 0.062351, 0.085859],
    [0.015228, 0.00836, 0.013247, -0.00153, 0.00256, 0.035685, 0.041366, 0.055917],
    [0.015178, 0.005033, 0.009602, -0.00153, -0.00153, 0.02325, 0.025268, 0.03806],
    [0.012331, 0.005027, 0.009608, -0.00151, -0.00152, 0.011313, 0.013182, 0.0253],
  ],
}

/** What New Horizons would have seen of a haze at one height, in km, and angle, in degrees: the middle of what is all around the globe. */
export function around(haze: Haze, light: Scattered, columns: number, km: number, degrees: number) {
  const all = [10, 30, 50, 70, 90, 110, 130, 150, 170].map((side) => {
    const [r, a] = [haze.floor + km, (side * Math.PI) / 180]
    return seen(haze, light, columns, r * Math.cos(a), r * Math.sin(a), (degrees * Math.PI) / 180)
  })
  return all.sort((a, b) => a - b)[4]
}

/**
 * How many times brighter a haze is than what was measured, for each height and angle. On the side of the Sun only up to 80 km:
 * above that, the measured light hardly gets less with height, and the other camera saw much less.
 */
export function compared(haze: Haze, light: Scattered, columns: number, color: 'red' | 'blue') {
  return PLUTO_SEEN[color].flatMap((row, i) => row.flatMap((value, j) => {
    const [km, degrees] = [i * 20 + 10, PLUTO_SEEN.angles[j]]
    return degrees > 90 || km < 80 ? [{ km, degrees, ratio: around(haze, light, columns, km, degrees) / value }] : []
  }))
}

/** How far off a haze is on the whole. It is what the values in hazes.ts make as small as possible. Single values that are far off count less. */
export const misfit = (ratios: { ratio: number }[]) => ratios.reduce((sum, { ratio }) => sum + Math.sqrt(1 + (Math.log(ratio) / 0.2) ** 2) - 1, 0) / ratios.length
