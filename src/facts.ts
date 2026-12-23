import { BODIES, called, info, isProbe, moonsOf, type BodyId } from './bodies.ts'
import { MAPS } from './maps.ts'
import { heightOf, ringOf, spanOf, type Orbit } from './orbits.ts'
import { axesOf } from './rotation.ts'
import { AU_KM, C_KM_S, dot, isPoint, physical, radiusOf, unit, type SolarSystem } from './system.ts'
import { toUnix } from './time.ts'

/** Every value on screen names its source. The type makes `source` mandatory. */
export const SOURCES = {
  horizons: { label: 'JPL Horizons. Distances, speeds, light times and orbits are calculated from its positions, some brightnesses are from its data sheets', url: 'https://ssd.jpl.nasa.gov/horizons/' },
  pck: { label: 'NASA NAIF pck00011', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc' },
  dawn: { label: 'Rotation of Ceres and Vesta, NASA NAIF, Dawn mission', url: 'https://naif.jpl.nasa.gov/pub/naif/DAWN/kernels/pck/' },
  gm: { label: 'JPL DE440 masses', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/gm_de440.tpc' },
  gravity: { label: 'NIST CODATA', url: 'https://physics.nist.gov/cgi-bin/cuu/Value?bg' },
  planets: { label: 'JPL planetary parameters', url: 'https://ssd.jpl.nasa.gov/planets/phys_par.html' },
  satellites: { label: 'JPL satellite elements', url: 'https://ssd.jpl.nasa.gov/sats/elem/sep.html' },
  discovery: { label: 'JPL, discovery of all moons', url: 'https://ssd.jpl.nasa.gov/sats/discovery.html' },
  sbdb: { label: 'JPL Small-Body Database', url: 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html' },
  sbdbQuery: { label: 'JPL Small-Body Database, all known orbits', url: 'https://ssd.jpl.nasa.gov/tools/sbdb_query.html' },
  brightness: { label: 'NASA CNEOS, sizes that go with a brightness', url: 'https://cneos.jpl.nasa.gov/tools/ast_size_est.html' },
  ossos: { label: 'Bannister et al. 2018, where a large search for distant objects looked', url: 'https://arxiv.org/abs/1805.11740' },
  laskar: { label: 'The way of calculating, Laskar and Robutel 2001', url: 'https://doi.org/10.1023/A:1012098603882' },
  jupiterShape: { label: 'Gravity of Jupiter’s flat shape, Durante 2020', url: 'https://doi.org/10.1029/2019GL086572' },
  saturnShape: { label: 'Gravity of Saturn’s flat shape, Iess 2019', url: 'https://doi.org/10.1126/science.aat2965' },
  uranusShape: { label: 'Gravity of Uranus’ flat shape, Jacobson 2014', url: 'https://doi.org/10.1088/0004-6256/148/5/76' },
  neptuneShape: { label: 'Gravity of Neptune’s flat shape, Jacobson 2009', url: 'https://doi.org/10.1088/0004-6256/137/5/4322' },
  lostMoons: { label: 'Orbits of Saturn’s outer moons and how certain they are, Jacobson 2022', url: 'https://doi.org/10.3847/1538-3881/ac98c7' },
  wisdom: { label: 'The way of calculating, Wisdom and Holman 1991', url: 'https://doi.org/10.1086/115978' },
  wikipedia: { label: 'Wikipedia, the article of each object, which names the papers', url: 'https://en.wikipedia.org/wiki/List_of_Solar_System_objects_by_size' },
  pioneer11: { label: 'NASA, Pioneer 11', url: 'https://science.nasa.gov/mission/pioneer-11/' },
  newhorizons: { label: 'NASA, New Horizons', url: 'https://science.nasa.gov/mission/new-horizons/' },
  voyager: { label: 'NASA Voyager fact sheet', url: 'https://science.nasa.gov/mission/voyager/fact-sheet/' },
  light: { label: 'BIPM, definition of the meter', url: 'https://www.bipm.org/en/si-base-units/metre' },
  au: { label: 'Astronomical unit', url: 'https://en.wikipedia.org/wiki/Astronomical_unit' },
  blueMarble: { label: 'NASA Earth Observatory, Blue Marble, December 2004', url: 'https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/' },
  moonKit: { label: 'NASA CGI Moon Kit (LRO)', url: 'https://svs.gsfc.nasa.gov/4720' },
  usgs: { label: 'Maps from spacecraft pictures, USGS Astrogeology and NASA', url: 'https://astrogeology.usgs.gov/search' },
  marsAlbedo: { label: 'How light Mars is, Mars Global Surveyor, USGS and Christensen et al. 2001', url: 'https://astrogeology.usgs.gov/search/map/mars_mgs_tes_global_bolometric_albedo_map_7410m' },
  marsTint: { label: 'Tint of Mars, Tianwen-1, Liu et al. 2024 (CC BY 4.0)', url: 'https://doi.org/10.1016/j.scib.2024.04.045' },
  vestaMap: { label: 'Map of Vesta, NASA Trek, DLR and the Dawn team', url: 'https://trek.nasa.gov/vesta/TrekWS/rest/cat/metadata/fgdc/html?label=Vesta_Dawn_HAMO_TrueClr_DLR_global_74ppd_IAU' },
  venusClouds: { label: 'Clouds of Venus, NASA/JPL-Caltech', url: 'https://science.nasa.gov/photojournal/venus-from-mariner-10/' },
  photojournal: { label: 'Maps from spacecraft pictures, NASA/JPL-Caltech/SSI/LPI', url: 'https://photojournal.jpl.nasa.gov/' },
  messenger: { label: 'MESSENGER at Mercury', url: 'https://en.wikipedia.org/wiki/MESSENGER' },
  voyagerFlybys: { label: 'Flybys of Voyager 2', url: 'https://en.wikipedia.org/wiki/Voyager_2' },
  galileo: { label: 'Galileo at Jupiter', url: 'https://en.wikipedia.org/wiki/Galileo_(spacecraft)' },
  cassini: { label: 'Cassini at Saturn', url: 'https://en.wikipedia.org/wiki/Cassini%E2%80%93Huygens' },
  plutoFlyby: { label: 'New Horizons at Pluto', url: 'https://en.wikipedia.org/wiki/New_Horizons' },
  smallMaps: { label: 'Maps of small bodies, P. Stooke, NASA PDS', url: 'https://sbn.psi.edu/pds/resource/stookemaps.html' },
  uranusMoons: { label: 'Maps of the moons of Uranus, Caltech/JPL/USGS', url: 'https://space.jpl.nasa.gov/tmaps/uranus.html' },
  opal: { label: 'Hubble OPAL program, clouds of Jupiter and Saturn, light of the rings: NASA, ESA, A. Simon, M. Wong (CC BY 4.0)', url: 'https://doi.org/10.17909/T9G593' },
  spectra: { label: 'Spectra of the giant planets and Titan, Karkoschka 1994, via NMSU', url: 'https://atmos.nmsu.edu/planetary_datasets/indexinfrared.html' },
  mallama: { label: 'Color of Mercury, Venus, Earth and Mars, Mallama 2017', url: 'https://arxiv.org/abs/1609.05048' },
  rolo: { label: 'Color of the Moon’s near side, ROLO model, Kieffer & Stone 2005', url: 'https://doi.org/10.1086/430185' },
  apollo: { label: 'Adjustment of that model to samples from Apollo, rimopy', url: 'https://github.com/goa-uva/rimopy' },
  fornasier: { label: 'Color of Phobos, Fornasier 2024', url: 'https://arxiv.org/abs/2403.12156' },
  mayorga: { label: 'Color of Jupiter’s large moons, Mayorga 2020', url: 'https://doi.org/10.3847/1538-3881/abb8df' },
  filacchione: { label: 'Color of Saturn’s moons, Filacchione 2022', url: 'https://arxiv.org/abs/2111.15541' },
  decam: { label: 'Color of Hyperion, Dark Energy Camera, 2022', url: 'https://arxiv.org/abs/2204.08391' },
  grav2003: { label: 'Color of small moons of Jupiter and Saturn, Grav 2003', url: 'https://arxiv.org/abs/astro-ph/0301016' },
  decolibus: { label: 'Color of Uranus’ moons, DeColibus 2026', url: 'https://doi.org/10.3847/PSJ/ae4a1b' },
  hicks: { label: 'Color of Triton, Hicks 2022', url: 'https://doi.org/10.3847/PSJ/ac5689' },
  grav2004: { label: 'Color of Nereid, Sycorax and Caliban, Grav 2004', url: 'https://doi.org/10.1086/424997' },
  mboss: { label: 'Color of distant dwarf planets and Charon, Hainaut 2012', url: 'https://doi.org/10.26093/cds/vizier.35460115' },
  gaia: { label: 'Color of asteroids, ESA Gaia DR3', url: 'https://doi.org/10.1051/0004-6361/202243791' },
  hergenrother: { label: 'Color of Bennu, Hergenrother 2013, as quoted here', url: 'https://arxiv.org/abs/1409.4704' },
  moskovitz: { label: 'Color of Didymos, Moskovitz 2023', url: 'https://arxiv.org/abs/2311.01971' },
  reddy: { label: 'Color of Apophis, Reddy 2022', url: 'https://doi.org/10.3847/PSJ/ac66eb' },
  cie: { label: 'CIE 1931 observer', url: 'https://cie.co.at/datatable/cie-1931-colour-matching-functions-2-degree-observer' },
  limbDarkening: { label: 'Limb darkening by color, Hestroffer & Magnan 1998 (eq. 8 here)', url: 'https://arxiv.org/abs/2407.21583' },
  corona: { label: 'Corona brightness, Baumbach 1937 (eq. 5.5 here)', url: 'https://science.gsfc.nasa.gov/671/staff/bios/cs/Nelson_Reginald/Chapter5.pdf' },
  chromosphere: { label: 'Chromosphere', url: 'https://en.wikipedia.org/wiki/Chromosphere' },
  air: { label: 'Air and haze, Bruneton 2017', url: 'https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/demo/demo.cc.html' },
  ozone: { label: 'Ozone, Hillaire 2020 (table 1)', url: 'https://diglib.eg.org/handle/10.1111/cgf14050' },
  ringOpacity: { label: 'Opacity of the rings, Cassini UVIS, Beta Centauri on December 8, 2008', url: 'https://pds-rings.seti.org/holdings/volumes/COUVIS_8xxx/COUVIS_8001/' },
  ringPhase: { label: 'How ring particles return light, Salo & French 2010 (eq. 12)', url: 'https://arxiv.org/abs/1007.0349' },
  ringNames: { label: 'Rings and gaps, IAU Gazetteer', url: 'https://planetarynames.wr.usgs.gov/Page/Rings' },
  ringThickness: { label: 'Rings of Saturn', url: 'https://en.wikipedia.org/wiki/Rings_of_Saturn' },
  hyg: { label: 'HYG star catalog (CC BY-SA 4.0)', url: 'https://codeberg.org/astronexus/hyg' },
  precession: { label: 'How Earth’s flat shape turns orbits, nodal precession', url: 'https://en.wikipedia.org/wiki/Nodal_precession' },
  leapSeconds: { label: 'NASA NAIF leap seconds', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/lsk/naif0012.tls' },
} as const

export type SourceId = keyof typeof SOURCES

export interface Fact {
  label: string
  value: string
  source: SourceId[]
}

interface Note {
  text: string
  source: SourceId[]
}

const USGS = 'https://astrogeology.usgs.gov/search/map'
const PHOTOJOURNAL = 'https://photojournal.jpl.nasa.gov/catalog'
const VOYAGER_GALILEO: Note = { text: 'Put together from pictures by Voyager, 1979, and Galileo, 1995 to 2003. Some places are much sharper than others.', source: ['usgs', 'voyagerFlybys', 'galileo'] }
const CASSINI_GREEN: Note = { text: 'Put together from pictures of Cassini’s first ten years at Saturn, in green light.', source: ['photojournal'] }
const VOYAGER_URANUS: Note = { text: 'Put together from Voyager 2 pictures of January 1986, the only visit so far. Only the south was in sunlight, so nobody has photographed the north.', source: ['uranusMoons', 'wikipedia', 'voyagerFlybys'] }
const NEW_HORIZONS: Note = { text: 'Put together from New Horizons pictures of July 2015, the only visit so far. Some places are much sharper than others.', source: ['usgs', 'plutoFlyby'] }

/** How the picture of each surface was made. `page` is where this very map comes from. */
const SURFACES: Partial<Record<BodyId, Note & { page?: string }>> = {
  earth: { text: 'Cloud-free satellite composite for December. The blue haze is sunlight scattered in the air, calculated from measured values, at its true height. Exposed like a photo. Clouds, seasons and city lights are not shown.', source: ['blueMarble', 'air', 'ozone'] },
  moon: { text: 'Color map from Lunar Reconnaissance Orbiter pictures.', source: ['moonKit'] },
  mercury: { text: 'Put together from pictures by MESSENGER, which circled Mercury from 2011 to 2015, in near-infrared light. The Sun stood low in them, so shadows are part of the map.', source: ['usgs', 'messenger'], page: `${USGS}/mercury_messenger_mdis_basemap_loi_global_mosaic_166m` },
  mars: { text: 'Put together from three missions: detail from the Viking orbiters, 1976 to 1980, how light each region is from Mars Global Surveyor, and its tint from Tianwen-1. Dust and ice change with the seasons, and the thin air is not shown.', source: ['usgs', 'marsAlbedo', 'marsTint'], page: `${USGS}/mars_viking_global_color_mosaic_925m` },
  phobos: { text: 'Put together from 26 Mars Express and 8 Viking pictures. Shadows are part of the map, and some areas are much sharper than others.', source: ['usgs'], page: `${USGS}/phobos_mars_express_src_global_mosaic_12m` },
  jupiter: { text: 'Its clouds as Hubble saw them on December 11, 2025, in color calculated from four filters. They never stand still, so they look different on other dates. Its thin, dark rings are not shown.', source: ['opal', 'cie'] },
  io: { text: 'Put together from pictures by Voyager, 1979, and Galileo, 1995 to 2003. The color for the eye is calculated from three filters, one of them infrared. Volcanoes have changed the ground since.', source: ['usgs', 'voyagerFlybys', 'galileo', 'cie'], page: `${USGS}/io_galileo_ssi_voyager_color_merged_global_mosaic_1km` },
  europa: { ...VOYAGER_GALILEO, page: `${USGS}/europa_voyager_galileo_ssi_global_mosaic_500m` },
  ganymede: { ...VOYAGER_GALILEO, page: `${USGS}/ganymede_voyager_galileo_ssi_global_mosaic_1km` },
  callisto: { ...VOYAGER_GALILEO, page: `${USGS}/callisto_galileo_voyager_global_mosaic_1km` },
  saturn: { text: 'Its bands are the average of each latitude, measured by Hubble in 2025 and, where the rings were in the way, in 2024. Single clouds and storms are not shown.', source: ['opal', 'cie'] },
  mimas: { text: 'Put together from Cassini pictures, 2004 to 2017.', source: ['photojournal', 'cassini'], page: `${PHOTOJOURNAL}/PIA17214` },
  enceladus: { text: 'Put together from more than 500 Cassini pictures, 2004 to 2017.', source: ['usgs', 'cassini'], page: `${USGS}/enceladus-cassini-global-mosaic-100m-schenk` },
  tethys: { ...CASSINI_GREEN, page: `${PHOTOJOURNAL}/PIA18439` },
  dione: { ...CASSINI_GREEN, page: `${PHOTOJOURNAL}/PIA18434` },
  rhea: { ...CASSINI_GREEN, page: `${PHOTOJOURNAL}/PIA18438` },
  iapetus: { text: `${CASSINI_GREEN.text} The dark half is real: it returns 4% of the light, the bright half up to 45%.`, source: ['photojournal', 'wikipedia'], page: `${PHOTOJOURNAL}/PIA18436` },
  phoebe: { text: 'Put together from Cassini pictures of June 2004. Some areas are only coarsely seen.', source: ['photojournal'], page: `${PHOTOJOURNAL}/PIA07775` },
  miranda: VOYAGER_URANUS, ariel: VOYAGER_URANUS, umbriel: VOYAGER_URANUS, titania: VOYAGER_URANUS, oberon: VOYAGER_URANUS,
  triton: { text: 'Put together from Voyager 2 pictures of August 1989, the only visit so far. The map has more contrast than the eye would see.', source: ['photojournal', 'voyagerFlybys'], page: `${PHOTOJOURNAL}/PIA18668` },
  pluto: { ...NEW_HORIZONS, page: `${USGS}/pluto_new_horizons_lorri_mvic_global_mosaic_300m` },
  charon: { ...NEW_HORIZONS, page: `${USGS}/charon_new_horizons_lorri_mvic_global_mosaic_300m` },
  ceres: { text: 'Put together from Dawn pictures of 2015. They were taken in different light, and shadows are part of the map.', source: ['usgs'], page: `${USGS}/ceres_dawn_fc_global_mosaic_140m` },
  vesta: { text: 'Put together from Dawn pictures of fall 2011, in natural color.', source: ['vestaMap'] },
  eros: { text: 'Put together from NEAR Shoemaker pictures, 2000 and 2001, in green light. The map shows how light the ground is, without shadows.', source: ['usgs'], page: `${USGS}/near_msi_albedo_mosaics` },
}

/** Spacecraft were there and maps exist, but retouched by hand or without places that show whether they are turned right. */
const NO_MAP: Note = { text: 'No map of it is shown, because none could be checked.', source: ['smallMaps'] }

/** Everything else worth knowing about a picture, or the lack of one. The brightened night side is added where it applies. */
const NOTES: Partial<Record<BodyId, Note[]>> = {
  sun: [{ text: 'Shown as through a strong filter. The edge is darker and warmer, as measured. The red rim is the chromosphere, up to 5,000 km high. Around it glows the corona, after the average of ten eclipses. Both are far too faint to see beside the disk, so they are brightened and their contrast is reduced: even at the edge, the corona is about 250,000 times fainter than the disk. Sunspots and streamers are not shown.', source: ['limbDarkening', 'chromosphere', 'corona'] }],
  saturn: [
    { text: 'The rings are as dense as Cassini measured on December 8, 2008, and as bright as Hubble saw them on June 6, 2018. They are only about 5 to 30 m thick, so seen from the side they vanish. The faint D, F, G and E rings are not shown.', source: ['ringOpacity', 'opal', 'ringPhase', 'ringThickness'] },
  ],
  venus: [{ text: 'Its clouds hide the ground and are mostly white. Their well-known patterns come from pictures that include ultraviolet light.', source: ['venusClouds'] }],
  deimos: [NO_MAP],
  ida: [NO_MAP],
  itokawa: [NO_MAP],
  titan: [{ text: 'An orange haze hides its ground.', source: ['wikipedia'] }],
  uranus: [{ text: 'Its faint clouds and its thin, dark rings are not shown.', source: ['wikipedia'] }],
  neptune: [{ text: 'Its clouds and its thin, dark rings are not shown.', source: ['wikipedia'] }],
  moon: [{ text: 'The color is that of its near side, measured from Earth.', source: ['rolo', 'apollo'] }],
  charon: [{ text: 'Its color rests on two filters.', source: ['mboss'] }],
  pluto: [{ text: 'Pluto and Charon both circle a point outside Pluto. The line is the path of that point.', source: ['horizons'] }],
  apophis: [{ text: 'On April 13, 2029, it passes about 31,600 km above the ground, closer than some satellites. Radar shows a long shape, about 450 by 170 m. It is shown as a ball.', source: ['wikipedia'] }],
  hyperion: [{ text: 'It tumbles so chaotically that nobody can say which side it shows on a given day.', source: ['pck'] }],
}

/** What there is to say about a probe besides its position. All dates are UTC. */
interface Flight {
  launched: string
  /** Source of that date, if it is not JPL's data sheet. */
  by?: SourceId
  /** What the path rests on. */
  path?: Note
  /** Said once its path has ended: why, or what happened then. */
  over?: Note
  /** Its flybys are taken from another path of JPL, see FLYBYS in scripts/tracks.ts. */
  patched?: true
}
const path = (text: string, ...source: SourceId[]): Note => ({ text, source: source.length ? source : ['horizons'] })
const measured = (until: string, then = 'a prediction') => path(`JPL’s path follows measurements until ${until}. After that it is ${then}.`)
const history = 'It is meant for history, not for precise work.'
const FLIGHTS: Partial<Record<BodyId, Flight>> = {
  voyager1: { launched: 'September 5, 1977', by: 'voyager', patched: true, path: path('Until January 1, 1981, JPL’s path is only a rough one, made to match the known events. From then on it follows measurements until 1992. After that it is calculated.') },
  voyager2: { launched: 'August 20, 1977', by: 'voyager', patched: true, path: path('Until August 29, 1989, JPL’s path is only a rough one, made to match the known events. From then on it follows measurements until 1992. After that it is calculated.') },
  // 01:49 UTC, still March 2 in Florida.
  pioneer10: { launched: 'March 3, 1972', by: 'wikipedia', patched: true, path: path(`How JPL’s path was made is not well known. ${history}`) },
  pioneer11: { launched: 'April 6, 1973', by: 'pioneer11', patched: true, path: path(`How JPL’s path was made is not well known. ${history}`) },
  newhorizons: { launched: 'January 19, 2006', by: 'newhorizons', path: measured('July 20, 2026') },
  webb: { launched: 'December 25, 2021', path: measured('December 13, 2026') },
  parker: { launched: 'August 12, 2018', path: measured('November 15, 2026') },
  solarorbiter: { launched: 'February 10, 2020', path: measured('December 6, 2026') },
  bepicolombo: { launched: 'October 20, 2018', over: path('BepiColombo has circled Mercury since November 2026. Its quick orbits from December 14, 2026, on are not shown.') },
  messenger: { launched: 'August 3, 2004', over: path('MESSENGER circled Mercury from March 18, 2011, to 2015. These quick orbits are not shown.', 'horizons', 'wikipedia') },
  mariner2: { launched: 'August 27, 1962', path: path(`JPL’s path is rebuilt from the radio signals of 1962. ${history}`), over: path('JPL’s path for Mariner 2 ends on December 31, 1962, 17 days after it passed Venus.') },
  roadster: { launched: 'February 6, 2018', path: path('JPL’s path follows sightings from February 8 to March 19, 2018. After that it is calculated. By the 2080s, it may be off by several million km.') },
  hera: { launched: 'October 7, 2024', path: measured('November 1, 2026') },
  dart: { launched: 'November 24, 2021', over: path('DART hit Dimorphos, the moon of Didymos, on September 26, 2022.') },
  psychecraft: { launched: 'October 13, 2023', path: measured('December 10, 2026') },
  lucy: { launched: 'October 16, 2021', path: measured('November 22, 2026') },
  galileo: { launched: 'October 18, 1989', path: path('JPL’s path follows measurements until August 12, 2002. The last year is calculated.'), over: path('Galileo plunged into Jupiter’s atmosphere on September 21, 2003.') },
  junocraft: { launched: 'August 5, 2011', path: measured('November 23, 2026') },
  clipper: { launched: 'October 14, 2024', path: measured('December 9, 2026') },
  juice: { launched: 'April 14, 2023', path: measured('November 18, 2026') },
  ulysses: { launched: 'October 6, 1990', patched: true, path: measured('June 29, 2009', 'calculated') },
  cassini: { launched: 'October 15, 1997', over: path('Cassini burned up in Saturn’s atmosphere on September 15, 2017.') },
}

const inUTC = (options: Intl.DateTimeFormatOptions) => (t: number) => new Date(toUnix(t) * 1000).toLocaleDateString('en-US', { timeZone: 'UTC', ...options })
export const monthOf = inUTC({ month: 'long', year: 'numeric' })
const dayOf = inUTC({ month: 'long', day: 'numeric', year: 'numeric' })

const grounded = (launched: string, name: string, t: number, source: SourceId = 'horizons') =>
  toUnix(t) * 1000 < Date.parse(`${launched} UTC`) ? path(`Before ${launched}, ${name} was still on the ground.`, source) : undefined

/** Why something cannot be shown at a moment outside its data. */
export function absence(id: BodyId, t: number, system: SolarSystem): Note {
  const { start, end } = system.span(id)
  const flight = FLIGHTS[id]
  if (t > end) return flight?.over ?? path(`JPL’s data for ${called(id)} ends in ${monthOf(end)}.`)
  return (flight && grounded(flight.launched, called(id), t, flight.by)) ?? path(`JPL’s data for ${called(id)} starts in ${monthOf(start)}.`)
}

/** What is known about an orbit without a place on it. */
export function orbitFacts(orbit: Orbit, t: number): Fact[] {
  const ring = ringOf(orbit, t)!
  const gm = physical('earth')!.gm!
  return [
    { label: 'Above the ground', value: `${formatKm(Math.round(heightOf(ring)))} on average`, source: ['horizons', 'pck'] },
    { label: 'Tilt to the equator', value: `${ring.tilt.toFixed(1)}°`, source: ['horizons', 'pck'] },
    { label: 'One orbit takes', value: formatDuration(2 * Math.PI * Math.sqrt(ring.km ** 3 / gm)), source: ['horizons', 'gm'] },
    { label: 'Speed around Earth', value: `${sig(Math.sqrt(gm / ring.km), 3)} km/s`, source: ['horizons', 'gm'] },
    { label: 'Launched', value: orbit.launched, source: ['horizons'] },
  ]
}

export function orbitNotes(orbit: Orbit, t: number): Note[] {
  const { called, last, usualMiss, mostMiss } = orbit
  const degrees = Math.abs(ringOf(orbit, t)!.turn).toFixed(0)
  return [
    path(`The line is the orbit of ${called}, without its place on it. Past places are known but not included, and future ones can be predicted for only a few days. At true scale it is far too small to see.`),
    path(`Earth is not a perfect ball, and that turns the orbit by about ${degrees}° a day. At 1 year per second, that is too fast to follow, so the line is hidden.`, 'horizons', 'precession'),
    ...(t > last ? [path(`JPL’s data shown here ends on ${dayOf(last)}. After that, the orbit goes on turning at the same pace here. In the past, half a year of that would usually have been off by about ${Math.max(1, Math.round(usualMiss))}°, and at worst by ${mostMiss}°.`)] : []),
  ]
}

export function orbitAbsence(orbit: Orbit, t: number): Note {
  const { called, last, launched } = orbit
  if (t > last) return path(`The data shown here for the orbit of ${called} ends on ${dayOf(last)}. The orbit changes too much to be calculated for long after that.`)
  return grounded(launched, called, t) ?? path(`JPL’s data for ${called} starts on ${dayOf(spanOf(orbit).start)}.`)
}

/** Which paper says how much the flat shape of a planet pulls. */
const SHAPES: Partial<Record<BodyId, SourceId>> = { jupiter: 'jupiterShape', saturn: 'saturnShape', uranus: 'uranusShape', neptune: 'neptuneShape' }

const WITH_DOTS = new Set(BODIES.filter((b) => b.dot).map((b) => b.parent))

export function noteOf(id: BodyId, system: SolarSystem): Note[] {
  const more = NOTES[id] ?? []
  const notes: Note[] = []
  if (isProbe(id)) {
    const { path, patched } = FLIGHTS[id]!
    if (path) notes.push(path)
    notes.push({ text: 'Only its position is shown. At true scale it is far too small to see.', source: ['horizons'] })
    if (patched) notes.push({ text: 'JPL has two slightly different paths for its flybys, one around the Sun and one around the planet. Close to a planet the second is used, with a slow change between them over the months before and after.', source: ['horizons'] })
    const jump = system.jump(id)
    if (jump) notes.push({ text: `JPL’s path was put together from several solutions and jumps where they meet, by up to ${formatKm(jump.km)}, on ${dayOf(jump.t)}.`, source: ['horizons'] })
    return notes
  }
  const b = physical(id)!
  const parent = info(id).parent
  const motion: Note[] = b.falls ? [{
    text: `Between positions from JPL that lie years apart, its motion is calculated here, with the pull of ${info(parent!).name} and its large moons, the Sun and the other giant planets.`,
    source: ['horizons', 'laskar', SHAPES[parent!]!],
  }] : []
  if (!b.radii) return [
    { text: 'Nobody has measured its size, only guessed it from its brightness. So just its position is shown.', source: ['wikipedia'] }, ...more, ...motion,
    ...(b.falls ? [{ text: 'JPL does not say how certain this position is. Some moons like this were seen so briefly that they count as lost.', source: ['horizons', 'lostMoons'] } as Note] : []),
  ]
  const map = MAPS[id]
  const percent = (x: number) => `${sig(x * 100, x < 1 ? 2 : 3)}%`
  const measured = [...new Set([b.from.albedo!, b.from.color ?? b.from.albedo!])]
  if (map) {
    const { text, source } = SURFACES[id]!
    notes.push({ text, source })
    if (map.unseen > 0.001) notes.push({ text: `The plain part, ${percent(map.unseen)} of the surface, is where no good picture exists.`, source: [source[0]] })
    // Earth's picture holds true values already.
    if (id !== 'earth') notes.push({ text: `Its average brightness ${b.color ? 'and color are the measured ones' : 'is the measured one. Its color is not known here, so it stays gray'}.`, source: measured })
    if (map.dimmed < 0.99) notes.push({ text: `It is drawn at ${percent(map.dimmed)} of that, so that its lightest places do not turn plain white.`, source: [b.from.albedo!] })
  } else if (id !== 'sun') {
    const share = b.albedos ? `${sig(b.albedos[0] * 100, 2)} to ${percent(b.albedos[1])}` : b.albedoBelow ? `less than ${percent(b.albedoBelow)}` : percent(b.albedo!)
    const why = b.albedoBelow ? '. Half of that is shown.' : b.albedosBy && { side: ', depending on the side. The middle is shown.', study: ', depending on the study. The middle is shown.' }[b.albedosBy]
    notes.push({ text: `${b.color ? 'Without a map, it is drawn in the measured average color of its disk' : 'Its color is not known here, so it is plain gray'}. Fully lit, it looks ${share} as bright as a white disk of its size${why ?? '.'}`, source: measured })
    if (b.albedo! > 2 / 3) notes.push({ text: 'It throws more light straight back than a matte white ball could, so it is drawn as bright as the screen allows.', source: [b.from.albedo!] })
  }
  notes.push(...more)
  if (WITH_DOTS.has(id)) notes.push({ text: 'Moons whose size nobody has measured are dots. These appear from farther away, unless small bodies are switched off in the menu, and mark places, not sizes or brightnesses.', source: ['horizons'] })
  // The color of the Sun's name is a choice, and the menu says so.
  if (b.color) notes.push({ text: 'Its line and name have its measured color, made stronger to tell them apart.', source: [b.from.color!] })
  if (b.faces) notes.push({ text: `The published model of its rotation is too rough for 150 years. So its axis is from there, and the side that faces ${info(parent!).name} follows from its position.`, source: [b.from.spin!, 'horizons'] })
  if (b.lengths) notes.push({ text: 'Its real shape is not round. Which way it points at a given time is not known here, so it is shown as a ball of the same volume.', source: [b.from.size!] })
  // Only larger ones are made round by their own weight.
  else if (parent && !b.model && b.radii[0] === b.radii[2] && b.radii[0] < 200) notes.push({ text: 'Only its average size is known well, not its shape. It is shown as a ball.', source: [b.from.size!] })
  else if (b.model && b.radii[1] < b.radii[0] * 0.95) notes.push({ text: 'Its real shape is irregular. It is shown as a smooth body with the same length, width and height.', source: [b.from.size!] })
  notes.push(...motion)
  return notes
}

const n0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const sig = (x: number, digits = 4) => new Intl.NumberFormat('en-US', { maximumSignificantDigits: digits }).format(x)

export function formatKm(km: number) {
  if (km >= 1e9) return `${sig(km / 1e9)} billion km`
  if (km >= 1e6) return `${sig(km / 1e6)} million km`
  if (km >= 100) return `${n0.format(km)} km`
  if (km >= 1) return `${sig(km, 3)} km`
  return `${sig(km * 1000, 3)} m`
}

export const formatAu = (km: number) => `${sig(km / AU_KM)} au`

export function formatDuration(seconds: number) {
  if (seconds < 1) return `${sig(seconds * 1000, 3)} ms`
  if (seconds < 60) return `${sig(seconds, 3)} s`
  const s = Math.round(seconds)
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60]
  if (d > 9) return `${sig(seconds / 86400, 5)} days`
  if (d) return `${d} d ${h} h ${m} min`
  if (h) return `${h} h ${m} min`
  return `${m} min ${s % 60} s`
}

export const lightTime = (km: number) => formatDuration(km / C_KM_S)

const G = 6.6743e-20 // km^3 kg^-1 s^-2, CODATA 2022
const superscript = (x: number) => String(x).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])
function formatMass(kg: number) {
  const e = Math.floor(Math.log10(kg))
  return `${sig(kg / 10 ** e)} × 10${superscript(e)} kg`
}

/** Where a source has a page about this very body, link there. */
export function sourceUrl(source: SourceId, id: BodyId | null) {
  if (id && source === 'wikipedia') return info(id).wikipedia
  if (id && (source === 'usgs' || source === 'photojournal')) return SURFACES[id]!.page!
  if (id && source === 'sbdb') return `${SOURCES.sbdb.url}#/?sstr=${physical(id)?.sbdb}`
  return SOURCES[source].url
}

const formatOrbit = (days: number) => (days > 1000 ? `${sig(days / 365.25)} years` : formatDuration(days * 86400))

export function facts(id: BodyId, t: number, system: SolarSystem): Fact[] {
  const out: Fact[] = []
  const add = (label: string, value: string, ...source: SourceId[]) => out.push({ label, value, source })
  const parent = system.around(id, t)
  if (parent) add(`From ${info(parent).name}`, formatKm(system.distance(id, parent, t)), 'horizons')
  if (id !== 'sun') {
    const d = system.distance(id, 'sun', t)
    add('From the Sun', `${formatKm(d)} (${formatAu(d)})`, 'horizons', 'au')
  }
  // The same way as on the light ride: from surface to surface.
  if (id === 'earth') {
    // Light that leaves in the last minutes of 2099 arrives after the data ends.
    const aim = system.aimLight(id, t, radiusOf(id))
    add('Sunlight takes', aim ? formatDuration(aim.seconds) : 'No data', 'horizons', 'light')
  }
  else {
    const d = system.distance(id, 'earth', t)
    if (parent !== 'earth') add('From Earth', `${formatKm(d)}${d > 1e7 ? ` (${formatAu(d)})` : ''}`, 'horizons', 'au')
    add('Light to Earth takes', lightTime(d), 'horizons', 'light')
  }
  const speed = id === 'sun' ? null : system.speed(id, t, parent)
  if (speed !== null) add(parent ? `Speed around ${info(parent).name}` : isProbe(id) ? 'Speed relative to the Sun' : 'Speed around the Sun', `${sig(speed)} km/s`, 'horizons')
  if (isProbe(id)) {
    const { launched, by } = FLIGHTS[id]!
    add('Launched', launched, by ?? 'horizons')
    return out
  }

  const b = physical(id)!
  const { from } = b
  const [x, y, z] = b.lengths ?? b.radii?.map((r) => r * 2) ?? []
  const size = (km: number) => (km < 1 ? `${sig(km * 1000, 3)} m` : `${sig(km, x > 1e3 ? 6 : 4)} km`)
  if (isPoint(id)) add('Diameter', 'Not measured yet', 'wikipedia')
  else if (y < x * 0.99) {
    const [unit, k] = x < 1 ? ['m', 1000] : ['km', 1]
    add('Length, width, height', `${[x, y, z].map((v) => sig(v * k, 4)).join(' × ')} ${unit}`, from.size!)
  } else add(x === z ? 'Diameter' : 'Diameter at the equator', size(x), from.size!)
  if (b.kg) add(b.massLabel ?? 'Mass', formatMass(b.kg), from.mass!)
  else if (b.kg === null || !b.gm) add('Mass', 'Not measured yet', from.mass ?? 'wikipedia')
  else add('Mass', formatMass(b.gm / G), from.mass!, 'gravity')
  if (b.spinDays) {
    const locked = parent && b.orbitDays && Math.abs(Math.abs(b.spinDays) / b.orbitDays - 1) < 1e-3
    const how = locked ? `, always facing ${info(parent).name}` : b.spinDays < 0 && !parent ? ', backward' : ''
    add(b.spinLabel ?? 'One rotation', formatDuration(Math.abs(b.spinDays) * 86400) + how, from.spin!)
  }
  if (b.orbitDays) add(parent ? `One orbit of ${info(parent).name}` : 'One orbit', formatOrbit(b.orbitDays), from.orbit!)
  // Some were lost and found again. Then each name comes with its own year.
  if (b.found) add('Discovered', b.found.by.includes('(') ? b.found.by : `${b.found.year}, ${b.found.by}`, 'discovery')
  const moons = moonsOf(id).length
  if (moons > 2) add('Moons with a known orbit', String(moons), 'satellites')
  const { rings } = info(id)
  if (rings) {
    add('Main rings, edge to edge', `${sig(rings.outer * 2)} km`, 'ringNames')
    const sun = -dot(axesOf(id, t, system)[2], unit(system.position(id, t)))
    add('Sunlight on the rings', `From the ${sun > 0 ? 'north' : 'south'}, ${sig((Math.asin(Math.abs(sun)) * 180) / Math.PI, 2)}° high`, 'pck', 'horizons')
  }
  return out
}
