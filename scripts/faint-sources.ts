/** What Gaia's fourth release says about the stars that binoculars show, and about some fainter ones close to us. */
import { gaiaJob, gaiaOf, gavo, paper, type Row } from './download.ts'
import { RAD, match, type Placed } from './sizes.ts'

/** What binoculars show under a dark sky, as magnitude in Gaia's light. */
export const BRIGHT = 9.5
/** The faintest of the others. Below that, too few have a measured speed toward us or away. */
export const FAINT = 13
/** Neighbors: closer than 100 light-years, as parallax in thousandths of an arcsecond. */
export const NEAR_MAS = 32.6156
/** Those that come close enough within so many million years, before or after today, are for the travel through time that is planned. */
export const YEARS_M = 5

const steps = (name: string, at: number[]) => at.slice(1).map((to, i) => `${name} >= ${at[i]} AND ${name} < ${to}`)
/** The server gives up on questions that are too clever, so there are only simple ones, and the rest is sorted out later. */
const QUESTIONS = [
  ...steps('phot_g_mean_mag', [0, 7, 8, 8.6, 9, 9.3, BRIGHT]).map((slice) => `${slice} AND parallax > 10 * parallax_error`),
  `parallax >= ${NEAR_MAS} AND phot_g_mean_mag < ${FAINT}`,
]
/**
 * The fainter ones farther out are too many for it, but ESA's archive can do that, up to 650 light-years away. Some that come close start from
 * even farther, and are not there.
 */
const FARTHER = steps('parallax', [5, 5.4, 5.9, 6.5, 7.5, 10, NEAR_MAS]).map((slice) => `${slice} AND phot_g_mean_mag >= ${BRIGHT} AND phot_g_mean_mag < ${FAINT} AND radial_velocity IS NOT NULL`)

const COLUMNS = 'source_id, ra, dec, parallax, parallax_error, pmra, pmdec, radial_velocity AS rv, radial_velocity_error AS rv_error, phot_g_mean_mag AS mag, phot_bp_mean_mag AS bp, phot_rp_mean_mag AS rp, ruwe'
const MOTION = ['parallax', 'parallax_error', 'pmra', 'pmdec']
/**
 * By mistake, the table lacks the distance and the motion of three million stars with a companion, a tenth of the bright ones:
 * https://www.cosmos.esa.int/web/gaia/dr4-known-issues, 2 December 2026. The tables of the companions have them.
 */
const COMPANIONS = ['nss_acceleration_astro', 'nss_two_body_orbit']
async function recovered() {
  const rows: Row[] = []
  for (const slice of steps('phot_g_mean_mag', [0, 8, 8.3, 8.6, 8.8, 9, 9.15, 9.3, 9.4, BRIGHT])) rows.push(...await gavo(`SELECT ${COLUMNS} FROM gaia.dr4lite WHERE ${slice} AND parallax IS NULL`))
  let lost = rows
  for (const name of COMPANIONS) {
    const found = new Map((await gaiaOf(`gaiadr4.${name}`, MOTION, lost.map((r) => r.source_id))).map((r) => [r.source_id, r]))
    for (const r of lost) Object.assign(r, found.get(r.source_id))
    lost = lost.filter((r) => !r.parallax)
  }
  console.log(`${rows.length - lost.length} of ${rows.length} bright stars without a distance have one in the tables of the companions`)
  // The faint neighbors among them can only be found from the other side.
  const near: Row[] = []
  for (const name of COMPANIONS) {
    near.push(...await gaiaJob(`SELECT ${COLUMNS.split(', ').map((c) => `${MOTION.includes(c) ? 'n' : 's'}.${c}`).join(', ')} FROM gaiadr4.${name} AS n JOIN gaiadr4.gaia_source AS s ON s.source_id = n.source_id WHERE n.parallax >= ${NEAR_MAS} AND s.parallax IS NULL AND s.phot_g_mean_mag >= ${BRIGHT} AND s.phot_g_mean_mag < ${FAINT}`))
  }
  console.log(`So do ${near.length} faint neighbors`)
  return [...rows.filter((r) => r.parallax), ...near]
}

/** Asked for star by star. */
const MORE: Record<string, string[]> = {
  gaia_source: ['tentative_parallax_bias'],
  ap_xp: ['teff_gspphot', 'radius_flame', 'radius_flame_lower', 'radius_flame_upper'],
}
const SPECTRA = ['teff_gspspec', 'radius_flame_spec', 'radius_flame_spec_lower', 'radius_flame_spec_upper']
const VARIES = ['in_vari_long_period_variable', 'in_vari_cepheid', 'in_vari_eclipsing_binary', 'trimmed_range_mag_g_fov']
/** Magnitudes between which there are about equally many of the bright stars, few enough for an answer within the minute that the archive allows. */
const SLICES = [0, ...Array.from({ length: 36 }, (_, i) => Number((BRIGHT + Math.log10((i + 1) / 36) / 0.45).toFixed(3)))]

/** Where they are and how they move. */
export async function faintPlaces(farther = true) {
  const stars = new Map<string, Row>()
  for (const where of QUESTIONS) for (const r of await gavo(`SELECT ${COLUMNS} FROM gaia.dr4lite WHERE ${where}`)) stars.set(r.source_id, r)
  for (const r of await recovered()) stars.set(r.source_id, r)
  if (farther) for (const where of FARTHER) for (const r of await gaiaJob(`SELECT ${COLUMNS} FROM gaiadr4.gaia_source WHERE ${where}`)) stars.set(r.source_id, r)
  return stars
}

