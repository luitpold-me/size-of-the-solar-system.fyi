import { gaia } from './download.ts'

/** What the eye sees, with some margin, and all close neighbors. */
export const BRIGHT = '(p.hp_mag < 7.5 OR p.plx > 90)'
/** What Gaia's fourth release has of them, by their number in Hipparcos. */
export const brightPlaces = () => gaia(`SELECT h.original_ext_source_id AS hip, g.parallax, g.parallax_error, g.tentative_parallax_bias AS bias, g.pmra, g.pmdec, g.radial_velocity, g.radial_velocity_error FROM gaiadr3.hipparcos2_best_neighbour AS h JOIN public.hipparcos_newreduction AS p ON p.hip = h.original_ext_source_id JOIN gaiadr4.dr3_neighbourhood AS n ON n.dr3_source_id = h.source_id JOIN gaiadr4.gaia_source AS g ON g.source_id = n.source_id WHERE n.probable_match = 'true' AND g.parallax IS NOT NULL AND g.ruwe < 1.4 AND ${BRIGHT}`)
