# CLAUDE.md

The solar system at true scale, in the browser. TypeScript, Vite and three.js, no framework, no server. Personal and
non-commercial. `docs/how-it-works.md` explains how each part works, and `docs/known-limits.md` lists what is missing
or not exact. Before changing anything, read the parts of both that cover it. `README.md` is for visitors and stays short.

## Rules that outrank everything else

1. **True scale, always.** Nothing is enlarged, not even as an option. The only exception is the view with the planets
   side by side: sizes are true there, distances and light are not, and it says so for as long as it is open.
2. **Nothing is made up.** Every value, picture and motion has a source that the visitor can open. No source, no
   feature. What is unknown is shown as unknown; the code refuses dates without data and never extrapolates. There are
   three exceptions, all decisions of the owner. The dust that passes by while the view moves (`src/dust.ts`) is not
   real: the settings say so, and can turn it off. The stone that somebody lets go of at a Lagrange point
   (`src/stone.ts`) is only calculated, and so is the teapot: their card says so for as long as they are there. And
   outside of 1950 to 2100, the places of stars are calculated from their measured speeds, up to five million years
   away: the view says so for as long as it shows that.
3. **Accuracy comes before effects.** A visual aid (brighter night sides, plain gray instead of a missing map) is
   allowed only if the card of the object says so.

## Commands

```sh
npm run dev -- --host   # often already running on port 5173: check before starting another
npm run check           # types, unit tests and build. Must pass before every commit
npm run test:browser    # interactions in real browsers, needs `npx playwright install` once
```

Every push also runs the browser tests on GitHub, in all three engines at once (`.github/workflows/browsers.yml`). Tests
that need a smooth picture carry the tag `@local` and only run on a computer with a graphics card.

`npm run data:*` rebuilds the data from its sources. Generated, never edited by hand: `src/data/*.json`,
`src/data/*.bin`, `src/textures/*`, `tests/fixtures/*.json`, `public/preview.jpg`, `public/icon.png`,
`docs/pictures/*`.

## Data

- Everything is part of the repository but the orbits of satellites. `.github/workflows/satellites.yml` copies new ones
  to `live/` on the server every day, with a single request to CelesTrak, which blocks who asks for more. The site has
  to work without that folder.
- **JPL Horizons gets one request at a time.** All access goes through `scripts/horizons.ts`, which holds a lock and
  caches every answer in `.cache`. Never call it any other way, and never from parallel agents.
- Tests compare with JPL answers the fits have not seen. If one fails, find out why. Raising a limit needs a reason in
  the test and a line in `docs/known-limits.md`.
- Where sources disagree, take the newer measurement, and say which one it is.
- Licenses decide what can be used: NASA and USGS are free with credit, non-commercial ones are fine, everything else
  needs a question first. Credits go into `public/credits.txt` and the Sources panel (`src/facts.ts`).

## Code

- A new object is a line in `src/bodies.ts` plus its data in `scripts/`. If it needs an `if` elsewhere, look for the
  missing property instead.
- Positions are 64-bit, in km from the Sun, and become 32-bit only relative to the point in focus. Anything else
  jitters at true scale.
- Work per frame counts: no allocations in inner loops, nothing for what is off screen, no layout reads outside
  `measure()`. Phones are the target.
- Comments explain a why that the code cannot say, in plain English. No history; that belongs in the commit.
- Visible text is American English, short, in sentence case, and calm. New visible texts need an entry in `src/de.ts`
  and in `src/vi.ts`. Units are metric, US units are a setting.
- Must work in current Chromium, Firefox and Safari, on phones from 360 px width, by keyboard, and with reduced motion.
- No trackers, no requests to other servers. Stored in the browser are only the settings, whether the first flight was
  seen, and the files of the site itself, so that it works without a connection.

## Working here

Sessions follow `.claude/session-starter.md`: when to ask, when to split work between agents, how to verify, and how
the independent review runs.
