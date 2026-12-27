# Known limits

What is missing, simplified, or not exact, and by how much. The card of an object says the part of this that concerns it. How everything is calculated is described in [how it works](how-it-works.md).

## Positions

- Largest distance from JPL Horizons between 1950 and 2100: under 1.2 km for planets, dwarf planets, asteroids and spacecraft, under 5 km for spacecraft around Jupiter and Saturn, under 15 km for moons that circle quickly, and under 100 km for the moons far out, which are millions of km from their planet. Exceptions, all moons with disturbed orbits: Themisto 930 km (typically 130), S/2019 S 1 and Daphnis 320 km, Epimetheus 300 km, Hyperion 220 km, S/2020 S 49 125 km, Janus 85 km, Pandora 70 km, Prometheus 50 km, Polydeuces 35 km, Methone and Anthe 30 km, Pallene 25 km, Atlas 20 km. Those near the rings are mostly a little early or late on their orbit: their distance from Saturn is right within 13 km.
- Those numbers say how close the moons are to JPL's paths, not to the real moons. JPL does not say how certain its paths of the outer moons are. Some were seen so briefly that they count as lost (Jacobson 2022, https://doi.org/10.3847/1538-3881/ac98c7). Their cards say so.
- JPL has some of Saturn's inner moons only for a shorter time: Pan, Atlas, Prometheus, Pandora, Epimetheus, Janus, Aegaeon, Anthe, Pallene and S/2009 S 2 from 1950 to about 2050, Daphnis from June 1990 to January 2018. Outside of that they are not shown.
- JPL's two Neptune solutions (DE441 and nep098) differ by up to about 2,100 km near 2100; we use DE441.
- Orbit lines of planets with moons follow the center of mass of the system, except Earth's, which follows Earth itself. The point is inside every planet, but about 940 km above the ground of Pluto.
- Before 1972 the clock works as if the difference between UTC and dynamical time had been the same as in 1972. In 1950 it is off by about 13 seconds.
- Positions are geometric: where things are, not where they appear after the light's travel time.

## Spacecraft and flights

- JPL's own probe files jump where two solutions were joined: Pioneer 11 by up to 459,000 km (May 26, 1976), Pioneer 10 by up to 127,000 km (June 12, 1983), Voyager 1 by 64,000 km (January 1, 1981), New Horizons by 4,700 km and Voyager 2 by 610 km. So do the newer ones, wherever a new solution or a prediction begins: Ulysses by up to 180,000 km (October 30, 1992), Parker Solar Probe by 80,000 km (June 25, 2025), Psyche by 31,000 km (January 5, 2027), Europa Clipper by 8,500 km (April 17, 2027), Cassini by 6,200 km (April 11, 2002), the others by less than 700 km. For a few minutes around such a jump, position and speed mean nothing. The cards of the probes say so. These dates are JPL's, in dynamical time. The cards show UTC, which is a minute behind and can still be on the day before.
- Where the two parts of a path meet, Galileo jumps by 138 km, Juno by 7 km, Europa Clipper by 4 km, BepiColombo by 3 km, and Cassini by 2 km.
- For flights under way, JPL's path is a prediction from fall 2026 on. Engines will fire in between, so the real path will differ. The cards name the date.
- Spacecraft in low, quick orbits are left out: MESSENGER and BepiColombo end when they start to circle Mercury, and Dawn, OSIRIS-REx, Hayabusa2 and everything around Mars, the Moon and Earth but the ISS and Hubble is missing.
- The orbits of the ISS and Hubble are drawn as circles at their average height. At 80 moments the calculation had not seen, JPL's position was within 0.06° of the plane and 19 km of the circle. The data ends on December 22, 2026. Had it ended half a year earlier at any time since launch, the direction would have been off by about 1° in half of all cases, and by 21° (ISS) and 10° (Hubble) at most. To renew it, see `LAST` in [`scripts/build-orbits.ts`](../scripts/build-orbits.ts).
- Distances in the list of moments are rounded up to two digits, after adding 15 km for our paths and 0.4% of the planet's radius, because sources differ in where the clouds begin: 4,951 km are published for Voyager 2 at Neptune, JPL's path and radius give 4,875. The list never says less than 500 km. Of the large moons that a probe passed many times, it has only one or two passes each. Deimos, the small moons of Saturn, and the asteroid Gaspra are left out, and for Ida there is no distance, because JPL's path is 200 km off there.
- Calculated flights know only the pull of the Sun. Real ones are bent by planets on the way, need a brake to stay, and often take detours past other planets to save fuel. Launches slower than 0.5 km/s, to asteroids on their way past Earth, are left out, because there Earth's pull would decide.
- The first flight goes straight from Earth to Jupiter. In two of the 1,800 months between 1950 and 2100, the Sun stands in the way, and the flight passes through its edge within less than a thousandth of a second.

