# size-of-the-solar-system.fyi

The solar system at true scale, in the browser. A personal, non-commercial project.

**Rules:** true scale always. Nothing made up: every value, image and motion has a linked source. What is unknown is shown as unknown. Accuracy comes before effects.

## Run

Needs Node.js 24.

```sh
npm install
npm run dev -- --host   # also reachable from a phone in the same network
npm run check           # unit tests (positions and rotations against JPL Horizons, asteroids, maps, rings, lines, camera, air, search), types and build in dist/
npx playwright install  # once, for the next line
npm run test:browser    # interactions in Chromium, Firefox and WebKit
```

## Status: prototype

The Sun, eight planets, five dwarf planets, 460 moons, 12 asteroids, 22 spacecraft, and 27,092 smaller objects of the asteroid belt and beyond as dots, from 1950 to 2100. The moons are all that JPL has orbits for around the planets and Pluto. Nobody has measured the size of 383 of them: the outer 375 are dots, too, and eight only have a marker. The spacecraft are the five probes leaving the solar system, the James Webb telescope, Cassini, Galileo, Juno, Ulysses, Parker Solar Probe and others, each from its launch to the end of JPL's data, and the Tesla Roadster. Top, isometric and free camera, time control, light ride, flashes of light, search, links to any view, sounds, pause menu with options. Saturn has its main rings. Surface maps of 29 bodies (`src/data/maps.json`); the others are plain, in their measured brightness and color.

## How it works