/** What was fitted to a star, as Gaia's documentation explains it at `astrometric_params`. Up to this, it is for a single star: with a color, without, or by the method for the surroundings of bright stars. */
const SINGLE = 95
/**
 * So many times as far off as those of a good fit (`ruwe`), and a distance can be anything. Below, 1 in 1,000 differs plainly from what
 * Hipparcos measured, above 1 in 55. Among the neighbors, the wrong ones gather, because too large a parallax looks like a small distance.
 */
const [POOR, POOR_NEAR] = [10, 1.4]
/** Seconds of arc. Two stars this close in the sky and at the same distance belong together. */
const PAIR = 10

/**
 * The stars whose distance can be trusted. Without that measure of the fit, either Gaia has fitted a companion, too, or the values are those of a
 * method for the surroundings of bright stars, whose errors cannot be trusted: one in 25 of them is plainly wrong. These and the poor fits need a
 * witness: the release before, Hipparcos, or a companion.
 */
export async function trusted<S extends Placed & { row: Row }>(stars: S[]) {
  const without = stars.filter((s) => !s.row.ruwe)
  const codes = new Map((await gaiaOf('gaiadr4.gaia_source', ['astrometric_params'], without.map((s) => s.row.source_id))).map((r) => [r.source_id, +r.astrometric_params]))
  for (const { row } of without) {
    // Above that of a single star, it says what was fitted for a companion: an acceleration, an orbit, or a light that wanders between two.
    if ((codes.get(row.source_id) ?? 0) > SINGLE) row.companion = 'true'
    else row.rough = 'true'
  }
  const doubtful = stars.filter(({ row }) => row.rough || +row.ruwe > (+row.parallax >= NEAR_MAS ? POOR_NEAR : POOR))
  const agrees = ({ row }: S, parallax: number, error: number) =>
    parallax > 0 && Math.abs(+row.parallax - parallax) < Math.max(0.1 * +row.parallax, Math.min(0.3 * +row.parallax, 5 * Math.hypot(+row.parallax_error, error)))
  // Many stars had another number before, so the archive has a list of what was close to each of them then.
  const ids = doubtful.map((s) => s.row.source_id).sort()
  const before = new Map<string, Row[]>()
  for (let i = 0; i < ids.length; i += 1500) {
    const some = await gaiaJob(`SELECT n.source_id, g.parallax, g.parallax_error FROM gaiadr4.dr3_neighbourhood AS n JOIN gaiadr3.gaia_source AS g ON g.source_id = n.dr3_source_id WHERE n.source_id IN (${ids.slice(i, i + 1500).join(', ')})`)
    for (const r of some) before.set(r.source_id, [...(before.get(r.source_id) ?? []), r])
  }
  const hipparcos = match('Hipparcos as a witness', doubtful, (await paper('I/311/hip2', ['Plx', 'e_Plx', '_RAJ2000', '_DEJ2000']))
    .map(([mas, off, ra, dec]) => ({ mas: +mas, off: +off, ra: +ra * RAD, dec: +dec * RAD })), 2000, 5, (_, __, away) => away)
  const alone = doubtful.filter((s) => !before.get(s.row.source_id)?.some((r) => agrees(s, +r.parallax, +r.parallax_error)) && !agrees(s, hipparcos.get(s.at)?.mas ?? 0, hipparcos.get(s.at)?.off ?? 0))
  const wrong = new Set(alone)
  const companions = match('A companion as a witness', alone, stars.filter((s) => !wrong.has(s)).map(({ ra, dec, row }) => ({ ra, dec, row })), 2000, PAIR, (s, { row }, away) => (agrees(s, +row.parallax, +row.parallax_error) ? away : null))
  for (const s of alone) if (companions.has(s.at)) wrong.delete(s)
  console.log(`${doubtful.length} stars need a witness for their distance, and ${wrong.size} have none`)
  return stars.filter((s) => !wrong.has(s))
}

/** Everything else, added to the same rows. For many stars at once, the archive is faster when it is asked for all of a brightness. */
export async function describe(rows: Row[]) {
  const stars = new Map(rows.map((r) => [r.source_id, r]))
  const add = (found: Row[]) => { for (const { source_id, ...r } of found) { const star = stars.get(source_id); if (star) Object.assign(star, r) } }
  for (const [name, columns] of Object.entries(MORE)) add(await gaiaOf(`gaiadr4.${name}`, columns, [...stars.keys()]))
  // How bright a star is on average can be a little different there, above all if it varies much.
  for (const slice of steps('mean_mag_g_fov', [0, 8.5, 9, 9.3, 9.6, 9.9, 10.2, 10.5])) add(await gaiaJob(`SELECT source_id, ${VARIES.join(', ')} FROM gaiadr4.vari_summary WHERE ${slice}`))
  for (const slice of steps('s.phot_g_mean_mag', SLICES)) {
    add(await gaiaJob(`SELECT s.source_id, ${SPECTRA.map((x) => `r.${x}`).join(', ')}, h.teff_esphs FROM gaiadr4.gaia_source AS s LEFT JOIN gaiadr4.ap_rvs AS r ON r.source_id = s.source_id LEFT JOIN gaiadr4.ap_hot AS h ON h.source_id = s.source_id WHERE ${slice}`))
  }
  const faint = rows.filter((r) => +r.mag >= BRIGHT).map((r) => r.source_id)
  add(await gaiaOf('gaiadr4.ap_rvs', SPECTRA, faint))
  add(await gaiaOf('gaiadr4.vari_summary', VARIES, faint))
}