## Asteroids and other small objects

- Of 1.5 million asteroids in the belt, the 20,000 brightest are shown, and of 17,000 trojans the 4,500 brightest. Asteroids that cross the orbit of Mars or come near Earth are missing except for the six with a name here, because close flybys need a finer calculation.
- Of centaurs and everything beyond Neptune, those are shown whose place should be known to within 15 million km (one standard deviation) between 1950 and 2100. JPL's list allows only an estimate of that. JPL Horizons gave the full uncertainty for a sample of 36 near that limit or on long orbits: 35 stay within it, one reaches 19.5 million km.
- The calculated motion of those dots leaves out relativity and the pull of large asteroids. In a sample of 216 places from 1950 to 2098, the largest distance from JPL Horizons is 111,000 km in the belt, 15,000 km beyond Neptune, 14,000 km for the trojans, and 181,000 km for the centaurs. Half of each group is within 14,000 km. Bodies that pass a giant planet do worse: in another sample, a centaur that came within 0.7 au of Jupiter in 2015 was 413,000 km off.

## Shape and rotation

- Hyperion, Haumea and several asteroids are not round, but which way they point at a given time is unknown or not included. They are drawn as balls of the same volume, and their card says so.
- Phobos and Eros have the right length, width and height, but a smooth shape. Craters are only in the picture.
- Saturn is turned by the radio period of the IAU model, its card shows the newer one from waves in the rings. Its bands are the same all around, so no difference can be seen.
- Vesta's axis wobbles by less than 0.001°, which is left out.
- Earth's rotation follows the IAU model and stays within 0.4° of Horizons.

## Maps, color, and light

- Maps are pictures of one time: clouds on Jupiter and volcanoes on Io have changed since. Most were made to show the ground, not to measure it: contrasts are often stronger than in reality, and shadows are part of the picture.
- No map is shown of Venus, Titan, Uranus and Neptune (their clouds or haze show hardly anything to the eye), of Deimos, Ida and Itokawa (the maps found are retouched by hand or cannot be checked against named places), and of Proteus, Pallas, Ryugu and Bennu (none found, or no rotation to go with it).
- Mars is put together from three sources, because none is right in everything. The contrast of the Viking mosaic was raised until dark regions looked black and blue, as NASA says itself, so it only gives the detail. How light each region of half a degree is comes from the albedo measured by Mars Global Surveyor, up to 65° north and south; toward the poles Viking's own contrast has to do. The tint comes from the true-color map of Tianwen-1, from the figure in its paper, because the license of the full data could not be found. The strength of its colors is adjusted until their average is the measured color of the whole disk, while white ice stays white.
- Most maps of moons do not state how their values relate to light. They are read as even counts of light. Read as pictures for screens, Osiris on Ganymede would return half as much light again as it gets.
- Paul Schenk's maps of Tethys, Dione, Rhea and Iapetus are taken to count latitude by where the ground points. Their makers do not say so; it follows from comparing them with other maps.
- Miranda, Iapetus, Deimos, Proteus and Itokawa are gray, because no measurement of their color could be opened. Charon's color rests on two filters.
- The Moon's color is that of its near side.
- The corona and chromosphere are brightened: in reality the corona is at least 250,000 times fainter than the disk. Their size is true. Streamers are not shown.
- The Sun's spots are always those of May 2024, whatever the date. SDO's pictures for the public are painted in false colors. How dark a spot is comes from one of these colors, with the known darkening toward the edge as the scale. That scale is only checked down to half the light of the disk's middle, and the darkest parts of spots lie below it. They were seen at 617 nm; for the other colors Planck's law has to do. The poles, 2.6% of the surface, are plain.
- Night sides are brightened to 4.5% of full sunlight so that a whole globe can be seen. The menu turns this off, and Earth's lights with it.
- Earth's lights are drawn far brighter than that, up to full sunlight. NASA does not say how the values of its picture relate to light, so only which places are brighter is certain. They have no color, because the map has none. They come on between sunset and the end of civil twilight, everywhere alike.
- Earth has no clouds or seasons yet. Light scattered more than once in the air is left out.
- The circle of a flash passes bodies above or below its plane too early on screen: for light from the Sun in 2026, Haumea by about 50 minutes and the Voyagers by more than four hours. The card counts with their true distance. What stands in the way of the light is ignored.

## Moons and rings