- **Objects** (`src/bodies.ts`): one table. A new object needs a line there, its data in `scripts/`, and no other code.
- **Positions** (`src/ephemeris.ts`): JPL Horizons vectors, packed at build time in three ways. Most paths are Chebyshev pieces within 1 km of the samples. Moons that circle quickly are sums of waves in their orbital elements (`scripts/fourier.ts`): 150 years of Phobos fit in 1.3 KB and stay within 0.7 km. The waves are found in samples at three different steps, because with two, a quick wave can pass for a slow one, and the result is right at the samples and wrong between them. Moons far from their planet are disturbed by the Sun so much that neither works well. For them the file holds a state every few years, fitted to JPL's path, and the browser follows gravity from there (`src/fall.ts`): the planet and its flat shape, the Sun and the other giant planets. Outside the data the code refuses to answer; it never extrapolates. The card of an object that is missing on a date says why, and leads to a date when it is there.
- **Planets and moons** (`src/system.ts`): JPL gives the center of mass of a planet and its moons. The planet itself is placed opposite its moons, by their masses. That is why Pluto circles a point outside itself.
- **Spacecraft** (`scripts/tracks.ts`): those that went on to circle a planet have a path in two parts, around the Sun and then around the planet, because only the second keeps close to a planet with few numbers. The later part counts where both exist. Only the probes leaving the solar system are named in the wide view; the others appear when the camera is among the inner planets, or at the planet they circle.
- **Flybys** (`scripts/tracks.ts`): JPL's Sun-centered probe paths were solved with older planet orbits, up to 13,600 km from today's. Close to a planet we use JPL's path around that planet, and fade the difference out over the 120 days before and after, or until JPL's own file changes to today's orbits.
- **Camera** (`src/camera.ts`): all coordinates are 64-bit and measured from the point in focus, so the GPU only sees small numbers. One formula covers orthographic and perspective views.
- **Depth** (`src/scene.ts`): logarithmic on both sides of the focus, from 1 km to hundreds of au in one pass.
- **Rotation** (`src/rotation.ts`): IAU model from NASA's `pck00011` kernel, and the Dawn mission's newer files for Ceres and Vesta. The models of many small moons drift: Pan would look away from Saturn after a few decades, although it always faces it. Those moons take only the axis from the model and are turned by their position. Bodies without a model are drawn as plain balls.
- **Sizes, masses, brightness** (`scripts/build-constants.ts`): NASA NAIF kernels, the JPL Small-Body Database and JPL's planet page. Where a newer measurement exists, it is taken from the paper named in the Wikipedia article (`ARTICLE`). Masses calculated from an assumed density are left out. Each value carries its source.
- **Free view** (`src/camera.ts`, `src/input.ts`): a drag turns the view around what the hand holds: the body in focus, or else the point of Earth's orbital plane under the pointer. A small cross marks it. Speed follows the distance to the nearest surface, and near a body the camera travels with it.
- **Air** (`src/air.ts`): Earth's haze is sunlight scattered once, from measured densities, at its true height of 100 km.
- **Sun** (`src/scene.ts`): measured darkening toward the edge, chromosphere up to 5,000 km, corona after Baumbach's eclipse average.
- **Brightness** (`src/scene.ts`): measured albedo is the brightness of the fully lit disk. A matte ball shows 2/3 of what its surface reflects, so the surface gets 3/2 of the albedo. Icy moons throw back more than that. They are drawn as bright as the screen allows, or, with a map, dark enough to keep its detail, and their card says so.
- **Color** (`scripts/colors.ts`, `scripts/color.ts`): published spectra, filter measurements or color indices of the whole body, turned into what the eye would see with the CIE 1931 observer. Sunlight itself is white.
- **Maps** (`scripts/pictures.ts`, `scripts/build-images.ts`, `src/maps.ts`): a map says how light and dark places compare. How bright and what color the body is on average comes from the measurements above, so the maps of different makers fit together. Jupiter, Saturn and Io are calculated from pictures in single filters, Eros and most moons are gray maps in their body's color. Places that no camera has seen get the plain average. A small map loads when a globe is 3 pixels wide, a large one when the small one gets blurry; phones get at most 2048 pixels around the globe, and only three large maps stay in memory.
- **Rings** (`scripts/build-rings.ts`, `src/rings.ts`): how much light passes comes from a star that Cassini watched through the rings, every 10 km; brightness and color come from calibrated Hubble pictures in five filters. From both follows how bright the particles are, and from that how the rings look from any side, lit or unlit (light scattered once, after Chandrasekhar). The planet and the rings shade each other, with the soft edge of a Sun that is not a point. Browser tests compare what is drawn with the same physics, calculated in another way.
- **Orbits** (`src/paths.ts`, `src/scene.ts`): a line shows where an object has just been, fading out half an orbit back, or where a probe was half a turn ago or started. The whole path appears when the object is pointed at or chosen. Lines get finer steps wherever the camera looks closely.
- **Asteroid belt, trojans, Kuiper belt, centaurs** (`scripts/build-swarm.ts`, `src/swarm.ts`, `src/swarm-worker.ts`): 27,092 real objects as dots. The planets pull on them: within 75 years, a plain ellipse would be wrong by more than 43 million km for half of the belt, and by more than 330 million km for one in twenty. So the file holds only JPL's orbits for one day, and the browser calculates the rest in a second thread: exact ellipses, and every 60 days a pull by all planets (Wisdom and Holman 1991). Between two such steps the graphics card follows the ellipse. The build compares every single orbit with a finer calculation over all 150 years and leaves out what strays by more than 1 million km. The tests compare a sample with JPL Horizons. The more dots share a place on the screen, the less light each one gets, and close to a planet or moon they are hidden, because they would look like stars there.
- **Small moons** (`src/small-moons.ts`, `src/data/moons.json`): a moon without a measured size is a dot at its true place. It opens its card like any other object. The dots appear when their orbits are wide enough on the screen, and go when the camera is so close to the planet that they would look like stars.
- **Guides** (`src/accents.ts`): lines, dots and the name of the chosen object take its measured color, with the differences strengthened by the same rule for all and the same lightness. What has no measured color stays gray. Only the colors of the Sun and the probes are chosen.
- **Flash of light** (`src/flash.ts`): light leaves a body in all directions and stays centered on where the body was then. When it meets the others follows from their JPL positions at that later moment. The circle is the sphere of light cut by a plane parallel to Earth's orbit.
- **Links** (`src/share.ts`): a view is written into the part of the address after `#`, which browsers never send to a server. Everything read from there is checked first.
- **Sounds** (`src/sound.ts`): plain tones made by the browser, only after the first click or key, and off in the menu. They belong to the controls; space is silent.
- **Search** (`src/search.ts`) and **menu** (`src/menu.ts`): options are kept in the browser's local storage, nothing is sent anywhere.
- **Facts** (`src/facts.ts`): the type requires a source for every value, and a test checks the links.

