# Rebuild the data

All data is part of the repository, so this is only needed to renew it. The only exception are the orbits of satellites: a workflow copies new ones to the server every day, see [how it works](how-it-works.md#new-orbits-every-day).

`npm run data:preview` draws the pictures for link previews and the README and the icons, with the development server running. For the rest, `npm run data:moons` first, then `data:ephemeris`, `data:constants`, `data:near`, `data:satellites`, `data:fixtures`, `data:shapes`, `data:images`, `data:rings`, `data:sky`, `data:stars`, `data:swarm`, `data:borders`, `data:flights`, `data:galaxy`, `data:clusters`, `data:center`, `data:hole`, `data:craft`. `data:catalog` comes after `data:stars`, because it looks for the same stars in other catalogs, `data:faint` after both, because it leaves out what is there already, `data:motion` after that, because it needs their distances, and `data:edge` after that. `data:lists` takes what it needs from the files of the stars, so it comes last. `data:faint` asks ESA's archive one question at a time, about an hour in all, and keeps the answers in `.cache`, too. `data:swarm` asks JPL Horizons how certain about 7,000 orbits are, one at a time, which takes more than an hour, and again only for what has changed since. `data:haze` comes after `data:constants`, because it is fitted to the colors there. All but `data:flights`, `data:haze` and `data:hole` download from the original sources. The first ephemeris build asks JPL Horizons for about 300 MB, one request at a time as JPL wants it, and keeps the answers in `.cache`. The maps are another 2.4 GB, the shapes 330 MB. `node scripts/build-images.ts mars io` builds only these.

`npm run data:shapes` also needs files whose server only lets people in, not scripts. Download them in a browser into `shape-src/`, which is not part of the repository:

- [Saturn's small moons](https://doi.org/10.26033/ewy3-jy61), unpacked: `shape-src/saturn_satellite_shape_models/data/janus_30k_plt.tab` and so on
- [Ida](https://doi.org/10.26033/g5e0-kh52), unpacked: `shape-src/ast-sat.thomas.shape-models_V1_0/data/243ida.tab`
- [Mimas](https://doi.org/10.26033/y8wv-r303): `shape-src/mimas_radius_g.tif`
- [Phoebe](https://doi.org/10.26033/3k3c-5713): `shape-src/phoebe_radius_g.tif`

`node scripts/build-shapes.ts vesta eros` builds only these, and does without that folder.

`npm run data:craft` needs one file of that kind, too, in the folder `craft-src/`. Without it, Mir stays as it is, and the others are built:

- [Mir Station with Soyuz and Progress docked](https://sketchfab.com/3d-models/mir-station-with-soyuz-and-progress-docked-bd6ac084ae5645848a67597b17665579) by tashtego, in the format GLB, which needs an account at Sketchfab: `craft-src/mir.glb`

`node scripts/build-craft.ts hubble goes` builds only these.

`npm run data:music` makes the music from the two albums as FLAC files in `audio-src/`, which is not part of the repository. It needs `ffmpeg` with `libfdk_aac`. Every track of an album gets the same gain, for -18 LUFS on average with peaks below -1.5 dBTP, and nothing is compressed. “Eternity” and its reprise are left out, because a voice in them reads from Carl Sagan's “Pale Blue Dot”, which the license of the music cannot cover.

`npm run trailer -- --out trailer.mp4` films the trailer. It starts the app itself, stops its clock and draws one picture after the other, so the film never stutters and always comes out the same. It needs `ffmpeg` with `libx264`, the browser from `npx playwright install chromium`, and “Light Years” as a FLAC file in `audio-src/`. `--height 2160` makes it in 4K, and `--stills 5,20.5` draws only the pictures at these seconds, into the folder given with `--out`. `--pictures ''` draws the still pictures instead, for wallpapers and articles. What is shown when is in [`scripts/trailer/`](../scripts/trailer/).

The stars, `stars.bin` and `stars.json`, and the constellations, `figures.json`, are shared under CC BY-SA 4.0. `distances.bin` comes from ESA and is for non-commercial use only, and so are the estimated sizes made with it, `estimates.json` and `catalog.json`, and everything about the stars for binoculars, `faint.json`, `faint-stars.json`, `edge.json`, `moments.json`, and the folder `faint/`, and the lists made of all of these, `lists.json` and `lists-count.json`. The two licenses do not mix, so the files stay apart and the browser joins them.

Some of it gets old. The ways of the ISS, Hubble, Tiangong, and GOES-19 end with the last measurement, which is December 27, 2026, for now, and that of Chandra with JPL's prediction in June 2027. The site goes on with the orbits that arrive every day, but those are a little less exact, and their file grows. Twice a year is enough: put the new date into [`scripts/near.ts`](../scripts/near.ts), then run `data:near`, `data:satellites`, and `data:fixtures`. GitHub stops the daily workflow after 60 days without any change in the repository, and “Enable workflow” on its page starts it again. The paths of active probes, new moons and the numbers of known objects can wait for a complete rebuild, once a year.
