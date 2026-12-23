/** A smooth surface around a center, through distances measured in some directions. */
import type { Vec3 } from './ephemeris.ts'

const RAD = Math.PI / 180

/** Direction to a longitude and latitude in degrees. */
export const toward = (lon: number, lat: number): Vec3 => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)]

/** How two directions belong together: the cube of the distance between their points on a ball gives the least bent surface. */
export const bond = (p: Vec3, q: Vec3) => {
  const square = Math.max(0, 2 - 2 * (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))
  return square * Math.sqrt(square)
}

/** The value in any direction. The first weights belong to `places`, the last four to an even part and a tilt along each axis. */
export const surface = (places: Vec3[], weights: number[]) => {
  const [even, x, y, z] = weights.slice(-4)
  return (u: Vec3) => {
    let sum = even + x * u[0] + y * u[1] + z * u[2]
    for (let i = 0; i < places.length; i++) sum += weights[i] * bond(u, places[i])
    return sum
  }
}
