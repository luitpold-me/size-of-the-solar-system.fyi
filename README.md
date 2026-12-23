# size-of-the-solar-system.fyi

The solar system at true scale, in the browser. A personal, non-commercial project.

**Rules:** true scale always. Nothing made up: every value, image and motion has a linked source. What is unknown is shown as unknown. Accuracy comes before effects.

## Run

```sh
npm install
npm run dev -- --host   # also reachable from a phone in the same network
npm test                # checks positions and rotations against JPL Horizons, plus camera, air and search
npm run build           # static site in dist/
```

## Status: prototype

Sun, Earth, Moon, Neptune and Voyager 1, from 1950 to 2100. Top, isometric and free camera, time control, light ride, search, pause menu with options.

## How it works

- **Positions** (`src/ephemeris.ts`): JPL Horizons vectors, packed at build time as Chebyshev segments within 1 km of the samples. Outside the data the code refuses to answer; it never extrapolates.
- **Camera** (`src/camera.ts`): all coordinates are 64-bit and measured from the point in focus, so the GPU only sees small numbers. One formula covers orthographic and perspective views.
- **Depth** (`src/scene.ts`): logarithmic on both sides of the focus, from 1 km to hundreds of au in one pass.
- **Rotation** (`src/rotation.ts`): IAU model from NASA's `pck00011` kernel.
- **Free flight** (`src/camera.ts`): the eye is the fixed point. Speed follows the distance to the nearest surface, and near a body the camera travels with it.
- **Air** (`src/air.ts`): Earth's haze is sunlight scattered once, from measured densities, at its true height of 100 km.
- **Sun** (`src/scene.ts`): measured darkening toward the edge, chromosphere up to 5,000 km, corona after Baumbach's eclipse average.
- **Orbits** (`src/scene.ts`, `src/paths.ts`): dashed, with gaps at fixed moments of the orbit, so they stay in place at any zoom while the planet moves on. The path of a probe is a solid line.
- **Search** (`src/search.ts`) and **menu** (`src/menu.ts`): options are kept in the browser's local storage, nothing is sent anywhere.
- **Facts** (`src/facts.ts`): the type requires a source for every value, and a test checks the links.

## Known limits

- Neptune sits at the center of mass of its system, about 75 km from the planet's center, until Triton is added. JPL's two Neptune solutions (DE441 and nep098) also differ by up to about 2,100 km near 2100; we use DE441.
- Earth's rotation follows the IAU model and stays within 0.4° of Horizons.
- The corona and chromosphere are brightened: in reality the corona is at least 250,000 times fainter than the disk. Their size is true. Sunspots and streamers are not shown.
- Night sides are brightened to 4.5% of full sunlight so that a whole globe can be seen. The menu turns this off.
- Earth has no clouds, seasons or city lights yet. Light scattered more than once in the air is left out.
- Stars are fixed directions for J2000; their own motion is not included yet.
- Positions are geometric: where things are, not where they appear after the light's travel time.

## Rebuild the data

`npm run data:constants`, `data:ephemeris`, `data:fixtures`, `data:images`, `data:stars`. All download from the original sources.

## Credits

NASA/JPL Horizons and NAIF, NASA Blue Marble, NASA Scientific Visualization Studio and LRO, E. Karkoschka's Neptune spectrum via NMSU, CIE. Atmosphere values from E. Bruneton and S. Hillaire. Typeface: [Oxanium](https://github.com/sevmeyer/oxanium) under the SIL Open Font License. `public/data/stars.bin` is adapted from the [HYG catalog](https://github.com/astronexus/HYG-Database) and shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
