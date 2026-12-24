/** The form of the two star files, for scripts/build-stars.ts, which writes them, and stars.ts, which reads them. */

/** stars.bin, one kind after the other: direction 3 × 32 bits, speed away, brightness, and color 16 each. */
export const SKY_BYTES = 18
/** distances.bin: light-years 32 bits, 0 if nobody knows. Motion to the east and to the north, speed away, and error 16 each. Source 8 bits. */
export const AWAY_BYTES = 13
/** Motion across the sky is in steps of 0.4 thousandths of an arcsecond per year. Speed away is in fiftieths of a km/s. */
export const STEP_MOTION = 0.4
/** The error of a distance is in steps of 1/10,000 of it. */
export const STEP_ERROR = 1e-4
/** "Never measured", for a color index or a speed. */
export const UNMEASURED = 32767
/** Light-years in a parsec. */
export const PARSEC_LY = (149597870.7 * 648000) / Math.PI / (299792.458 * 86400 * 365.25)
/** Who measured the distance and the motion. The place in this list is what the file holds. */
export const SOURCES = ['dr4', 'hipparcos', 'akeson', 'harper', 'torres2022'] as const