- Missing are the moons of asteroids and of the other dwarf planets, and moons for which JPL has no orbit. So are Saturn's faint D, F, G and E rings, the dust between the rings of Uranus and inside its Zeta ring, what lies outside Jupiter's Thebe ring, and a faint ring along the orbit of Neptune's moon Galatea.
- The rings count only light that was scattered once. Light bouncing between ring particles, clumps of particles, and light from the planet on the rings are left out. Compared with Hubble's picture in green light every 200 km, the A and B rings are off by 1% in the middle and by 5 to 6% at most in 95% of the places, the C ring by 3% and 11%, the Cassini Division by 10% and 20% (`npm run data:rings` prints this). The rings are the same all around, as one star showed them on one day.
- How bright ring particles look from other angles than Hubble's follows a formula that fits Jupiter's moon Callisto and that Salo and French also use for ring particles, not a measurement of each ring.
- The light of the faint rings leaves out how it changes with the angle to the Sun, although dust is far brighter with the Sun behind it. How dark the particles are was measured in near-infrared light at Uranus' narrow rings and is taken for all others. Mu is probably brighter and bluer, like Saturn's E ring, and NASA's fact sheet has Jupiter's main ring at a third of that. The rings have no color, their shadow on the planet is not drawn, and the edge of the planet's shadow on them is sharp. Uranus' rings 6, 5 and 4 are tilted by up to 0.06°, which lifts them by 45 km at most, and the edges of some others swing by a few km. Both are left out.
- Sources disagree about how dense Jupiter's rings are: by three times for the halo, five times for the Amalthea ring and ten times for the Thebe ring. [`src/faint-rings.ts`](../src/faint-rings.ts) says which value is used. On the screen, ten times is a factor of 1.5. The outer two rings get flatter toward the planet, by a third at most, but are drawn as thick as at their outer edge. The halo gets thicker inside of its outer edge, but how quickly is not published. It is drawn at full height right away, so from inside the rings its edge can be seen as a wall.
- Neptune's arcs come and go. Fraternité and Egalité are shown between 1989 and 2022 with their length of 1989, although Egalité has grown and weakened since. Courage and Liberté, which faded until 2009, are left out, and so is Sincérité, first seen in 2021 and 8° behind Fraternité in 2022, because its length is not published. The calculated place of Fraternité is within half a degree of that measured in 2016. The Planetary Society writes that Webb saw the arcs in 2022 not quite where they were expected, without a number. No density has been published for Arago, so it is drawn as dense as Lassell, on top of it.

## Invisible borders

- Invisible borders keep one typical shape on every date. The real magnetic fields change with the pressure of the solar wind, the heliosphere by 5 to 10 au with the activity of the Sun. Where Voyager 1 and 2 left it, at 122 and 119 au, the map says 131 and 123 au; at the inner border, at 94 and 84 au, the simulation says 87 and 91.
- IBEX's map gives only the least distance of the heliosphere's far side. It is left out there, and whether a long tail follows is debated.
- For the median wind pressure at Jupiter, the formula of Rutala et al. 2025 gives 65 radii, while their text says 71. We use the formula. Their range of 51 to 89 holds for the strongest and the weakest tenth of the wind.
- Earth's range of 8 to 13 radii is what the formula of Shue et al. 1998 gives between 8.5 and 0.5 nPa, the pressures it was made for.
- Saturn's edge gathers around two distances, 20.7 and 27.1 radii. The second, slightly more common one is drawn. At other seasons than the measured ones, one pole may be flatter and the other rounder.
- NASA says that Voyager 1 needs 300 years to the Oort cloud, but at its speed it gets to the 2,000 to 5,000 au on the same page only after 500 to 1,400. The card shows the calculated years.
- Venus and Mars have no magnetic field of their own that surrounds them, so nothing is drawn there. Ganymede has one inside Jupiter's, which is missing. So are the bow waves in front of all these fields.

## Stars