## Known limits

- Largest distance from JPL Horizons between 1950 and 2100: under 1.2 km for planets, dwarf planets, asteroids and spacecraft, under 5 km for spacecraft around Jupiter and Saturn, under 15 km for moons that circle quickly, and under 100 km for the moons far out, which are millions of km from their planet. Exceptions, all moons with disturbed orbits: Themisto 930 km (typically 130), S/2019 S 1 and Daphnis 320 km, Epimetheus 300 km, Hyperion 220 km, S/2020 S 49 125 km, Janus 85 km, Pandora 70 km, Prometheus 50 km, Polydeuces 35 km, Methone and Anthe 30 km, Pallene 25 km, Atlas 20 km. Those near the rings are mostly a little early or late on their orbit: their distance from Saturn is right within 13 km.
- JPL has some of Saturn's inner moons only for a shorter time: Pan, Atlas, Prometheus, Pandora, Epimetheus, Janus, Aegaeon, Anthe, Pallene and S/2009 S 2 from 1950 to about 2050, Daphnis from June 1990 to January 2018. Outside of that they are not shown.
- Those numbers say how close the moons are to JPL's paths, not to the real moons. JPL does not say how certain its paths of the outer moons are. Some were seen so briefly that they count as lost (Jacobson 2022, https://doi.org/10.3847/1538-3881/ac98c7). Their cards say so.
- JPL's two Neptune solutions (DE441 and nep098) differ by up to about 2,100 km near 2100; we use DE441.
- JPL's own probe files jump where two solutions were joined: Pioneer 11 by up to 459,000 km (May 26, 1976), Pioneer 10 by up to 127,000 km (June 12, 1983), Voyager 1 by 64,000 km (January 1, 1981), New Horizons by 4,700 km and Voyager 2 by 610 km. So do the newer ones, wherever a new solution or a prediction begins: Ulysses by up to 180,000 km (October 30, 1992), Parker Solar Probe by 80,000 km (June 25, 2025), Psyche by 31,000 km (January 5, 2027), Europa Clipper by 8,500 km (April 17, 2027), Cassini by 6,200 km (April 11, 2002), the others by less than 700 km. For a few minutes around such a jump, position and speed mean nothing. The cards of the probes say so.
- Where the two parts of a path meet, Galileo jumps by 138 km, Juno by 6 km, and Cassini and Europa Clipper by less than 1 km.
- For flights under way, JPL's path is a prediction from fall 2026 on. Engines will fire in between, so the real path will differ. The cards name the date.
- Spacecraft in low, quick orbits are left out: MESSENGER and BepiColombo end when they start to circle Mercury, and Dawn, OSIRIS-REx, Hayabusa2 and everything around Mars, the Moon and Earth is missing.
- Before 1972 the clock shows UTC as if its difference to dynamical time had been the same as in 1972. In 1950 it is off by about 13 seconds.
- Orbit lines of planets with moons follow the center of mass of the system.
- Saturn is turned by the radio period of the IAU model, its card shows the newer one from waves in the rings. Its bands are the same all around, so no difference can be seen.
- Vesta's axis wobbles by less than 0.001°, which is left out.
- Hyperion, Haumea and several asteroids are not round, but which way they point at a given time is unknown or not included. They are drawn as balls of the same volume, and their card says so.
- Of 1.5 million asteroids in the belt, the 20,000 brightest are shown, and of 17,000 trojans the 4,500 brightest. Asteroids that cross the orbit of Mars or come near Earth are missing except for the six with a name here, because close flybys need a finer calculation.
- Of centaurs and everything beyond Neptune, those are shown whose place should be known to within 15 million km (one standard deviation) between 1950 and 2100. JPL's list allows only an estimate of that. JPL Horizons gave the full uncertainty for a sample of 36 near that limit or on long orbits: 35 stay within it, one reaches 19.5 million km.
- The calculated motion of those dots leaves out relativity and the pull of large asteroids. In a sample of 216 places from 1950 to 2098, the largest distance from JPL Horizons is 111,000 km in the belt, 15,000 km beyond Neptune, 14,000 km for the trojans, and 181,000 km for the centaurs. Half of each group is within 14,000 km. Bodies that pass a giant planet do worse: in another sample, a centaur that came within 0.7 au of Jupiter in 2015 was 413,000 km off.
- Missing are the moons of asteroids and of the other dwarf planets, and moons for which JPL has no orbit. So are the thin, dark rings of Jupiter, Uranus and Neptune, and Saturn's faint D, F, G and E rings.
- The rings count only light that was scattered once. Light bouncing between ring particles, clumps of particles, and light from the planet on the rings are left out. Compared with Hubble's picture in green light every 200 km, the A and B rings are off by 1% in the middle and by 5 to 6% at most in 95% of the places, the C ring by 3% and 11%, the Cassini Division by 10% and 20% (`npm run data:rings` prints this). The rings are the same all around, as one star showed them on one day.
- How bright ring particles look from other angles than Hubble's follows a formula that fits Jupiter's moon Callisto and that Salo and French also use for ring particles, not a measurement of each ring.
- Maps are pictures of one time: clouds on Jupiter and volcanoes on Io have changed since. Most were made to show the ground, not to measure it: contrasts are often stronger than in reality, and shadows are part of the picture.
- No map is shown of Venus, Titan, Uranus and Neptune (their clouds or haze show hardly anything to the eye), of Deimos, Ida and Itokawa (the maps found are retouched by hand or cannot be checked against named places), and of Proteus, Pallas, Ryugu and Bennu (none found, or no rotation to go with it).
- Mars is put together from three sources, because none is right in everything. The contrast of the Viking mosaic was raised until dark regions looked black and blue, as NASA says itself, so it only gives the detail. How light each region of half a degree is comes from the albedo measured by Mars Global Surveyor, up to 65° north and south; toward the poles Viking's own contrast has to do. The tint comes from the true-color map of Tianwen-1, from the figure in its paper, because the license of the full data could not be found. The strength of its colors is adjusted until their average is the measured color of the whole disk, while white ice stays white.
- Phobos and Eros have the right length, width and height, but a smooth shape. Craters are only in the picture.
- Most maps of moons do not state how their values relate to light. They are read as even counts of light. Read as pictures for screens, Osiris on Ganymede would return half as much light again as it gets.
- Paul Schenk's maps of Tethys, Dione, Rhea and Iapetus are taken to count latitude by where the ground points. Their makers do not say so; it follows from comparing them with other maps.
- Miranda, Iapetus, Deimos, Proteus and Itokawa are gray, because no measurement of their color could be opened. Charon's color rests on two filters.
- The Moon's color is that of its near side.
- Earth's rotation follows the IAU model and stays within 0.4° of Horizons.
- The corona and chromosphere are brightened: in reality the corona is at least 250,000 times fainter than the disk. Their size is true. Sunspots and streamers are not shown.
- Night sides are brightened to 4.5% of full sunlight so that a whole globe can be seen. The menu turns this off.
- Earth has no clouds, seasons or city lights yet. Light scattered more than once in the air is left out.
- A pinch zooms the view and never enlarges the page, also on phones. Larger text needs the text size setting of the browser or the phone, and how well the layout follows has not been tested.
- Stars are fixed directions for J2000; their own motion is not included yet.
- The circle of a flash passes bodies above or below its plane too early on screen: for light from the Sun in 2026, Haumea by about 50 minutes and the Voyagers by more than four hours. The card counts with their true distance. What stands in the way of the light is ignored.
- Positions are geometric: where things are, not where they appear after the light's travel time.

## Rebuild the data

`npm run data:preview` draws the picture for link previews and the icon, with the development server running. For the rest, `npm run data:moons` first, then `data:ephemeris`, `data:constants`, `data:fixtures`, `data:images`, `data:rings`, `data:stars`, `data:swarm`. All download from the original sources. The first ephemeris build asks JPL Horizons for about 300 MB, one request at a time as JPL wants it, and keeps the answers in `.cache`. The maps are another 2 GB. `node scripts/build-images.ts mars io` builds only these.

## Credits

Everyone whose data, maps and software are used here, with licenses and what was changed: [`public/credits.txt`](public/credits.txt). The build puts that file beside the site, along with the license texts of three.js and of the typeface. `src/data/stars.bin` is adapted from the [HYG catalog](https://codeberg.org/astronexus/hyg) and shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
