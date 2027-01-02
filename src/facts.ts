import { figureOf } from './figures.ts'
import { BODIES, called, info, isDeep, isProbe, isStar, moonsOf, satelliteOf, spotOf, starOf, type BodyId, type ModelId, type SpotId, type Star } from './bodies.ts'
import { OORT, SOUNDED, fieldOf, starsWithin, type Border } from './borders.ts'
import type { Mark } from './galaxy.ts'
import { CLOSE_STARS, HOLE, closeStarOf, type CloseStar } from './center.ts'
import estimates from './data/estimates.json' with { type: 'json' }
import faintStars from './data/faint-stars.json' with { type: 'json' }
import type { Vec3 } from './ephemeris.ts'
import { FAINT_RINGS, outerOf } from './faint-rings.ts'
import { countRings } from './ring-parts.ts'
import type { Place } from './lists.ts'
import { MAPS } from './maps.ts'
import { orbitersAt } from './orbiters.ts'
import { altitude, heightOf, orbitOf, setsOf, type Orbit, type Ring } from './orbits.ts'
import { CAR } from './paces.ts'
import { axesOf, bodyAxes, tiltOf } from './rotation.ts'
import { SHAPES } from './shapes.ts'
import { SUN_MAGNITUDE, kindOf, type Sort } from './sorts.ts'
import { spotNotes } from './spots.ts'
import type { PairId } from './lagrange.ts'
import { pullsAt } from './stone.ts'
import { AU_KM, C_KM_S, dot, isPoint, length, LY_KM, outlineOf, physical, radiusOf, sub, unit, type SolarSystem } from './system.ts'
import { PARSEC_LY } from './star-files.ts'
import { pairOf, partnerOf } from './pairs.ts'
import type { Straight } from './stars.ts'
import { RANGE, dateAt, toUnix } from './time.ts'
import { KM, formatHeat, formatKm, formatMass, formatPull, formatRange, formatSides, formatSize, formatSpeed, n0, sig, trillions } from './units.ts'
import { dateIn, tr } from './words.ts'

