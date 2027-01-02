# Size of the Solar System

**The solar system at true scale, in your browser. Nothing is enlarged, and every value has a source.**

[![Saturn and its rings in front of black space, with the words “At true scale, with a source for every value.”](public/preview.jpg)](https://size-of-the-solar-system.fyi)

**[Open the site](https://size-of-the-solar-system.fyi)** · [How it works](docs/how-it-works.md) · [Known limits](docs/known-limits.md) · [Report a mistake](https://github.com/luitpold-me/size-of-the-solar-system.fyi/issues/new/choose)

[![Checks](https://github.com/luitpold-me/size-of-the-solar-system.fyi/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/luitpold-me/size-of-the-solar-system.fyi/actions/workflows/checks.yml)

It started with The Expanse. While watching the series again, I noticed how hard it is to get a sense of how vast and empty our solar system is. So I wanted something that lets you feel it.

Zoom out far enough, and you see next to nothing. The planets are all there, they're just tiny, and space is mostly, well, space.

| ![The whole solar system from above at an angle. There are thin orbits and names, and no planet is large enough to see](docs/pictures/solar-system.jpg) | ![The night side of Earth with the lights of its cities, and the Milky Way behind it](docs/pictures/earth-at-night.jpg) |
|:---:|:---:|
| All planets are in here, each far smaller than a pixel | Earth at night, with its city lights from NASA |
| ![Neptune with its rings, and the path of Voyager 2](docs/pictures/voyager-2-at-neptune.jpg) | ![The Milky Way from outside, with thousands of dots around the Sun](docs/pictures/milky-way.jpg) |
| Voyager 2 at Neptune in August 1989 | The Milky Way: each dot was measured, the glow is a model |

## What you can do

- **Go anywhere**, from the craters of [Phobos](https://size-of-the-solar-system.fyi/phobos/) to the whole [Milky Way](https://size-of-the-solar-system.fyi/milky-way/), without a break in between.
- **Look through everything there is**, like moons by their size, the nearest stars, stars with planets, or how far away the spacecraft are today. The disks in these lists are at true scale, too.
- **Pick any day** between 1950 and 2100. Planets, moons, and spacecraft are where they were then, or where NASA expects them to be.
- **Wait a million years** and watch the [stars move](https://size-of-the-solar-system.fyi/stars-over-time/), the constellations fall apart, and Gliese 710 pass the Sun.
- **[Plan a route](https://size-of-the-solar-system.fyi/route/)** between any two places, and see how long it takes to walk to Uranus, or to ride a motorbike to the nearest star.
- **Ride along with sunlight** at its true speed. It needs about four hours to reach Neptune, but you may fast-forward.
- **Follow 28 spacecraft** and be there for their flybys, like [Voyager 2](https://size-of-the-solar-system.fyi/voyager-2/) at Neptune. See 24 of them up close, a few meters away.
- **Pull a [constellation](https://size-of-the-solar-system.fyi/orion/) apart** and see how far its stars are from each other.
- **Line up the [planets and Pluto side by side](https://size-of-the-solar-system.fyi/sizes/).** It's the only view without true distances, and it says so.
- **Take a tour**, or start with the flight from the Sun to Pluto.

It works on phones, by keyboard, and after the first visit even without a connection. It speaks English, German, and Vietnamese. There are no ads, no accounts, and no trackers.

## What's in it

| What | How many |
|---|---|
| Planets and dwarf planets | 8 and 5, and 4 likely ones: Quaoar, Gonggong, Orcus, and Sedna |
| Moons | 460, all that NASA's JPL has orbits for around the planets and Pluto |
| Spacecraft | 28, and one of them is a Tesla Roadster |
| Satellites around Earth | All that work, about 17,000, as dots where they are today |
| Asteroids and other small bodies | 15 up close, and 28,001 as dots |
| Stars | 8,989 in space, 193 of them with a measured size and 6,850 with an estimated one, and 282,955 more, nearly all within reach of binoculars |
| Constellations | All 88 |
| Star clusters | 15 with a name, like the Pleiades |
| Milky Way | 7,204 stars, clusters, and star-forming regions, seven spiral arms, and 23 stars around the black hole in the center |

## Two rules

1. **True scale, always.** You can't enlarge the planets, not even as an option.
2. **Nothing made up.** Every value, image, and motion has a source you can open. What nobody knows is shown as unknown, and what has no data for a day is not shown. There are three exceptions. The dust that passes by as you move is an effect to make motion visible, and you can turn it off. The stone that you can let go of at a Lagrange point is only calculated, and its card says so. And millions of years away, the places of stars are calculated from how they move today, and the view says so all the time.

Tests compare the positions with [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/). The planets stay within 1.2 km of it. How far everything else can be off is written down under [known limits](docs/known-limits.md).

## Run it yourself

You need [Node.js](https://nodejs.org) 24. All data is part of the repository, so there are no keys and no server to set up.

```sh
git clone https://github.com/luitpold-me/size-of-the-solar-system.fyi.git
cd size-of-the-solar-system.fyi
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev -- --host` | Also lets a phone in the same network open it |
| `npm run check` | Types, unit tests, and the build in `dist/` |
| `npm run test:browser` | Tests in Chromium, Firefox, and WebKit. Needs `npx playwright install` once |

It's written in TypeScript with [three.js](https://threejs.org) and [Vite](https://vite.dev), without a framework. More to read:

- [How it works](docs/how-it-works.md): how each part is calculated and drawn, and where its code is
- [Known limits](docs/known-limits.md): what is missing or not exact, and by how much
- [Roadmap](docs/roadmap.md): what may come next, and what will not
- [Rebuild the data](docs/data.md): from the original sources

## What inspired it

These made me start this project in the first place:

- **[Travel from the Sun to Jupiter at the Speed of Light](https://youtu.be/2BmXK1eRo0Q)**, a video by [razvan524](https://www.youtube.com/@razvan524)
- **[Pale Blue Dot](https://www.youtube.com/watch?v=wupToqz1e2g)** by Carl Sagan, on [carlsagandotcom](https://www.youtube.com/@carlsagandotcom)
- **[alpha-Centauri](https://de.wikipedia.org/wiki/Alpha-Centauri)**, the German TV series in which [Harald Lesch](https://en.wikipedia.org/wiki/Harald_Lesch) explains physics and space, about 15 minutes at a time
- **[Universe Sandbox](https://en.wikipedia.org/wiki/Universe_Sandbox)** by Giant Army ([on Steam](https://store.steampowered.com/app/230290/Universe_Sandbox/)), which I last played on June 7, 2024
- **[I Fast-Forwarded the Stars 2 Million Years](https://www.youtube.com/watch?v=9_ZcoRae1kk)**, a video by [Epic Spaceman](https://www.youtube.com/@EpicSpaceman)
- **Star Trek and The Expanse.** I'm a Trekkie who's watched every series and movie several times. I've also read every Expanse novel, and watched that series several times, too.

## Feedback

Something is wrong, broken, or missing? [Tell me](https://github.com/luitpold-me/size-of-the-solar-system.fyi/issues/new/choose), or write to hi@lui.vn. If a value is wrong, please add a source for the right one. The site has the same forms in its menu and on every card, with your view already filled in.

## Who made it

[Luit](https://luitpold.me) had the idea, set the rules, and made the decisions. [Claude](https://claude.com), an AI model by Anthropic, wrote the code, designed what you see, searched the papers for the values, and tested the result against NASA's data. It's a personal, non-commercial project.

## License and credits

The code is under the [MIT license](LICENSE). What comes from others isn't, and neither is what's made from it: `src/data/`, `src/textures/`, `tests/fixtures/`, `docs/pictures/`, `public/previews/`, `public/preview.jpg`, `public/music/`, the numbers and tables from papers in `scripts/`, and the typefaces. Those stay under the terms of their makers: some are CC BY-SA 4.0, some are for non-commercial use only, and one has all rights reserved.

- [Credits](public/credits.txt) for data, maps, and software, with their licenses and what was changed
- [Data files](src/data/README.md) with special terms
- [Music](CREDITS.md) by Stellardrone and Chris Zabriskie, under CC BY 4.0

NASA, JPL, ESA, and everyone else named there don't endorse this project.
