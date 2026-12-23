# size-of-the-solar-system.fyi

The solar system at true scale, in the browser. A personal, non-commercial project.

**Rules:** true scale always. Nothing made up: every value, image and motion has a linked source. What is unknown is shown as unknown. Accuracy comes before effects.

## Run

Needs Node.js 24.

```sh
npm install
npm run dev -- --host   # also reachable from a phone in the same network
npm run check           # unit tests (positions and rotations against JPL Horizons, lines, camera, air, search), types and build in dist/
npx playwright install  # once, for the next line
npm run test:browser    # interactions in Chromium, Firefox and WebKit
```

## Status: prototype

The Sun, eight planets, five dwarf planets, 25 moons, 12 asteroids and the five probes leaving the solar system, from 1950 to 2100. Top, isometric and free camera, time control, light ride, search, pause menu with options. Pictures of the surface exist for Earth and the Moon; everything else is plain, in its measured brightness.

## How it works

- **Objects** (`src/bodies.ts`): one table. A new object needs a line there, its data in `scripts/`, and no other code.
- **Positions** (`src/ephemeris.ts`): JPL Horizons vectors, packed at build time in two ways. Most paths are Chebyshev pieces within 1 km of the samples. Moons that circle quickly are sums of waves in their orbital elements (`scripts/fourier.ts`): 150 years of Phobos fit in 1.3 KB and stay within 0.7 km. Outside the data the code refuses to answer; it never extrapolates.
- **Planets and moons** (`src/system.ts`): JPL gives the center of mass of a planet and its moons. The planet itself is placed opposite its moons, by their masses. That is why Pluto circles a point outside itself.
- **Flybys** (`scripts/tracks.ts`): JPL's Sun-centered probe paths were solved with older planet orbits, up to 13,600 km from today's. Close to a planet we use JPL's path around that planet, and fade the difference out over the 120 days before and after, or until JPL's own file changes to today's orbits.
- **Camera** (`src/camera.ts`): all coordinates are 64-bit and measured from the point in focus, so the GPU only sees small numbers. One formula covers orthographic and perspective views.
- **Depth** (`src/scene.ts`): logarithmic on both sides of the focus, from 1 km to hundreds of au in one pass.
- **Rotation** (`src/rotation.ts`): IAU model from NASA's `pck00011` kernel. Bodies without one are drawn as plain balls.
- **Sizes, masses, brightness** (`scripts/build-constants.ts`): NASA NAIF kernels, the JPL Small-Body Database and JPL's planet page. Where a newer measurement exists, it is taken from the paper named in the Wikipedia article (`ARTICLE`). Each value carries its source.
- **Free view** (`src/camera.ts`, `src/input.ts`): a drag turns the view around what the hand holds: the body in focus, or else the point of Earth's orbital plane under the pointer. A small cross marks it. Speed follows the distance to the nearest surface, and near a body the camera travels with it.
- **Air** (`src/air.ts`): Earth's haze is sunlight scattered once, from measured densities, at its true height of 100 km.
- **Sun** (`src/scene.ts`): measured darkening toward the edge, chromosphere up to 5,000 km, corona after Baumbach's eclipse average.
- **Brightness** (`src/scene.ts`): measured albedo is the brightness of the fully lit disk. A matte ball shows 2/3 of what its surface reflects, so the surface gets 3/2 of the albedo. Icy moons that throw back more than that are drawn pure white, and their card says so.
- **Orbits** (`src/paths.ts`, `src/scene.ts`): long dashes, with gaps at fixed moments of the orbit, so they stay in place at any zoom while the planet moves on. The path of a probe is a solid line. Lines get finer steps wherever the camera looks closely.
- **Search** (`src/search.ts`) and **menu** (`src/menu.ts`): options are kept in the browser's local storage, nothing is sent anywhere.
- **Facts** (`src/facts.ts`): the type requires a source for every value, and a test checks the links.

## Known limits

- Largest distance from JPL Horizons between 1950 and 2100: under 1.2 km for planets, dwarf planets, asteroids and probes, under 17 km for moons (most stay under 10). Exceptions: Europa 21 km, and Hyperion, whose orbit is so disturbed that it is off by up to 220 km (30 km on average).
- JPL's two Neptune solutions (DE441 and nep098) differ by up to about 2,100 km near 2100; we use DE441.
- JPL's own probe files jump where two solutions were joined: Pioneer 11 by up to 459,000 km (May 26, 1976), Pioneer 10 by up to 127,000 km (June 12, 1983), Voyager 1 by 64,000 km (January 1, 1981), New Horizons by 4,700 km and Voyager 2 by 610 km. For a few minutes around such a jump, position and speed mean nothing. The cards of the probes say so.
- Before 1972 the clock shows UTC as if its difference to dynamical time had been the same as in 1972. In 1950 it is off by about 13 seconds.
- Orbit lines of planets with moons follow the center of mass of the system.
- Saturn is turned by the radio period of the IAU model, its card shows the newer one from waves in the rings. Without a map, no difference can be seen.
- Ceres and Vesta are turned by up to 1.5° and 3.1° against JPL Horizons, which has newer spin rates than NASA's `pck00011`. This must be settled before they get surface pictures.
- Hyperion, Haumea and several asteroids are not round, but which way they point at a given time is unknown or not included. They are drawn as balls of the same volume, and their card says so.
- No clouds, rings or surface pictures yet beyond Earth and the Moon. Smaller moons and the other million asteroids are missing.
- Earth's rotation follows the IAU model and stays within 0.4° of Horizons.
- The corona and chromosphere are brightened: in reality the corona is at least 250,000 times fainter than the disk. Their size is true. Sunspots and streamers are not shown.
- Night sides are brightened to 4.5% of full sunlight so that a whole globe can be seen. The menu turns this off.
- Earth has no clouds, seasons or city lights yet. Light scattered more than once in the air is left out.
- A pinch zooms the view and never enlarges the page, also on phones. Larger text needs the text size setting of the browser or the phone, and how well the layout follows has not been tested.
- Stars are fixed directions for J2000; their own motion is not included yet.
- Positions are geometric: where things are, not where they appear after the light's travel time.

## Rebuild the data

`npm run data:ephemeris` first, then `data:constants`, `data:fixtures`, `data:images`, `data:stars`. All download from the original sources. The first ephemeris build asks JPL Horizons for about 75 MB, one request at a time as JPL wants it, and keeps the answers in `.cache`.

## Credits

NASA/JPL Horizons and NAIF, NASA Earth Observatory (Blue Marble), NASA Scientific Visualization Studio and LRO, E. Karkoschka's spectra of the giant planets and Titan via NMSU, JPL Small-Body Database, CIE. Atmosphere values from E. Bruneton and S. Hillaire. Drawn with [three.js](https://threejs.org) (MIT). Typeface: [Oxanium](https://github.com/sevmeyer/oxanium) under the SIL Open Font License. The build puts both license texts beside the site. `src/data/stars.bin` is adapted from the [HYG catalog](https://codeberg.org/astronexus/hyg) and shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