/** Every value on screen names its source. The type makes `source` mandatory. */
export const SOURCES = {
  horizons: { label: 'JPL Horizons. Distances, speeds, light times, and orbits are calculated from its positions, some brightnesses are from its data sheets', url: 'https://ssd.jpl.nasa.gov/horizons/' },
  pck: { label: 'NASA NAIF pck00011', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc' },
  dawn: { label: 'Rotation of Ceres and Vesta, NASA NAIF, Dawn mission', url: 'https://naif.jpl.nasa.gov/pub/naif/DAWN/kernels/pck/' },
  itokawaSpin: { label: 'Rotation of Itokawa that goes with its shape, NASA NAIF, Hayabusa mission', url: 'https://naif.jpl.nasa.gov/pub/naif/pds/data/hay-a-spice-6-v1.0/haysp_1000/data/pck/itokawa_gaskell_n3.tpc' },
  ryuguSpin: { label: 'Rotation of Ryugu, NASA NAIF, Hayabusa2 mission', url: 'https://naif.jpl.nasa.gov/pub/naif/pds/pds4/hyb2/hyb2_spice/spice_kernels/pck/ryugu_v10.tpc' },
  pallasSpin: { label: 'Rotation and shape of Pallas, DAMIT (CC BY 4.0)', url: 'https://damit.cuni.cz/projects/damit/asteroid_models/view/4395' },
  junoSpin: { label: 'Rotation and shape of Juno, DAMIT (CC BY 4.0)', url: 'https://damit.cuni.cz/projects/damit/asteroid_models/view/786' },
  hygieaSpin: { label: 'Rotation and shape of Hygiea, DAMIT (CC BY 4.0)', url: 'https://damit.cuni.cz/projects/damit/asteroid_models/view/4392' },
  kleopatraSpin: { label: 'Rotation and shape of Kleopatra, DAMIT (CC BY 4.0)', url: 'https://damit.cuni.cz/projects/damit/asteroid_models/view/1826' },
  arrokothSpin: { label: 'Rotation of Arrokoth that goes with its shape, NASA NAIF, New Horizons', url: 'https://naif.jpl.nasa.gov/pub/naif/pds/data/nh-j_p_ss-spice-6-v1.0/nhsp_1000/data/pck/nh_arrokoth_002.tpc' },
  buie: { label: 'Another rotation of Arrokoth, Buie et al. 2020', url: 'https://doi.org/10.3847/1538-3881/ab6ced' },
  arrokothPlace: { label: 'Where New Horizons found Arrokoth, NASA NAIF', url: 'https://naif.jpl.nasa.gov/pub/naif/pds/data/nh-j_p_ss-spice-6-v1.0/nhsp_1000/data/spk/' },
  lutetiaSpin: { label: 'Rotation of Lutetia, ESA SPICE Service, Rosetta mission', url: 'https://spiftp.esac.esa.int/data/SPICE/ROSETTA/kernels/pck/ROS_LUTETIA_RSOC_V03.TPC' },
  haumeaSpin: { label: 'Size and direction of Haumea in 2017, Proudfoot et al. 2026', url: 'https://doi.org/10.3847/PSJ/ae77fa' },
  haumeaLight: { label: 'How the light of Haumea changed in 2022, Ortiz et al. 2026', url: 'https://arxiv.org/abs/2603.15049' },
  haumeaMoons: { label: 'Axis of Haumea, and its direction in 2025, Proudfoot et al. 2026', url: 'https://doi.org/10.3847/2041-8213/aeace2' },
  haumeaDay: { label: 'How long Haumea takes to turn, Ortiz et al. 2017', url: 'https://doi.org/10.1038/nature24051' },
  quaoarShape: { label: 'Size, shape, rotation, and brightness of Quaoar, Margoti et al. 2026', url: 'https://arxiv.org/abs/2610.30494' },
  quaoarFlat: { label: 'Quaoar as a flattened ball, Margoti et al. 2026', url: 'https://arxiv.org/abs/2607.06450' },
  quaoarMass: { label: 'Mass of Quaoar, Proudfoot et al. 2025', url: 'https://arxiv.org/abs/2511.07351' },
  gonggong: { label: 'Size, mass, rotation, and brightness of Gonggong, Kiss et al. 2019', url: 'https://arxiv.org/abs/1903.05439' },
  orcusSize: { label: 'Size and brightness of Orcus, Brown and Butler 2018', url: 'https://arxiv.org/abs/1801.07221' },
  orcusPoint: { label: 'The point that Orcus and Vanth both circle, Brown and Butler 2023', url: 'https://arxiv.org/abs/2307.04848' },
  orcusSpin: { label: 'How the light of Orcus changes, Ortiz et al. 2011', url: 'https://arxiv.org/abs/1010.6187' },
  sednaSize: { label: 'Size and brightness of Sedna, Pál et al. 2012', url: 'https://arxiv.org/abs/1204.0899' },
  sednaStar: { label: 'Sedna in front of a star, Rommel et al. 2020', url: 'https://arxiv.org/abs/2010.12708' },
  sednaSpin: { label: 'How long Sedna takes to turn, Gaudi et al. 2005', url: 'https://arxiv.org/abs/astro-ph/0503673' },
  north: { label: 'Which pole is north, International Astronomical Union, Lieske 1993', url: 'https://doi.org/10.1017/S0074180900173498' },
  flatDisk: { label: 'How planets form in a flat disk, and why their orbits lie in nearly the same plane, NASA', url: 'https://science.nasa.gov/universe/stars/planetary-system/' },
  enterprise: { label: 'The space shuttle Enterprise, and how it got its name, NASA', url: 'https://www.nasa.gov/history/space-shuttle-enterprise-makes-its-public-debut/' },
  intrepid: { label: 'Where the Enterprise stands, Intrepid Museum', url: 'https://intrepidmuseum.org/exhibitions/permanent-exhibitions/space-shuttle-pavilion' },
  dwarfFive: { label: 'The dwarf planets that the International Astronomical Union recognizes, NASA', url: 'https://science.nasa.gov/dwarf-planets/' },
  dwarfList: { label: 'How many dwarf planets there may be, Mike Brown', url: 'https://web.gps.caltech.edu/~mbrown/dps.html' },
  bennuSpin: { label: 'Rotation of Bennu, NASA NAIF, OSIRIS-REx mission', url: 'https://naif.jpl.nasa.gov/pub/naif/ORX/kernels/pck/bennu_v17.tpc' },
  celestrak: { label: 'CelesTrak, which publishes the orbits of satellites as the US Space Force measures them, from Space-Track.org', url: 'https://celestrak.org/NORAD/elements/' },
  satcat: { label: 'CelesTrak’s catalog of everything that is or was tracked in space', url: 'https://celestrak.org/satcat/search.php' },
  gcat: { label: 'General Catalog of Artificial Space Objects, McDowell 2020', url: 'https://planet4589.org/space/gcat' },
  satelliteModel: { label: 'The way of calculating the orbits of satellites, Vallado et al. 2006', url: 'https://doi.org/10.2514/6.2006-6753' },
  lagrange: { label: 'What are Lagrange points?, NASA', url: 'https://science.nasa.gov/solar-system/resources/faq/what-are-lagrange-points' },
  lagrangeStory: { label: 'Lagrange point', url: 'https://en.wikipedia.org/wiki/Lagrange_point' },
  lagrangeList: { label: 'List of objects at Lagrange points', url: 'https://en.wikipedia.org/wiki/List_of_objects_at_Lagrange_points' },
  queqiao: { label: 'Queqiao-1', url: 'https://en.wikipedia.org/wiki/Queqiao-1' },
  dustClouds: { label: 'Kordylewski cloud', url: 'https://en.wikipedia.org/wiki/Kordylewski_cloud' },
  dustSeen: { label: 'Dust at L5 of Earth and the Moon, Slíz-Balogh et al. 2019', url: 'https://arxiv.org/abs/1910.07471' },
  earthTrojans: { label: 'Earth trojan', url: 'https://en.wikipedia.org/wiki/Earth_trojan' },
  teapot: { label: 'Russell’s teapot', url: 'https://en.wikipedia.org/wiki/Russell%27s_teapot' },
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
  voyagerModel: { label: 'Model of Voyager, NASA Visualization Technology Applications and Development', url: 'https://science.nasa.gov/resource/voyager-3d-model/' },
  cassiniModel: { label: 'Model of Cassini, NASA Visualization Technology Applications and Development', url: 'https://science.nasa.gov/resource/cassini-3d-model/' },
  webbModel: { label: 'Model of Webb, NASA/Goddard Space Flight Center', url: 'https://science.nasa.gov/3d-resources/james-webb-space-telescope-a/' },
  voyagerCraft: { label: 'NASA, how Voyager is built', url: 'https://science.nasa.gov/mission/voyager/spacecraft/' },
  goldenRecord: { label: 'The Golden Record, NASA', url: 'https://science.nasa.gov/mission/voyager/voyager-golden-record-overview/' },
  voyagerRadio: { label: 'Voyager Telecommunications, Ludwig & Taylor 2002', url: 'https://descanso.jpl.nasa.gov/DPSummary/Descanso4--Voyager_new.pdf' },
  cassiniRadio: { label: 'Cassini Orbiter/Huygens Probe Telecommunications, Taylor 2002', url: 'https://descanso.jpl.nasa.gov/DPSummary/Descanso3--Cassini2.pdf' },
  voyagerTurned: { label: 'How the Voyagers were turned, JPL', url: 'https://naif.jpl.nasa.gov/pub/naif/VOYAGER/kernels/ck/' },
  cassiniTurned: { label: 'How Cassini was turned, JPL', url: 'https://naif.jpl.nasa.gov/pub/naif/CASSINI/kernels/ck/' },
  cassiniBoom: { label: 'Data of Cassini’s magnetometer, NASA', url: 'https://data.nasa.gov/dataset/cassini-magnetometer-raw-data-v1-0' },
  huygensAway: { label: 'Huygens leaves Cassini, ESA', url: 'https://sci.esa.int/web/cassini-huygens/34956-huygens-probe-separation' },
  pioneerModel: { label: 'Model of Pioneer 10, NASA/JPL/Eyes on the Solar System', url: 'https://science.nasa.gov/3d-resources/pioneer/' },
  pioneerCraft: { label: 'NASA, how Pioneer 10 and 11 are built', url: 'https://www.nasa.gov/wp-content/uploads/static/history/SP-349/ch3.htm' },
  pioneerSpin: { label: 'How fast Pioneer 11 spins, Pioneer project', url: 'https://spdf.gsfc.nasa.gov/pub/data/pioneer/pioneer11/radio/Turyshev20170327_Pioneer-11/TELEMETRY/' },
  newhorizonsModel: { label: 'Model of New Horizons, NASA Visualization Technology Applications and Development', url: 'https://science.nasa.gov/resource/new-horizons-3d-model/' },
  newhorizonsCraft: { label: 'New Horizons press kit, NASA 2005', url: 'https://www.nasa.gov/pdf/139889main_PressKit12_05.pdf' },
  newhorizonsBuilt: { label: 'How New Horizons is built, Fountain et al. 2008', url: 'https://arxiv.org/abs/0709.4288' },
  newhorizonsSpin: { label: 'When New Horizons spins, JPL', url: 'https://naif.jpl.nasa.gov/pub/naif/pds/data/nh-j_p_ss-spice-6-v1.0/nhsp_1000/document/spinstate/' },
  galileoModel: { label: 'Model of Galileo, NASA/JPL/Solar System Simulator', url: 'https://science.nasa.gov/3d-resources/galileo/' },
  galileoPrint: { label: 'Model of Galileo for 3D printing, NASA', url: 'https://github.com/nasa/NASA-3D-Resources/tree/master/3D%20Printing/Galileo' },
  galileoBoom: { label: 'The long boom of Galileo, Williams 1996', url: 'https://secwww.jhuapl.edu/techdigest/Content/techdigest/pdf/V17-N04/17-04-Williams.pdf' },
  galileoRadio: { label: 'Galileo Telecommunications, JPL 2002', url: 'https://descanso.jpl.nasa.gov/DPSummary/Descanso5--Galileo_new.pdf' },
  galileoTurned: { label: 'How Galileo was turned, JPL', url: 'https://naif.jpl.nasa.gov/pub/naif/GLL/kernels/ck/' },
  galileoHost: { label: 'NASA, how Galileo is built', url: 'https://pds.nasa.gov/data/pds3/backup/201703-acdeglmmn/zzold/hostGO.cat' },
  galileoStuck: { label: 'The antenna of Galileo that got stuck, Johnson 1994', url: 'https://ntrs.nasa.gov/citations/19940028813' },
  galileoProbe: { label: 'NASA, dates of Galileo', url: 'https://nssdc.gsfc.nasa.gov/planetary/galileo.html' },
  junoModel: { label: 'Model of Juno, NASA Visualization Technology Applications and Development', url: 'https://science.nasa.gov/resource/juno-3d-model/' },
  junoRadio: { label: 'Juno Telecommunications, JPL 2012', url: 'https://descanso.jpl.nasa.gov/DPSummary/Juno_DESCANSO_Post121106H--Compact.pdf' },
  junoTurned: { label: 'How Juno is turned, JPL', url: 'https://naif.jpl.nasa.gov/pub/naif/pds/data/jno-j_e_ss-spice-6-v1.0/jnosp_1000/data/ck/' },
  junoPasses: { label: 'How Juno is turned on each pass of Jupiter, 2017', url: 'https://lasp.colorado.edu/mop/files/2015/02/JunoOrbitGeometry_170531a.pdf' },
  ulyssesModel: { label: 'Model of Ulysses, NASA/Brian E. Kumanchik, Christian A. Lopez', url: 'https://science.nasa.gov/3d-resources/ulysses/' },
  ulyssesBuilt: { label: 'ESA, how Ulysses is built', url: 'https://sci.esa.int/web/ulysses/31016-engineering' },
  ulyssesEnd: { label: 'NASA, Ulysses', url: 'https://science.nasa.gov/mission/ulysses/' },
  ulyssesWires: { label: 'NASA, the start of the mission of Ulysses', url: 'https://pds.nasa.gov/data/pds3/releases/latest/2020/202007-ppi/ULY-J-COSPIN-AT-4-FLUX-256SEC-V1.0_ULY_MISSION.CAT' },
  clipperModel: { label: 'Model of Europa Clipper, NASA Visualization Technology Applications and Development', url: 'https://science.nasa.gov/resource/europa-clipper-3d-model/' },
  clipperCraft: { label: 'JPL, how Europa Clipper is built', url: 'https://www.jpl.nasa.gov/press-kits/europa-clipper/mission/spacecraft/' },
  clipperTurned: { label: 'How Europa Clipper is turned, JPL', url: 'https://naif.jpl.nasa.gov/pub/naif/EUROPACLIPPER/kernels/ck/' },
  clipperShade: { label: 'The antenna of Europa Clipper as a sunshade, NASA 2023', url: 'https://tfaws.nasa.gov/wp-content/uploads/TFAWS23-PT-36-Presentation.pdf' },
  clipperBoom: { label: 'The boom of Europa Clipper', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12630285/' },
  clipperRadar: { label: 'JPL, November 25, 2024', url: 'https://www.jpl.nasa.gov/news/nasas-europa-clipper-millions-of-miles-down-instruments-deploying/' },
  parkerModel: { label: 'Model of Parker Solar Probe, NASA Visualization Technology Applications and Development', url: 'https://science.nasa.gov/resource/parker-solar-probe-3d-model/' },
  parkerCraft: { label: 'Parker Solar Probe press kit, NASA 2018', url: 'https://www.nasa.gov/wp-content/uploads/2018/02/parkersolarprobe_presskit_august2018_final.pdf' },
  parkerTurned: { label: 'How Parker Solar Probe is turned, APL and NASA', url: 'https://spdf.gsfc.nasa.gov/pub/data/psp/ephemeris/spice/' },
  parkerHeat: { label: 'How Parker Solar Probe keeps its temperature, 2019', url: 'https://tfaws.nasa.gov/wp-content/uploads/TFAWS19-AT-07-Paper.pdf' },
  messengerModel: { label: 'Model of MESSENGER, NASA', url: 'https://science.nasa.gov/3d-resources/mercury-surface-space-environment-geochemistry-and-ranging-messenger/' },
  messengerCraft: { label: 'MESSENGER press kit, NASA 2004', url: 'https://www.jhuapl.edu/sites/default/files/2023-03/MESSENGER_Launch_Press_Kit.pdf' },
  messengerTurned: { label: 'The way of MESSENGER to Mercury, APL', url: 'https://ntrs.nasa.gov/citations/20080012711' },
  messengerLast: { label: 'The Planetary Society, June 21, 2006', url: 'https://www.planetary.org/articles/0615' },
  messengerPanels: { label: 'How MESSENGER was flown, APL', url: 'https://www.jhuapl.edu/sites/default/files/2024-09/34-01-Bedini.pdf' },
  messengerBoom: { label: 'Spaceflight Now, March 8, 2005', url: 'https://spaceflightnow.com/news/n0503/08messenger/' },
  dartModel: { label: 'Model of DART for 3D printing, NASA', url: 'https://science.nasa.gov/3d-resources/double-asteroid-redirection-test-dart/' },
  dartCraft: { label: 'The engineering of DART, APL 2022', url: 'https://ntrs.nasa.gov/citations/20220006875' },
  dartPictures: { label: 'The pictures of DART, with how it was turned', url: 'https://pdssbn.astro.umd.edu/holdings/pds4-dart:data_dracoraw-v3.0/' },
  dartReport: { label: 'Final report on DART, APL 2023', url: 'https://ntrs.nasa.gov/citations/20230015804' },
  dartCube: { label: 'APL, September 2022', url: 'https://www.jhuapl.edu/news/news-releases/220915-dart-cubesat-companion-liciacube-deploys-ahead-of-impact' },
  juiceModel: { label: 'Model of Juice, ESA SPICE Service, CC BY-NC 3.0 IGO', url: 'https://spiftp.esac.esa.int/data/SPICE/JUICE/kernels/dsk/' },
  juiceCraft: { label: 'ESA, the size of Juice', url: 'https://www.esa.int/Science_Exploration/Space_Science/Juice/Juice_spacecraft_specs' },
  juiceTurned: { label: 'How Juice is turned, ESA', url: 'https://spiftp.esac.esa.int/data/SPICE/JUICE/kernels/ck/' },
  juiceShade: { label: 'ESA, the antenna of Juice as a heat shield', url: 'https://www.esa.int/Enabling_Support/Operations/Juice_team_resolves_anomaly_on_approach_to_Venus' },
  juicePanels: { label: 'ESA, the panels of Juice turn', url: 'https://www.esa.int/ESA_Multimedia/Images/2023/04/Juice_gets_wings' },
  juiceRadar: { label: 'ESA, the radar antenna of Juice breaks free', url: 'https://esa.int/Science_Exploration/Space_Science/Juice/Juice_s_RIME_antenna_breaks_free' },
  bepiModel: { label: 'Model of BepiColombo, ESA SPICE Service, CC BY-NC 3.0 IGO', url: 'https://spiftp.esac.esa.int/data/SPICE/BEPICOLOMBO/kernels/dsk/' },
  bepiCraft: { label: 'The parts of BepiColombo, ESA', url: 'https://spiftp.esac.esa.int/data/SPICE/BEPICOLOMBO/kernels/fk/' },
  bepiTurned: { label: 'How BepiColombo is turned, ESA', url: 'https://spiftp.esac.esa.int/data/SPICE/BEPICOLOMBO/kernels/ck/' },
  bepiPanels: { label: 'ESA, the large panels of BepiColombo turn', url: 'https://www.esa.int/ESA_Multimedia/Images/2018/10/BepiColombo_rotates_solar_arrays_1' },
  juiceData: { label: 'ESA SPICE Service, JUICE Operational SPICE Kernel Dataset', url: 'https://doi.org/10.5270/esa-ybmj68p' },
  bepiData: { label: 'ESA SPICE Service, BepiColombo Operational SPICE Kernel Dataset', url: 'https://doi.org/10.5270/esa-dwuc9bs' },
  solarData: { label: 'ESA SPICE Service, Solar Orbiter Operational SPICE Kernel Dataset', url: 'https://doi.org/10.5270/esa-kt1577e' },
  solarModel: { label: 'Model of Solar Orbiter, ESA SPICE Service, used with permission', url: 'https://spiftp.esac.esa.int/data/SPICE/SOLAR-ORBITER/misc/cosmo/models/' },
  solarCraft: { label: 'ESA, the size of Solar Orbiter', url: 'https://www.esa.int/articles/about-us/directorates/science/solar-orbiter/solar-orbiter-factsheet' },
  solarTurned: { label: 'How Solar Orbiter is turned, ESA', url: 'https://spiftp.esac.esa.int/data/SPICE/SOLAR-ORBITER/kernels/ck/' },
  solarHeat: { label: 'ESA, Solar Orbiter close to the Sun', url: 'https://www.esa.int/articles/about-us/directorates/science/solar-orbiter/technical-challenges-of-flying-close-to-the-sun' },
  solarAntennas: { label: 'The first days of Solar Orbiter’s antennas', url: 'https://eprints.gla.ac.uk/263592/1/263592.pdf' },
  solarBoom: { label: 'ESA, the boom and the dish of Solar Orbiter', url: 'https://www.esa.int/media/solar-orbiter-boom-deployment-and-first-magnetic-field-measurements' },
  heraData: { label: 'ESA SPICE Service, Hera Operational SPICE Kernel Dataset', url: 'https://doi.org/10.57780/esa-k25x2cv' },
  heraPlan: { label: 'ESA, where Hera is planned to fly', url: 'https://spiftp.esac.esa.int/data/SPICE/HERA/kernels/spk/' },
  heraModel: { label: 'Model of Hera, ESA SPICE Service, used with permission', url: 'https://spiftp.esac.esa.int/data/SPICE/HERA/misc/cosmo/models/3ds/' },
  heraCraft: { label: 'ESA, the size of Hera', url: 'https://www.esa.int/articles/about-us/directorates/operations/space-safety/hera/the-hera-spacecraft' },
  heraTurned: { label: 'How Hera is turned, ESA', url: 'https://spiftp.esac.esa.int/data/SPICE/HERA/kernels/ck/' },
  heraCubes: { label: 'ESA, the companions of Hera, December 2026', url: 'https://www.esa.int/articles/about-us/directorates/operations/space-safety/hera/hera-asteroid-mission-versus-boulders-what-next' },
  bepiCruise: { label: 'How BepiColombo flies, ESA', url: 'https://www.cosmos.esa.int/web/bepicolombo-flyby' },
  bepiApart: { label: 'Paris Observatory, September 2026', url: 'https://observatoiredeparis.psl.eu/bepicolombo-separation-of-the.html' },
  bepiMio: { label: 'DLR, December 2026', url: 'https://www.dlr.de/en/latest/news/2026/bepicolombo-two-spacecraft-successfully-separate-at-mercury' },
  webbShield: { label: 'Webb’s sunshield, NASA', url: 'https://science.nasa.gov/mission/webb/webbs-sunshield/' },
  webbView: { label: 'Where Webb can look, Space Telescope Science Institute', url: 'https://jwst-docs.stsci.edu/jwst-observatory-characteristics/jwst-target-viewing-constraints/jwst-field-of-regard-for' },
  webbUnfolded: { label: 'Webb is unfolded, ESA', url: 'https://www.esa.int/Science_Exploration/Space_Science/Webb/Webb_deployment_complete' },
  issModel: { label: 'Model of the ISS, NASA/JSC/IGOAL', url: 'https://science.nasa.gov/3d-resources/international-space-station-iss-d-igoal/' },
  issParts: { label: 'What the ISS was built from, and when, NASA', url: 'https://www.nasa.gov/international-space-station/international-space-station-assembly-elements/' },
  issOpen: { label: 'Report on the flight STS-97, NASA 2001', url: 'https://ibiblio.org/apollo/Shuttle/Reports/Mission%20Reports/STS-97%20Space%20Shuttle%20Mission%20Report.pdf' },
  issFacts: { label: 'Facts about the ISS, NASA', url: 'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/' },
  issGuide: { label: 'Guide to the ISS, NASA 2015', url: 'https://www.nasa.gov/wp-content/uploads/2017/09/np-2015-05-022-jsc-iss-guide-2015-update-111015-508c.pdf' },
  issRadiators: { label: 'The radiators of the ISS, NASA 2026', url: 'https://ntrs.nasa.gov/citations/20260002946' },
  hubbleModel: { label: 'Model of Hubble, NASA Visualization Technology Applications and Development', url: 'https://science.nasa.gov/resource/hubble-space-telescope-3d-model/' },
  hubbleNumbers: { label: 'Hubble in numbers, NASA', url: 'https://science.nasa.gov/mission/hubble/overview/hubble-by-the-numbers/' },
  hubbleTurned: { label: 'How Hubble can be turned, Space Telescope Science Institute', url: 'https://hst-docs.stsci.edu/hsp/past-hst-proposal-opportunities/the-hubble-space-telescope-primer-for-cycle-27/hst-cycle-27-primer-pointing-orientation-and-roll-constraints' },
  hubblePower: { label: 'The panels of Hubble, NASA', url: 'https://science.nasa.gov/mission/hubble/observatory/design/electrical-power/' },
  hubbleVisit: { label: 'The last visit to Hubble, NASA', url: 'https://science.nasa.gov/mission/hubble/observatory/missions-to-hubble/servicing-mission-4/' },
  goesModel: { label: 'Model of GOES-R, NASA', url: 'https://assets.science.nasa.gov/content/dam/science/missions/goes/spacecraft/3dmodel/GOES-R.glb' },
  goesBook: { label: 'GOES-R Series Data Book, NOAA', url: 'https://www.ospo.noaa.gov/resources/documents/GOES-RSeriesDataBook.pdf' },
  goesTools: { label: 'What GOES-19 has on board, NOAA', url: 'https://www.nesdis.noaa.gov/our-satellites/currently-flying/goes-east-west/goes-r-series-spacecraft-instruments' },
  chandraModel: { label: 'Model of Chandra, NASA', url: 'https://science.nasa.gov/3d-resources/chandra-x-ray-observatory/' },
  chandraCraft: { label: 'Chandra in numbers, Chandra X-ray Center', url: 'https://chandra.harvard.edu/about/specs.html' },
  chandraTurned: { label: 'How Chandra can be turned, Chandra X-ray Center', url: 'https://cxc.harvard.edu/proposer/POG/html/chap3.html' },
  mirModel: { label: 'Mir Station with Soyuz and Progress docked, by tashtego, CC BY-NC 4.0', url: 'https://skfb.ly/SqGr' },
  mirParts: { label: 'Mir Hardware Heritage, NASA 1995', url: 'https://ntrs.nasa.gov/citations/19950016829' },
  mirDays: { label: 'Mir Mission Chronicle, NASA 1998', url: 'https://www.nasa.gov/wp-content/uploads/static/history/SP-4225/documentation/mmc/mirfinal.pdf' },
  mirTurned: { label: 'How Mir was turned while it was measured, NASA 1998', url: 'https://ntrs.nasa.gov/citations/19980237010' },
  mirShuttle: { label: 'A Space Shuttle docks with Mir, NASA 1995', url: 'https://www.nasa.gov/wp-content/uploads/2023/05/sts-074-press-kit.pdf' },
  tiangongBuilt: { label: 'How Tiangong is built, Wang et al. 2023', url: 'https://doi.org/10.34133/space.0035' },
  tiangongSeen: { label: 'Tiangong, photographed by the crew of Shenzhou-16', url: 'https://www.space.com/china-tiangong-space-station-shenzhou-16-photos' },
  tiangongPanels: { label: 'The panels of Tiangong, CGTN', url: 'https://news.cgtn.com/news/2022-08-17/China-Space-Station-Homegrown-solar-array-powers-nation-s-space-goal-1czLeC36wy4/index.html' },
  tiangongAxes: { label: 'The axes of Tiangong, Chinese standard GB/T 42042-2022', url: 'https://openstd.samr.gov.cn/bzgk/gb/newGbInfo?hcno=827CA6E08AFD228C060C3C71D0DC5A7F' },
  wentianDocks: { label: 'Wentian docks, CGTN', url: 'https://news.cgtn.com/news/2022-07-25/China-s-Wentian-lab-module-docks-with-Tianhe-core-module-combination-1bWGmlXesTu/index.html' },
  wentianMoves: { label: 'Wentian moves to the side, The Paper', url: 'https://www.thepaper.cn/newsDetail_forward_20144331' },
  mengtianDocks: { label: 'Mengtian docks, People’s Daily', url: 'https://en.people.cn/n3/2022/1101/c90000-10165603.html' },
  mengtianMoves: { label: 'Mengtian moves to the side, China Daily', url: 'https://cn.chinadaily.com.cn/a/202211/03/WS63632247a310817f312f441b.html' },
  light: { label: 'BIPM, definition of the meter', url: 'https://www.bipm.org/en/si-base-units/metre' },
  au: { label: 'Astronomical unit', url: 'https://en.wikipedia.org/wiki/Astronomical_unit' },
  blueMarble: { label: 'NASA Earth Observatory, Blue Marble, December 2004', url: 'https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/' },
  nightLights: { label: 'NASA, Black Marble, night lights of 2016', url: 'https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps' },
  sunPictures: { label: 'Pictures of the Sun from May 2024. Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams', url: 'https://sdo.gsfc.nasa.gov/data/aiahmi/' },
  sunspots: { label: 'Sunspots', url: 'https://en.wikipedia.org/wiki/Sunspot' },
  solarStorm: { label: 'ESA, the group of sunspots behind the storm of May 2024', url: 'https://www.esa.int/Science_Exploration/Space_Science/Solar_Orbiter/Can_t_stop_won_t_stop_Solar_Orbiter_shows_the_Sun_raging_on' },
  moonKit: { label: 'NASA CGI Moon Kit (LRO)', url: 'https://svs.gsfc.nasa.gov/4720' },
  marsExpress: { label: 'Pictures by Mars Express: ESA/DLR/FU Berlin (CC BY-SA 3.0 IGO)', url: 'https://www.dlr.de/en/blog/archive/2014/simpler-usage-rights-as-of-today-mars-express-hrsc-images-licensed-under-creative-commons-licence' },
  usgs: { label: 'Maps from spacecraft pictures, USGS Astrogeology and NASA', url: 'https://astrogeology.usgs.gov/search' },
  marsAlbedo: { label: 'How light Mars is, Mars Global Surveyor, USGS and Christensen et al. 2001', url: 'https://astrogeology.usgs.gov/search/map/mars_mgs_tes_global_bolometric_albedo_map_7410m' },
  marsTint: { label: 'Tint of Mars, Tianwen-1, Liu et al. 2024 (CC BY 4.0)', url: 'https://doi.org/10.1016/j.scib.2024.04.045' },
  vestaMap: { label: 'Map of Vesta, NASA Trek, DLR and the Dawn team', url: 'https://trek.nasa.gov/vesta/TrekWS/rest/cat/metadata/fgdc/html?label=Vesta_Dawn_HAMO_TrueClr_DLR_global_74ppd_IAU' },
  bennuMap: { label: 'Map of Bennu, Golish et al. 2021', url: 'https://doi.org/10.1016/j.icarus.2020.114133' },
  ryuguMap: { label: 'Map of Ryugu, ISAS/JAXA', url: 'https://jlpeda.jaxa.jp/en/product/archive/detail_02/' },
  ryuguAlbedo: { label: 'How light Ryugu is, Yokota et al. 2021', url: 'https://doi.org/10.3847/PSJ/ac14ba' },
  shapeFiles: { label: 'Files of the shapes, NASA NAIF', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/dsk/' },
  deimosFile: { label: 'File of the shape, ESA SPICE Service at NASA NAIF (CC BY-NC 3.0 IGO)', url: 'https://naif.jpl.nasa.gov/pub/naif/MEX/kernels/dsk/' },
  ryuguFile: { label: 'File of the shape, Hayabusa2 at NASA NAIF', url: 'https://naif.jpl.nasa.gov/pub/naif/pds/pds4/hyb2/hyb2_spice/spice_kernels/dsk/' },
  bennuFile: { label: 'File of the shape, OSIRIS-REx at NASA NAIF', url: 'https://naif.jpl.nasa.gov/pub/naif/ORX/kernels/dsk/' },
  phobosShape: { label: 'Shape of Phobos, Willner et al. 2014', url: 'https://doi.org/10.1016/j.pss.2013.12.006' },
  deimosShape: { label: 'Shape of Deimos, Thomas 1993', url: 'https://doi.org/10.1006/icar.1993.1130' },
  gaskell: { label: 'Shapes of Eros and Itokawa, Gaskell et al. 2008', url: 'https://hdl.handle.net/10150/656443' },
  ryuguShape: { label: 'Shape of Ryugu, Watanabe et al. 2019', url: 'https://doi.org/10.1126/science.aav8032' },
  bennuShape: { label: 'Shape of Bennu, Daly et al. 2020', url: 'https://doi.org/10.1126/sciadv.abd3649' },
  moonShapes: { label: 'Shapes of Saturn’s small moons, Thomas, Joseph & Ansty 2018, NASA PDS', url: 'https://doi.org/10.26033/ewy3-jy61' },
  mimasShape: { label: 'Shape of Mimas, Weirich, Gaskell et al. 2025, NASA PDS', url: 'https://doi.org/10.26033/y8wv-r303' },
  phoebeShape: { label: 'Shape of Phoebe, Weirich, Gaskell et al. 2023, NASA PDS', url: 'https://doi.org/10.26033/3k3c-5713' },
  idaShape: { label: 'Shape of Ida, Thomas et al. 1996', url: 'https://doi.org/10.1006/icar.1996.0033' },
  idaFile: { label: 'File of the shape, Thomas et al., NASA PDS', url: 'https://doi.org/10.26033/g5e0-kh52' },
  phoebeSpin: { label: 'Rotation of Phoebe, Gomes-Júnior et al. 2020', url: 'https://doi.org/10.1093/mnras/stz3463' },
  cassiniSpin: { label: 'Rotation of Saturn’s small moons, Tiscareno, Cassini at NASA NAIF', url: 'https://naif.jpl.nasa.gov/pub/naif/CASSINI/kernels/pck/' },
  vestaShape: { label: 'Shape of Vesta, Dawn gravity team, Park et al. 2025', url: 'https://doi.org/10.1038/s41550-025-02533-7' },
  vestaFile: { label: 'File of the shape, Dawn at NASA NAIF', url: 'https://naif.jpl.nasa.gov/pub/naif/DAWN/kernels/dsk/' },
  pallasShape: { label: 'Shape of Pallas, Marsset et al. 2020', url: 'https://doi.org/10.1038/s41550-019-1007-5' },
  junoShape: { label: 'Shape of Juno, Viikinkoski et al. 2015', url: 'https://doi.org/10.1051/0004-6361/201526626' },
  hygieaShape: { label: 'Shape of Hygiea, Vernazza et al. 2020', url: 'https://doi.org/10.1038/s41550-019-0915-8' },
  kleopatraShape: { label: 'Shape of Kleopatra, Hanuš et al. 2017', url: 'https://doi.org/10.1051/0004-6361/201629956' },
  kleopatraNew: { label: 'Newer pictures of Kleopatra, Marchis et al. 2021', url: 'https://doi.org/10.1051/0004-6361/202140874' },
  largest: { label: 'Sizes of the largest asteroids, Vernazza et al. 2021', url: 'https://doi.org/10.1051/0004-6361/202141781' },
  lutetiaShape: { label: 'Shape of Lutetia, Sierks et al. 2011', url: 'https://doi.org/10.1126/science.1207325' },
  lutetiaSouth: { label: 'The south of Lutetia, Carry et al. 2012', url: 'https://doi.org/10.1016/j.pss.2011.12.018' },
  lutetiaFile: { label: 'File of the shape, ESA SPICE Service (CC BY-NC 3.0 IGO)', url: 'https://spiftp.esac.esa.int/data/SPICE/ROSETTA/kernels/dsk/' },
  nixShape: { label: 'Shape of Nix, Porter 2021 (CC BY 4.0)', url: 'https://doi.org/10.6084/m9.figshare.12779948' },
  weaver: { label: 'Pluto’s small moons as New Horizons saw them, Weaver et al. 2016', url: 'https://arxiv.org/abs/1604.05366' },
  arrokothShape: { label: 'Shape of Arrokoth, Porter et al. 2026', url: 'https://arxiv.org/abs/2605.30069' },
  arrokothFile: { label: 'File of the shape, New Horizons at NASA NAIF', url: 'https://naif.jpl.nasa.gov/pub/naif/pds/data/nh-j_p_ss-spice-6-v1.0/nhsp_1000/data/dsk/' },
  eggs: { label: 'Shapes of Methone, Pallene, and Aegaeon, Thomas et al. 2013', url: 'https://doi.org/10.1016/j.icarus.2013.07.022' },
  psycheShape: { label: 'Shape and rotation of Psyche, Shepard et al. 2021', url: 'https://doi.org/10.3847/PSJ/abfdba' },
  psycheFile: { label: 'File of the shape, Psyche mission at NASA NAIF', url: 'https://naif.jpl.nasa.gov/pub/naif/PSYCHE/kernels/dsk/' },
  lowry: { label: 'How sunlight speeds up Itokawa, Lowry et al. 2014', url: 'https://doi.org/10.1051/0004-6361/201322602' },
  venusClouds: { label: 'Clouds of Venus, NASA/JPL-Caltech', url: 'https://science.nasa.gov/photojournal/venus-from-mariner-10/' },
  venusHaze: { label: 'Haze above the clouds of Venus, García Muñoz & Mills 2012', url: 'https://arxiv.org/abs/1209.0558' },
  venusDrops: { label: 'Droplets in the clouds of Venus, Hansen & Hovenier 1974', url: 'https://doi.org/10.1175/1520-0469(1974)031%3C1137:IOTPOV%3E2.0.CO;2' },
  venusTransit: { label: 'How wide Venus was in front of the Sun, Reale et al. 2015', url: 'https://arxiv.org/abs/1507.00195' },
  marsSky: { label: 'How dust spreads light in the sky of Mars, Curiosity, Chen-Chen et al. 2019', url: 'https://arxiv.org/abs/1905.01074' },
  marsHeights: { label: 'How the dust of Mars thins out, Trace Gas Orbiter, Thomas et al. 2025', url: 'https://doi.org/10.1126/sciadv.adu0859' },
  marsTop: { label: 'Up to where dust rises on Mars, Conrath 1975 and Forget et al. 1999 as given by Chen-Chen et al. 2019', url: 'https://arxiv.org/abs/1905.01073' },
  marsDust: { label: 'How much dust is in the air of Mars, Mars Express, Määttänen et al. 2024', url: 'https://doi.org/10.1007/s11214-024-01092-z' },
  marsVisible: { label: 'How dense that dust is in visible light, Montabone et al. 2015', url: 'https://arxiv.org/abs/1409.4841' },
  marsDark: { label: 'How dark the dust of Mars is, Wolff et al. 2009 as given by Khuller et al. 2021 (CC BY 4.0)', url: 'https://doi.org/10.5281/zenodo.4653768' },
  plutoHaze: { label: 'Haze of Pluto by height, angle, and color, New Horizons, Kutsop et al. 2021 (CC BY 4.0)', url: 'https://doi.org/10.3847/PSJ/abdcaf' },
  plutoLayers: { label: 'Layers in the haze of Pluto, New Horizons, Cheng et al. 2017', url: 'https://arxiv.org/abs/1702.07771' },
  titanHaze: { label: 'Haze of Titan as Huygens measured it, West et al. 2014', url: 'https://ciclops.org/media/sp/2015/8014_19222_0.pdf' },
  titanHeights: { label: 'How Titan’s haze thins out, Doose et al. 2016', url: 'https://doi.org/10.1016/j.icarus.2015.09.039' },
  titanSize: { label: 'How wide Titan looked to Pioneer 11, Smith 1980', url: 'https://doi.org/10.1029/ja085ia11p05943' },
  titanTwilight: { label: 'Titan brighter at twilight than in daylight, García Muñoz et al. 2017', url: 'https://arxiv.org/abs/1704.07460' },
  titanLayer: { label: 'The seasons of Titan’s upper layer of haze, West et al. 2018', url: 'https://arxiv.org/abs/1804.10842' },
  photojournal: { label: 'Maps from spacecraft pictures, NASA/JPL-Caltech/SSI/LPI', url: 'https://photojournal.jpl.nasa.gov/' },
  messenger: { label: 'MESSENGER at Mercury', url: 'https://en.wikipedia.org/wiki/MESSENGER' },
  voyager1: { label: 'Voyager 1', url: 'https://en.wikipedia.org/wiki/Voyager_1' },
  grandTour: { label: 'Grand Tour, how the outer planets lined up', url: 'https://en.wikipedia.org/wiki/Grand_Tour_program' },
  artemis: { label: 'Artemis II, around the Moon in April 2026', url: 'https://en.wikipedia.org/wiki/Artemis_II' },
  clipper: { label: 'Europa Clipper', url: 'https://en.wikipedia.org/wiki/Europa_Clipper' },
  voyagerFlybys: { label: 'Flybys of Voyager 2', url: 'https://en.wikipedia.org/wiki/Voyager_2' },
  galileo: { label: 'Galileo at Jupiter', url: 'https://en.wikipedia.org/wiki/Galileo_(spacecraft)' },
  walking: { label: 'Walking speed', url: 'https://en.wikipedia.org/wiki/Preferred_walking_speed' },
  autobahn: { label: 'Recommended speed on the German autobahn', url: 'https://en.wikipedia.org/wiki/Advisory_speed_limit' },
  motorbike: { label: 'Speed limits in Vietnam, Circular 38/2024, article 6', url: 'https://congbaocdn.chinhphu.vn/CongBaoCP/VanBan/2024/11/43378/53130-1-20241355-135638-2024-tt-bgtvt.pdf' },
  a380: { label: 'Airbus A380', url: 'https://en.wikipedia.org/wiki/Airbus_A380' },
  parker: { label: 'Parker Solar Probe', url: 'https://en.wikipedia.org/wiki/Parker_Solar_Probe' },
  lambert: { label: 'How to calculate an orbit between two places', url: 'https://en.wikipedia.org/wiki/Lambert%27s_problem' },
  huygens: { label: 'Landing of Huygens on Titan, ESA', url: 'https://sci.esa.int/web/cassini-huygens/-/36280-titan-surface-landing' },
  cassini: { label: 'Cassini at Saturn', url: 'https://en.wikipedia.org/wiki/Cassini%E2%80%93Huygens' },
  plutoFlyby: { label: 'New Horizons at Pluto', url: 'https://en.wikipedia.org/wiki/New_Horizons' },
  smallMaps: { label: 'Maps of small bodies, P. Stooke, NASA PDS', url: 'https://sbn.psi.edu/pds/resource/stookemaps.html' },
  uranusMoons: { label: 'Maps of the moons of Uranus, Caltech/JPL/USGS', url: 'https://space.jpl.nasa.gov/tmaps/uranus.html' },
  opal: { label: 'Hubble OPAL program, clouds of Jupiter and Saturn, light of the rings: NASA, ESA, A. Simon, M. Wong (CC BY 4.0)', url: 'https://doi.org/10.17909/T9G593' },
  spectra: { label: 'Spectra of the giant planets and Titan, Karkoschka 1994, via NMSU', url: 'https://atmos.nmsu.edu/planetary_datasets/indexinfrared.html' },
  mallama: { label: 'Color of Mercury, Venus, Earth, and Mars, Mallama 2017', url: 'https://arxiv.org/abs/1609.05048' },
  rolo: { label: 'Color of the Moon’s near side, ROLO model, Kieffer & Stone 2005', url: 'https://doi.org/10.1086/430185' },
  apollo: { label: 'Adjustment of that model to samples from Apollo, rimopy', url: 'https://github.com/goa-uva/rimopy' },
  fornasier: { label: 'Color of Phobos, Fornasier 2024', url: 'https://arxiv.org/abs/2403.12156' },
  mayorga: { label: 'Color of Jupiter’s large moons, Mayorga 2020', url: 'https://doi.org/10.3847/1538-3881/abb8df' },
  filacchione: { label: 'Color of Saturn’s moons, Filacchione 2022', url: 'https://arxiv.org/abs/2111.15541' },
  decam: { label: 'Color of Hyperion, Dark Energy Camera, 2022', url: 'https://arxiv.org/abs/2204.08391' },
  grav2003: { label: 'Color of small moons of Jupiter and Saturn, Grav 2003', url: 'https://arxiv.org/abs/astro-ph/0301016' },
  decolibus: { label: 'Color of Uranus’ moons, DeColibus 2026', url: 'https://doi.org/10.3847/PSJ/ae4a1b' },
  hicks: { label: 'Color of Triton, Hicks 2022', url: 'https://doi.org/10.3847/PSJ/ac5689' },
  grav2004: { label: 'Color of Nereid, Sycorax, and Caliban, Grav 2004', url: 'https://doi.org/10.1086/424997' },
  mboss: { label: 'Color of distant dwarf planets and Charon, Hainaut 2012', url: 'https://doi.org/10.26093/cds/vizier.35460115' },
  boehnhardt: { label: 'Color of Gonggong, Boehnhardt et al. 2014', url: 'https://doi.org/10.1007/s11038-014-9450-x' },
  grundy: { label: 'Color of Arrokoth, Grundy et al. 2020', url: 'https://doi.org/10.1126/science.aay3705' },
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
  saturnRingTable: { label: 'NASA Ring-Moon Systems Node, Saturn’s rings', url: 'https://pds-rings.seti.org/saturn/saturn_rings_table.html' },
  dRing: { label: 'Saturn’s D ring, Hedman et al. 2007', url: 'https://doi.org/10.1016/j.icarus.2006.11.017' },
  fRingLight: { label: 'Brightness and width of the F ring, French et al. 2012', url: 'https://doi.org/10.1016/j.icarus.2012.02.020' },
  fRingOrbit: { label: 'Orbit of the F ring, Bosh et al. 2002, in Scharringhausen and Nicholson 2013', url: 'https://arxiv.org/abs/1310.2966' },
  gRing: { label: 'Where the G ring comes from, Hedman et al. 2007', url: 'https://doi.org/10.1126/science.1143964' },
  eRing: { label: 'Saturn’s E ring, Hedman et al. 2012', url: 'https://arxiv.org/abs/1111.2568' },
  dustPhase: { label: 'How the dust of rings sends on light, Hedman and Stark 2015', url: 'https://doi.org/10.1088/0004-637X/811/1/67' },
  ringNames: { label: 'Rings and gaps, IAU Gazetteer', url: 'https://planetarynames.wr.usgs.gov/Page/Rings' },
  jupiterRings: { label: 'Review of Jupiter’s rings, de Pater et al. 2018', url: 'https://arxiv.org/abs/1707.00806' },
  jupiterRingTable: { label: 'NASA Ring-Moon Systems Node, Jupiter’s rings', url: 'https://pds-rings.seti.org/jupiter/jupiter_rings_table.html' },
  jupiterRingSheet: { label: 'NASA fact sheet of Jupiter’s rings', url: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupringfact.html' },
  jupiterRingStory: { label: 'Rings of Jupiter', url: 'https://en.wikipedia.org/wiki/Rings_of_Jupiter' },
  uranusRings: { label: 'Shapes of Uranus’ rings, French et al. 2024', url: 'https://arxiv.org/abs/2401.04634' },
  uranusRingTable: { label: 'NASA Ring-Moon Systems Node, Uranus’ rings', url: 'https://pds-rings.seti.org/uranus/uranus_rings_table.html' },
  uranusOuterRings: { label: 'Discovery of Uranus’ outer rings, Showalter and Lissauer 2005', url: 'https://www.cbat.eps.harvard.edu/iau/cbet/000300/CBET000326.txt' },
  uranusRingStory: { label: 'Rings of Uranus', url: 'https://en.wikipedia.org/wiki/Rings_of_Uranus' },
  uranusDust: { label: 'Color and density of Uranus’ outer rings, de Pater et al. 2026', url: 'https://doi.org/10.1029/2025JE009404' },
  zetaRing: { label: 'Uranus’ Zeta ring, Hedman et al. 2023', url: 'https://doi.org/10.3847/PSJ/acd53f' },
  neptuneRings: { label: 'Review of Neptune’s rings, de Pater et al. 2018', url: 'https://arxiv.org/abs/1906.11728' },
  neptuneArcs: { label: 'Arcs in Neptune’s outer ring, Souami et al. 2022', url: 'https://arxiv.org/abs/2110.12669' },
  neptuneArcPlaces: { label: 'Rings of Neptune', url: 'https://en.wikipedia.org/wiki/Rings_of_Neptune' },
  newArc: { label: 'A new arc in Neptune’s outer ring, Souami et al. 2026', url: 'https://www.cbat.eps.harvard.edu/iau/cbet/005700/CBET005759.txt' },
  darkRings: { label: 'How dark ring particles are, Gibbard et al. 2005', url: 'https://zenodo.org/records/1259021' },
  ringThickness: { label: 'Rings of Saturn', url: 'https://en.wikipedia.org/wiki/Rings_of_Saturn' },
  figures: { label: 'Lines of the constellations: Stellarium, Modern (IAU), after Alan MacRobert (CC BY-SA 4.0)', url: 'https://github.com/Stellarium/stellarium/tree/master/skycultures/modern_iau' },
  hyg: { label: 'HYG star catalog 4.4 (CC BY-SA 4.0)', url: 'https://codeberg.org/astronexus/hyg' },
  dr4: { label: 'Gaia data release 4, ESA/Gaia/DPAC (CC BY-NC 3.0 IGO)', url: 'https://www.cosmos.esa.int/web/gaia/dr4' },
  hipparcos: { label: 'Hipparcos, the new reduction, van Leeuwen 2007', url: 'https://arxiv.org/abs/0708.1752' },
  exoplanets: { label: 'NASA Exoplanet Archive, December 2026', url: 'https://exoplanetarchive.ipac.caltech.edu/' },
  akeson: { label: 'Distance and orbit of Alpha Centauri, Akeson 2021', url: 'https://arxiv.org/abs/2104.10086' },
  neighbors: { label: 'Orbits of pairs near the Sun, Gaia Collaboration 2026 (CC BY 4.0)', url: 'https://arxiv.org/abs/2612.03619' },
  benedict2016: { label: 'Orbits and masses of red dwarfs, Benedict 2016', url: 'https://arxiv.org/abs/1608.04775' },
  mann2019: { label: 'Masses and orbits of red dwarfs, Mann 2019', url: 'https://arxiv.org/abs/1811.06938' },
  mason2021: { label: 'Orbit of Porrima, Mason 2021', url: 'https://doi.org/10.3847/1538-3881/abfaa2' },
  izmailov2019: { label: 'Orbits of 451 pairs of stars, Izmailov 2019', url: 'https://doi.org/10.1134/S106377371901002X' },
  gontcharov: { label: 'Speeds of 35,495 stars, Gontcharov 2006', url: 'https://arxiv.org/abs/1606.08053' },
  griffin1998: { label: 'Speeds of the stars of Alula Australis, Griffin 1998', url: 'https://adsabs.harvard.edu/full/1998Obs...118..273G' },
  sunHeat: { label: 'Temperature of the Sun, International Astronomical Union 2015', url: 'https://arxiv.org/abs/1510.07674' },
  sunColor: { label: 'The colors of the Sun as a star, Ramírez 2012', url: 'https://arxiv.org/abs/1204.0828' },
  diagram: { label: 'Stars by color and true brightness, Gaia Collaboration 2018', url: 'https://arxiv.org/abs/1804.09378' },
  sunMagnitude: { label: 'How bright the Sun is as a star, Willmer 2018', url: 'https://arxiv.org/abs/1804.07788' },
  starlight: { label: 'Modeled spectra of stars, Castelli & Kurucz 2004', url: 'https://www.stsci.edu/hst/instrumentation/reference-data-for-calibration-and-tools/astronomical-catalogs/castelli-and-kurucz-atlas' },
  coolStarlight: { label: 'Modeled spectra of cool stars, PHOENIX, Allard 2012', url: 'https://www.stsci.edu/hst/instrumentation/reference-data-for-calibration-and-tools/astronomical-catalogs/phoenix-models-available-in-synphot' },
  glare: { label: 'Light that scatters in the eye, Vos 2003', url: 'https://resolver.tno.nl/uuid:8daadcad-b317-433e-b979-8c4abfeae32b' },
  starEdges: { label: 'Modeled edges of stars, Claret & Bloemen 2011', url: 'https://doi.org/10.1051/0004-6361/201116451' },
  wds: { label: 'Washington Double Star Catalog, U.S. Naval Observatory', url: 'https://crf.usno.navy.mil/wds' },
  brightStars: { label: 'Bright Star Catalogue, Hoffleit & Warren 1991', url: 'https://heasarc.gsfc.nasa.gov/w3browse/star-catalog/bsc5p.html' },
  dr3: { label: 'Gaia data release 3, ESA/Gaia/DPAC (CC BY-NC 3.0 IGO)', url: 'https://www.cosmos.esa.int/web/gaia/dr3' },
  dr4Issues: { label: 'Known issues of Gaia’s fourth release', url: 'https://www.cosmos.esa.int/web/gaia/dr4-known-issues' },
  gcvs: { label: 'General Catalogue of Variable Stars, Samus 2017', url: 'https://doi.org/10.1134/S1063772917010085' },
  draper: { label: 'Henry Draper Catalogue, with places from Tycho-2, Fabricius 2002', url: 'https://doi.org/10.1051/0004-6361:20020249' },
  roman1987: { label: 'Which constellation a place belongs to, Roman 1987', url: 'https://doi.org/10.1086/132034' },
  jmmc: { label: 'Estimated sizes of stars, JMMC Stellar Diameters Catalogue, Chelli 2016', url: 'https://arxiv.org/abs/1604.07700' },
  neighborSizes: { label: 'Stars within 10 parsecs, collected in Gaia data release 4', url: 'https://gea.esac.esa.int/archive/' },
  mcdonald2012: { label: 'Temperatures of stars from their light in all colors, McDonald 2012', url: 'https://arxiv.org/abs/1208.2037' },
  pastel: { label: 'Temperatures of stars from their spectra, PASTEL, Soubiran 2016', url: 'https://arxiv.org/abs/1605.07384' },
  baines2025: { label: 'Sizes of 145 stars, Baines 2025', url: 'https://arxiv.org/abs/2506.02912' },
  baines2021: { label: 'Sizes of 44 stars, Baines 2021', url: 'https://doi.org/10.3847/1538-3881/ac2431' },
  baines2018: { label: 'Sizes of 87 stars, Baines 2018', url: 'https://arxiv.org/abs/1712.08109' },
  boyajian2012a: { label: 'Sizes of stars like the Sun and hotter, Boyajian 2012', url: 'https://arxiv.org/abs/1112.3316' },
  boyajian2012b: { label: 'Sizes of cooler stars, Boyajian 2012', url: 'https://arxiv.org/abs/1208.2431' },
  boyajian2013: { label: 'Sizes of stars like the Sun and hotter, Boyajian 2013', url: 'https://arxiv.org/abs/1306.2974' },
  rains2020: { label: 'Sizes of 16 southern stars, Rains 2020', url: 'https://arxiv.org/abs/2004.02343' },
  rabus2019: { label: 'Sizes of red dwarfs, Rabus 2019', url: 'https://arxiv.org/abs/1901.08077' },
  segransan2003: { label: 'Sizes of red dwarfs, Ségransan 2003', url: 'https://arxiv.org/abs/astro-ph/0211647' },
  magic2024: { label: 'Sizes of 22 hot stars, MAGIC telescopes 2024', url: 'https://arxiv.org/abs/2402.04755' },
  vogel2025: { label: 'Size of Mimosa, H.E.S.S. telescopes, Vogel 2025', url: 'https://arxiv.org/abs/2411.16471' },
  code1976: { label: 'Temperatures of hot stars, Code 1976', url: 'https://doi.org/10.1086/154093' },
  kervella2017: { label: 'Size of Alpha Centauri, Kervella 2017', url: 'https://arxiv.org/abs/1610.06185' },
  kervella2008: { label: 'Size of 61 Cygni, Kervella 2008', url: 'https://arxiv.org/abs/0806.4049' },
  kervella2016: { label: 'Size and orbit of Gliese 65, Kervella 2016', url: 'https://arxiv.org/abs/1607.04351' },
  macdonald2018: { label: 'Temperature of Gliese 65, MacDonald 2018', url: 'https://arxiv.org/abs/1711.09434' },
  davis2011: { label: 'Size of Sirius, Davis 2011', url: 'https://arxiv.org/abs/1010.3790' },
  bond2017: { label: 'Sirius and its companion, Bond 2017', url: 'https://arxiv.org/abs/1703.10625' },
  bond2015: { label: 'Procyon and its companion, Bond 2015', url: 'https://arxiv.org/abs/1510.00485' },
  torres2022: { label: 'Sizes, distance, and orbits of Castor, Torres 2022', url: 'https://arxiv.org/abs/2210.16322' },
  mennesson2014: { label: 'Size of Fomalhaut, Mennesson 2014', url: 'https://doi.org/10.1088/0004-637X/797/2/119' },
  ramirez2011: { label: 'Size of Arcturus, Ramírez 2011', url: 'https://arxiv.org/abs/1109.4425' },
  richichi2005: { label: 'Size of Aldebaran, Richichi 2005', url: 'https://arxiv.org/abs/astro-ph/0502181' },
  domiciano2021: { label: 'Size of Canopus, Domiciano de Souza 2021', url: 'https://arxiv.org/abs/2109.07153' },
  montarges2014: { label: 'Size of Betelgeuse, Montargès 2014', url: 'https://arxiv.org/abs/1408.2994' },
  perrin2004: { label: 'Temperature of Betelgeuse, Perrin 2004', url: 'https://arxiv.org/abs/astro-ph/0402099' },
  ohnaka2013: { label: 'Size of Antares, Ohnaka 2013', url: 'https://arxiv.org/abs/1304.4800' },
  schiller2008: { label: 'Temperature of Deneb, Schiller 2008', url: 'https://arxiv.org/abs/0712.0040' },
  monnier2012: { label: 'Shape of Vega, Monnier 2012', url: 'https://arxiv.org/abs/1211.6055' },
  monnier2007: { label: 'Shape of Altair, Monnier 2007', url: 'https://arxiv.org/abs/0706.0867' },
  zhao2009: { label: 'Shapes of Alderamin and Rasalhague, Zhao 2009', url: 'https://arxiv.org/abs/0906.2241' },
  che2011: { label: 'Shapes of Caph and Regulus, Che 2011', url: 'https://arxiv.org/abs/1105.0740' },
  domiciano2014: { label: 'Shape of Achernar, Domiciano de Souza 2014', url: 'https://doi.org/10.1051/0004-6361/201424144' },
  harper: { label: 'Distance of Betelgeuse, Harper 2017', url: 'https://arxiv.org/abs/1706.06020' },
  turnOfGalaxy: { label: 'How the Milky Way turns around us, Bovy 2017', url: 'https://arxiv.org/abs/1610.07610' },
  densityHere: { label: 'How much matter is around us, McKee 2015', url: 'https://arxiv.org/abs/1509.05334' },
  groundSpeeds: { label: 'Speeds of bright stars measured from the ground, Gontcharov 2006', url: 'https://arxiv.org/abs/1606.08053' },
  starFlybys: { label: 'Stars that pass the Sun, Dybczyński 2022', url: 'https://arxiv.org/abs/2206.11047' },
  gaiaFlybys: { label: 'Stars that come close to the Sun, Bailer-Jones 2022', url: 'https://arxiv.org/abs/2207.06258' },
  brightestStars: { label: 'Brightest stars of other times, after Tomkin 1998', url: 'https://en.wikipedia.org/wiki/Historical_brightest_stars' },
  flybys: { label: 'Which stars the Voyagers and Pioneers will pass, Bailer-Jones & Farnocchia 2019', url: 'https://arxiv.org/abs/1912.03503' },
  constellationBorders: { label: 'Official borders of the constellations, from d3-celestial', url: 'https://github.com/ofrohn/d3-celestial' },
  ursaMajorGroup: { label: 'Ursa Major moving group on Wikipedia', url: 'https://en.wikipedia.org/wiki/Ursa_Major_moving_group' },
  zodiac: { label: 'Zodiac on Wikipedia', url: 'https://en.wikipedia.org/wiki/Zodiac' },
  orion: { label: 'Orion on Wikipedia', url: 'https://en.wikipedia.org/wiki/Orion_(constellation)' },
  ophiuchus: { label: 'Ophiuchus on Wikipedia', url: 'https://en.wikipedia.org/wiki/Ophiuchus' },
  deepStars: { label: 'Deep Star Maps 2020, NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC', url: 'https://svs.gsfc.nasa.gov/4851' },
  galaxyModel: { label: 'Stars and gravity of the Milky Way, Hunter 2024', url: 'https://arxiv.org/abs/2403.18000' },
  galaxyBar: { label: 'The bar in the middle of the Milky Way, Sormani 2022', url: 'https://arxiv.org/abs/2204.13114' },
  galaxyColor: { label: 'Color of the Milky Way, Licquia 2015', url: 'https://arxiv.org/abs/1508.04446' },
  centerOrbits: { label: 'Sagittarius A* and the stars around it, GRAVITY 2024', url: 'https://arxiv.org/abs/2409.12261' },
  centerOrbits2022: { label: 'Older orbits of four of them, GRAVITY 2022', url: 'https://arxiv.org/abs/2112.07478' },
  youngOrbits: { label: 'Orbits of young stars in the center, von Fellenberg 2022', url: 'https://arxiv.org/abs/2205.07595' },
  olderOrbits: { label: 'Orbits of stars in the center, Gillessen 2017', url: 'https://arxiv.org/abs/1611.09144' },
  centerImage: { label: 'Picture of Sagittarius A*, Event Horizon Telescope 2022', url: 'https://arxiv.org/abs/2311.08680' },
  centerGas: { label: 'Model of the gas around Sagittarius A*, Broderick 2011', url: 'https://arxiv.org/abs/1011.2770' },
  centerPlasma: { label: 'What its picture says about the gas, Event Horizon Telescope 2022', url: 'https://arxiv.org/abs/2311.09478' },
  centerFlares: { label: 'Flares that circle Sagittarius A*, GRAVITY 2023', url: 'https://arxiv.org/abs/2307.11821' },
  centerLight: { label: 'Light of stars in the center, Habibi 2017', url: 'https://arxiv.org/abs/1708.06353' },
  horizon: { label: 'Size of a black hole on Wikipedia', url: 'https://en.wikipedia.org/wiki/Schwarzschild_radius' },
  galaxyTurn: { label: 'Motion of Sagittarius A*, Reid & Brunthaler 2020', url: 'https://arxiv.org/abs/2001.04386' },
  arms: { label: 'Spiral arms and places where stars are born, Reid 2019', url: 'https://arxiv.org/abs/1910.03357' },
  cepheids: { label: 'Cepheids in the Milky Way, Skowron 2025', url: 'https://arxiv.org/abs/2406.09113' },
  openClusters: { label: 'Open star clusters, Hunt & Reffert 2024', url: 'https://arxiv.org/abs/2403.05143' },
  globulars: { label: 'Globular star clusters, Baumgardt & Vasiliev 2021', url: 'https://arxiv.org/abs/2105.09526' },
  hipparcosGuide: { label: 'Directions of the Milky Way, Hipparcos catalog, section 1.5.3', url: 'https://www.cosmos.esa.int/documents/532822/552851/vol1_all.pdf' },
  dragons: { label: 'Here be dragons, and the globe that has these words', url: 'https://en.wikipedia.org/wiki/Hunt%E2%80%93Lenox_Globe' },
  milkyWay: { label: 'The Milky Way, NASA', url: 'https://imagine.gsfc.nasa.gov/science/objects/milkyway1.html' },
  betelgeuseEnd: { label: 'What is known about Betelgeuse, Wheeler & Chatzopoulos 2023', url: 'https://arxiv.org/abs/2306.09449' },
  joyce: { label: 'Betelgeuse in a model, Joyce 2020', url: 'https://arxiv.org/abs/2006.09837' },
  starNames: { label: 'Star names approved by the International Astronomical Union', url: 'https://exopla.net/star-names/modern-iau-star-names/' },
  mirBuilt: { label: 'NASA, the story of Mir', url: 'https://www.nasa.gov/history/35-years-ago-launch-of-mir-space-stations-first-module/' },
  mirEnd: { label: 'Wikipedia, the end of Mir', url: 'https://en.wikipedia.org/wiki/Deorbit_of_Mir' },
  precession: { label: 'How Earth’s flat shape turns orbits, nodal precession', url: 'https://en.wikipedia.org/wiki/Nodal_precession' },
  ibex: { label: 'Shape of the heliosphere, IBEX, Reisenfeld 2021 (supplemental table)', url: 'https://doi.org/10.3847/1538-4365/abf658' },
  interstellar: { label: 'NASA, Voyager interstellar mission', url: 'https://science.nasa.gov/mission/voyager/interstellar-mission/' },
  voyager2Edge: { label: 'Voyager 2 at the edge of the heliosphere, Richardson 2019', url: 'https://arxiv.org/abs/1912.02476' },
  imap: { label: 'NASA, first results of IMAP, December 2026', url: 'https://science.nasa.gov/science-research/heliophysics/nasas-imap-reveals-new-structures-at-solar-systems-edge/' },
  mercuryField: { label: 'Magnetic field around Mercury, Korth 2015', url: 'https://doi.org/10.1002/2015JA021022' },
  earthField: { label: 'Edge of Earth’s magnetic field, Shue 1998', url: 'https://doi.org/10.1029/98JA01103' },
  earthWind: { label: 'Average solar wind at Earth, Klingenstein 2025', url: 'https://doi.org/10.5194/angeo-43-835-2025' },
  moonTail: { label: 'The Moon in Earth’s magnetic tail, Nykyri 2024', url: 'https://doi.org/10.1029/2024GL110129' },
  magnetosphere: { label: 'Magnetospheres and Earth’s magnetic tail', url: 'https://en.wikipedia.org/wiki/Magnetosphere' },
  jupiterField: { label: 'Edge of Jupiter’s magnetic field, Rutala 2025', url: 'https://arxiv.org/abs/2502.09186' },
  jupiterLargest: { label: 'Magnetosphere of Jupiter', url: 'https://en.wikipedia.org/wiki/Magnetosphere_of_Jupiter' },
  saturnField: { label: 'Edge of Saturn’s magnetic field, Pilkington 2015', url: 'https://doi.org/10.1002/2015JA021290' },
  saturnDawn: { label: 'Shape of Saturn’s magnetic field, Pilkington 2015', url: 'https://doi.org/10.1002/2015GL065477' },
  uranusVisit: { label: 'Voyager 2 at Uranus, Ness 1986', url: 'https://doi.org/10.1126/science.233.4759.85' },
  uranusField: { label: 'Edge of Uranus’ magnetic field, Masters 2014', url: 'https://doi.org/10.1002/2014JA020077' },
  neptuneField: { label: 'Voyager 2 at Neptune, Ness 1989', url: 'https://doi.org/10.1126/science.246.4936.1473' },
  oort: { label: 'NASA, Oort cloud', url: 'https://science.nasa.gov/solar-system/oort-cloud/facts/' },
  oortHistory: { label: 'Origin of the Oort cloud, Portegies Zwart 2021', url: 'https://arxiv.org/abs/2105.12816' },
  leapSeconds: { label: 'NASA NAIF leap seconds', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/lsk/naif0012.tls' },
} as const

export type SourceId = keyof typeof SOURCES

export interface Fact {
  label: string
  value: string
  source: SourceId[]
  /** What everybody asks first. */
  main?: boolean
  /** For the two that stand below the name: the first one large, with these words below it, and the second only as these words. */
  lead?: string
  /** Whom the label names. */
  to?: BodyId
  /** The list of what the value counts. */
  list?: Place
  /** Of the dots that the label stands for. */
  mark?: Mark
}

export interface Note {
  text: string
  source: SourceId[]
}

const USGS = 'https://astrogeology.usgs.gov/search/map'
const PHOTOJOURNAL = 'https://photojournal.jpl.nasa.gov/catalog'
const VOYAGER_GALILEO: Note = { text: tr('Put together from pictures by Voyager, 1979, and Galileo, 1995 to 2003. Some places are much sharper than others.'), source: ['usgs', 'voyagerFlybys', 'galileo'] }
const CASSINI_GREEN: Note = { text: tr('Put together from pictures of Cassini’s first ten years at Saturn, in green light.'), source: ['photojournal'] }
const VOYAGER_URANUS: Note = { text: tr('Put together from Voyager 2 pictures of January 1986, the only visit so far. Only the south was in sunlight, so nobody has photographed the north.'), source: ['uranusMoons', 'wikipedia', 'voyagerFlybys'] }
const NEW_HORIZONS: Note = { text: tr('Put together from New Horizons pictures of July 2015, the only visit so far. Some places are much sharper than others.'), source: ['usgs', 'plutoFlyby'] }

/** How the picture of each surface was made. `page` is where this very map comes from. */
const SURFACES: Partial<Record<BodyId, Note & { page?: string; gap?: (share: string) => string }>> = {
  sun: { text: tr('Its spots are those of May 2024, put together from 28 daily pictures. They come and go within days to months, so on other dates there are others. The largest group brought Earth its biggest solar storm in over 20 years.'), source: ['sunPictures', 'sunspots', 'solarStorm'] },
  earth: { text: tr('Cloud-free satellite composite for December. The blue haze is sunlight scattered in the air, calculated from measured values, at its true height. Exposed like a photo. Clouds and seasons are not shown.'), source: ['blueMarble', 'air', 'ozone'] },
  moon: { text: tr('Color map from Lunar Reconnaissance Orbiter pictures.'), source: ['moonKit'] },
  mercury: { text: tr('Put together from pictures by MESSENGER, which circled Mercury from 2011 to 2015, in near-infrared light. The Sun stood low in them, so shadows are part of the map.'), source: ['usgs', 'messenger'], page: `${USGS}/mercury_messenger_mdis_basemap_loi_global_mosaic_166m` },
  mars: { text: tr('Put together from three missions: detail from the Viking orbiters, 1976 to 1980, how light each region is from Mars Global Surveyor, and its tint from Tianwen-1. Dust and ice change with the seasons.'), source: ['usgs', 'marsAlbedo', 'marsTint'], page: `${USGS}/mars_viking_global_color_mosaic_925m` },
  phobos: { text: tr('Put together from 26 Mars Express and 8 Viking pictures. Shadows are part of the map, and some areas are much sharper than others.'), source: ['usgs', 'marsExpress'], page: `${USGS}/phobos_mars_express_src_global_mosaic_12m` },
  jupiter: { text: tr('Its clouds as Hubble saw them on December 11, 2025, in color calculated from four filters. They never stand still, so they look different on other dates.'), source: ['opal', 'cie'] },
  io: { text: tr('Put together from pictures by Voyager, 1979, and Galileo, 1995 to 2003. The color for the eye is calculated from three filters, one of them infrared. Volcanoes have changed the ground since.'), source: ['usgs', 'voyagerFlybys', 'galileo', 'cie'], page: `${USGS}/io_galileo_ssi_voyager_color_merged_global_mosaic_1km` },
  europa: { ...VOYAGER_GALILEO, page: `${USGS}/europa_voyager_galileo_ssi_global_mosaic_500m` },
  ganymede: { ...VOYAGER_GALILEO, page: `${USGS}/ganymede_voyager_galileo_ssi_global_mosaic_1km` },
  callisto: { ...VOYAGER_GALILEO, page: `${USGS}/callisto_galileo_voyager_global_mosaic_1km` },
  saturn: { text: tr('Its bands are the average of each latitude, measured by Hubble in 2025 and, where the rings were in the way, in 2024. Single clouds and storms are not shown.'), source: ['opal', 'cie'] },
  mimas: { text: tr('Put together from Cassini pictures, 2004 to 2017. Some of the light and shadow of its hills is part of the map.'), source: ['photojournal', 'cassini'], page: `${PHOTOJOURNAL}/PIA17214` },
  enceladus: { text: tr('Put together from more than 500 Cassini pictures, 2004 to 2017.'), source: ['usgs', 'cassini'], page: `${USGS}/enceladus-cassini-global-mosaic-100m-schenk` },
  tethys: { ...CASSINI_GREEN, page: `${PHOTOJOURNAL}/PIA18439` },
  dione: { ...CASSINI_GREEN, page: `${PHOTOJOURNAL}/PIA18434` },
  rhea: { ...CASSINI_GREEN, page: `${PHOTOJOURNAL}/PIA18438` },
  iapetus: { text: tr`${CASSINI_GREEN.text} The dark half is real: it returns 4% of the light, the bright half up to 45%.`, source: ['photojournal', 'wikipedia'], page: `${PHOTOJOURNAL}/PIA18436` },
  phoebe: { text: tr('Put together from Cassini pictures of June 2004. Some areas have only coarse detail, and some of the light and shadow of its hills is part of the map.'), source: ['photojournal'], page: `${PHOTOJOURNAL}/PIA07775` },
  miranda: VOYAGER_URANUS, ariel: VOYAGER_URANUS, umbriel: VOYAGER_URANUS, titania: VOYAGER_URANUS, oberon: VOYAGER_URANUS,
  triton: { text: tr('Put together from Voyager 2 pictures of August 1989, the only visit so far. The map has more contrast than the eye would see.'), source: ['photojournal', 'voyagerFlybys'], page: `${PHOTOJOURNAL}/PIA18668` },
  pluto: { ...NEW_HORIZONS, page: `${USGS}/pluto_new_horizons_lorri_mvic_global_mosaic_300m` },
  charon: { ...NEW_HORIZONS, page: `${USGS}/charon_new_horizons_lorri_mvic_global_mosaic_300m` },
  ceres: { text: tr('Put together from Dawn pictures of 2015. They were taken in different light, and shadows are part of the map.'), source: ['usgs'], page: `${USGS}/ceres_dawn_fc_global_mosaic_140m` },
  vesta: { text: tr('Put together from Dawn pictures of fall 2011, in natural color. Some of the light and shadow of its hills is part of the map.'), source: ['vestaMap'] },
  eros: { text: tr('Put together from NEAR Shoemaker pictures, 2000 and 2001, in green light. The map shows how light the ground is, without shadows.'), source: ['usgs'], page: `${USGS}/near_msi_albedo_mosaics` },
  ryugu: { text: tr('Put together from Hayabusa2 pictures of January 8, 2019, in green light, with the Sun straight behind the spacecraft. So the map shows how light the ground is, with hardly any shadows.'), source: ['ryuguMap', 'ryuguAlbedo'] },
  bennu: {
    text: tr('Put together from OSIRIS-REx pictures of March 7, 2019. The map shows how light the ground is.'), source: ['usgs', 'bennuMap'], page: `${USGS}/bennu_osiris_rex_ocams_global_albedo_mosaic_6_25cm`,
    gap: (share) => tr`The plain parts, ${share} of the surface, are both poles and what lay in shadow. This map leaves them out.`,
  },
}

/** Spacecraft were there and maps exist, but retouched by hand or without places that show whether they are turned right. */
const NO_MAP: Note = { text: tr('No map of it is shown, because none could be checked.'), source: ['smallMaps'] }

/** What the published size of most of them is. */
const FITTED = tr('The size above is that of a smooth body.')
const CASSINI = tr('Its shape was measured in pictures by Cassini.')
/** `km` is how far off its makers say that it can be where they saw least. */
const smallMoon = (km: number): Note & { size: string } => ({
  text: tr`Its shape was measured in pictures by Cassini. Where they are poor, it can be off by about ${formatKm(km, 2)}.`, source: ['moonShapes'],
  size: tr('The size above is that of a smooth body of the same volume, so it can be longer or shorter.'),
})
/**
 * How the shapes were measured, what the size on the card is if it is something else, and what is missing beside small
 * things. `first` is for those whose direction is not known. It is what the card says before anything else about the picture.
 */
const SHAPED: Partial<Record<BodyId, Note & { size?: string; missing?: string; first?: Note }>> = {
  mimas: { text: CASSINI, source: ['mimasShape'] },
  phoebe: { text: CASSINI, source: ['phoebeShape'] },
  janus: smallMoon(1.3),
  epimetheus: smallMoon(0.3),
  prometheus: smallMoon(0.4),
  pandora: smallMoon(0.3),
  atlas: smallMoon(0.3),
  pan: smallMoon(0.3),
  daphnis: smallMoon(0.7),
  telesto: smallMoon(0.35),
  calypso: smallMoon(1.4),
  helene: smallMoon(0.3),
  hyperion: {
    ...smallMoon(6), size: tr('The size above is that of a smooth body, from a newer study.'),
    first: { text: tr('It tumbles so chaotically that nobody can say which way it points on a given day. So here it stands still, in a direction that means nothing. Its shape is measured.'), source: ['pck'] },
  },
  arrokoth: {
    text: tr`Its shape was measured in pictures by New Horizons, which saw only its southern half up close. The other half lay in the dark, so there it is mostly a mirror image. From north to south, it can be off by about ${formatKm(1, 1)}.`,
    source: ['arrokothShape', 'arrokothFile'], size: tr('The size above, from the paper about it, means the same.'), missing: tr('Even its largest crater, Sky, is smoother here than in reality.'),
    first: { text: tr('It shows the right side only around the flyby of New Horizons on January 1, 2019. Two studies disagree by half an hour about how long it takes to turn, and the newer one is shown. So on other dates, it can be turned any way around its axis.'), source: ['arrokothSpin', 'buie'] },
  },
  nix: {
    text: tr('Its shape was measured in pictures by New Horizons. They show most of its southern half and its equator, but of the north little more than the outline.'), source: ['nixShape', 'weaver'],
    size: tr('The size above, from the same source, means the same.'), missing: tr('The ground around its largest crater is redder than the rest, which is not shown.'),
    first: { text: tr('New Horizons measured how it turned in 2015, but not precisely enough to say which way it points on other days. So here it stands still, in a direction that means nothing. Its shape is measured.'), source: ['weaver'] },
  },
  ida: { text: tr('Its shape was measured in pictures by Galileo.'), source: ['idaShape', 'idaFile'] },
  phobos: { text: tr('Its shape was measured in pictures by Mars Express and the Viking orbiters.'), source: ['phobosShape', 'shapeFiles'] },
  deimos: { text: tr`Its shape was measured in pictures by the Viking orbiters. One side was seen poorly, so there it can be off by about ${formatKm(0.4, 1)}.`, source: ['deimosShape', 'deimosFile'] },
  eros: { text: tr('Its shape was measured in pictures by NEAR Shoemaker.'), source: ['gaskell', 'shapeFiles'], size: tr('The size above is a rougher one.') },
  itokawa: { text: tr('Its shape was measured in pictures by Hayabusa.'), source: ['gaskell', 'shapeFiles'] },
  ryugu: { text: tr('Its shape was measured in pictures by Hayabusa2.'), source: ['ryuguShape', 'ryuguFile'], size: tr('The size above is its average width at the equator, and its height.') },
  bennu: { text: tr('Its shape was measured by a laser on OSIRIS-REx.'), source: ['bennuShape', 'bennuFile'] },
  vesta: { text: tr('Its shape was measured in pictures by Dawn.'), source: ['vestaShape', 'vestaFile'] },
  pallas: { text: tr`Its shape was worked out from Earth, with telescope pictures and from how its brightness changes. It is good to about ${formatKm(6, 1)}.`, source: ['pallasShape', 'pallasSpin'], size: tr('The size above is that of a smooth body. It is larger, because the real one is flattened in the south.'), missing: tr('The 36 craters that telescopes found on it are missing, too.') },
  lutetia: { text: tr`Its shape was measured in pictures by Rosetta. The far south was dark then, so there it comes from telescopes on Earth. From north to south, it can be off by about ${formatKm(13, 2)}.`, source: ['lutetiaShape', 'lutetiaSouth', 'lutetiaFile'] },
  juno: { text: tr('Its shape was worked out from Earth, with telescope pictures, radio pictures, and from how its brightness changes.'), source: ['junoShape', 'junoSpin', 'largest'], size: tr('The size above is that of a smooth body, from newer pictures. That one has about 7% more volume.') },
  hygiea: { text: tr`Its shape was worked out from Earth, with telescope pictures and from how its brightness changes. It can be off by about ${formatKm(7, 1)}.`, source: ['hygieaShape', 'hygieaSpin', 'largest'] },
  kleopatra: { text: tr('Its shape was worked out from Earth, with telescope pictures, stars that it passed in front of, and from how its brightness changes.'), source: ['kleopatraShape', 'kleopatraSpin', 'kleopatraNew'], size: tr('The size above, from radar, means the same. Newer pictures show the same length, but about 13% less volume.') },
  psyche: { text: tr`Its shape was worked out from Earth, with radar, telescope pictures, and stars that it passed in front of. It can be off by about ${formatKm(8, 1)}.`, source: ['psycheShape', 'psycheFile'], size: tr('The size above, from the paper about it, means the same.') },
}

const SMOOTH: Note = { text: tr('Cassini found Methone and Pallene as smooth as eggs, unlike any other small body seen until then. So they are shown that way, with the length, width, and height that were measured.'), source: ['eggs'] }
/** Smooth bodies whose three lengths are nearly all there is to know about their shape. */
const EGGS: Partial<Record<BodyId, Note>> = {
  haumea: { text: tr('It turns so fast that it is stretched like an egg. It is shown as the smooth body that fits best how it covered a star in 2017 and how its brightness changes.'), source: ['haumeaSpin'] },
  methone: SMOOTH,
  pallene: SMOOTH,
  aegaeon: { text: tr`Cassini saw it only a few pixels wide. It is shown as the smooth egg that fits those pictures best. Its length, width, and height can be off by up to ${formatKm(0.2, 1)}.`, source: ['eggs'] },
}

/** Small swings around the direction to the planet, and of the axis. */
const turned = (degrees: number): Note => ({ text: tr`Small swings are left out. While Cassini was there, it was turned by up to ${degrees}° from how it is shown here.`, source: ['cassiniSpin'] })
const CLOSE_TWIN: Note = { text: tr('A much fainter star circles it closely, within days. It is not shown.'), source: ['torres2022'] }
const CLOSE_TWIN_ALULA: Note = { text: tr('A fainter star circles it closely, too. It is not shown.'), source: ['griffin1998'] }

/** How much its haze adds to what is seen of a body, from side to side. */
const wider = (id: BodyId, digits: number) => formatKm(2 * (outlineOf(id) - radiusOf(id)), digits)

/** For whatever is likely a dwarf planet, see bodies.ts. */
const LIKELY: Note = { text: tr('It is large enough that it is likely round, like a dwarf planet. But the International Astronomical Union recognizes only five, and this is not one of them.'), source: ['dwarfList', 'dwarfFive'] }

/** Everything else worth knowing about a picture, or the lack of one. The brightened night side is added where it applies. */
const NOTES: Partial<Record<BodyId, Note[]>> = {
  earth: [{ text: tr('Its satellites, if they are switched on, are dots. Those show where each is, not how large. In truth, they are thousands of times smaller.'), source: ['celestrak'] }],
  'star-betelgeuse': [{ text: tr('Its distance is disputed. This one was measured with radio telescopes and the Hipparcos satellite. A model of how the star swells and shrinks puts it at about 550 light-years.'), source: ['harper', 'joyce'] }],
  'star-deneb': [{ text: tr('Its distance is disputed. This one is from the Hipparcos satellite. Its spectrum says about 2,600 light-years, and then it would be 1.7 times as large.'), source: ['schiller2008'] }],
  'star-rigel': [{ text: tr('It is too bright for the Gaia satellite, so this is the distance of its faint companion. The older Hipparcos satellite measured Rigel itself, less exactly, at 790 to 950 light-years.'), source: ['dr4', 'hipparcos'] }],
  'star-polaris': [{ text: tr('It is too bright for the Gaia satellite, so this is the distance of its faint companion. The older Hipparcos satellite measured Polaris itself, at 426 to 439 light-years.'), source: ['dr4', 'hipparcos'] }],
  'star-castor': [CLOSE_TWIN],
  'star-castorb': [CLOSE_TWIN],
  'star-alulaaustralis': [CLOSE_TWIN_ALULA],
  'star-alulaaustralisb': [CLOSE_TWIN_ALULA],
  sun: [{ text: tr`Shown as through a strong filter. The edge is darker and warmer, as measured. The red rim is the chromosphere, up to ${formatKm(5000, 1)} high. Around it glows the corona, after the average of ten eclipses. Both are far too faint to see beside the disk, so they are brightened and their contrast is reduced: even at the edge, the corona is about 250,000 times fainter than the disk. Its streamers are not shown.`, source: ['limbDarkening', 'chromosphere', 'corona'] }],
  saturn: [
    { text: tr`The bright rings are as dense as Cassini measured on December 8, 2008, and as bright as Hubble saw them on June 6, 2018. They are only about ${formatRange(0.005, 0.03, 2)} thick, so seen from the side they vanish.`, source: ['ringOpacity', 'opal', 'ringPhase', 'ringThickness'] },
    { text: tr('The D, F, G, and E rings are far fainter and mostly dust. They are brightened, the faintest ones most, except in front of sunlit clouds. With the Sun behind them, they light up as measured. The huge but nearly empty ring along the orbit of Phoebe is not shown.'), source: ['saturnRingTable', 'dRing', 'fRingLight', 'eRing', 'dustPhase'] },
  ],
  jupiter: [{ text: tr('Its four rings are clouds of dust so thin that of 200,000 rays of light from above, at most about one hits a grain. They are brightened a lot, the faintest ones most, except in front of sunlit clouds. With the Sun behind them, they light up as measured. Their places are true.'), source: ['jupiterRings', 'jupiterRingTable', 'jupiterRingSheet', 'dustPhase'] }],
  mars: [{ text: tr('The thin layer of dust in its air is shown as on a calm day, everywhere alike. How it scatters light is calculated from what Curiosity saw in the sky and what was measured from orbit. Dust storms and thin clouds of ice are not shown.'), source: ['marsSky', 'marsHeights', 'marsTop', 'marsDust', 'marsVisible', 'marsDark'] }],
  venus: [
    { text: tr('Its clouds hide the ground and are mostly white. Their well-known patterns come from pictures that include ultraviolet light.'), source: ['venusClouds'] },
    { text: tr`With the clouds and the thin haze above them, Venus looks about ${wider('venus', 2)} wider than the solid planet, whose size is given here. In front of the Sun, about ${formatKm(158, 2)} were measured. How they scatter light is calculated from the size of their droplets.`, source: ['venusHaze', 'venusTransit', 'venusDrops'] },
  ],
  deimos: [NO_MAP],
  // At most, from 2004 to 2018. On the others it is a degree or less.
  epimetheus: [turned(7)],
  calypso: [turned(3)],
  telesto: [turned(2)],
  phoebe: [{ text: tr('How it turns was measured between 2004 and 2019. The farther from those years, the less certain it is which side it shows.'), source: ['phoebeSpin'] }],
  ida: [{ text: tr('No map of it is shown. The one made from Galileo’s pictures holds only fine detail, not how bright the ground is, and it has gaps.'), source: ['idaFile'] }, { text: tr('How it turns was measured until 1993. The farther from then, the less certain it is which side it shows.'), source: ['pck'] }, { text: tr('Its small moon Dactyl is not shown.'), source: ['wikipedia'] }],
  didymos: [{ text: tr('Its small moon Dimorphos is not shown.'), source: ['wikipedia'] }],
  eris: [{ text: tr('Its moon Dysnomia is not shown.'), source: ['wikipedia'] }],
  haumea: [{ text: tr('How it turns has been worked out from Earth since 2017. The farther from these years, the less certain it is where its long ends point.'), source: ['haumeaSpin', 'haumeaMoons', 'haumeaLight', 'haumeaDay'] }, { text: tr('Its moons Hiʻiaka and Namaka are not shown, nor is its ring.'), source: ['wikipedia'] }],
  makemake: [{ text: tr('Its small moon is not shown.'), source: ['wikipedia'] }],
  quaoar: [
    LIKELY,
    { text: tr`Its size comes from stars that it passed in front of, and from how its brightness changes. A study from three months earlier, with nearly the same stars, found a flattened ball about ${formatKm(1132, 4)} wide that turns in half the time.`, source: ['quaoarShape', 'quaoarFlat'] },
    { text: tr('Its moon Weywot, a second one that is not confirmed yet, and its thin rings are not shown.'), source: ['wikipedia'] },
  ],
  gonggong: [
    LIKELY,
    { text: tr`Its size follows from its warmth, and can be off by about ${formatKm(50, 1)}. Its brightness repeats every 22.4 hours, most likely once per turn. If it does so twice, a turn takes twice as long.`, source: ['gonggong'] },
    { text: tr('Its color is less certain than that of others. When it was measured, light from something behind it was mixed in.'), source: ['boehnhardt'] },
    { text: tr('Its small moon Xiangliu is not shown.'), source: ['wikipedia'] },
  ],
  orcus: [
    LIKELY,
    { text: tr`Its size follows from its warmth, and can be off by about ${formatKm(50, 1)}. How long it takes to turn is not known, because its brightness hardly changes.`, source: ['orcusSize', 'orcusSpin'] },
    { text: tr`Orcus and its large moon Vanth both circle a point outside Orcus. JPL’s path is that of the point, so Orcus is shown there. In truth, it is about ${formatKm(1200, 2)} beside it. Vanth is not shown.`, source: ['horizons', 'orcusPoint'] },
  ],
  sedna: [
    LIKELY,
    { text: tr('JPL has its path from 1600 to 2500, less than a tenth of one orbit. That covers all dates here. The rest of its orbit line is calculated: the ellipse that JPL gives for 2025, around the center of mass of the solar system. The time for one orbit is from there, too.'), source: ['horizons'] },
    { text: tr`Its size follows from its warmth, and can be off by about ${formatKm(80, 1)}. It fits how long Sedna covered a star in 2013.`, source: ['sednaSize', 'sednaStar'] },
    { text: tr('Its brightness changes by only about 2% while it turns. So a turn could also take about 18 hours, but that is less likely.'), source: ['sednaSpin'] },
  ],
  itokawa: [NO_MAP, { text: tr('Sunlight slowly speeds up its rotation. That is included, as measured until 2013. The farther from then, the less certain it is which side it shows.'), source: ['itokawaSpin', 'lowry'] }],
  ryugu: [{ text: tr('How it turns was measured in 2018 and 2019. The farther from then, the less certain it is which side it shows.'), source: ['ryuguSpin'] }],
  bennu: [{ text: tr('Sunlight slowly speeds up its rotation. That is included, as measured until 2020. The farther from then, the less certain it is which side it shows.'), source: ['bennuSpin'] }],
  pallas: [{ text: tr('How it turns was worked out from Earth, between 1951 and 2019. The farther from those years, the less certain it is which side it shows.'), source: ['pallasSpin', 'pallasShape'] }],
  arrokoth: [{ text: tr`JPL’s path for it rests only on what telescopes saw before the flyby, and is about ${formatKm(21700, 3)} off there. It is moved here to where New Horizons found it.`, source: ['horizons', 'arrokothPlace'] }],
  juno: [{ text: tr('How it turns was worked out from Earth, between 1954 and 2015. The farther from those years, the less certain it is which side it shows.'), source: ['junoSpin', 'junoShape'] }],
  hygiea: [{ text: tr('How it turns was worked out from Earth, between 1954 and 2018. The farther from those years, the less certain it is which side it shows.'), source: ['hygieaSpin', 'hygieaShape'] }],
  kleopatra: [{ text: tr('How it turns was worked out from Earth, between 1977 and 2016. The farther from those years, the less certain it is which side it shows.'), source: ['kleopatraSpin', 'kleopatraShape'] }, { text: tr('Its two small moons Alexhelios and Cleoselene are not shown.'), source: ['wikipedia'] }],
  lutetia: [{ text: tr('How it turns was measured until 2010. The farther from then, the less certain it is which side it shows.'), source: ['lutetiaSpin'] }],
  psyche: [{ text: tr('How it turns was worked out from Earth, until 2019. The farther from then, the less certain it is which side it shows.'), source: ['psycheShape'] }],
  titan: [
    { text: tr`An orange haze hides its ground. With it, Titan looks about ${wider('titan', 1)} wider than the solid moon, whose size is given here. How the haze scatters light is calculated from what the Huygens probe measured on its way down in 2005.`, source: ['titanHaze', 'titanHeights', 'titanSize'] },
    { text: tr('With the Sun behind it, the haze lights up, and its thin edge gets brighter than the day side.'), source: ['titanTwilight'] },
    { text: tr('A fainter layer of haze higher up is not shown. Its height changes with the seasons, and from 2012 to 2016 it was gone.'), source: ['titanLayer'] },
  ],
  uranus: [
    { text: tr('Its faint clouds are not shown.'), source: ['wikipedia'] },
    { text: tr`Nine of its 13 rings are only a few ${KM} wide, and as dark as coal. Their places and oval shapes are true. All 13 are brightened, the faintest ones most, except in front of sunlit clouds, and none gets thinner than a pixel.`, source: ['uranusRings', 'uranusRingTable', 'uranusOuterRings', 'darkRings', 'uranusDust', 'zetaRing'] },
  ],
  neptune: [
    { text: tr('Its clouds are not shown.'), source: ['wikipedia'] },
    { text: tr('Its five rings are thin: outside of the arcs, they let more than 99% of the light pass. How dark their particles are was measured in the arcs, and is taken for all. They are brightened, the faintest ones most, except in front of sunlit clouds. None gets thinner than a pixel. How dense Arago is has not been published, so it is drawn like Lassell, the ring it borders.'), source: ['neptuneRings', 'dustPhase'] },
    { text: tr('Its outermost ring has denser arcs, which come and go. Fraternité and Egalité are shown from 1989 to 2022, while they were watched, as long as they were in 1989. Courage and Liberté had faded away by 2009. Sincérité, first seen in 2021, is not shown, because nobody has published how long it is.'), source: ['neptuneArcs', 'neptuneArcPlaces', 'newArc'] },
  ],
  moon: [{ text: tr('The color is that of its near side, measured from Earth.'), source: ['rolo', 'apollo'] }],
  charon: [{ text: tr('Its color rests on two filters.'), source: ['mboss'] }],
  pluto: [{ text: tr('Its thin blue haze is shown as New Horizons measured it in July 2015, dimmed like the ground, on all dates and everywhere alike. With the Sun behind Pluto, it is a bright ring. About 20 fine layers in it are not shown, nor that there was more of it in the north.'), source: ['plutoHaze', 'plutoLayers'] }, { text: tr('Pluto and Charon both circle a point outside Pluto. The small ring is Pluto’s way around it. The long line is the way of that point around the Sun.'), source: ['horizons'] }],
  apophis: [{ text: tr`On April 13, 2029, it passes about ${formatKm(31600, 3)} above the ground, closer than some satellites. Radar shows a long shape, about ${formatKm(0.45, 2)} by ${formatKm(0.17, 2)}. It is shown as a ball.`, source: ['wikipedia'] }],
}

/** What there is to say about a probe besides its position. All dates are UTC. */
interface Flight {
  launched: string
  /** Source of that date, if it is not JPL's data sheet. */
  by?: SourceId
  /** What the path rests on. */
  path?: Note
  /** From when on its path is from elsewhere. */
  then?: { from: string; by: SourceId }
  /** Said once its path has ended: why, or what happened then. */
  over?: Note
  /** Its flybys are taken from another path of JPL, see FLYBYS in scripts/tracks.ts. */
  patched?: true
}
const path = (text: string, ...source: SourceId[]): Note => ({ text, source: source.length ? source : ['horizons'] })
/** A date as it stands in the table below, in the language of the page. */
const written = (date: string) => dateIn(new Date(`${date} UTC`), { month: 'long', day: 'numeric', year: 'numeric' })
const measured = (until: string, then = tr('a prediction')) => path(tr`JPL’s path follows measurements until ${written(until)}. After that it is ${then}.`)
const history = tr('It is meant for history, not for precise work.')
const FLIGHTS: Partial<Record<BodyId, Flight>> = {
  voyager1: { launched: 'September 5, 1977', by: 'voyager', patched: true, path: path(tr('Until January 1, 1981, JPL’s path is only a rough one, made to match the known events. From then on it follows measurements until 1992. After that it is calculated.')) },
  voyager2: { launched: 'August 20, 1977', by: 'voyager', patched: true, path: path(tr('Until August 29, 1989, JPL’s path is only a rough one, made to match the known events. From then on it follows measurements until 1992. After that it is calculated.')) },
  // 01:49 UTC, still March 2 in Florida.
  pioneer10: { launched: 'March 3, 1972', by: 'wikipedia', patched: true, path: path(tr`How JPL’s path was made is not well known. ${history}`) },
  pioneer11: { launched: 'April 6, 1973', by: 'pioneer11', patched: true, path: path(tr`How JPL’s path was made is not well known. ${history}`) },
  newhorizons: { launched: 'January 19, 2006', by: 'newhorizons', path: measured('July 20, 2026') },
  webb: { launched: 'December 25, 2021', path: measured('December 13, 2026') },
  parker: { launched: 'August 12, 2018', path: measured('November 15, 2026') },
  solarorbiter: { launched: 'February 10, 2020', path: measured('December 6, 2026') },
  bepicolombo: { launched: 'October 20, 2018', over: path(tr('BepiColombo has circled Mercury since November 2026. Its quick orbits from December 14, 2026, on are not shown.')) },
  messenger: { launched: 'August 3, 2004', over: path(tr('MESSENGER circled Mercury from March 18, 2011, to 2015. These quick orbits are not shown.'), 'horizons', 'wikipedia') },
  mariner2: { launched: 'August 27, 1962', path: path(tr`JPL’s path is rebuilt from the radio signals of 1962. ${history}`), over: path(tr('JPL’s path for Mariner 2 ends on December 31, 1962, 17 days after it passed Venus.')) },
  roadster: { launched: 'February 6, 2018', path: path(tr`JPL’s path follows sightings from February 8 to March 19, 2018. After that it is calculated. By the 2080s, it may be off by several million ${KM}.`) },
  hera: { launched: 'October 7, 2024', path: path(tr('JPL’s path follows measurements until November 1, 2026. What comes after that is ESA’s plan of September 2026, and the real path will differ from it.'), 'horizons', 'heraPlan'), then: { from: 'November 2, 2026', by: 'heraPlan' }, over: path(tr('ESA’s plan for Hera that is used here ends on April 30, 2027.'), 'heraPlan') },
  dart: { launched: 'November 24, 2021', over: path(tr('DART hit Dimorphos, the moon of Didymos, on September 26, 2022.')) },
  psychecraft: { launched: 'October 13, 2023', path: measured('December 10, 2026') },
  lucy: { launched: 'October 16, 2021', path: measured('November 22, 2026') },
  galileo: { launched: 'October 18, 1989', path: path(tr('JPL’s path follows measurements until August 12, 2002. The last year is calculated.')), over: path(tr('Galileo plunged into Jupiter’s atmosphere on September 21, 2003.')) },
  junocraft: { launched: 'August 5, 2011', path: measured('November 23, 2026') },
  clipper: { launched: 'October 14, 2024', path: measured('December 9, 2026') },
  juice: { launched: 'April 14, 2023', path: measured('November 18, 2026') },
  ulysses: { launched: 'October 6, 1990', patched: true, path: measured('June 29, 2009', tr('calculated')) },
  iss: { launched: 'November 20, 1998' },
  hubble: { launched: 'April 24, 1990' },
  tiangong: { launched: 'April 29, 2021' },
  mir: { launched: 'February 19, 1986', by: 'mirBuilt', path: path(tr('Its place follows published tracking data. For some weeks in its first years there is none.')), over: path(tr('Mir burned up over the Pacific on March 23, 2001, as planned.'), 'mirEnd') },
  goes: { launched: 'June 25, 2024' },
  chandra: { launched: 'July 23, 1999', path: path(tr('JPL’s path starts on August 7, 1999, two weeks after the launch. Its operators measure it. What comes after December 1, 2026, is a prediction.')) },
  cassini: { launched: 'October 15, 1997', over: path(tr('Cassini burned up in Saturn’s atmosphere on September 15, 2017.')) },
}

/** What there is to say about a spacecraft up close: a size that people can picture, and how it is turned. */
const CRAFT: Record<ModelId, { by: SourceId | SourceId[]; what?: string; size: Omit<Fact, 'main'>; notes: Note[] }> = {
  voyager: {
    by: 'voyagerModel',
    size: { label: tr('Width of its antenna'), value: formatSize(0.00366, 3), source: ['voyagerRadio'] },
    notes: [
      { text: tr('The golden disk on its side is a cover. Below it is the Golden Record, with sounds and pictures from Earth for whoever may find it. What is engraved on the cover says how to play it, and where Earth is.'), source: ['goldenRecord'] },
      { text: tr('Its antenna points to Earth, because that is how the probe stays in touch. In its first weeks, it pointed roughly to the Sun instead. Short turns are not shown, and after the last contact nobody will know where it points. Only the direction of the antenna is real here, not how far the probe is turned around it.'), source: ['voyagerCraft', 'voyagerTurned'] },
    ],
  },
  cassini: {
    by: 'cassiniModel',
    size: { label: tr('Width of its antenna'), value: formatSize(0.004, 2), source: ['cassiniRadio'] },
    notes: [
      { text: tr('Until February 2000, its antenna pointed to the Sun most of the time and kept the probe in its shade. After that, it pointed to Earth to send data. To look at something, all of Cassini had to turn, and that is not shown. Only the direction of the antenna is real here, not how far the probe is turned around it.'), source: ['cassiniRadio', 'cassiniTurned'] },
      { text: tr('The long boom came out in August 1999. On December 25, 2004, the lander Huygens left, the golden disk on its side.'), source: ['cassiniBoom', 'huygensAway'] },
    ],
  },
  pioneer: {
    by: 'pioneerModel',
    size: { label: tr('Width of its antenna'), value: formatSize(0.00274, 3), source: ['pioneerCraft'] },
    notes: [{ text: tr('Its antenna points to Earth, because that is how the probe stayed in touch. All of it spins around that line 4 to 8 times a minute, which is not shown. After the last contact nobody knows where it points.'), source: ['pioneerCraft', 'pioneerSpin'] }],
  },
  newhorizons: {
    by: 'newhorizonsModel',
    size: { label: tr('Width of its antenna'), value: formatSize(0.0021, 2), source: ['newhorizonsCraft'] },
    notes: [{ text: tr('Its antenna points to Earth, as it does for most of the flight, and is assumed to keep doing so. All of it then spins around that line 5 times a minute, which is not shown. To take pictures of Jupiter, Pluto, and Arrokoth, it stopped spinning and turned to them. That is not shown, either.'), source: ['newhorizonsBuilt', 'newhorizonsSpin'] }],
  },
  galileo: {
    by: 'galileoModel',
    size: { label: tr('Reach of its boom'), value: formatSize(0.0109, 3), source: ['galileoBoom'] },
    notes: [
      { text: tr('Until February 1993, its antenna pointed to the Sun most of the time, and after that to Earth. The half with the antenna spins around that line 3 times a minute, and the half with the cameras stands still. That is not shown.'), source: ['galileoRadio', 'galileoTurned', 'galileoHost'] },
      { text: tr('On April 11, 1991, its main antenna was to open like an umbrella, and got stuck. Nobody has seen that. The shape here is the one that engineers have worked out. Galileo sent everything with small antennas instead.'), source: ['galileoStuck', 'galileoRadio', 'galileoPrint'] },
      { text: tr('On July 13, 1995, it released a probe, which fell into the air of Jupiter in December. That sat at the other end, and is gray here, because the file has no color for it.'), source: ['galileoProbe', 'galileoPrint'] },
    ],
  },
  juno: {
    by: 'junoModel',
    size: { label: tr('Width of its antenna'), value: formatSize(0.0025, 2), source: ['junoRadio'] },
    notes: [{ text: tr('Its antenna and its panels face Earth, except close to the Sun: until October 2011, and from June to October 2013, they faced the Sun. That they keep facing Earth is assumed. All of it spins around that line 1 to 5 times a minute, which is not shown. On some passes of Jupiter it turns elsewhere for a few hours, and that is not shown, either.'), source: ['junoRadio', 'junoTurned', 'junoPasses'] }],
  },
  ulysses: {
    by: 'ulyssesModel',
    size: { label: tr('Span of its wires'), value: formatSize(0.0725, 3), source: ['ulyssesBuilt'] },
    notes: [
      { text: tr('Its antenna points to Earth, because that is how the probe stayed in touch. All of it spins around that line 5 times a minute, which is not shown. After the last contact in June 2009 nobody knows where it points.'), source: ['ulyssesBuilt', 'ulyssesEnd'] },
      { text: tr('Two wires as thin as a ribbon stick out to the sides. They came out in November 1990, four weeks after the launch, and are here from the start.'), source: ['ulyssesBuilt', 'ulyssesWires'] },
    ],
  },
  clipper: {
    by: 'clipperModel',
    size: { label: tr('Span of its panels'), value: formatSize(0.0305, 3), source: ['clipperCraft'] },
    notes: [
      { text: tr('Within about twice Earth’s distance from the Sun, its antenna points to the Sun and shades the rest: until May 2025, and from April 2026 to March 2027. Otherwise, it points to Earth. The panels turn to the Sun, but from September to November 2026, they were turned away from it. What comes after December 5, 2026, is the plan, and how it will turn from May 2030 on is not known here. How far it is turned around the direction of its antenna is not real here.'), source: ['clipperTurned', 'clipperShade'] },
      { text: tr('The boom came out on November 5, 2024. The radar antennas on the panels followed in the weeks after. They are shown from November 25 on, when NASA said that they were out.'), source: ['clipperBoom', 'clipperRadar'] },
    ],
  },
  parker: {
    by: 'parkerModel',
    size: { label: tr('Width of its heat shield'), value: formatSize(0.0023, 2), source: ['parkerCraft'] },
    notes: [
      { text: tr('Within about 0.7 times Earth’s distance from the Sun, its shield always points there. Farther out, it leaned to the side for weeks, by up to 45°, so that its antennas could reach Earth. About once a day it leaned over to the other side then, which is not shown. How it leans after November 17, 2026, is not known here, so the shield just points to the Sun.'), source: ['parkerTurned', 'parkerHeat'] },
      { text: tr('The closer it comes, the farther it folds its wings back, until only their tips are in the light. In flight, their temperature decides how far, and the angles here are from the plan. While it leans, the wings turn back to the Sun.'), source: ['parkerTurned', 'parkerCraft', 'parkerHeat'] },
    ],
  },
  messenger: {
    by: 'messengerModel',
    size: { label: tr('Span of its panels'), value: formatSize(0.006, 1), source: ['messengerCraft'] },
    notes: [
      { text: tr('Its sunshade points to the Sun. Before June 2006, it flew three times with its back to the Sun to stay warm, about as far out as Earth, and turned its panels around. Close to Mercury, its panels were turned away from the Sun, by angles that are not known here. Only the direction of the shade is real here, not how far the probe is turned around it.'), source: ['messengerTurned', 'messengerLast', 'messengerPanels'] },
      { text: tr('The boom came out on March 8, 2005. Before that it was folded, and is not shown.'), source: ['messengerBoom'] },
    ],
  },
  dart: {
    by: 'dartModel',
    what: tr('Up close you see a model by NASA. It is brought to its true size by one published length. The file has no colors, so all of it is plain gray.'),
    size: { label: tr('Each panel'), value: formatSides([0.0086, 0.0023], 2), source: ['dartCraft'] },
    notes: [
      { text: tr('The end with its engine points to the Sun here, as on about half of the days on which it took pictures. On the others, it turned to stars or to Jupiter. From August 11, 2022, on, its camera points to Didymos, as it really did. Its panels follow the Sun. Before that day, how far the probe is turned around that line is not real here.'), source: ['dartPictures', 'dartReport'] },
      { text: tr('On September 11, 2022, it released LICIACube, a small probe that watched the impact. The box it had been in stayed on DART.'), source: ['dartCube', 'dartReport'] },
    ],
  },
  juice: {
    by: ['juiceModel', 'juiceData'],
    what: tr('Up close you see a model by ESA at its true size. The file has no colors, so all of it is plain gray.'),
    size: { label: tr('Span of its panels'), value: formatSize(0.027, 2), source: ['juiceCraft'] },
    notes: [
      { text: tr('Within about 1.35 times Earth’s distance from the Sun, its antenna points there and shades the rest. Farther out, it points to Earth. What comes after December 2026 is the plan. From July 2023 to July 2025, it turned halfway around the direction of its antenna about once a day, which is not shown.'), source: ['juiceTurned', 'juiceShade'] },
      { text: tr('Since the launch, its panels have been turned 70° away from the direction of its antenna. How they will be turned from February 2027 to March 2029 is not known here, so they just face the Sun until then. After that, they do so in the plan.'), source: ['juiceTurned', 'juicePanels'] },
      { text: tr('Its booms and antennas came out one by one in the six weeks after the launch. The long antenna of its radar was stuck at first, and was out on May 12, 2023.'), source: ['juiceTurned', 'juiceRadar'] },
    ],
  },
  bepicolombo: {
    by: ['bepiModel', 'bepiData'],
    what: tr('Up close you see a model by ESA at its true size. The file has no colors, so all of it is plain gray.'),
    size: { label: tr('Width of its antenna'), value: formatSize(0.0011, 2), source: ['bepiCraft'] },
    notes: [
      { text: tr('The closer it comes to the Sun, the farther its large panels are turned away from it, by up to 80°. While its ion engines ran, they faced the Sun more. That is shown for the longer of those times, with one angle for each. Only the side that points to the Sun is real here, not how far it is turned around that line.'), source: ['bepiTurned', 'bepiPanels', 'bepiCruise'] },
      { text: tr('On September 3, 2026, the module with the engines and the large panels left. On December 9, the Japanese orbiter Mio followed, which had sat in the sunshield. In between, all of it slowly turned around the line to the Sun, which is not shown.'), source: ['bepiApart', 'bepiMio', 'bepiTurned'] },
    ],
  },
  solarorbiter: {
    by: ['solarModel', 'solarData'],
    what: tr('Up close you see a model by ESA at its true size. Its colors were chosen by artists, not measured.'),
    size: { label: tr('Span of its panels'), value: formatSize(0.018, 2), source: ['solarCraft'] },
    notes: [
      { text: tr('Its heat shield faces the Sun, and its dish follows Earth. The closer it comes to the Sun, the farther its panels are turned away from it, by up to 79°. How the dish and the panels will move after December 2026 is not known here, so they keep to the same rules. Only the side that points to the Sun is real here, not how far it is turned around that line.'), source: ['solarTurned', 'solarHeat'] },
      { text: tr('Its three antennas, its boom, and its dish came out one by one from February 11 to 13, 2020.'), source: ['solarAntennas', 'solarBoom'] },
    ],
  },
  hera: {
    by: ['heraModel', 'heraData'],
    what: tr('Up close you see a model by ESA at its true size. Its colors were chosen by artists, not measured.'),
    size: { label: tr('Span of its panels'), value: formatSize(0.0115, 3), source: ['heraCraft'] },
    notes: [
      { text: tr('Its antenna points to Earth. In its first week, its cameras did, and from October 5, 2026, on, they point to Didymos. In reality, it turned back to Earth about half of the time there until November 5, which is not shown. What it looked at after that is not known here. How it is turned around that line is real here for most of the flight. Its panels follow the Sun.'), source: ['heraTurned'] },
      { text: tr('Two small companions, Juventas and Milani, came along inside. ESA plans to let Juventas go on January 16, 2027, and Milani two weeks later. That is not shown here.'), source: ['heraCubes'] },
    ],
  },
  webb: {
    by: 'webbModel',
    size: { label: tr('Sunshield'), value: formatSides([0.021197, 0.014162], 3), source: ['webbShield'] },
    notes: [
      { text: tr('Its sunshield always stands between the Sun and the telescope. Here, the telescope looks at a right angle to the Sun. In reality, it can look up to 5° closer to the Sun or 45° farther away, and in any direction around that. What it is looking at is not shown.'), source: ['webbShield', 'webbView'] },
      { text: tr('Until January 8, 2022, two weeks after its launch, it was still unfolding.'), source: ['webbUnfolded'] },
    ],
  },
  iss: {
    by: 'issModel',
    what: tr('Up close you see a model by NASA at its true size. Rails, cables, and other small parts are left out. Its colors and how it shines were chosen by artists, not measured.'),
    size: { label: tr('Width across its panels since 2009'), value: formatSize(0.109, 3), source: ['issFacts'] },
    notes: [
      { text: tr('It was put together in space, piece by piece, from November 1998 on. Here you see what was there on the date shown. From 2000 to 2007, its first two large panels stood on top. The last two of the smaller ones in front of them rolled out in fall 2026.'), source: ['issParts'] },
      { text: tr('The ends of its long truss turn once per orbit, and each large panel turns around its own length, so that they follow the Sun. Here they always do. How they were really turned at a moment is not known here, and in some years the whole station often flew in other directions, too. The white radiators are mostly parked, and stand still here, and so do the small panels on the Russian modules.'), source: ['issGuide', 'issRadiators'] },
      { text: tr('Ships that visit are not shown, and neither is the small module Pirs, which was there from 2001 to 2021. What is mounted on the outside is there from the day on which its module came, as in NASA’s model.'), source: ['issModel', 'issParts'] },
    ],
  },
  hubble: {
    by: 'hubbleModel',
    size: { label: tr('Width of its mirror'), value: formatSize(0.0024, 2), source: ['hubbleNumbers'] },
    notes: [
      { text: tr('One side of it always faces the Sun, and its panels turn with the Sun. The telescope looks at something else every few hours, but never close to the Sun. Where it looks is not known here, so it just looks at a right angle to the Sun.'), source: ['hubbleTurned'] },
      { text: tr('This is how Hubble has looked since astronauts last visited it in May 2009. Until March 2002, it had longer panels, which are not shown.'), source: ['hubblePower', 'hubbleVisit'] },
    ],
  },
  goes: {
    by: 'goesModel',
    size: { label: tr('Reach of its boom'), value: formatSize(0.00856, 3), source: ['goesBook'] },
    notes: [
      { text: tr('Its cameras always look at Earth, and its panel points south. Once a day, the panel turns all the way around to follow the Sun, and so do two instruments beside it that watch the Sun. How it unfolded in its first weeks is not shown, and neither are small corrections of its course.'), source: ['goesBook'] },
      { text: tr('The model shows the first of four satellites that are nearly alike. GOES-19 is the last one. It also has a small telescope for the outer air of the Sun, which is missing here.'), source: ['goesTools'] },
    ],
  },
  chandra: {
    by: 'chandraModel',
    size: { label: tr('Span of its panels'), value: formatSize(0.0195, 3), source: ['chandraCraft'] },
    notes: [{ text: tr('One side of it always faces the Sun, so that the other one stays cold. Its panels turn with the Sun. Where the telescope looks is not known here, so it just looks at a right angle to the Sun.'), source: ['chandraTurned'] }],
  },
  mir: {
    by: 'mirModel',
    what: tr('Up close you see a model by the artist tashtego. It is brought to its true size by published lengths, and others can be off by up to a tenth. Its colors and how it shines were chosen by artists, not measured.'),
    size: { label: tr('Span of the panels of its core'), value: formatSize(0.02973, 3), source: ['mirParts'] },
    notes: [
      { text: tr('Mir grew for ten years. Its parts appear here on the days on which they reached their place, from Kvant in April 1987 to Priroda in April 1996. In summer 1995, the module Kristall moved back and forth between two places. Here it is at the last one from May 26 on.'), source: ['mirParts', 'mirDays'] },
      { text: tr('Sometimes one side of Mir faced Earth, and sometimes it stayed turned to the Sun. How it was turned at a moment is not known here, so it always faces Earth, as when a Space Shuttle came to dock. Its panels turned with the Sun, which is not shown.'), source: ['mirTurned', 'mirShuttle'] },
      { text: tr('Soyuz and Progress ships came and went at both ends, and are not shown.'), source: ['mirDays'] },
    ],
  },
  tiangong: {
    by: ['tiangongBuilt', 'tiangongSeen'],
    what: tr('Up close you see our own simplified model, because no free one was found that is complete and accurate. It is measured from drawings by its builders and from a photo by a crew. Robot arms, antennas, engines, and visiting ships are missing. Its grays are chosen, not measured.'),
    size: { label: tr('Span of the panels of each lab'), value: tr`About ${formatSize(0.055, 2)}`, source: ['tiangongPanels'] },
    notes: [
      { text: tr('The end where its modules meet flies ahead, and one of the ports there faces Earth. Before November 2022, it mostly kept its direction among the stars instead, which is not shown.'), source: ['tiangongBuilt', 'tiangongAxes'] },
      { text: tr('The panels of both labs turn around two axes and always face the Sun here. Those of the core module have one axis, and come as close as it lets them. Times when they were turned away are not shown.'), source: ['tiangongBuilt'] },
      { text: tr('The labs Wentian and Mengtian docked in front, on July 24 and October 31, 2022. On September 30 and November 3, they were moved to the sides.'), source: ['wentianDocks', 'wentianMoves', 'mengtianDocks', 'mengtianMoves'] },
    ],
  },
}

const inUTC = (options: Intl.DateTimeFormatOptions) => (t: number) => dateIn(dateAt(t), options)
export const monthOf = inUTC({ month: 'long', year: 'numeric' })
export const dayOf = inUTC({ month: 'long', day: 'numeric', year: 'numeric' })
export const shortDay = inUTC({ month: 'short', day: 'numeric', year: 'numeric' })
export const monthDay = inUTC({ month: 'long', day: 'numeric' })

const grounded = (launched: string, name: string, t: number, source: SourceId = 'horizons') =>
  toUnix(t) * 1000 < Date.parse(`${launched} UTC`) ? path(tr`Before ${written(launched)}, ${name} was still on the ground.`, source) : undefined

/** Why something cannot be shown at a moment outside its data. */
export function absence(id: BodyId, t: number, system: SolarSystem): Note {
  const { start, end } = system.span(id)
  if (satelliteOf(id)) return path(tr`The place of ${called(id)} is only known here from ${dayOf(start)} to ${dayOf(end)}.`, 'celestrak')
  const flight = FLIGHTS[id]
  const sets = setsOf(id, system)
  if (sets && t > start && t <= end) return path(tr`There is no data for ${called(id)} on this date.`)
  if (sets && t > end && !flight?.over) return path(tr`The place of ${called(id)} is only known here until ${dayOf(end)}.`, 'horizons', 'celestrak')
  if (t > end) return flight?.over ?? path(tr`JPL’s data for ${called(id)} ends in ${monthOf(end)}.`)
  return (flight && grounded(flight.launched, called(id), t, flight.by)) ?? path(tr`JPL’s data for ${called(id)} starts in ${monthOf(start)}.`)
}

/** What there is to know about an orbit for which there is no place. */
export function orbitFacts(ring: Ring): Fact[] {
  const gm = physical('earth')!.gm!
  return [
    { label: tr('Above the ground'), value: tr`About ${formatKm(Math.round(heightOf(ring)))}`, source: ['horizons', 'satelliteModel', 'pck'] },
    { label: tr('Tilt to the equator'), value: `${sig(ring.tilt, 3)}°`, source: ['horizons', 'satelliteModel'] },
    { label: tr('One orbit takes'), value: formatDuration(2 * Math.PI * Math.sqrt(ring.km ** 3 / gm)), source: ['horizons', 'gm'] },
    { label: tr('Speed around Earth'), value: formatSpeed(Math.sqrt(gm / ring.km), 3), source: ['horizons', 'gm'] },
  ]
}

export function orbitNotes({ of }: Orbit, { turn }: Ring, system: SolarSystem): Note[] {
  const { measured, meta: { ahead } } = setsOf(of, system)!
  return [
    path(tr`The line is the orbit of ${called(of)}, without its place on it. The last measurement shown here is from ${dayOf(measured)}. Thin air slows it down, more on some days than on others, so nobody can say where on the line it is.`, 'horizons', 'celestrak'),
    path(tr`Earth is not a perfect ball, and that turns the orbit by about ${Math.abs(turn).toFixed(0)}° a day. It goes on doing so here. In the past, half a year of that would usually have been off by about ${Math.max(1, Math.round(ahead!.half))}°, and at worst by ${ahead!.most}°. At 1 year per second, it is too fast to follow, so the line is hidden.`, 'satelliteModel', 'precession'),
  ]
}

/** What the place of something around Earth rests on, and for how long. */
function lowPath(id: BodyId, system: SolarSystem): Note[] {
  const sets = setsOf(id, system)
  if (!sets) return []
  const { measured, meta: { ahead, jumpKm } } = sets
  // The path of Chandra comes from those who fly it. Only a Space Shuttle could move Hubble.
  const jump = (jumpKm ?? 0) < 1000 ? [] : [id === 'hubble'
    ? path(tr`While a Space Shuttle was there, its place can be a guess for up to three days. It jumps by up to ${formatKm(jumpKm!, 2)} then.`)
    : path(tr`After its engines were on, its place can be a guess for hours, and for up to three days. It jumps by up to ${formatKm(jumpKm!, 2)} then.`)]
  if (!ahead) return jump
  const over = orbitOf(id) ? tr('After two weeks, only its orbit is shown.') : tr('After two weeks, it is not shown anymore.')
  return [path(tr`Its place follows published tracking data until ${dayOf(measured)}. From then on it is a prediction. In the past, half of those were off by more than ${formatKm(ahead.week)} after one week, and by more than ${formatKm(ahead.weeks)} after two, nearly all of that ahead of its real place or behind it. ${over}`, 'horizons', 'celestrak', 'satelliteModel'), ...jump]
}

/** "5" and not "5 days" where "10 days" follows. */
export const sharedUnit = (first: string, second: string) => {
  const unit = second.replace(/^\S+/, '')
  return first.endsWith(unit) ? first.slice(0, -unit.length) : first
}

/** What is known about a border nobody can see. */
export function borderFacts({ id, planet, unit, least }: Border, system: SolarSystem): Fact[] {
  const field = planet && fieldOf(planet)
  if (field) {
    const { nose, range, by, source } = field
    const [first] = source
    return [
      { label: tr('From the center toward the Sun'), value: tr`About ${formatKm(nose * unit, 2)}`, source },
      { label: tr`In radii of ${called(planet)}`, value: tr`About ${sig(nose, 3)}`, source },
      ...(range ? [{ label: range[0], value: range[1], source: [first] }] : []),
      { label: tr('Measured by'), value: by, source: [first] },
    ]
  }
  const span = (from: number, to: number) => tr`${n0.format(from)} to ${n0.format(to)} au`
  if (id === 'oort') {
    // As rough as the guesses they come from.
    const light = OORT.map((au) => lightTime(au * AU_KM, 2))
    // At its speed of 2027. NASA's page says 300 years, too few for the distances it gives itself.
    const [start, end] = [9862, 9862 + 365.25].map((t) => length(system.position('voyager1', t)) / AU_KM)
    const years = OORT.slice(0, 2).map((au) => Math.round((2027 + (au - start) / (end - start)) / 100) * 100)
    return [
      { label: tr('Inner edge'), value: span(OORT[0], OORT[1]), source: ['oort'] },
      { label: tr('Outer edge'), value: span(OORT[2], OORT[3]), source: ['oort'] },
      { label: tr('Sunlight reaches the inner edge after'), value: tr`${sharedUnit(light[0], light[1])} to ${light[1]}`, source: ['oort', 'light'] },
      { label: tr('And the outer edge after'), value: tr`${light[2]} to ${light[3]}`, source: ['oort', 'light'] },
      { label: tr('Voyager 1 reaches the inner edge'), value: tr`Between the years ${years[0]} and ${years[1]}`, source: ['oort', 'horizons'] },
    ]
  }
  if (id === 'dragons') {
    const { disk, out } = starsWithin()
    const range = ([from, to]: number[]) => (sig(from, 2) === sig(to, 2) ? tr`About ${sig(from, 2)} light-years` : tr`${sig(from, 2)} to ${sig(to, 2)} light-years`)
    return [
      { label: tr('Within the disk of the Milky Way'), value: range(disk), source: ['dr4'] },
      { label: tr('Straight out of the disk'), value: range(out), source: ['dr4'] },
      { label: tr('This map has, of all stars in the Milky Way,'), value: tr`About 1 in ${n0.format(Number((1e11 / faintStars.count).toPrecision(1)))}`, source: ['dr4', 'milkyWay'] },
    ]
  }
  return [
    { label: tr('Nearest measured edge, from the Sun'), value: tr`About ${formatKm(least * unit, 2)} (${n0.format(least)} au)`, source: ['ibex'] },
    { label: tr('Sunlight gets there after'), value: tr`About ${Math.round((least * unit) / C_KM_S / 3600)} hours`, source: ['ibex', 'light'] },
    { label: tr('Voyager 1 left it'), value: tr('August 25, 2012, at 122 au'), source: ['interstellar'] },
    { label: tr('Voyager 2 left it'), value: tr('November 5, 2018, at 119 au'), source: ['voyager2Edge'] },
    { label: tr('The Voyagers crossed the inner line'), value: tr('In 2004 at 94 au, and in 2007 at 84 au'), source: ['interstellar'] },
  ]
}

const FAINT = tr('Nobody can see it, so its outline is only a guide.')
export function borderNotes({ id, planet }: Border): Note[] {
  const field = planet && fieldOf(planet)
  if (field) return [
    { text: tr`${FAINT} It is the same on every date here, but the real one moves in and out as the solar wind pushes harder or weaker.`, source: ['magnetosphere'] },
    { text: field.text, source: [field.source[0], ...(planet === 'earth' ? ['moonTail', 'magnetosphere'] as const : field.source.slice(1))] },
  ]
  if (id === 'oort') return [
    { text: tr('Some comets come from all directions and take thousands of years or more to return. To explain them, Jan Oort proposed a shell of icy bodies around the Sun in 1950. Nobody has ever seen one of them that far out.'), source: ['oort', 'oortHistory'] },
    { text: tr('The distances above are estimates. The haze shows a cut through the shell, full where all of them agree and fading where they differ. Its brightness means nothing.'), source: ['oort'] },
  ]
  if (id === 'dragons') return [
    { text: tr('Nothing out there marks this border. It is the edge of this map: at least nine in ten of the stars shown here are inside, and beyond it are only those bright enough to be seen from so far away. That does not mean that nobody knows what comes next. Gaia has measured many more stars, but most of them are too faint for binoculars.'), source: ['dr4'] },
    { text: tr('It is flat, because the stars become few above and below the disk of the Milky Way. Within the disk, it lies where all but the brightest stars are too faint, and where dust hides many.'), source: ['dr4'] },
    { text: tr('Old maps are said to have the words “Here be dragons” where knowledge ends. Hardly any does. They are known from a small copper globe of about 1510, where they stand in Latin on the coast of Asia.'), source: ['dragons'] },
  ]
  return [
    { text: tr`${FAINT} At the outer line, the solar wind ends and the space between the stars begins. At the inner line, the wind suddenly slows down. What lies between them is called the heliosheath.`, source: ['interstellar'] },
    { text: tr`The inner line comes from a simulation. How far the outer one lies beyond it was sounded by the IBEX satellite in ${SOUNDED.length} directions, from 2009 to 2019. Most are good to within 10 to 15 au. Where they are less certain, the outline is fainter. Behind the Sun on its way through space, only the least distance is known, so the outline stays open there.`, source: ['ibex'] },
    { text: tr('The same shape is shown on every date, but the real one breathes with the Sun, by 5 to 10 au. The Voyagers crossed both lines up to 10 au away from where they are drawn. They have been outside since then, even where the outline seems to surround them.'), source: ['ibex', 'horizons'] },
    { text: tr('Whether the heliosphere has a long tail is still debated. The first maps by the IMAP satellite, from 2026, suggest that its edge is wavy.'), source: ['ibex', 'imap'] },
  ]
}

/** Which paper says how much the flat shape of a planet pulls. */
const GRAVITY: Partial<Record<BodyId, SourceId>> = { jupiter: 'jupiterShape', saturn: 'saturnShape', uranus: 'uranusShape', neptune: 'neptuneShape' }

/** What has Lagrange points nearby leads to them: to all of a pair, or for a spacecraft, to the one it circles. */
const SPOTS_BY: Partial<Record<BodyId, Pick<Fact, 'label' | 'value' | 'list' | 'to'>>> = {
  sun: { label: tr('Lagrange points'), value: tr('5 with Earth'), list: { shelf: 'spots', way: 'sun' } },
  earth: { label: tr('Lagrange points'), value: tr('5 with the Sun, 5 with the Moon'), list: { shelf: 'spots', way: 'all' } },
  moon: { label: tr('Lagrange points'), value: tr('5 with Earth'), list: { shelf: 'spots', way: 'moon' } },
  webb: { label: 'L2', value: tr('The empty spot that it circles'), to: 'sun-l2' },
}

const WITH_DOTS = new Set(BODIES.filter((b) => b.dot).map((b) => b.parent))

/** About a size that no telescope has measured. */
function estimated(source: keyof typeof estimates.tests, doubtful: boolean, distance: SourceId): Note[] {
  const { stars, most } = estimates.tests[source]
  return [
    { text: tr('Its size is an estimate, because the measurements used here do not include it, or not one that is good enough. It follows from how bright the star looks, from its color or temperature, and from its distance.'), source: [source, distance] },
    { text: tr`This was tested on ${stars} stars whose size is measured: nine in ten came out right to within ${sig(most * 100, 2)}%.`, source: [source] },
    ...(doubtful ? [{ text: tr('This one may be two stars close together, or it may pulsate. Then it is really smaller, or it has no steady size.'), source: [source] } as Note] : []),
  ]
}

/** Why a star without a name is called what its label says. That it is double has a note of its own. */
const WHY: Record<Exclude<Sort, 'Double star'>, Note> = {
  'Red giant': { text: tr('It is called a red giant because of its color and its true brightness. A star this red can only be so bright if it is very large.'), source: ['diagram'] },
  'Blue giant': { text: tr('It is called a blue giant because of its color, and because its spectrum says that it is larger than most stars this hot.'), source: ['diagram', 'brightStars'] },
  'Blue star': { text: tr('It is called a blue star because of its color. Only very hot stars have that.'), source: ['diagram'] },
  'Like the Sun': { text: tr('It is called a star like the Sun because its color and its true brightness are close to those of the Sun. That says nothing about its age, or whether anybody could live there.'), source: ['sunColor', 'sunMagnitude'] },
  'Red dwarf': { text: tr('It is called a red dwarf because of its color and its true brightness. It is as red as a giant, but so faint that it has to be small.'), source: ['diagram'] },
  'White dwarf': { text: tr('It is called a white dwarf because it is far too faint for its color. It is what is left of a star that has burned out, about as small as Earth.'), source: ['diagram'] },
}

function starNotes(id: BodyId, system: SolarSystem): Note[] {
  const b = physical(id)
  const why: Note[] = [
    ...(b?.sort && b.sort !== 'Double star' ? [WHY[b.sort]] : []),
    ...(b?.planets ? [{ text: tr('Its planets are not on this map.'), source: ['exoplanets'] } as Note] : []),
  ]
  const { measured } = straightOf(id, system)
  const seen = starOf(id)?.seen ?? 'hyg'
  const dot = tr('a dot, as bright as the star would look from there. More than 100 light-years away from the Sun, all stars are brightened so that you can see them.')
  const pair = pairOf(id)
  const twins: Note[] = pair ? [{
    text: tr`${info(id).name} and ${info(partnerOf(id) as BodyId).name} circle their common center of mass on their measured orbit. They stand where we see them on the date shown, although that light is years old.${pair.either ? tr(' Which of them is nearer to us is not known for sure. So this is one of two possible orbits, and the other one is its mirror image in depth.') : ''}`,
    source: pair.from,
  }] : []
  const unclear: Note[] = [
    ...(b?.unclear ? [{ text: tr('It does not move like a single star, probably because a companion that nobody sees pulls at it. So its distance and its motion may be off by more than it says here.'), source: ['dr4'] } as Note] : []),
    ...(b?.rough ? [{ text: tr('A bright star nearby gets in the way, so Gaia could only measure it in a simple way. Its distance and its motion can be off by several times more than it says here.'), source: ['dr4', 'dr4Issues'] } as Note] : []),
    ...(b?.pulled ? [{ text: tr('A companion pulls at it. Gaia has measured how, so its distance and its motion take that into account.'), source: ['dr4'] } as Note] : []),
  ]
  if (!b?.radii) return [
    { text: tr`Its place is shown, but not its size. What you see is ${dot}`, source: [seen] },
    ...(b?.dot?.why === 'double' ? [{ text: tr('It is really two stars or more, less than an arcsecond apart in our sky. Estimates of its size take the light of all for that of one.'), source: b.dot.from }] : []),
    ...(b?.dot?.why === 'eclipses' ? [{ text: tr('It is really two stars, which pass in front of each other. Estimates of its size take the light of both for that of one.'), source: b.dot.from }] : []),
    ...(b?.dot?.why === 'disagree' ? [{ text: tr('There are estimates of its size, but they are more than 30% apart, or do not fit how bright it looks.'), source: b.dot.from }] : []),
    ...why, ...unclear, ...twins,
  ]
  const { radii, light, from } = b
  const small = radii[0] < 0.05 * radiusOf('sun')
  const size: Note[] = light!.guess ? estimated(from.size as keyof typeof estimates.tests, light!.guess === 'doubtful', measured)
    : [{ text: tr`Its size is true. ${small ? tr('It follows from its light, its temperature, and its distance') : tr('Telescopes that work together measured how wide it looks from Earth, and its distance gives the rest')}.`, source: [from.size!, measured] }]
  return [
    ...size,
    { text: tr('Its color follows from its temperature, next to a white Sun. How its edge darkens comes from a model.'), source: [light!.kelvin[0] < 3500 ? 'coolStarlight' : 'starlight', 'cie', 'starEdges'] },
    ...(light!.belt ? [{ text: tr('It turns so fast that it is flat, and brighter at its poles than at its equator. This and how it leans come from the same measurement.'), source: [from.size!] } as Note] : []),
    { text: tr('It is shown overexposed, like a lamp in a photo, so its disk is whiter than its light. Its color shows best in its glow. The hotter the star, the stronger the glow, but by far less than in reality. Spots are not shown.'), source: ['wikipedia'] },
    { text: tr('The glow is light that scatters in the eye of whoever looks at something so bright. No screen can do that, so it is drawn. Compared with the disk, it is much stronger than in an eye.'), source: ['glare'] },
    { text: tr`From farther away it is ${dot}`, source: [seen] },
    ...why, ...unclear, ...twins,
  ]
}

const EARTH_DATES = tr('It is where we see it from Earth on the date shown. That light left about 27,000 years earlier.')
const HOLE_NOTES: Note[] = [
  { text: tr('This view is calculated, not photographed. Around the black hole is a little gas, so thin that one can see through it, and tens of billions of degrees hot. How it lies there follows a published model, and gravity bends the light on its way.'), source: ['centerGas', 'centerPlasma'] },
  { text: tr('From our side, its ring of light is as wide as the Event Horizon Telescope measured in 2017, within the error of that measurement. Everything is as blurred as in its picture, also up close. It saw radio waves 1.3 mm long. No eye sees those, so the color and how bright it looks are a choice.'), source: ['centerImage'] },
  { text: tr('The dark middle is its shadow. That is 2.6 times as wide as its horizon, because light that comes too close falls in. This is for a black hole that does not spin. How fast it really spins is not known.'), source: ['horizon', 'centerPlasma'] },
  { text: tr('One side is brighter, because the gas there comes toward you. How the gas turns was measured with flares in it, but only roughly. The real gas changes within minutes, and this is a calm average. The bright spots in the picture of the telescope are not shown, because nobody knows for sure where they were.'), source: ['centerFlares', 'centerImage'] },
  { text: tr('Its gravity also bends the light of the stars behind it. That is not shown.'), source: ['centerPlasma'] },
  { text: tr`Many more stars are around it. Shown are the ${CLOSE_STARS.length} whose orbits two studies agree on, to within a quarter of half their length at any time from 1950 to 2100.`, source: ['centerOrbits', 'centerOrbits2022', 'youngOrbits', 'olderOrbits'] },
  { text: EARTH_DATES, source: ['centerOrbits', 'light'] },
]
const closeNotes = ({ from }: CloseStar): Note[] => [
  { text: tr('Nobody has measured how large it is, so only its position is shown. For a few of these stars, their light gives an estimate.'), source: ['centerLight'] },
  { text: tr('The gravity of the black hole is so strong that the orbit itself slowly turns. That follows from the theory of relativity.'), source: ['centerOrbits'] },
  { text: tr`Two studies of its orbit were compared, and the newer one is shown. ${EARTH_DATES}`, source: from },
]

export function noteOf(id: BodyId, system: SolarSystem): Note[] {
  if (spotOf(id)) return spotNotes(id as SpotId)
  if (isStar(id)) return [...starNotes(id, system), ...(NOTES[id] ?? [])]
  if (isDeep(id)) return closeStarOf(id) ? closeNotes(closeStarOf(id)!) : HOLE_NOTES
  const more = NOTES[id] ?? []
  const { first } = SHAPED[id] ?? {}
  const notes: Note[] = first ? [first] : []
  if (satelliteOf(id)) return [
    path(tr`Its place is calculated from the orbit that was measured on ${dayOf(setsOf(id, system)!.measured)}. For a day or two, it is right to within a few km. After two weeks, it can be off by a few hundred.`, 'celestrak', 'satelliteModel'),
    { text: tr('Each satellite is a dot here, thousands of times larger than it is. Up close, there is nothing to see.'), source: ['celestrak'] },
  ]
  if (isProbe(id)) {
    const { path, patched } = FLIGHTS[id]!
    const { model } = info(id)
    // What there is to see comes first, or that there is nothing. Whoever finds an empty frame wonders whether it is broken.
    if (model) notes.push(
      { text: CRAFT[model].what ?? tr('Up close you see a model by NASA. It is brought to its true size by one published length, and others can be off by up to a quarter. Its colors and how it shines were chosen by artists, not measured.'), source: [CRAFT[model].by].flat() },
      ...CRAFT[model].notes)
    else notes.push({ text: tr('Only its position is shown. At true scale it is far too small to see, and no model of it with a clear license was found for a view up close.'), source: ['horizons'] })
    if (path) notes.push(path)
    notes.push(...lowPath(id, system))
    if (patched) notes.push({ text: tr('JPL has two slightly different paths for its flybys, one around the Sun and one around the planet. Close to a planet the second is used, with a slow change between them over the months before and after.'), source: ['horizons'] })
    const jump = system.jump(id)
    if (jump) notes.push({ text: tr`JPL’s path was put together from several solutions and jumps where they meet, by up to ${formatKm(jump.km)}, on ${dayOf(jump.t)}.`, source: ['horizons'] })
    return notes
  }
  const b = physical(id)!
  const parent = info(id).parent
  const motion: Note[] = b.falls ? [{
    text: tr`Between positions from JPL that lie years apart, its motion is calculated here, with the pull of ${called(parent!)} and its large moons, the Sun, and the other giant planets.`,
    source: ['horizons', 'laskar', GRAVITY[parent!]!],
  }] : []
  if (!b.radii) return [
    { text: tr('Nobody has measured its size, only guessed it from its brightness. So just its position is shown.'), source: ['wikipedia'] }, ...more, ...motion,
    ...(b.falls ? [{ text: tr('JPL does not say how certain this position is. Some moons like this were seen so briefly that they count as lost.'), source: ['horizons', 'lostMoons'] } as Note] : []),
  ]
  const map = MAPS[id]
  const percent = (x: number) => tr`${sig(x * 100, x < 1 ? 2 : 3)}%`
  const measured = [...new Set([b.from.albedo!, b.from.color ?? b.from.albedo!])]
  if (map) {
    const { text, source, gap = (share) => tr`The plain part, ${share} of the surface, is where no good picture exists.` } = SURFACES[id]!
    notes.push({ text, source })
    if (map.unseen > 0.001) notes.push({ text: gap(percent(map.unseen)), source: [source[0]] })
    // The pictures of Earth and the Sun hold true values already.
    if (id !== 'earth' && id !== 'sun') notes.push({ text: tr`Its average brightness ${b.color ? tr('and color are the measured ones') : tr('is the measured one. Its color is not known here, so it stays gray')}.`, source: measured })
    if (map.dimmed < 0.99) notes.push({ text: tr`It is drawn at ${percent(map.dimmed)} of that, so that its lightest places do not turn plain white.`, source: [b.from.albedo!] })
  } else {
    const share = b.albedos ? tr`${sig(b.albedos[0] * 100, 2)} to ${percent(b.albedos[1])}` : b.albedoBelow ? tr`less than ${percent(b.albedoBelow)}` : percent(b.albedo!)
    const why = b.albedoBelow ? tr('. Half of that is shown.') : b.albedosBy && { side: tr(', depending on the side. The middle is shown.'), study: tr(', depending on the study. The middle is shown.') }[b.albedosBy]
    notes.push({ text: tr`${outlineOf(id) > radiusOf(id) ? tr('Seen as a whole, its disk has the measured brightness and color') : b.color ? tr('Without a map, it is drawn in the measured average color of its disk') : tr('Its color is not known here, so it is plain gray')}. Fully lit, it looks ${share} as bright as a white disk of its size${why ?? '.'}`, source: measured })
    if (b.albedo! > 2 / 3 && outlineOf(id) === radiusOf(id)) notes.push({ text: tr('It throws more light straight back than a matte white ball could, so it is drawn as bright as the screen allows.'), source: [b.from.albedo!] })
  }
  if (EGGS[id]) notes.push(EGGS[id])
  notes.push(...more)
  if (WITH_DOTS.has(id)) notes.push({ text: tr('Moons whose size nobody has measured are dots. These appear from farther away, unless small bodies are switched off among the layers, and mark places, not sizes or brightnesses.'), source: ['horizons'] })
  if (b.faces) notes.push({ text: tr`A steady rotation would not keep it facing ${called(parent!)} exactly. So only its axis is from the published one, and the side that faces ${called(parent!)} follows from its position.`, source: [b.from.spin!, 'horizons'] })
  const shape = SHAPES[id]
  if (shape) {
    // One digit would turn 14 km into 10.
    const digits = /^[0.]*1/.test(String(shape.detail)) ? 2 : 1
    const { text, source, size = FITTED, missing = '' } = SHAPED[id]!
    notes.push({ text: tr`${text} With all its hills, it is ${formatSides(shape.lengths)} from end to end. ${size} Hills and craters smaller than about ${formatKm(shape.detail, digits)} are missing. ${missing}`.trim(), source })
  } else if (b.lengths) notes.push({ text: tr('Its real shape is not round. Which way it points at a given time is not known here, so it is shown as a ball of the same volume.'), source: [b.from.size!] })
  // Only larger ones are made round by their own weight.
  else if (parent && !b.model && b.radii[0] === b.radii[2] && b.radii[0] < 200) notes.push({ text: tr('Only its average size is known well, not its shape. It is shown as a ball.'), source: [b.from.size!] })
  else if (b.model && !EGGS[id] && b.radii[1] < b.radii[0] * 0.95) notes.push({ text: tr('Its real shape is irregular. It is shown as a smooth body with the same length, width, and height.'), source: [b.from.size!] })
  notes.push(...motion)
  return notes
}

/** What is added to a card about a night side, which the settings can leave as dark as it is. Lights are brightened either way. */
export const nightNotes = (id: BodyId, brightened: boolean): Note[] => [
  ...(brightened ? [{ text: info(id).model ? tr('The side away from the Sun and all shadows are brightened, as if by a lamp where you are.') : SHAPES[id] ? tr('The night side and all shadows are brightened, as if by a lamp where you are.') : info(id).rings ? tr('The night side, all shadows, and the unlit side of the rings are brightened to show the whole planet.') : tr('The night side is brightened to show the whole globe.'), source: [] }] : []),
  ...(MAPS[id]?.lights ? [{ text: tr('The lights on its night side are those of 2016, brightened a lot. NASA’s map of them has no color.'), source: ['nightLights'] } as Note] : []),
]

export const formatAu = (km: number) => tr`${sig(km / AU_KM)} au`

export function formatDuration(seconds: number) {
  if (seconds < 1e-6) return `${sig(seconds * 1e9, 3)} ns`
  if (seconds < 1e-3) return `${sig(seconds * 1e6, 3)} µs`
  if (seconds < 1) return `${sig(seconds * 1000, 3)} ms`
  if (seconds < 60) return tr`${sig(seconds, 3)} s`
  // Where it says no seconds, the minutes are rounded.
  const s = seconds < 3599.5 ? Math.round(seconds) : Math.round(seconds / 60) * 60
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60]
  if (seconds > 1000 * 86400) return tr`${sig(seconds / 86400 / 365.25)} years`
  if (d > 9) return tr`${sig(seconds / 86400, 5)} days`
  if (d > 1) return tr`${d} d ${h} h ${m} min`
  if (d) return tr`${24 + h} h ${m} min`
  if (h) return tr`${h} h ${m} min`
  return tr`${m} min ${s % 60} s`
}

/** Light needs so many seconds for a distance. */
export const lightTime = (km: number, digits = 3) => roughly(km / C_KM_S, digits)

/** Nobody needs months of travel to the hour, so long times are rounded. */
export function roughly(seconds: number, digits = 3) {
  const days = seconds / 86400
  const years = sig(days / 365.25, digits)
  return days > 365.25 ? (years === '1' ? tr('1 year') : tr`${years} years`) : days > 9 ? tr`${sig(days, digits)} days` : formatDuration(days * 86400)
}

const G = 6.6743e-20 // km^3 kg^-1 s^-2, CODATA 2022

/** Where a source has a page about this very body, link there. */
export function sourceUrl(source: SourceId, id: BodyId | null) {
  if (id && source === 'wikipedia') return info(id).wikipedia
  if (id && (source === 'usgs' || source === 'photojournal')) return SURFACES[id]!.page!
  if (id && source === 'sbdb') return `${SOURCES.sbdb.url}#/?sstr=${physical(id)?.sbdb}`
  return SOURCES[source].url
}

/** The way of a star through the Milky Way. For a pair, that of its center of mass. */
function straightOf(id: BodyId, system: SolarSystem) {
  const curve = system.curve(id)
  return (curve.meta.kind === 'swing' ? curve.meta.base : curve) as Straight
}

/** How far off the distance of a star from here may be, as a share of it. */
export const errorOf = (id: BodyId, system: SolarSystem) => straightOf(id, system).error

/** When light that arrives now left a star. As exact as the distance of the star. */
export function yearLeft(id: BodyId, t: number, system: SolarSystem) {
  const years = system.distance(id, 'earth', t) / LY_KM
  const off = years * straightOf(id, system).error
  const before = (x: number) => new Date(toUnix(t - x * 365.25) * 1000).getUTCFullYear()
  const year = before(years)
  if (year < 1000 || off > 100) return tr`about ${sig(years, 2)} years ago`
  if (before(years + off) === before(years - off)) return tr`in ${year}`
  const step = [1, 5, 10, 50, 100].find((s) => s > off)!
  return tr`around ${Math.round(year / step) * step}`
}

/** What a star is, in one line, if there is more to say than that. Null for most. */
export function starSort(id: BodyId) {
  const { planets, sort } = physical(id) ?? {}
  return planets ? (planets === 1 ? tr('Star with a known planet') : tr`Star with ${planets} known planets`) : sort ? tr(kindOf(sort)) : null
}

/** A distance from or to a star, with as many digits as its error allows. */
export function formatFar(km: number, id: BodyId, system: SolarSystem) {
  return km < LY_KM ? formatKm(km) : lightYears(km / LY_KM, straightOf(id, system).error)
}
/** `error` is how far off that may be, as a share of it. */
export const lightYears = (ly: number, error: number) => tr`${sig(ly, Math.max(2, Math.min(4, 1 - Math.floor(Math.log10(error)))))} light-years`

/** How many digits of the size of a star are certain. */
export function digitsOf(id: BodyId) {
  const { guess, off } = physical(id)!.light!
  return guess ? 2 : Math.max(2, Math.min(4, 1 - Math.floor(Math.log10(off!))))
}
/** How bright a star is, seen from Earth. */
export const brightness = ({ mag, varies }: Star) => tr`Magnitude ${sig(mag, 3)}${varies ? tr(', but it varies') : ''}`

/** Temperature of a surface. Only the Sun and stars have one here. */
function heatOf(id: BodyId, all: boolean): Fact[] {
  const { light, from } = physical(id) ?? {}
  if (!light) return []
  const { kelvin, kelvinOff } = light
  const exact = all ? ` (${kelvin.map((k) => n0.format(k)).join(tr(' and '))} K${kelvinOff ? tr`, give or take ${kelvinOff}` : ''})` : ''
  return [{ label: tr('Surface temperature'), value: `${kelvin.length > 1 ? tr`${formatHeat(kelvin[0])} at the equator, ${formatHeat(kelvin[1])} at the poles` : formatHeat(kelvin[0])}${exact}`, source: [from!.heat!], main: id !== 'sun' }]
}

/** Diameter of a star, next to one that people know. */
function starSize(id: BodyId, all: boolean, measured: SourceId): Fact[] {
  const { radii, light, from } = physical(id) ?? {}
  if (!radii) return []
  const off = light!.off!
  const digits = digitsOf(id)
  const km = (radius: number) => formatKm(2 * radius, digits)
  // White dwarfs are as small as planets.
  const next = radii[0] < 0.05 * radiusOf('sun') ? 'earth' : 'sun'
  const times = tr`${sig(radii[0] / radiusOf(next), digits)} times ${called(next)}`
  const flat = radii[2] < radii[0]
  const source = [from!.size!, measured]
  return [
    { label: light!.guess ? tr('Estimated diameter') : flat ? tr('Diameter at the equator') : tr('Diameter'), value: `${km(radii[0])}, ${times}${all || light!.guess || off > 0.1 ? tr`, give or take ${sig(off * 100, 2)}%` : ''}`, source, main: true },
    ...(flat ? [{ label: tr('From pole to pole'), value: km(radii[2]), source }] : []),
  ]
}

/** How bright the Sun would look from there. */
function sunFrom(id: BodyId, t: number, system: SolarSystem) {
  const magnitude = SUN_MAGNITUDE + 5 * Math.log10(system.distance(id, 'sun', t) / LY_KM / PARSEC_LY / 10)
  return magnitude > 6.5 ? tr('Too faint for the naked eye') : tr`A star of magnitude ${sig(magnitude, 2)}`
}

function starFacts(id: BodyId, t: number, system: SolarSystem, all: boolean): Fact[] {
  const star = starOf(id)!
  const { error, kmPerSecond, measured, older } = straightOf(id, system)
  const [pair, partner] = [pairOf(id), partnerOf(id) as BodyId | undefined]
  const far = system.distance(id, 'earth', t)
  const off = (far / LY_KM) * error
  const out: Fact[] = [
    { label: tr('From Earth'), value: `${formatFar(far, id, system)}${all ? ` (${trillions(far)})` : ''}`, source: [measured], main: true, lead: `${tr('From Earth')}.` },
    { label: tr('The light we see left it'), value: yearLeft(id, t, system), source: [measured, 'light'], main: true, lead: tr`The light we see left it ${yearLeft(id, t, system)}.` },
    { label: tr('Constellation'), value: figureOf(`figure-${star.con.toLowerCase()}`)!.name, source: [star.numbers ? 'roman1987' : 'hyg'] },
    { label: tr('Brightness from Earth'), value: brightness(star), source: [star.seen ?? 'hyg'] },
    ...heatOf(id, all),
    { label: tr('The Sun from there'), value: sunFrom(id, t, system), source: [measured, 'sunMagnitude'] },
    ...(physical(id)?.planets ? [{ label: tr('Known planets'), value: String(physical(id)!.planets), source: ['exoplanets'], main: true } as Fact] : []),
    ...(pair ? [
      { label: tr`Its partner ${info(partner!).name}`, value: formatKm(system.distance(id, partner!, t), 3), source: pair.from, main: true, to: partner },
      { label: tr('One orbit'), value: tr`${sig(pair.days / 365.25, pair.days > 36525 ? 2 : 3)} years`, source: pair.from },
    ] : []),
    { label: star.across ? tr('Speed across the sky') : pair ? tr('Speed of both relative to the Sun') : tr('Speed relative to the Sun'), value: formatSpeed(kmPerSecond, 3), source: pair ? [measured, pair.speed] : older && !star.across ? [measured, 'hyg'] : [measured] },
  ]
  // What is known to one part in a hundred needs no warning on the simple card.
  out.splice(2, 0, ...starSize(id, all, measured))
  if (all || error > 0.01) out.splice(1, 0, { label: tr('Give or take'), value: off < 0.01 ? tr('less than 0.01 light-years') : tr`${sig(off, 2)} light-years`, source: [measured], main: true })
  if (all && star.type) out.push({ label: tr('Spectral type'), value: star.type.replace(/\+?\.+$/, ''), source: [star.numbers?.type ?? 'hyg'] })
  if (star.numbers) out.push({ label: tr('In catalogs'), value: star.numbers.text, source: star.numbers.from })
  return out
}

/** What everything among the stars has: how far away it is, and since when its light travels. */
const farFacts = (id: BodyId, t: number, system: SolarSystem): Fact[] => {
  const { measured } = straightOf(id, system)
  return [
    { label: tr('From Earth'), value: formatFar(system.distance(id, 'earth', t), id, system), source: [measured], main: true, lead: `${tr('From Earth')}.` },
    { label: tr('The light we see left it'), value: yearLeft(id, t, system), source: [measured, 'light'], main: true, lead: tr`The light we see left it ${yearLeft(id, t, system)}.` },
  ]
}

function holeFacts(id: BodyId, t: number, system: SolarSystem, all: boolean): Fact[] {
  const { error, kmPerSecond, measured } = straightOf(id, system)
  const { horizonKm, ringKm, suns } = HOLE
  return [
    ...farFacts(id, t, system),
    { label: tr('Mass'), value: tr`${sig(suns / 1e6, 2)} million Suns${all ? ` (${formatMass(HOLE.gm / G)})` : ''}`, source: all ? [measured, 'gravity'] : [measured], main: true },
    { label: tr('Diameter of its horizon'), value: tr`${formatKm(2 * horizonKm, 3)}, ${sig(horizonKm / radiusOf('sun'), 2)} times the Sun`, source: [measured, 'horizon'], main: true },
    { label: tr('Diameter of the ring of light'), value: formatKm(2 * ringKm, 2), source: ['centerImage', measured], main: true },
    ...(all ? [{ label: tr('Give or take'), value: tr`${sig((system.distance(id, 'earth', t) / LY_KM) * error, 2)} light-years`, source: [measured, 'centerImage'] } as Fact] : []),
    { label: tr('Stars shown around it'), value: String(CLOSE_STARS.length), source: ['centerOrbits', 'youngOrbits'], list: { shelf: 'galaxy' } },
    { label: tr('Speed relative to the Sun'), value: tr`${formatSpeed(kmPerSecond, 3)}, mostly from the Sun’s own orbit around the center`, source: ['galaxyTurn', 'arms'] },
  ]
}

function closeStarFacts(id: BodyId, t: number, system: SolarSystem, all: boolean): Fact[] {
  const { close, e, days, start, off, from } = closeStarOf(id)!
  const hole = info(info(id).parent!).name
  const curve = system.curve(id)
  // From the curve itself: so far from the Sun, positions are too coarse for this.
  const speed = length(sub(curve.position(t + 0.01), curve.position(t - 0.01))) / (0.02 * 86400)
  const half = length(close as Vec3)
  const next = start + Math.ceil((t - start) / days) * days
  const source = [from[0]]
  return [
    { label: tr`From ${hole}`, value: formatKm(length(curve.position(t)), 3), source, main: true, lead: `${tr`From ${hole}`}.`, to: info(id).parent },
    { label: tr('Speed around it'), value: tr`${formatSpeed(speed, 3)}, ${sig((speed / C_KM_S) * 100, 2)}% of the speed of light`, source: [...source, 'light'], main: true },
    { label: tr('One orbit'), value: tr`${sig(days / 365.25, 3)} years`, source, main: true, lead: tr`One orbit takes ${tr`${sig(days / 365.25, 3)} years`}.` },
    { label: tr('When closest'), value: formatKm(half * (1 - e), 3), source, main: true },
    { label: tr('Next time closest'), value: next > RANGE.end ? tr('After 2100') : tr`In ${new Date(toUnix(next) * 1000).getUTCFullYear()}`, source, main: true },
    { label: tr('When farthest'), value: formatKm(half * (1 + e), 3), source },
    { label: tr('Two studies differ by'), value: tr`Up to ${formatKm(off)}`, source: from },
    ...farFacts(id, t, system).map((f) => ({ ...f, main: false })),
    ...(all ? [{ label: tr('Shape of its orbit'), value: tr`Eccentricity ${sig(e, 3)}`, source } as Fact] : []),
  ]
}

/** The first star that a probe passes after it has left us, and the one it comes closest to in the next million years: thousands of years from now, and parsecs between them. */
const PASSES: Partial<Record<BodyId, [first: Pass, closest: Pass]>> = {
  voyager1: [['Proxima Centauri', 16.7, 1.072], ['TYC 3135-52-1', 302.7, 0.296]],
  voyager2: [['Proxima Centauri', 20.3, 0.878], ['Ross 248', 42, 0.529]],
  pioneer10: [['Ross 248', 33.8, 1.041], ['HIP 117795', 90, 0.231]],
  pioneer11: [['Proxima Centauri', 18.3, 1.04], ['TYC 992-192-1', 928.3, 0.245]],
}
type Pass = [star: string, thousandYears: number, parsecs: number]
const passOf = ([star, thousandYears, parsecs]: Pass) => tr`${tr(star)} in ${sig(thousandYears * 1000, 3)} years, ${sig(parsecs * PARSEC_LY, 2)} light-years away`

/** What circles Earth so close that its height says more than its distance. */
function lowFacts(id: BodyId, t: number, system: SolarSystem, all: boolean): Fact[] {
  const height = altitude(id, t, system)
  const sets = setsOf(id, system)!
  const { turns, tilt } = sets.at(t)
  const { far, close } = sets.reach(t)
  const [wide] = physical('earth')!.radii!
  const one = satelliteOf(id)
  const data: SourceId = one || sets.isNew(t) ? 'celestrak' : 'horizons'
  const from: SourceId[] = [data, 'satelliteModel']
  // As fast as Earth turns, to a degree a day, and never far from the equator.
  const stands = Math.abs(turns - 1.00274) < 1 / 360 && tilt < 3 && far - close < 1000
  const { model } = info(id)
  const start = (): Fact[] => {
    if (!one) return [{ label: tr('Launched'), value: written(FLIGHTS[id]!.launched), source: [FLIGHTS[id]!.by ?? 'horizons'] }]
    // What astronauts or a robot arm let go of there gets the number of the station's own first launch.
    const from = one.launch && ({ '1998-67': 'iss', '2021-35': 'tiangong' } as Record<string, BodyId>)[`${one.launch.year}-${one.launch.number}`]
    return [...(from ? [{ label: tr('Set free from'), value: info(from).name, source: ['celestrak'] } as Fact] : one.launch ? [{ label: tr('Launched'), value: tr`${one.launch.year}, launch ${one.launch.number} of that year`, source: ['celestrak'] } as Fact] : []), { label: tr('Number in the catalog'), value: String(one.number), source: ['celestrak'] }]
  }
  return [
    { label: tr('Above the ground'), value: formatKm(Math.round(height)), source: [...from, 'pck'], main: true, lead: `${tr('Above the ground')}.` },
    ...(far - close > 1000 ? [
      { label: tr('At its closest'), value: tr`About ${formatKm(close - wide, 2)}`, source: from, main: true },
      { label: tr('At its farthest'), value: tr`About ${formatKm(far - wide, 3)}`, source: from, main: true },
    ] : []),
    ...(stands ? [{ label: tr('Stays above the equator at'), value: standsAt(id, t, system), source: [...from, 'pck'], main: true } as Fact] : []),
    { label: tr('Speed around Earth'), value: formatSpeed(length(sets.flight(t)), 3), source: from, main: true },
    { label: tr('One orbit takes'), value: formatDuration(Math.round(86400 / turns)), source: from, main: true, lead: tr`One orbit takes ${formatDuration(Math.round(86400 / turns))}.` },
    { label: tr`By car at ${CAR.speed}`, value: roughly(height / CAR.kmS), source: [data, CAR.source], main: true },
    { label: tr('Tilt to the equator'), value: `${sig(tilt, tilt < 1 ? 1 : 3)}°`, source: from },
    ...(all ? [{ label: tr('Light needs'), value: lightTime(height), source: [data, 'light'] } as Fact] : []),
    ...(model ? [CRAFT[model].size] : []),
    ...start(),
  ]
}
/** The longitude below it. */
function standsAt(id: BodyId, t: number, system: SolarSystem) {
  const [x, y] = bodyAxes('earth', t)
  const p = system.curve(id).position(t)
  const east = (Math.atan2(dot(p, y), dot(p, x)) * 180) / Math.PI
  return east < 0 ? tr`${Math.round(-east)}° west` : tr`${Math.round(east)}° east`
}

/** Whose axis is from another source than the length of a turn. */
const AXIS_FROM: Partial<Record<BodyId, SourceId>> = { saturn: 'pck', haumea: 'haumeaMoons' }

/** What the values of an empty spot are called, for each pair. */
const NEAR: Record<PairId, { from: string; large: string; small: string }> = {
  moon: { from: tr('From the Moon'), large: tr('Pull of Earth'), small: tr('Pull of the Moon') },
  sun: { from: tr('From the Sun'), large: tr('Pull of the Sun'), small: tr('Pull of Earth and the Moon') },
}
function spotFacts(id: SpotId, t: number, system: SolarSystem): Fact[] {
  const { of } = spotOf(id)!
  const far = system.distance(id, 'earth', t)
  const { large, small, both } = pullsAt(id, t, system)
  const near = NEAR[of]
  const from: SourceId[] = ['horizons', 'gm']
  return [
    { label: tr('From Earth'), value: formatKm(far), source: from, main: true, lead: tr('From Earth.') },
    { label: tr('Light needs'), value: lightTime(far), source: [...from, 'light'], main: true, lead: tr`Light needs ${lightTime(far)}.` },
    { label: near.from, value: formatKm(system.distance(id, of, t)), source: from, main: true },
    { label: tr('One orbit'), value: formatDuration(physical(id)!.orbitDays! * 86400), source: physical(id)!.from.orbit ? [physical(id)!.from.orbit!] : from },
    { label: near.large, value: formatPull(length(large)), source: from },
    { label: near.small, value: formatPull(length(small)), source: from },
    { label: tr('Both together'), value: formatPull(length(both)), source: from },
  ]
}

/** What a card lists: what most people want to know, or `all` there is. */
export function facts(id: BodyId, t: number, system: SolarSystem, all = true): Fact[] {
  if (isStar(id)) return starFacts(id, t, system, all)
  if (spotOf(id)) return spotFacts(id as SpotId, t, system)
  if (isDeep(id)) return (info(id).parent ? closeStarFacts : holeFacts)(id, t, system, all)
  const out: Fact[] = []
  const add = (label: string, value: string, ...source: SourceId[]) => out.push({ label, value, source })
  const addMain = (...fact: Parameters<typeof add>) => {
    add(...fact)
    out.at(-1)!.main = true
  }
  const lead = (words = `${out.at(-1)!.label}.`) => { out.at(-1)!.lead = words }
  const parent = system.around(id, t)
  const low = setsOf(id, system)
  if (low) return lowFacts(id, t, system, all)
  const { then } = FLIGHTS[id] ?? {}
  /** Where the positions are from. */
  const places: SourceId[] = then && toUnix(t) * 1000 >= Date.parse(`${then.from} UTC`) ? [then.by, 'horizons'] : ['horizons']
  if (parent) (parent === 'earth' ? addMain : add)(tr`From ${called(parent)}`, formatKm(system.distance(id, parent, t)), ...places)
  if (parent === 'earth') lead()
  /** Astronomers count in au, most others do not. */
  const far = (label: string, km: number, au: boolean, main: boolean) => (main ? addMain : add)(label, `${formatKm(km)}${all && au ? ` (${formatAu(km)})` : ''}`, ...places, ...(all ? ['au' as const] : []))
  if (id !== 'sun' && (all || !parent || isProbe(id))) far(tr('From the Sun'), system.distance(id, 'sun', t), true, id === 'earth')
  // The same way as on the light ride: from surface to surface.
  if (id === 'earth') {
    lead()
    // Light that leaves in the last minutes of 2099 arrives after the data ends.
    const aim = system.aimLight(id, t, outlineOf(id))
    addMain(tr('Sunlight needs'), aim ? tr`${formatDuration(aim.seconds)}, from surface to surface` : tr('No data'), ...places, 'light')
    if (aim) lead(tr`Sunlight needs ${formatDuration(aim.seconds)}, from surface to surface.`)
  }
  else {
    const d = system.distance(id, 'earth', t)
    if (parent !== 'earth') {
      far(tr('From Earth'), d, d > 1e7, true)
      lead()
    }
    addMain(tr('Light needs'), lightTime(d), ...places, 'light')
    lead(tr`Light needs ${lightTime(d)}.`)
    addMain(tr`By car at ${CAR.speed}`, roughly(d / CAR.kmS), ...places, CAR.source)
  }
  const speed = id === 'sun' || !(all || isProbe(id)) ? null : system.speed(id, t, parent)
  if (speed !== null) (isProbe(id) ? addMain : add)(parent ? tr`Speed around ${called(parent)}` : isProbe(id) ? tr('Speed relative to the Sun') : tr('Speed around the Sun'), formatSpeed(speed), ...places)
  if (isProbe(id)) {
    const { launched, by } = FLIGHTS[id]!
    const { model } = info(id)
    if (model) out.push(CRAFT[model].size)
    if (SPOTS_BY[id]) out.push({ ...SPOTS_BY[id], source: ['lagrangeList'] })
    add(tr('Launched'), written(launched), by ?? 'horizons')
    const pass = PASSES[id]
    if (pass) {
      add(tr('First star it passes'), passOf(pass[0]), 'flybys')
      add(tr('Closest star in the next million years'), passOf(pass[1]), 'flybys')
    }
    return out
  }

  const b = physical(id)!
  const { from } = b
  out.push(...heatOf(id, all))
  const [x, y, z] = b.lengths ?? b.radii?.map((r) => r * 2) ?? []
  if (isPoint(id)) addMain(tr('Diameter'), tr('Not measured yet'), 'wikipedia')
  else if (y < x * 0.99) addMain(tr('Length, width, height'), formatSides([x, y, z]), from.size!)
  else {
    addMain(x === z ? tr('Diameter') : tr('Diameter at the equator'), formatSize(x, x > 1e3 ? 6 : 4), from.size!)
    const earth = physical('earth')!
    const wide = x / (2 * earth.radii![0])
    if (wide > 1) addMain(tr('As wide as'), tr`${sig(wide, wide < 100 ? 2 : 3)} Earths`, from.size!, earth.from.size!)
    else if (wide < 1) addMain(tr('Fits across Earth'), tr`${sig(1 / wide, 2)} times`, from.size!, earth.from.size!)
  }
  // Nobody can picture 10²³ kg, so the simple card goes without.
  if (all) {
    if (b.kg) add(tr(b.massLabel ?? 'Mass'), formatMass(b.kg), from.mass!)
    else if (b.kg === null || !b.gm) add(tr('Mass'), tr('Not measured yet'), from.mass ?? 'wikipedia')
    else add(tr('Mass'), formatMass(b.gm / G), from.mass!, 'gravity')
  }
  const tilt = parent ? null : tiltOf(id, t, system)
  if (b.spinDays) {
    const locked = parent && b.orbitDays && Math.abs(Math.abs(b.spinDays) / b.orbitDays - 1) < 1e-3
    // The sign of the period does not say it: the models count the north pole of small bodies in another way than that of planets.
    const how = locked ? tr`, always facing ${called(parent)}` : tilt !== null && tilt > 90 ? tr(', backward') : ''
    add(tr(b.spinLabel ?? 'One rotation'), formatDuration(Math.abs(b.spinDays) * 86400) + how, from.spin!)
  }
  // Most axes of small bodies were worked out from Earth, and are only known to a few degrees.
  if (tilt !== null) add(tr('Tilt of its axis'), `${info(id).kind === 'Planet' ? sig(tilt, tilt < 1 ? 1 : 3) : Math.round(tilt)}°`, AXIS_FROM[id] ?? from.spin!, 'horizons')
  if (b.orbitDays) add(parent ? tr`One orbit of ${called(parent)}` : tr('One orbit'), formatDuration(b.orbitDays * 86400), from.orbit!)
  const count = id === 'earth' && orbitersAt(toUnix(t))
  if (count) add(tr('Tracked around it'), tr`${n0.format(count.all)} objects, ${n0.format(count.satellites)} of them satellites, working or not`, 'satcat', 'gcat')
  // Some were lost and found again. Then each name comes with its own year.
  if (all && b.found) {
    const by = b.found.by.replace(/ and (\d+) others/, (_, n: string) => tr` and ${n} others`).replace(' and ', tr(' and '))
    add(tr('Discovered'), by.includes('(') ? by : `${b.found.year}, ${by}`, 'discovery')
  }
  const moons = moonsOf(id).length
  if (moons > 2) out.push({ label: tr('Moons with a known orbit'), value: String(moons), source: ['satellites'], list: { shelf: 'moons', way: id } })
  if (SPOTS_BY[id]) out.push({ ...SPOTS_BY[id], source: ['lagrange'] })
  const faint = FAINT_RINGS[id]
  if (faint) {
    out.push({ label: tr('Rings'), value: String(countRings(id)), source: faint.sources, list: { shelf: 'rings', way: id } })
    if (all) add(tr('Rings, edge to edge'), formatSize(outerOf(faint) * 2, 4), ...faint.sources)
  }
  const { rings } = info(id)
  if (all && rings) {
    add(tr('Main rings, edge to edge'), formatSize(rings.outer * 2, 4), 'ringNames')
    const sun = -dot(axesOf(id, t, system)[2], unit(system.position(id, t)))
    add(tr('Sunlight on the rings'), tr`From the ${sun > 0 ? tr('north') : tr('south')}, ${sig((Math.asin(Math.abs(sun)) * 180) / Math.PI, 2)}° high`, 'pck', 'horizons')
  }
  return out
}