- Stars are those that the naked eye can see from Earth, and those within 10 parsecs that HYG lists and Gaia or Hipparcos has measured. Around the Sun, faint ones are missing, brown dwarfs above all; farther out, all that are too faint to be seen from Earth.
- Where the distance of a star may be off by more than 30%, the star is only a direction in the sky near the Sun, and disappears on the way out. For all others the distance is one divided by the parallax, and the cards give its error. Two stars that belong together can stand light-years apart along the line of sight, if each was measured by itself.
- Stars move in straight lines, which is good enough for 150 years. Of those that circle each other, only 13 pairs do so here. The others keep the distance they had in 2000, and the motion of one may include its way around the other. GJ 1245, 36 Ophiuchi, and Mu Draconis are among them, because their published orbits do not fit the masses of the stars or rest on too little of the way. Catalogs often give 0 for a speed toward or away from us that nobody has measured, so there only the motion across the sky counts.
- Of the long orbits, 61 Cygni (707 years), Struve 2398, Groombridge 34, and Castor, only a part has been seen, so newer papers will change them. For Porrima, Wolf 424, and Kruger 60 it is not known for sure which star is nearer to us: one of two possible orbits is shown. The much closer companions of Castor and Alula Australis are missing.
- Sizes of the same star from two telescopes mostly agree within 8%. Where they do not, the one counts that fits the temperature from spectra. For Merak and Zavijava, a newer paper has 36% and 28% more, for Alsaaid 18% less. Where none fits, a star stays a dot, for example Dubhe, Denebola, Alhena, and Gamma Cassiopeiae. So do Capella, which is two giants in one entry, and Mira and Eta Aquilae, which have no steady size.
- A size is only as good as the distance. Gaia and Hipparcos can disagree by more than their stated errors: with the older distance, Tarazed would be 18% smaller. The newer one is used.
- Up close, all stars look equally bright, because no eye could stand the hottest and still see the coolest. Spots, which red dwarfs and giants have, are not shown. Nor is the oval shape of fast stars where no telescope has measured it.
- The number of planets is that of NASA's archive in December 2026.
- How bright a star looks from elsewhere follows from its distance alone. Dust between the stars, which dims the far ones, is left out.

## Milky Way

- NASA's picture of the Milky Way leaves out the 2.5 million stars of the Hipparcos and Tycho catalogs, down to about magnitude 11.5. Only those that the eye can see, and the nearest ones, are drawn as dots, so the light of the others is missing.
- Nobody has seen the Milky Way from outside. The glow is where the mass of the stars is by a model, and not their light. Dust, gas, spiral arms, and the warp of the outer disk are not in it, it ends 82,000 light-years from the center, and it has one color. It is exposed like a photograph. The disks were fitted to how fast stars and gas circle. At the Sun's distance from the center they have 52 solar masses per square parsec, while counts of stars find 33 (McKee 2015). There, the glow is 1.6 times as bright as the counts would make it.
- The formula for the long bar as Hunter 2024 prints it has more mass than the text of that paper says. With 0.267 kpc for its width, as in the older paper of Sormani 2022, the mass fits, so that value is used.
- Cepheids need young stars, open clusters need to stand out against the background, and dust hides both. So the dots show where was looked, and hardly any are beyond the center. Four Cepheids have no second distance from Gaia to compare with, and 19 are left out because they would be more than 100,000 light-years from the center.
- The arms of Reid 2019 are laid out around a center that is 1.5% closer than ours. They start at the Sun, so that they fit the places of the dots. Other papers draw some of them differently, or as pieces.
- The plane of the galaxy goes through the Sun and the center as the catalogs define it. The Sun is really about 80 light-years above it (Bland-Hawthorn & Gerhard 2016), which cannot be seen at that size.
- Around the black hole, things are where we see them on the date shown. The light for that left about 27,000 years earlier. That its travel time changes while a star circles, by 8 days for S2 and by almost a year for the widest orbits, and that gravity bends the light of stars, is left out.
- Sagittarius A* spins, but nobody knows how fast. If it spins, its horizon is smaller, by up to half, and its shadow a little narrower and flatter on one side.
- The light of its gas is that of a simple, calm model, and no picture. Real gas is lumpy and changes within minutes, and the bright spots that the Event Horizon Telescope saw are left out, because they may be wrong. The axis of the gas may be off by 24° around our line of sight and by 5° in its tilt. The pictures hold for a viewer far away, and are shown the same up close.
- The orbits of von Fellenberg 2022 have a size rounded to a hundredth of an arcsecond, up to 4% off. Here it follows from the period and the mass. Stars that take centuries have only been seen on a small part of their way.

## Using the site

- The dust that passes by while the view moves is not real. How many grains there are, how bright, and how far apart is chosen so that motion shows.
- The picture is up to 30% darker toward its corners, which is an effect and not how space looks. The inner half stays as it is, and the options can turn it off.
- On a phone, the site is made to be held upright. Installed on Android, it stays that way, on tablets too. Elsewhere no page can decide that, so a phone on its side gets a line that asks to turn it. Whoever has a phone mounted on its side cannot use it like that.
- A pinch zooms the view and never enlarges the page, also on phones. Larger text needs the page zoom of the browser, which phones have in its settings. A text size on its own changes nothing.
