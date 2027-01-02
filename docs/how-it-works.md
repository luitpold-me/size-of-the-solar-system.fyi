# How it works

How each part is calculated and drawn, and where its code is. What is missing or not exact is listed under [known limits](known-limits.md). The outline button of GitHub, above the text, lists all topics.

## What is shown

The Sun, eight planets, five dwarf planets, four objects that likely are dwarf planets too, 460 moons, 14 asteroids, the icy body Arrokoth, 28 spacecraft, and 28,001 smaller objects of the asteroid belt and beyond as dots, from 1950 to 2100. The moons are all that JPL has orbits for around the planets and Pluto. Nobody has measured the size of 383 of them: the outer 375 are dots, too, and eight only have a marker. The spacecraft are the five probes leaving the solar system, the James Webb telescope, Cassini, Galileo, Juno, Ulysses, Parker Solar Probe and others, each from its launch to the end of JPL's data, and the Tesla Roadster. Around Earth are the ISS, Hubble, Tiangong, Mir, GOES-19, and Chandra. Twenty-four of the spacecraft can be seen up close, the others are points. All other active satellites, about 17,000, can be switched on as dots. What nobody can see has a faint outline: the magnetic fields of six planets, the heliosphere and the Oort cloud, and so has the edge of this map. Where nothing is, ten crosses mark the Lagrange points of Earth and the Moon and of the Sun and Earth. Around all that are 8,989 stars, most of which the naked eye sees, 282,955 more within reach of binoculars, 15 star clusters, and the Milky Way. Top, tilted and free view, a ruler of sizes along the lower edge, the planets side by side, a first flight from the Sun to Pluto, travel through ten million years among the stars, six guided tours, the flybys of every probe as buttons, time control, light ride, flashes of light, search, links to any view, sounds, a menu with settings. Saturn has its main rings, and Jupiter, Uranus and Neptune have their 4, 13 and 5 faint ones, brightened. Surface maps of 32 bodies ([`src/data/maps.json`](../src/data/maps.json)). Titan and Venus look as their haze and clouds scatter light. The others are plain, in their measured brightness and color.

## Data and positions

### Objects

[`src/bodies.ts`](../src/bodies.ts)

One table. A new object needs a line there, its data in `scripts/`, and no other code.

### Dwarf planets

The five that the IAU recognizes are called "Dwarf planet". Another object beyond Neptune gets a name and a card as "Likely dwarf planet" if all of this is true:

- Its diameter has been measured, and not guessed from its brightness.
- By the newest measurement, it is at least 900 km. At [about that size](https://web.gps.caltech.edu/~mbrown/dps.html), even a rocky body should have pulled itself round. Smaller ones may be round if they are icy enough, but experts disagree about them.
- Its place is known to within 15 million km between 1950 and 2100, by JPL's full uncertainty (one standard deviation).

The card says that the IAU has not recognized it, and how certain its size is. Four objects meet this: [Gonggong](https://arxiv.org/abs/1903.05439) (1,230 ± 50 km), [Quaoar](https://arxiv.org/abs/2610.30494) (about 1,116 km), [Sedna](https://arxiv.org/abs/1204.0899) (995 ± 80 km), and [Orcus](https://arxiv.org/abs/1801.07221) (910 km, +50 or −40). Sedna and Orcus could be a little below the limit within these errors. The measured value counts.

### Facts

[`src/facts.ts`](../src/facts.ts)

The type requires a source for every value, and a test checks the links.

### Positions

[`src/ephemeris.ts`](../src/ephemeris.ts)

JPL Horizons vectors, packed at build time in three ways. Most paths are Chebyshev pieces within 1 km of the samples. Moons that circle quickly are sums of waves in their orbital elements ([`scripts/fourier.ts`](../scripts/fourier.ts)): 150 years of Phobos fit in 1.3 KB and stay within 0.7 km. The waves are found in samples at three different steps, because with two, a quick wave can pass for a slow one, and the result is right at the samples and wrong between them. Moons far from their planet are disturbed by the Sun so much that neither works well. For them the file holds a state every few years, fitted to JPL's path, and the browser follows gravity from there ([`src/fall.ts`](../src/fall.ts)): the planet and its flat shape, the Sun and the other giant planets. Outside the data the code refuses to answer; it never extrapolates. The card of an object that is missing on a date says why, and leads to a date when it is there.

One path is changed on purpose. JPL's orbit of Arrokoth rests on telescopes that watched it from 2014 to August 2018, and leaves out what New Horizons found when it came by. There, on January 1, 2019, it is 21,700 km too far out, and the probe would pass 25 minutes late. NASA's reconstruction of the flight has the place where the probe met it, and a speed that goes with it. The orbit is led through them, and how the difference grows follows from the pull of the Sun ([`scripts/tracks.ts`](../scripts/tracks.ts)). Between 2015 and 2019, that agrees with the reconstruction within 5 km, and in 1950 and 2100 with a full calculation with all planets within 1,000 km.

Another path goes on with a second source. JPL has the path of Hera that ESA made on November 2, 2026. It ends on January 12, 2027, and what comes after November 1 is a prediction that drifts away from Didymos: in the middle of December, it is 28 to 36 km from there. ESA wrote on December 21, 2026, that Hera [flies between 25 and 13 km](https://www.esa.int/articles/about-us/directorates/operations/space-safety/hera/hera-asteroid-mission-versus-boulders-what-next) from it. ESA's plan of September 2026 is older, but fits that better, with 10 to 23 km, and goes on until April 30, 2027. So it takes over from November 2 to 4, between two engine burns, when both are 2.2 to 2.7 km apart. The plan is a file for NASA's SPICE, and [`scripts/spk.ts`](../scripts/spk.ts) reads it.

JPL calculates the paths of small bodies only from December 1599 to 2500. That is enough for all but Sedna, which needs about 11,400 years for one orbit. Its places are JPL's like all others, but its orbit line goes on where they end: along the ellipse that JPL gives for January 1, 2025, around the center of mass of the solar system ([`src/paths.ts`](../src/paths.ts)). Both meet within 0.01 AU, on an orbit that reaches 937 AU. The ellipse is only for the line, and the code still gives no place outside JPL's data. The time for one orbit on the card is from this ellipse, too. Around the Sun alone, JPL's numbers for the same orbit swing between about 10,500 and 13,000 years, because Jupiter pulls the Sun around.

### Planets and moons

[`src/system.ts`](../src/system.ts)

JPL gives the center of mass of a planet and its moons. The planet itself is placed opposite its moons, by their masses. That is why Pluto circles a point outside itself. It has a small orbit line around that point, and Charon's line is counted from there, too: both are the same JPL orbit, divided by their masses. Every planet or dwarf planet whose point lies outside of it gets this if its moons are here, and that is only Pluto. Orcus circles such a point, too, but Vanth is missing, so it stands on the point itself, and its card says so.

### Small moons

[`src/small-moons.ts`](../src/small-moons.ts), [`src/data/moons.json`](../src/data/moons.json)

A moon without a measured size is a dot at its true place. It opens its card like any other object. The dots appear when their orbits are wide enough on the screen, and go when the camera is so close to the planet that they would look like stars.

### Asteroid belt, trojans, Kuiper belt, centaurs

[`scripts/build-swarm.ts`](../scripts/build-swarm.ts), [`src/swarm.ts`](../src/swarm.ts), [`src/swarm-worker.ts`](../src/swarm-worker.ts)

28,001 real objects as dots. The planets pull on them: within 75 years, a plain ellipse would be wrong by more than 43 million km for half of the belt, and by more than 330 million km for one in twenty. So the file holds only JPL's orbits for one day, and the browser calculates the rest in a second thread: exact ellipses, and every 60 days a pull by all planets (Wisdom and Holman 1991). Between two such steps the graphics card follows the ellipse. The build compares every single orbit with a finer calculation over all 150 years and leaves out what strays by more than 1 million km. It also asks JPL Horizons how certain each orbit of a centaur or beyond Neptune is, and [leaves out](known-limits.md#asteroids-and-other-small-objects) what is not known well enough. The tests compare a sample with JPL Horizons. The more dots share a place on the screen, the less light each one gets, and close to a planet or moon they are hidden, because they would look like stars there. Each dot is far larger than what it stands for, so they also get faint when the whole system is in view: that space is empty.

### Spacecraft

[`scripts/tracks.ts`](../scripts/tracks.ts)

Those that went on to circle a planet have a path in two parts, around the Sun and then around the planet, because only the second keeps close to a planet with few numbers. The later part counts where both exist. Only the probes leaving the solar system are named in the wide view; the others appear when the camera is among the inner planets, or at the planet they circle.

### Flybys

[`scripts/tracks.ts`](../scripts/tracks.ts)

JPL's Sun-centered probe paths were solved with older planet orbits, up to 13,600 km from today's. Close to a planet we use JPL's path around that planet, and fade the difference out over the 120 days before and after, or until JPL's own file changes to today's orbits.

### Around Earth

[`scripts/build-near.ts`](../scripts/build-near.ts), [`src/sets.ts`](../src/sets.ts), [`src/teme.ts`](../src/teme.ts), [`src/orbits.ts`](../src/orbits.ts)

The ISS goes around Earth 16 times a day, for 28 years by now. As pieces of a curve, that would take tens of megabytes. So the file holds what the US Space Force publishes for every satellite: a row of orbits, each good for a few days. A model called SGP4, which knows how flat Earth is and how thin air slows things down, leads from one to the next. The browser calculates it with [satellite.js](https://github.com/shashwatak/satellite-js), whose version of the model comes from Vallado et al. 2006. The published orbits are not used themselves. JPL Horizons has the ways of these six, partly rebuilt from better data, so the script fits orbits of its own to JPL's positions, for as long a time each as stays close to them: 8,666 orbits in 160 KB. The orbits of SGP4 count from the equator and spring point of their day. The browser turns them to the axes of everything else, to within 2 m at the height of the ISS.

Air and engines change their way all the time. So a place is shown for two weeks after the last measurement, and the card says how far off that has been in the past. That was measured by starting from every third day since the launch as if it were the last one. After that, only the orbit of the ISS, Hubble, and Tiangong is shown for half a year. It goes on turning at the same pace. Then nothing is left to say.

JPL's ways have flaws of their own. Between two published orbits, some of them slide from one to the other for hours, often after engines have fired, on a way that nothing could fly. Where a position does not lead to the next one by gravity, it is left out, and the orbits before and after meet in the middle. If more than three days are missing, nothing is shown in between.

### Satellites

[`scripts/build-satellites.ts`](../scripts/build-satellites.ts), [`src/satellites.ts`](../src/satellites.ts), [`src/satellite-worker.ts`](../src/satellite-worker.ts), [`src/set-files.ts`](../src/set-files.ts)

A button beside Earth's name, or the layers, shows every other active satellite as a dot at its place. Their orbits come from CelesTrak, which passes on what the US Space Force measures. A second thread calculates all of them with the same model, every five minutes of time on the clock. In between, the graphics card follows an ellipse, like for the asteroids. That is good to 0.3 km. A tap gives a dot its name, its card, and its orbit. The list loads when somebody first wants to see it. The search has a line that switches the dots on, and finds each by its name or number once the list is there, so that they can be reached without a pointer.

The dots are there from two days before the list was made to two weeks after, and each no longer than two weeks after it was measured, or until it burns up. For any other date, there are only numbers: how many tracked objects circled Earth on the first day of each month since 1957. They are counted in today's catalog, so what was only found later counts for earlier, too. CelesTrak dates a fragment by the launch of what it was once a part of. When it came off is in the catalog of Jonathan McDowell. When time runs faster than 10 minutes per second, the dots are hidden, because nobody could follow them.

### New orbits every day

[`.github/workflows/satellites.yml`](../.github/workflows/satellites.yml)

This is the only data that does not come with a version of the site. Once a day, a workflow asks CelesTrak for its list of active satellites, one request for all of it, and checks it: enough satellites, fresh orbits, none of them through the ground, and an ISS at a height where it can be. A few odd lines are left out, and with more of them the whole list is. Then it copies two files to the folder `live/` on the server. Before, it gets the file of the day before over the same connection, because the host does not let the machines of GitHub read the site itself. One has all satellites, and the other one the orbits of the ISS, Hubble, Tiangong, and GOES-19 since the last version of the site, and those of Chandra, for which the site has JPL's own prediction until June 2027, from then on. The browser asks only our own server. If the workflow fails, the files of the day before stay. If there are none, or they are older than those of the version, the site uses its own. Either way, two weeks after the last measurement, nothing is shown that nobody knows.

### Moments of a flight

[`src/moments.ts`](../src/moments.ts)

One table of what each probe passed, where it arrived and how it ended. A date there only has to be right to within an hour: the browser finds the exact moment and distance on JPL's path. All other dates are from Wikipedia, and the landing of Huygens from ESA, always in the time at the probe. JPL’s paths of MESSENGER, Galileo and DART end five hours, one hour and one minute before the event, so these entries say how long before they are. A button goes to a few seconds before the moment, waits for the camera, runs through it at a pace that depends on the speed of the probe and the size of the view, and ends in real time. Tests compare 47 distances and all arrivals, falls and landings with published ones.

### Route planner

[`src/route.ts`](../src/route.ts), [`src/paces.ts`](../src/paces.ts), [`src/fit.ts`](../src/fit.ts)

One sentence says how long the way from one thing to another takes, and its underlined words are the controls. The way is the straight line between the two places at the moment on the clock, divided by one of six speeds, as if everything stood still meanwhile. The panel with all speeds says so. Like everywhere on the site, distances count from middle to middle, and for what circles Earth just above the ground, from the ground. How many Earths would fit in between counts from surface to surface. A distance to a star has about as many digits as its error allows, as on its card, and the time has no more than that.

The line hardly ever meets the orbit of a planet, but passes above or below it. What is named on the way is where it comes as close to the Sun as the orbit is in that direction. If the Sun stands in the way, or the planet that one of the ends circles, a line says so.

Closest and farthest are searched from today to the last day for which both have data, at the latest December 31, 2099. First in steps of up to ten days, and shorter ones for spacecraft, with a parabola through each three of them to see whether the best can lie in between, and then to about a minute. Moons are too quick for such steps, so their planets come first, and the moons are followed only around the dates when they can still decide. That gets about 4 ms of each frame until it is done, on a phone for up to a few seconds. There is no such search for other stars, which hardly move in a lifetime, unless they circle each other. Satellites have places for the next two weeks only. And a planet and its moon, or two moons of the same planet, get no dates if one of them needs less than three weeks for an orbit, because they go through all there is within days. Tests compare it with a plain search in small steps.

Below the sentence, a line goes from the closest distance to the farthest, and three places on it lead to these dates and back: closest, today, and farthest. Today keeps its mark and its word when the date is another one, and the yellow mark is the date on the clock. The line is no slider, because between two dates the distance goes up and down many times. In a low window, the three places are words without a line. On a wide screen, all of this is in the panel. On a phone, each of the four parts of the sentence has a line of its own, so that another choice moves nothing.

The view turns until the whole way can be seen, rising to the right on wide screens and upward on narrow ones, and then goes as close as both ends still fit. As long as nobody moves it, it follows them, and a link says whether that is so. On a wide screen, the ruler becomes the way itself, with a mark to drag along it. The button there goes all the way in 15 seconds, however long it is.

### The next good launch

[`src/transfer.ts`](../src/transfer.ts)

Under the speeds of a way from Earth to a planet, a dwarf planet, or an asteroid is also the next launch that would need little speed: one push at Earth, then around the Sun without engines, straight to where the goal will be. `npm run data:flights` finds the dates: it tries a launch every few days from 1950 to 2100 with 90 flight times, solves each as Lambert's problem between two of JPL's positions, and keeps the best of every launch window. Where a short and a long flight need nearly the same speed (2%), it keeps the short one. The browser gets only the two dates. Tests compare the method with what real probes did between two maneuvers, and the launches to Mars with the published windows; Venus Express really left on the day found, November 9, 2005. The line and the dot of such a flight are in the color of the interface, because no probe is there.

### Rotation

[`src/rotation.ts`](../src/rotation.ts)

IAU model from NASA's `pck00011` kernel, and the files of the missions that were there for Ceres, Vesta, Lutetia, Bennu, Ryugu and Itokawa. Pallas, Juno, Hygiea, Kleopatra and Psyche turn as the makers of their shapes found. The axes of Daphnis, Methone, Pallene and Aegaeon are from Cassini's files. In `pck00011`, and so at JPL Horizons, a turn of Phoebe takes 1.2 seconds too long. In 2017 it passed in front of a star, and its outline showed that it had turned 156° farther than that. The numbers here are from the paper about it. Itokawa's longitudes begin at 0° in the same file, which nobody measured. Both teams that worked out its shape got 130 to 138°, and only with these does Hayabusa's own path on the day of its first landing lead to the side where it landed. NASA's file for Psyche has the axis of the shape of 2021, but still begins its longitudes where the shape of 2017 did, 4° off from where the paper about the new shape says that Earth stood above it. So the numbers come from the paper. Those of Pallas were compared with 59 light curves from 1951 to 1986: no other angle or period fits them better. Whether the shape is mirrored cannot be seen in them, that rests on the telescope pictures of its makers. The tests compare Juno, Kleopatra and Lutetia with nights of light measured on Earth, too: their shapes, turned as here, dim and brighten as telescopes saw. DAMIT publishes a rotation in two forms. For Juno and Kleopatra they are 25° and 49° apart, because one of them rounds its starting day to 0.1 days. The other one is used here, and it is the one that fits the light. The shape of Arrokoth and its rotation come together in NASA's files. Drawn from where New Horizons was on January 1, 2019, at 5:26:54 UTC, its outline covers 98% of the one in the best picture, but only 90 to 93% if it is mirrored, upside down or turned by 20°. Longitudes of Lutetia's shape begin 165° beside those of the rotation in ESA's `pck` file, as its `fk` file says. The light agrees.

Haumea is too far away for a map or a shape, but its light repeats every 3.915341 hours, because it is an egg. Its axis follows from the orbits of its moons. Three papers say how far it had turned at some moment: when it covered a star in 2017, in March 2025, and in May 2026, as calculated from its light in 2022. Carried back to the year 2000, they agree within 13°, and the mean of them is used. They are not fully independent: the last two both rest on light curves by the same team, and the last one does not say on which side of its brightest moment Haumea was. Only one side goes with the others. Which of the two ends is which does not matter for an egg.

The models of many small moons drift: Pan would look away from Saturn after a few decades, although it always faces it. Those moons take only the axis from the model and are turned by their position. Telesto, Methone, Pallene and Aegaeon drift little, but swing along their orbits, so they are among them. With that, Saturn's small moons face where Cassini's files say, see [`known-limits.md`](known-limits.md). Bodies without a model are drawn as plain balls. The exception is Hyperion, whose shape is measured, but not where it points: it stands still, and its card says so first.

### Sizes, masses, brightness

[`scripts/build-constants.ts`](../scripts/build-constants.ts)

NASA NAIF kernels, the JPL Small-Body Database and JPL's planet page. Where a newer measurement exists, it is taken from the paper named in the Wikipedia article (`ARTICLE`). For Quaoar, Gonggong, Orcus, and Sedna, the values were checked in the papers themselves, and the card leads there. Masses calculated from an assumed density are left out. Each value carries its source.

## Drawing the solar system

### Camera

[`src/camera.ts`](../src/camera.ts)

All coordinates are 64-bit and measured from the point in focus, so the GPU only sees small numbers. One formula covers orthographic and perspective views. The top view looks down on Earth's orbit. Between 4,000 and 25,000 light-years it turns by about 60°, until it looks down on the disk of the galaxy, which lies tilted to that orbit. The card of the Milky Way says so.

### Depth

[`src/scene.ts`](../src/scene.ts)

Logarithmic on both sides of the focus, from 1 km to several light-years in one pass.

### Brightness

[`src/scene.ts`](../src/scene.ts)

Measured albedo is the brightness of the fully lit disk. A matte ball shows 2/3 of what its surface reflects, so the surface gets 3/2 of the albedo. Icy moons throw back more than that. They are drawn as bright as the screen allows, or, with a map, dark enough to keep its detail, and their card says so.

### Color

[`scripts/colors.ts`](../scripts/colors.ts), [`scripts/color.ts`](../scripts/color.ts)

Published spectra, filter measurements or color indices of the whole body, turned into what the eye would see with the CIE 1931 observer. Sunlight itself is white.

### Shapes

[`scripts/build-shapes.ts`](../scripts/build-shapes.ts), [`src/surface.ts`](../src/surface.ts), [`src/shapes.ts`](../src/shapes.ts), [`src/scene.ts`](../src/scene.ts)

Vesta, Lutetia, Arrokoth, Ida, Phobos, Deimos, Eros, Itokawa, Ryugu, Bennu, Mimas, Phoebe, Hyperion, Nix, and ten small moons of Saturn have the surface that spacecraft measured, Pallas, Juno, Hygiea, Kleopatra and Psyche the one that was worked out from Earth. The sources are NASA's NAIF, its Planetary Data System for Ida and the moons of Saturn, ESA's SPICE Service for Lutetia, figshare for Nix, and the DAMIT database for Pallas, Juno, Hygiea and Kleopatra. They keep these as nets of up to three million triangles, or as distances from the center. Here each becomes a table of heights: how far out the ground lies along 512 longitudes and 257 latitudes, 192 by 97 for Ida, Kleopatra, Hyperion and the small moons of Saturn, 144 by 73 for Deimos, 96 by 49 for Pallas, Juno, Hygiea, Psyche, Nix and each half of Arrokoth, which is all that their sources know. That is 2 to 90 KB for each. Half of the points of the source lie within 20 cm of it on Bennu, Ryugu and Itokawa, 5 to 6 m on Phobos, Deimos, Eros, Lutetia and Arrokoth, 11 m on Nix, 35 m on Ida and the moons of Saturn, 60 m on Hyperion, 100 m on Vesta, 150 m on Psyche, 200 m on Kleopatra, 260 m on Juno and Hygiea, and 350 m on Pallas. The zero point in the file of Juno lies 20 km beside the center of its volume. Pictures and light do not say where a body has its center, so it is moved there. Otherwise Juno would swing around while it turns. That of Nix lies 0.8 km beside it and is moved, too. That of Lutetia lies 3 km beside its center of volume and stays where Rosetta's team put it. Itokawa is so bent that its center does not see all of the ground, so its heights are measured from a point closer to its head. Where a direction still meets more than one layer, under an overhang, the outermost counts. Arrokoth is two bodies that touch, and from no place can one see the ground of both. Its source has them as two closed surfaces, so each gets a net of its own, measured from its own middle, and they are drawn as one.

A shape loads when its globe is 3 pixels wide. Until then, and if it does not arrive, the body is smooth, with its longest side where the shape has it. Hyperion and Nix are balls until then. The four that were needed last stay, and any others still in view. The rest give their graphics memory back, up to 14 MB each, and load again when they are needed. The surface is worked out beside the page, and drawn with fewer corners from farther away. So that craters and hills throw shadows, the ground is first drawn as the Sun sees it, with only its depth. What lies deeper than that is in the shade. This is repeated when the Sun has moved by a tenth of a degree. On the brightened night side, light from the viewer shows the hills.

Longitudes are checked against the published places of craters and boulders, and maps against the shapes below them: their fine detail fits only when neither is turned. Deimos has no named place large enough, so its outline was compared with the pictures that HiRISE took from Mars in 2009, and the named craters of Pallas are not in its shape, see [Rotation](#rotation). Those of Lutetia, Juno, Hygiea and Kleopatra follow from their light, see there, too. The small moons of Saturn have no places with published coordinates. The archive lists for every picture from where Cassini saw them and where the Sun stood, so the shapes were drawn from there and laid beside the photos: outlines and shadows match, those of mirrored shapes do not. For Janus and Epimetheus, the shapes that Philip Stooke made from Voyager pictures agree, too. Longitudes of Mimas and Phoebe fit the craters of the Gazetteer and the maps. Longitudes of moons begin where Saturn stands overhead.

The file of Ida counts from the other pole. When it was made, north was always the pole on the north side of the solar system. On asteroids, it is today the pole from which they turn counterclockwise, and Ida turns the other way. The list of its pictures says that the Sun stood over 15.6° north on the day Galileo flew past. By the rotation used today, it was 15.6° south. So the shape is turned over by half a circle. Seen from Galileo's places, its outline and shadows then match the photos. The Gazetteer counts from the old pole, too, and the craters named there are too fine for this shape.

### Spacecraft up close

[`scripts/build-craft.ts`](../scripts/build-craft.ts), [`scripts/iss.ts`](../scripts/iss.ts), [`scripts/tiangong.ts`](../scripts/tiangong.ts), [`scripts/net.ts`](../scripts/net.ts), [`scripts/glb.ts`](../scripts/glb.ts), [`scripts/stl.ts`](../scripts/stl.ts), [`scripts/tds.ts`](../scripts/tds.ts), [`scripts/dsk.ts`](../scripts/dsk.ts), [`src/craft.ts`](../src/craft.ts), [`src/hull.ts`](../src/hull.ts), [`src/rotation.ts`](../src/rotation.ts)

Of the 28 spacecraft, 24 have a model: 18 by NASA, Juice, BepiColombo, Solar Orbiter, and Hera by ESA, Mir by the artist tashtego, and Tiangong is our own. For the other four, no file with a clear license was found. Who picks one of them sees it up close first, in a view of a few meters that shows all of its panels. “Show its path” leads out to a view millions of km wide, or “Show its orbit” to the planet that it circles, and “Up close” leads back. If the model cannot be loaded, its path comes first. A spacecraft has a middle that the view turns around, a core that nobody can enter, and a reach to its farthest boom. The core counts as its radius, so everything that works with globes works with it as well. The wires of Ulysses are 72.5 m long and would leave the rest too small, so it is seen from closer. What the camera follows is counted from itself, because at the distance of Voyager 1 the 64-bit places end at 4 mm. The gravity of a spacecraft is next to nothing, so near a planet the view would travel along with that. Much closer to the spacecraft than to the planet, it goes along with the spacecraft instead, and may come as close to the ground as that did.

**Size.** Each model by NASA is brought to its size by one published length, mostly the width of the antenna. Those of Juice, BepiColombo, Hera, and the ISS have their true size. The one of Solar Orbiter is brought to it by the span of its panels, which ESA has in other files at true size. Tests compare other lengths. What was far too long or too short is moved on its own: the two long antennas of Voyager, the wires and the axial boom of Ulysses, and the boom of MESSENGER. In the file of Webb, one of the three parts of the flap at its end hangs in space, so the mirror image of the one across from it takes its place. The model of Galileo has no probe, and its antenna is open farther than engineers have worked out, so both come from the files that NASA offers for 3D printing. One of those has the antenna folded, and the other has it stuck and comes with the probe, which is brought to its own published width.

**Stations.** The ISS and Mir come as they were in the end, in one file. Each of their parts gets the date on which it reached its place, and some of them are there a second time for the years in which they were somewhere else: the first large panels of the ISS stood on top until 2007, and Kristall sat on another side of Mir until 1995. The ISS has 87 such parts. Those that look alike are drawn at once. The buttons in the card lead to the days on which something new arrived. For Tiangong no free model was good enough, so its shape is written down as numbers, measured in the drawings of its builders and in a photo that a crew took on its way home. The build puts tubes, cones, and frames together from them. Laid over drawings and photo, its outline fits within 0.1 to 0.25 m.

**Files.** Webb comes with 490,000 triangles, and Juice with 2.6 million in 26 files. Most of their corners are left out, so that the surface moves by less than 1 cm nearly everywhere. The colors of Clipper come from 12 pictures with hardly more than plain colors, so each triangle takes its average color instead, and its average gloss. The picture of Hera is a palette of five colors, and each triangle takes the one that is closest. The ISS has 2.7 million triangles in 39 pictures, of which 130,000 and one picture are left. Each model is 35 KB to 1 MB, and its pictures 0 to 670 KB. It loads when it would be a pixel wide, and never before. Until it is there, the marker stays. The two that were needed last stay.

**Direction.** Where they point follows from a few rules with dates: the antenna, the shield, or a certain side points to Earth, to the Sun, or away from it. The dates are from the files in which NASA, ESA, and APL recorded or planned how the probes were turned, where there are any. How far they are turned around that line follows the plane of Earth's orbit. In reality it changes, and five of them spin, which is not shown. Hera is the exception: it keeps the Sun between its antenna and one of its sides, and that settles all directions. Each card says what is left out. The ISS, Tiangong, Mir, and GOES-19 keep one side to Earth instead. Hubble and Chandra have to keep one side to the Sun, and look at a right angle to it here.

**Moving parts.** Parts can have dates, for booms that came out and probes that left. Panels can turn: those of Europa Clipper and DART follow the Sun, MESSENGER turned its own around when it flew with its back to the Sun, Parker folds its wings back the closer it comes and turns them to the Sun while it leans, and Juice, BepiColombo, and Solar Orbiter turn theirs away as measured. For Solar Orbiter, eight fixed angles by its distance from the Sun fit 99.8% of the records since 2020. A joint can sit on another one: the ends of the ISS's truss turn once per orbit, and on them each large panel around its own length. The dish of Solar Orbiter follows Earth on two joints. They are turned in steps of a degree, on the processor. Only the corners of parts that can turn are calculated and sent to the graphics card again.

**Light.** A white surface that faces the Sun is as bright as the screen gets, like on all other bodies. How metal, foil, and paint shine follows the usual formulas for such models (Cook and Torrance, with the terms of Trowbridge and Reitz, Smith, and Schlick). They throw shadows on themselves in the same way as small bodies. In the shadow of Earth or of the planet they circle, they go dark, as far as it covers the Sun. What the Sun does not reach is brightened three times as much as the night side of a globe, because most of Webb never sees the Sun. Up close, the path of the spacecraft is not drawn.

### Maps

[`scripts/pictures.ts`](../scripts/pictures.ts), [`scripts/build-images.ts`](../scripts/build-images.ts), [`src/maps.ts`](../src/maps.ts)

A map says how light and dark places compare. How bright and what color the body is on average comes from the measurements above, so the maps of different makers fit together. Jupiter, Saturn and Io are calculated from pictures in single filters, Eros, Ryugu, Bennu and most moons are gray maps in their body's color. Places that no camera has seen get the plain average. The Sun is put together from 28 pictures by NASA's SDO, one for each day of May 2024 at noon: each place from the day it stood 25° behind the middle of the disk, divided by how a surface without spots looks there. Earth has a second map, NASA's lights of 2016, for the ground where the Sun is down. They shine by themselves, so they stay when somebody switches off the brightened night sides. A small map loads when a globe is 3 pixels wide, a large one when the small one gets blurry; phones get at most 2048 pixels around the globe, and only the large maps of three bodies stay in memory.

### Sun

[`src/scene.ts`](../src/scene.ts)

Measured darkening toward the edge, chromosphere up to 5,000 km, corona after Baumbach's eclipse average.

### Air

[`src/air.ts`](../src/air.ts)

Earth's haze is sunlight scattered once, from measured densities, at its true height of 100 km.

### Haze, clouds, and dust

[`scripts/hazes.ts`](../scripts/hazes.ts), [`scripts/scatter.ts`](../scripts/scatter.ts), [`src/haze.ts`](../src/haze.ts), [`src/hazes.ts`](../src/hazes.ts)

Nobody sees the ground of Titan or Venus from outside, but haze and clouds high above it. They make Titan look 602 km wider than its solid body and Venus 180 km. The cards give the size of the solid body, and distances count from there. The picture shows what the eye would see.

How dense Titan's haze is, how it thins out with height, how much light it absorbs, and how large the loose clumps are that it is made of comes from what Huygens measured on its way down in 2005. For Venus it is the size of the droplets in its clouds and the height at which these clouds become opaque. In such haze, light is scattered many times before it gets out. So `npm run data:haze` works out ahead how much light there is at each height and for each height of the Sun, and the browser adds up what reaches the eye along each line of sight, in 10 to 20 steps. Light scattered once follows the full curve of how the particles turn it, which goes mostly straight on. That is why Titan's edge lights up when the Sun is behind it. Light scattered more often is taken to go on evenly to all sides.

Two things are fitted. One is a number for each color of each body: what share of the light the particles scatter instead of absorbing it, so that the whole disk has the measured brightness and color. For Titan it ends up within 3% of what Huygens found. The other is a single number for both: how much of the light that a particle turns by little counts as not turned at all. It was chosen so that Titan with the Sun behind it is about as bright as Cassini measured. So there, that measurement is no independent check, but those of Venus from Earth and SOHO are. The tests compare both, and Titan also with a calculation that follows single rays of light at random.

The dust of Mars is calculated in the same way, but the ground shows through it. It is the dust of a calm day, with an optical depth of 0.4: 0.15 in infrared light, the average that Mars Express found in the calm half of the year ([Määttänen 2024](https://doi.org/10.1007/s11214-024-01092-z)), times the factor of 2.6 for visible light that Montabone and others use ([2015](https://arxiv.org/abs/1409.4841)). How it spreads light was measured by Curiosity in the sky above it, in red. How that differs in green and blue follows from round grains with a radius of 1.5 micrometers, and so does how much they absorb. Here Wolff's measurements from orbit go in, worked out from what Khuller and others published with them. At 500 and 700 nm this gives 85% and 98% of the light scattered, where [another paper](https://www.hou.usra.edu/meetings/lpsc2017/pdf/1635.pdf) gives 85% and 97% for Wolff. Straight ahead, dust sends on more blue than red light. That is why sunsets on Mars are blue.

The measured brightness and color of Mars, and those of its map, are those of the ground with the dust above it. So for Mars it is not the haze that is fitted, but how light the ground is: with the dust, the whole disk has to come out as measured. The dust also takes some of the contrast of the map, about an eighth in the middle of the disk, so the ground gets that much more. There, regions differ as they do in the map, and the dust shows at the edge and where day turns to night.

The tests compare how Mars gets darker with the angle to the Sun with what the Viking orbiters saw in the same season. Relative to 30°, it is within 7% up to 125°, 11% too bright at 130°, and 21% at 135°. Without the dust, it would be about half as bright there. This does not prove that the amount of dust is right, because two errors work against each other: a calculation that follows single rays through the same dust makes Mars 8% brighter than it is here at 120°, and 12% at 130°.

Pluto's haze is so thin that from above it takes less than 2% of the light. So hardly anything about the grains has to be assumed, only that they absorb no light. New Horizons measured how bright the haze is beside the globe, in blue and red light, for each 20 km of height and at eight angles to the Sun ([Kutsop 2021](https://doi.org/10.3847/PSJ/abdcaf)). These values are in [`scripts/pluto-seen.ts`](../scripts/pluto-seen.ts). A smooth curve is fitted to them, on the side of the Sun only up to 80 km: one part that sends light mostly straight on, and one that scatters it like air. Green lies between the two colors. The tests compare the result with all of these values, check that no other numbers fit better, and compare one angle in between with the other camera of New Horizons, which was not used for the fit.

Where the body itself is in the way of the Sun, the shadow is worked out in the browser for each step along the line of sight. In the tables, it would have an edge in every row, and seen against the Sun, haze would show rings that are not there.

### Rings

[`scripts/build-rings.ts`](../scripts/build-rings.ts), [`src/rings.ts`](../src/rings.ts)

How much light passes comes from a star that Cassini watched through the rings, every 10 km; brightness and color come from calibrated Hubble pictures in five filters. From both follows how bright the particles are, and from that how the rings look from any side, lit or unlit (light scattered once, after Chandrasekhar). The planet and the rings shade each other, with the soft edge of a Sun that is not a point. Browser tests compare what is drawn with the same physics, calculated in another way.

From closer than 16 km per pixel, a second file takes over, with the same measurement for every kilometer (`src/data/rings-fine.bin`, 64 KB, loaded only then). At that size, the counts of photons and the clumps the star happened to shine through differ by as much as many ringlets do. So a detail stays only if it is 3.5 times larger than what both can do. What the photons do follows from their number, and what the clumps do from the calm parts of the ring around, so that the waves which moons make stay. Color and brightness still come from every 15 km.

### Faint rings

[`src/faint-rings.ts`](../src/faint-rings.ts)

The 4 rings of Jupiter, 13 of Uranus, 5 of Neptune, and the D, F, G and E rings of Saturn are one table of measured edges, densities, and brightness. Where rocks and ice make up a ring, its light falls off away from the Sun like that of Saturn's main rings. Dust does the opposite: with the Sun behind it, it is a hundred times brighter and more, and has no color of its own. How much so follows what Cassini measured at the G ring from half a degree to 170° (Hedman and Stark 2015). Each ring says how much of it is dust. A ring narrower than a pixel is drawn as wide as one, with less light to match.

Then they are brightened, or only few could be seen. The picture is exposed for the brightest of a planet's rings, which gets a fifth of the light of a white surface. Of the rest, the 2.5th root is taken: what is a thousand times fainter looks 16 times fainter. In front of clouds in daylight, and of Saturn's bright rings, they keep their true light, which hides nearly all of them. "Brighten faint rings" in the settings turns this off, and the cards say that it is on.

The rings of Uranus and the F ring are ovals that turn slowly. Two arcs in Neptune's outermost ring go around with their measured speed, from Voyager 2's visit in 1989 to the last published sighting in 2022. Jupiter's rings and the E ring of Saturn are clouds with a height, so they can be seen from the side and from inside. The view with the planets side by side shows them up to Jupiter's main ring, the Epsilon ring of Uranus, and the Adams ring of Neptune.

### Single rings

[`src/ring-parts.ts`](../src/ring-parts.ts), [`src/ring-marks.ts`](../src/ring-marks.ts)

Each ring has a card, and so do the three best known gaps of Saturn. They are 32 things like all others, with an address, a place in the lists, and in the search. Which one somebody points at follows from where the line of sight meets the plane of the rings. On the same spot, the narrower one counts, so that a gap can be picked in the ring around it. A ring thinner than a finger counts as far as a finger misses, and the wide, faint ones of Jupiter and Saturn only where they are brightest, or they would take every tap on the sky around their planet. In front of its planet and right beside it, only a dense ring counts, and from inside of a wide, faint one, that one does not. Once a planet or one of its rings is chosen, its rings have their names around the right end, where they lie apart from any side, as many as there is room for. The best known one of each planet comes before the small moons. Two lines mark the edges of the one that is chosen or pointed at.

A ring is a line in the table, with its texts. Edges and densities come from `faint-rings.ts`, so the card cannot say anything else than what is drawn.

### Orbits

[`src/paths.ts`](../src/paths.ts), [`src/scene.ts`](../src/scene.ts)

A line shows where an object has just been, fading out half an orbit back, or where a probe was half a turn ago or started. The whole orbit appears when the object is pointed at or chosen. A probe on its way shows its whole flight, but around a planet only one round: all of Cassini's would bury Saturn. Lines get finer steps wherever the camera looks closely.

### Invisible borders

[`src/borders.ts`](../src/borders.ts), [`src/outlines.ts`](../src/outlines.ts), [`scripts/build-borders.ts`](../scripts/build-borders.ts), [`scripts/build-edge.ts`](../scripts/build-edge.ts)

One table. Magnetic fields follow published models at an average solar wind, turned against the wind that the planet feels on its way around the Sun: Mercury (Korth 2015), Earth (Shue 1998), Jupiter (Rutala 2025), Saturn (two papers by Pilkington and others, 2015), Uranus and Neptune (Voyager 2, with the shape of Masters 2014). The heliosphere is the smoothest surface through 56 directions: its inner border there comes from a simulation, the outer one from how far beyond it the IBEX satellite sounded. Each outline fades where its measurements end. The Oort cloud is a haze between the smallest and the largest published guess.

The edge of this map is nothing out there. It is shown, so that nobody takes the last dots for the end of the stars. In 60 directions, spread evenly, it lies where nine in ten of the stars within 22° around are closer, and between them it is the same kind of surface as the heliosphere.

### Lagrange points

[`src/lagrange.ts`](../src/lagrange.ts), [`src/spots.ts`](../src/spots.ts), [`src/spot-marks.ts`](../src/spot-marks.ts), [`src/stone.ts`](../src/stone.ts)

Their places need no data of their own. L1, L2, and L3 lie on the line through both bodies, where the pull of both is just what it takes to go around in step with them, at the distance that they have at that moment (`SpotCurve`). L4 and L5 make a triangle with three equal sides with them, in the plane in which the smaller one moves. Those of the Sun and Earth go by the center of mass of Earth and the Moon, as at JPL. JPL has places for eight of the ten: L3 is missing, because its points 3013 and 33 are the centers of mass.

They are objects like all others, with a card, an address, and a place among the ends of a route, but they have no size, and nothing that counts or draws bodies comes across them (`SPOTS` in [`src/bodies.ts`](../src/bodies.ts)). An object is a dot, and an empty spot an open cross. The layer for them is off at first and only shows the pair that fits the size of the view, because both pairs have the same five names. While one is chosen, the view turns along with its two bodies, so they stand still (`turnAlong`).

"Show the pulls" draws the pull of each body and of both together, to one scale. Where both pull the same way, one arrow goes on where the other ends.

A stone that somebody lets go of starts in the spot and moves along with it. From then on, the Sun, Earth, and the Moon pull at it, each from where it is on that day. Its way is calculated before time runs, in about 10 ms, as seen from Earth: what pulls at Earth pulls at the stone in nearly the same way, and only the difference counts. It is kept as distances from the spot along the line between both bodies, along the way of the smaller one, and to the north, so it stands still on the screen while everything turns. It ends after 30 days at the Moon's points, 35 at its L2, and 180 at the Sun's L1 and L2, and where it meets a body. Time stands at both ends, and another date ends the run. It is no part of a view: a link, a reload, and the way back lead to the spot itself at that moment. At the Sun's L3, L4, and L5, nothing would be seen for years, so nobody can let go of one there. Whoever searches for a teapot finds that of Bertrand Russell, which falls in the same way.

### Guides

[`src/accents.ts`](../src/accents.ts)

Lines, dots, names, and brackets are only guides, so they are white, and yellow for what people built. The dots of the galaxy have colors of their own, which its card explains. The brighter yellow stands for light and for whatever is active. The bodies themselves have their measured colors.

### North

[`src/rotation.ts`](../src/rotation.ts)

A switch among the layers draws a line through the poles of the globe that the card is about, with a word at the north end. It is off at first, and the tour stop about up and down shows it by itself. The line is as long as the globe is wide and a little more, and on a dot long enough to be seen. There is no compass, because it would never move: the 3D view cannot lean to the side, so the north of Earth's orbit is always up. Only the globes stand differently in it. Which pole is north is as in the models of their rotation. For planets and their moons, it is [the one on the north side of the solar system](https://doi.org/10.1017/S0074180900173498), and for dwarf planets, their moons, and asteroids the one from which they turn counterclockwise. So the north of Pluto and Charon points down, and Uranus lies on its side. What has no model of its poles gets no line. Neither do Hyperion, which tumbles, Nix, whose direction is only known for the days of the flyby, and stars, for which nobody has agreed on a north, except for the Sun.

### Flash of light

[`src/flash.ts`](../src/flash.ts)

Light leaves a body in all directions and stays centered on where the body was then. When it meets the others follows from their JPL positions at that later moment. The circle is the sphere of light cut by a plane parallel to Earth's orbit.

## Stars and the Milky Way

### Stars

[`scripts/build-stars.ts`](../scripts/build-stars.ts), [`src/stars.ts`](../src/stars.ts), [`src/sky.ts`](../src/sky.ts)

Real places in space, with their motion and with the light they would send to where the eye is. Distances and motions come from Gaia's fourth data release, or from Hipparcos where Gaia's fit is poor or its error above 30%. Sirius, Polaris, and Rigel are too bright for Gaia, so their distances are those of their faint companions. Where the speed toward us or away has no good measurement by Gaia, it is the one that HYG collected. More than 100 light-years from the Sun, all stars are brightened, more the farther out, so that the map does not go dark. The sky around the planets and the map of the stars are the same stars. The map views show a cube, as deep as it is high, or near and far stars would stand side by side.

### Stars up close

[`scripts/suns.ts`](../scripts/suns.ts), [`scripts/starlight.ts`](../scripts/starlight.ts), [`src/glare.ts`](../src/glare.ts), [`src/scene.ts`](../src/scene.ts)

193 stars are globes because their size has been measured, and 6,850 because it can be [estimated](#stars-with-an-estimated-size). All others stay dots. Telescopes far apart see together how wide a star is in the sky; with its distance that is a size. Two such instruments can disagree by far more than their stated errors, so a size from the large tables only counts if the temperature that follows from it is within 3% of what spectra say. Color and darker edge come from models of the atmospheres of stars, on a screen where the Sun is white. Seven that turn fast are flat and hotter at the poles, as their papers have it.

A colored disk alone looks like a planet. What makes something look like it shines is the light that scatters in the eye and lies as a veil around it, and no screen is bright enough for that. So it is drawn, by the law of Stiles and Holladay ([Vos 2003](https://resolver.tno.nl/uuid:8daadcad-b317-433e-b979-8c4abfeae32b)): the veil gets weaker with the square of the angle. Added up over a round disk, that is one logarithm per pixel, and it looks the same from any distance. Light from the side counts less, by the cosine of the angle, so close to a star the veil ends where one looks away from it. The Sun has its measured corona instead. Whether other stars have one, and how bright it is, is not known for most of them.

Disk and veil are then exposed like a photo. How far depends on the temperature: by Planck's law, each piece of a hot star is much brighter. Of that difference, only a trace is left. Where the light is too much for the screen, it turns white. The color of the star remains where there is less: in the veil, and toward the edge of cooler stars. All three colors follow the strongest one, because on its own each would turn red stars yellow.

### Stars with an estimated size

[`scripts/build-catalog.ts`](../scripts/build-catalog.ts), [`scripts/sizes.ts`](../scripts/sizes.ts)

A star of a known color sends out a known amount of light from each piece of its surface, so how bright it looks says how wide it is in the sky. The JMMC catalog does this for 6,414 of the stars here, from visible and infrared light. For 264 others, the size is the one that Gaia's team derived, and for 172 neighbors the one collected in Gaia's table of the nearest stars, which has the two stars of a pair one by one. Each source was tested on the stars that were measured: nine in ten came out right to within 14%, 15%, and 7%. It counts only for temperatures at which it could be tested. The error on a card is never smaller than what two thirds of these stars were off by, even if the source claims less.

A star stays a dot in these cases:

- 613 are two stars or more less than an arcsecond apart, by the Washington catalog, without the pairs that it calls dubious. The estimates take the light of all for that of one.
- For 182, two sources differ by more than 30%, or the size does not fit the light: size, temperature, and distance together say how bright a star has to look, give or take the dust in between. All but 2 of 185 measured stars pass that. It finds what goes wrong with hot stars, which Gaia takes for several times as wide as they are.
- For the others, there is no size, no temperature that goes with the spectral type, or no test.

Of 656 stars, the JMMC catalog says that they may be doubles or pulsate, and their cards pass that on.

Temperatures are those of spectra where there are some, then those of Gaia, then those that fit the light in all colors (McDonald 2012). One that cannot belong to the spectral type is left out, because dust makes a hot star look like a cool one. From there on, color and edge are made like those of the measured stars.

### Stars without a name

[`src/catalog.ts`](../src/catalog.ts), [`src/sky.ts`](../src/sky.ts)

8,292 stars go by a letter or a number. That many objects would slow down every picture, so each is only a dot until somebody points at it, looks for one of its numbers, follows a link, or comes within half a light-year. Then it gets a card and, up close, a globe. A tap counts only for the brightest stars in view, one for every 5,000 square pixels, or there would be no room left to tap beside them. A mouse is finer, so there it is one for every 1,500. Among the planets it counts for none, like the names. Letters and numbers are from the Bright Star Catalogue, Hipparcos, and Gaia's table of the nearest stars, found by place and brightness, because the numbers in HYG may not be mixed with sizes from Gaia. The constellation follows from the official borders (Roman 1987).

[`src/sorts.ts`](../src/sorts.ts), [`src/scout.ts`](../src/scout.ts)

A number gives nobody a reason to look closer, so the labels of a few of these stars say what is there: how many planets are known, or a word like “Red giant”, “Like the Sun”, or “Double star”. The word follows from color, true brightness, and what is known about the spectrum, and only where these leave no doubt. The card says why. Names of stars and clusters come first, and the words fill up what is left, to no more than 16 labels in all. Stars with planets come before others, then the closest, and each word that is there already makes the next star with it count as farther away, or nearly all would be red giants. The search goes through 10,000 stars per picture, so all of them take half a second, and it rests while nothing moves. Whoever has a label keeps it until the star leaves the view. What passes by faster than anybody can read, or would be gone within two seconds, gets none. What stands on each label is worked out when the data is built: one byte a star, 53 kB for those that binoculars show. Hosts of planets go by the name that NASA's archive has for them, like WASP-33, unless they have a letter. A star counts as the host only if it is as bright as the archive says, and not beside it in the sky, or a small companion that is not here would leave its planets to the star next to it.

### Stars for binoculars

[`scripts/build-faint.ts`](../scripts/build-faint.ts), [`scripts/faint-sources.ts`](../scripts/faint-sources.ts), [`src/faint-files.ts`](../src/faint-files.ts), [`src/faint-worker.ts`](../src/faint-worker.ts), [`src/faint.ts`](../src/faint.ts), [`src/grid.ts`](../src/grid.ts)

282,955 more stars from Gaia's fourth release light up between 0.3 and 3 light-years from the Sun. They are all down to magnitude 9.5 in Gaia's light whose distance is known to within 10%, about what binoculars show under a dark sky. A limit by distance would have made a ball with a hard edge. This one thins out by itself, farther out where stars are bright. With them come 3,558 fainter neighbors within 100 light-years, down to magnitude 13, and 1,424 that come within five light-years of the Sun, or become visible to the eye, within five million years. Those were only looked for up to 650 light-years away. The sky seen from the planets stays that of the naked eye, and so do constellations and tours.

Some things in the release need care:

- By mistake, its main table [has no distance](https://www.cosmos.esa.int/web/gaia/dr4-known-issues) for stars whose companion Gaia has found, one in twelve of the bright ones. Those come from the tables of the companions.
- Where a star has only the values of a method for the surroundings of bright stars, whose errors Gaia's team does not trust, or where nothing fits what Gaia saw, another measurement has to agree: the third release, Hipparcos, or a companion at the same distance. Without that, stars that are really far away would stand among our closest neighbors.
- How bright a star is for the eye follows from its color by the formula of Gaia's team. For the reddest stars, that makes them too faint by several magnitudes, so there it is the median of what Hipparcos has for such stars.

A star counts as there already if it is as bright, close in the sky, and at the same distance. Numbers are those of Hipparcos, Henry Draper, and Gaia. Where Hipparcos has a number of Henry Draper at another place than the list of these numbers, Hipparcos counts. In the search for them, all stars take part, also those that are not shown here, or the companion of a bright star would get the number of that one, its type, and its planets.

Sizes, temperatures, and the reasons to stay a dot follow [the same rules](#stars-with-an-estimated-size) as for the stars that the eye sees. Three things are new: dust may dim these by up to three magnitudes, because they are farther away. Two stars that pass in front of each other stay dots, by Gaia or the General Catalogue of Variable Stars. So do white dwarfs, because Gaia's sizes and temperatures are not made for them.

What everybody gets on the way out are the dots, 2.4 MB: direction, distance, brightness, and color, nine bytes a star. Then comes the byte that says what stands on each label. Everything else is in tiles of 1,024 stars that are neighbors in the sky, about 32 kB each. One comes when somebody points at a star in it, looks for its number, or gets close to it. It has the same dots once more, so whoever follows a link to one star does not wait for all others. That is also when its stars start to move, because the dots alone stand where they were in 2000. For numbers of Hipparcos and Henry Draper there are small files that say which star has them. Gaia's own numbers are in the order of the sky, so the first one of each tile is enough. A second thread unpacks the dots and sorts them into cubes of four light-years, so that the closest star to the eye is found without looking at all of them.

From far away, all of them together are one spot, brighter than a screen can show, also without the weaker ones. So from 24,000 light-years on, the weakest are left out, and from 120,000 on, less than a third are still drawn: those that give off the most light, by a list that the second thread has sorted. At first, this only takes what is too dark for a screen anyway, and then it goes on slowly, so no star comes or goes at once. The one that somebody has chosen always stays.

### Star clusters

[`scripts/build-clusters.ts`](../scripts/build-clusters.ts), [`src/clusters.ts`](../src/clusters.ts)

15 well-known clusters within 1,600 light-years have a name on the map. Farther ones like the Double Cluster in Perseus are left out, because the errors of their distances pull their stars hundreds of light-years apart. Where they are, how large, how old, and how many stars belong to them is from Hunt & Reffert 2024. Nothing is drawn for them: what is seen there are their brightest stars, each where Gaia has measured it.

### Pairs of stars

[`scripts/pairs.ts`](../scripts/pairs.ts), [`src/pairs.ts`](../src/pairs.ts)

13 pairs circle their common center on measured orbits. Papers disagree about which star their angles belong to, and an orbit from a few years of Gaia alone can be far off decades earlier. So each one was compared with places measured by Hipparcos and Gaia, with the first observations of the pair, with measured speeds toward us, and with the masses of the stars.

### Stars over time

[`src/ages.ts`](../src/ages.ts), [`src/timeline.ts`](../src/timeline.ts), [`src/epochs.ts`](../src/epochs.ts), [`src/trails.ts`](../src/trails.ts), [`scripts/build-motion.ts`](../scripts/build-motion.ts), [`scripts/build-flybys.ts`](../scripts/build-flybys.ts)

Among the stars, time runs from five million years ago to five million years from now. This is the one place where the site shows more than there is data for, so the flag on the timeline says which year it is, and “calculated” for as long as it is not today. All of it stays on the screen, also at both ends of the line and beside the open search. Each star starts from its measured place and speed. The Milky Way pulls at it and at the Sun, and what counts is only the difference. Within a few thousand light-years, that grows evenly with the distance, so the place at another time is one matrix times the place of today plus another one times the speed of today, the same two for all stars (Hill's equations). They follow from how the Milky Way turns around us (Bovy 2017) and how much matter there is here (McKee 2015). The graphics chip multiplies them for every star, and the search for names does the same. After five million years, they agree with orbits through a whole model of the Milky Way to within 1.5% of the distance at 500 light-years and 4% at 1,500, and with the flybys that Dybczyński 2022 calculated from the same measurements. From 1950 to 2100, stars go straight ahead, with the speeds on their cards.

Speeds toward us or away come from Gaia's fourth release, then from its third, then from telescopes on the ground (Gontcharov 2006), which have the brightest stars, for which Gaia is too sensitive, and for some 600 stars from HYG. Rough ones count, too, but stay off the cards. For each star, one byte says how far off its speed may be. Where a companion disturbs the measurement, that is how much Gaia's third and fourth release disagree, or Hipparcos and Tycho-2 for bright stars. A star fades out once that could have moved it by more than 30% of its distance from the Sun, the same limit as for the distances of today. An error along its way does not count if it is below 5% of the speed, because then the star only comes a little earlier or later. Where nobody has measured a speed toward us or away, the usual one of all stars, 32 km/s, counts as its error, so these fade out early. The old speeds of white dwarfs are left out: their gravity stretches their light by some dozen km/s, and Gontcharov still has 263 km/s for Van Maanen's Star, from one bad photograph.

The marks on the timeline are calculated, not chosen: every star that passes within a parsec of the Sun, and every star that reaches its best while it is the brightest one of the sky. Where another star could be brighter, but is not known well enough, the view says that nobody knows which one is the brightest. While time runs, the words below the name say only what is true for at least three seconds, and a moment that is over sooner is left to its mark. They always fit into two lines on a phone, and that room stays, so nothing around them moves. The line has more room close to today, because the constellations fall apart within a few 100,000 years. A mark leads to where its moment can be seen: from beside the Sun, or from the Sun itself. Whoever has asked for the sky of the Sun stays there. In that sky are all stars that the eye could see by then. The lines of the constellations stay tied to their stars, and the picture of the Milky Way turns as the Sun circles its center. An option draws a line behind every star that the eye sees today, to where it came from. Everything but the Sun and the stars is only there from 1950 to 2100, so whoever chooses anything else is back in the present. The other way around, whoever is among the stars and wants time to run faster than one year per second gets to the timeline.

### Constellations

[`src/figures.ts`](../src/figures.ts)

The lines of star charts between the same stars. Chosen in the search or on a tour, one is seen from Earth and can be pulled apart. Where a tour is about the Big Dipper, its lines stand out, the others of Ursa Major step back, and only its seven stars have names. A layer draws all 88 with their names. When the Sun stands in front of one follows from the official borders and from where Earth is.

### Milky Way in the sky

[`scripts/build-sky.ts`](../scripts/build-sky.ts), [`src/milky-way.ts`](../src/milky-way.ts)

Behind the stars of the free view stands NASA's picture of the light of 1.7 billion much fainter ones that Gaia measured, both Magellanic Clouds among them. It is linear light, shown at 30% of the strength NASA gave it so that names and stars stay readable, and still far brighter than the eye sees it. It is the sky as seen from here, so it fades out between 100 and 1,500 light-years from the Sun. It has no name in the sky, because a tap on it would lead out of the solar system. The map views leave the band out: there, a cloud of stars would look like something between the planets.

### Milky Way from outside

[`scripts/build-galaxy.ts`](../scripts/build-galaxy.ts), [`src/galaxy.ts`](../src/galaxy.ts), [`src/arms.ts`](../src/arms.ts)

7,204 dots are what was measured one by one: Cepheids, which are stars that show their distance by how they pulsate (Skowron 2025), open star clusters that their authors count as certain (Hunt 2024), places where stars are born (Reid 2019), and globular clusters (Baumgardt 2021). The glow behind them is a model of the mass of all stars: disks of Hunter 2024 with the bar of Sormani 2022, added up along each line of sight. That is done only at the corners of a grid, 6 to 12 px apart and a little more on very large screens, and in between it changes by even factors, as the disks themselves do. The grid is the finest where the disk is seen from its edge, and looks thin. The arms are lines, and only as long as Reid 2019 could trace them. Each has a card with what that paper measured: how long and wide it is, how steeply it winds, and how close it comes to the Sun. The center is 26,992 light-years away (GRAVITY 2024), and the plane follows the Hipparcos catalog. Dots appear between 2,000 and 12,000 light-years from the Sun, lines between 5,000 and 12,000, the glow between 6,000 and 40,000.

### Center of the Milky Way

[`scripts/build-center.ts`](../scripts/build-center.ts), [`scripts/gas.ts`](../scripts/gas.ts), [`src/center.ts`](../src/center.ts)

Sagittarius A*, with the mass and distance of GRAVITY 2024 and the motion of Reid & Brunthaler 2020. 23 stars circle it like moons, on ellipses that turn as the theory of relativity asks for. Published orbits of the same star can be far apart within a century, so only those are in whose two latest ones, by GRAVITY 2024 and 2022 or von Fellenberg 2022 and Gillessen 2017, stay within a quarter of the orbit's half-length of each other from 1950 to 2100. S18, S175, S14, S60, S19, S33, and S42 do not. For S2, places and speeds from the Keck telescope serve as the test.

Its light is calculated. The gas is the model of Broderick 2011, thin, hot, and as thick as it is wide, with the density, heat, and magnetic field that the Event Horizon Telescope derives from its own picture. Light is followed backward through it, along paths that the gravity of a black hole without spin bends, and the gas shines and holds back light at the frequency of that telescope. Where the gas comes closer, it is brighter. Then everything is blurred as much as that telescope blurs. That makes ten pictures, from above the axis of the gas to its edge, and the graphics chip blends the two that fit the line of sight of each pixel. The axis comes from flares that GRAVITY saw circling. From Earth, the ring in these pictures is about 51 millionths of an arcsecond wide, and the measured one 51.8, give or take 2.3. Its color and exposure are chosen. The black globe in it has the size of the shadow and only hides what is behind.

Like the Sun and the planets, it is shown up close at first. A button leads out to the stars around it, then to a view with the Sun, and back in. Other stars work the same way, but one without a size starts with the Sun beside it.

## Moving around

### Free view

[`src/camera.ts`](../src/camera.ts), [`src/input.ts`](../src/input.ts)

Everything starts in this view, from an angle, because space seen from above looks like a map. A drag turns the view around what the hand holds: a body under the pointer or within its brackets, or else the point there, as deep in space as what is in focus. A small cross marks it. Speed follows the distance to the nearest surface, and near a body the camera travels with it. Farther out, it travels with the planet that somebody has chosen, or with the planet of a chosen moon, so that it does not leave the screen as time runs. Once the whole orbit is in view, or beside the Sun, the view stands still beside the Sun (`leader` in `src/main.ts`).

Zooming goes toward the pointer. Toward an object it stops at the ground. Between the objects there is nothing to stop at, so the view flies on, past everything. The camera remembers the way in, and zooming out leads back on it, piece by piece, to where it began. After a drag, a trip, or anything else that moves the view, there is no such way, and out is straight back, away from the pointer. That always brings the Sun into view again, because everything draws together where the pointer is. If a globe stands behind the eye, as Earth does when somebody looks at a constellation, the way leads around it, about two radii above its ground (`wayOut` in `src/camera.ts`). The ruler brings its object back into the middle if that is behind the eye.

### Passing dust

[`src/dust.ts`](../src/dust.ts)

Between the planets there is nothing that could pass by, so a trip looked like standing still. Faint grains now show how the view moves. They are made up, and the only thing here that stands for nothing. Space is filled with cells of 1, 10, 100 km, and so on, with one grain at a random place in each, and those cells are drawn that suit the distance to what is closest. Each grain leaves a short trail as long as its way in 0.027 seconds. The grains rest beside the body that the camera follows, so time alone moves none, and neither does a ride of light. They fade out when the view stands still, and people who ask their system for less motion never see them.

### Darker corners

`SolarScene` in [`src/scene.ts`](../src/scene.ts)

The picture fades toward its corners, as in a camera, by up to 30% of the values on the screen. Like the dust, this is only an effect, and the settings say so and can turn it off. Up to half of the way to the corners nothing changes, so whatever is in the middle keeps the brightness that was measured. A phone shows so little of the picture that none of it gets darker. The planets side by side go without it, too, because they are there to be compared.

### Fingers

[`src/input.ts`](../src/input.ts), `goalAt` in [`src/main.ts`](../src/main.ts)

Between the objects is next to nothing, and a finger covers what it points at, so fingers hold on to an object whenever one is in sight. One finger turns the free view around what is in focus. A pinch leads to the closest object with a name and favors the one in focus, and more so the chosen one. Two fingers do one thing until one of them is lifted: zoom, turn, or slide. Only a slide becomes a zoom if they clearly come apart or together. A tap that lets go of something waits a third of a second, because two quick taps come closer. Once the view has been moved or turned far away, a button leads back to what the card is about. On a phone, it is a tab on the edge of the sheet or the ruler. Folded up, the scale and the button are one tab.

### Planets side by side

[`src/row.ts`](../src/row.ts)

The Sun, the planets, and Pluto at the end, because people look for it there. Pluto is the only one with its kind below its name, and the text says that Eris is almost as wide and leads to the list of all dwarf planets. Pluto and the words about it already make the planets a sixth smaller on a phone of 360 × 640 px. On larger screens, they cost nothing to 6%. All five dwarf planets would take far more. The same globes are used at one common scale, with their true tilt and rotation at the time shown, all seen from the same direction and lit from the side of the Sun. The gaps are there for the names. On a tall screen these stand in a column at the edge with a line to each planet, while the planets keep as close to the middle as the names allow, and every point of the screen belongs to a planet, its line, or its name, because Mercury is three pixels wide. The Sun is without its corona and the thin red layer below it, whose glow would cover the row. The faint rings of Jupiter, Uranus, and Neptune are there up to the brightest one, and the gaps leave them room. The rest of them would cross the neighbors. On a wide screen, the row stands below the card and is as wide as the screen, because beside it the planets would be a fifth to a third smaller (`freeArea`). In a low window, the card is a strip below the row. A line says what is not true, and how many screens away from the Sun Earth and Neptune would be at this scale.

### While it loads

[`index.html`](../index.html)

Until the first picture is there, the page shows its icon, how far light has traveled since somebody opened it, and light on its way between Earth and the Moon. Both and their distance are at true scale there, 300 px for 384,400 km, and only the mark of the light is larger than it is. Number and mark count from the same moment, so the mark is at the Moon at 384,400 km, and then on its way back. All of this is part of the page itself, with its own styles, because it has to work before anything else has arrived. The letters are asked for early, only those of the language in use, and nothing moves when they come. On a fast connection, none of it shows. If the app cannot start, a line says so in the same place.

### First flight

[`src/tour.ts`](../src/tour.ts)

From the Sun to Earth, Jupiter, Saturn, and Pluto, in half a minute. It starts by itself on the first visit, but never on a link, and again from the menu, for the date shown. The places and sizes of all bodies are true, and so is the speed shown, tens of thousands of times that of light and on some dates more than 100,000 times. Nothing real can do that, and a line says so. At a steady speed, a planet would come and go within a hundredth of a second. So the distance to each grows and shrinks by a factor in time, and in between the flight swings around the planet for some seconds, from its day toward the shadow. It never stands still, and passes the rings of Saturn toward their bright side. The view gets up to half as wide again at high speed. Lines, names, and dots stay away until the view rises above the whole system at the end, so that the flight shows only what is really there, and the passing dust. With reduced motion there are only the lines of text. Only Skip and Escape end it. A tap, the wheel, or a letter often comes by accident, so Skip lights up for a moment instead. After it, nothing else begins by itself: the card of the whole system offers the tours and, on that first visit, the tour of the controls until somebody has seen it.

### Guided tours

[`src/guides.ts`](../src/guides.ts)

One table of stops, each with a view, a text and its sources. Numbers in the texts are calculated for the date shown, and what had not happened by then is left out. The visit to the planets begins at the Sun and says at each how long sunlight is on its way there. The stops with Voyager 2 are moments of its flight. A tour waits while another card is open, and closing that leads back to the stop. A stop can look at space in its own way, like the one about up and down, which looks along the plane of Earth's orbit. The next one has that of the tour again. The tour of the views and controls works the same way, but has no page of its own, and frames the controls it speaks of. After the first flight, a button offers it, and the menu has it for everyone.

## Interface

### Card and controls

[`src/main.ts`](../src/main.ts), [`src/style.css`](../src/style.css)

The upper edge is for getting somewhere: the search on the left, and time, the layers, and the menu on the right. On a phone, the layers are below the menu. Everything about what is chosen is on one card: a panel on the right of a wide screen, and a sheet at the lower edge of a phone. It always has the same order: the name, what that is, how far away it is or what else matters most, the main actions, then all else there is to know, and the sources at the end. The actions come that early because on a phone, they have to be in sight before anybody scrolls. If nothing is chosen, the card is about what the view shows, such as the solar system. On a wide screen, the menu, the layers, and the time open exactly where the card is, and take its place until they close.

At rest, only the icons of the upper edge are left. Their words come when a finger, a mouse, or the keyboard gets there, and go again after 2.5 seconds, 0.6 after a mouse has left, or as soon as somebody touches space. The room of the words beside the search leads to it at any time. So that white icons can be seen on the Sun, the picture gets darker toward that edge, in a gradient that nobody sees on black. On a phone, nothing gets darker, and the icons and words have a thin black edge instead. The planets side by side go without the gradient, because they are there to be compared, and the bar has a black plate there. A click or tap beside everything, on the object, or on its small name closes the card, and the next one lets go of what was chosen. So does Escape. Until then, the brackets stay, and a click on the object opens the card again. After that, the view stays where it is, but nothing in it stands out any more, and the line of a phone names the part of space around it instead (`dropped`). That lasts until somebody chooses something or the view goes along with something else, and the history keeps it. The address still leads to the object, because the view is there and letting go is no step. On a phone, a tap beside everything does nothing while all of the card is open. On a wide screen, a closed card is gone until somebody goes somewhere. Zooming or time does not bring it back.

The line below the name says what something is and what it belongs to, and that leads there (`outward`): from a moon to its planet, from a planet to the solar system. It is always the same, wherever somebody has come from. The card has one button to close it, a cross beside the name, and no way back to another card. The way back of the browser goes through the places somebody has been to, one by one, each exactly as it was. On a phone with a way back of its own, as on Android, that first closes what is open. Once nothing is, it leads to the place before, whose card is then closed as well, except for the stops of a tour, which are nothing without their words (`watchBack`). What runs is left as a whole: from the travel among the stars, a ride, a flash, a tour, a route, or the planets side by side, the cross leads to where somebody was before it began (`leaveRun`), and never leaves a step back into it. If one of them runs inside another, like a ride during a tour, each keeps its own beginning, and the cross leaves only the inner one. If something else is chosen while a flash or a tour goes on, the cross leads back to that. Because it has its controls on the card, the card of what runs cannot be closed by accident: a pull makes it small, and only the cross, Escape, or the way back end it. A ride ends when something else is chosen, and not even the browser leads back into the middle of it. Light that arrives ends its ride by itself. The card then says how long it took, in the same place as on the way, and offers the next ride: to the planet that sunlight reaches after this one, then to Pluto, and to Voyager 1 (`nextRide`).

Short messages go by themselves after some seconds, or with a tap on them. A drag or a pinch can begin there as anywhere else.

Three layouts share all of this: a tall screen, a wide one, and a low one, such as a large page zoom. Boxes are solid, because whatever moves behind words gets in their way, and only names that stand in space have a black plate that lets a little through. Whoever asks the system for less transparency or more contrast gets solid ones there, too, and with more contrast white words and lines.

"Hide everything but space" among the layers, or the key U, does that, also without lines and the dots of what is too small to see. Of the galaxy, only its light stays. The one line that says that something is not true or calculated stays, too. The camera still moves, but a tap does nothing, because that happens by accident. An open eye in the place of the menu brings the rest back, and so do Escape, the way back of the system, and anything that opens. With Tab, the keyboard gets to the eye first.

### Sheet

[`src/drawer.ts`](../src/drawer.ts), `setStand` and `freeArea` in [`src/main.ts`](../src/main.ts)

On a phone, the card, the menu, the layers, and the time are the same box at the lower edge, one at a time, and the bar above stays in use. It behaves like a [bottom sheet of Material Design](https://m3.material.io/components/bottom-sheets/guidelines), which people with Android know from maps. All of them begin with one line: the name, always in the same size, and the cross that closes them. Only within the menu, an arrow in the place of the cross leads from a part to its list, as in the search, and the way back of the system does the same. Apart from that, there is no button to go back, and what somebody closes never brings up another sheet: the card is down to its name once the menu, the time, or a list has taken its place (`makeRoom`). Behind the menu and the lists, which have nothing to do with the view, a dark layer lies over space, and where they leave some of it free, a tap there closes them. The main actions share a grid of two columns, all of them 44 px high, and one without another beside it takes the whole row. The text above them has room for two lines even if it needs only one, so a number that gets a digit more moves nothing. Parts of the card begin folded up for each object, except for the values of whoever has asked for all of them.

The card has three heights. Closed, it leaves its first line and the scale. Partly open, it shows everything down to the actions, and is no higher than half of the screen, so that the object it is about can be seen above it. Only on a small phone it can be more, or the distance would not fit (`fitCard`). Open, it shows all there is, up to the bar. A finger pulls it from one to the next, and a long pull goes past one. A tap on the name or on the short line above it does the same, and so does the keyboard there. While the card is partly open, a finger anywhere on it pulls, and after that it scrolls, until it is back at the beginning and the next pull goes down. The wheel, the keyboard, and anything that unfolds bring up all of it, too. The layers begin at half of the screen, because they change what can be seen above them, and can be pulled up the same way. The menu, the time, and the lists have only one height, the menu that of the whole screen up to the bar, and a pull down closes them. The card never changes its height by itself, and only a flight that somebody starts from it brings it down to its name, or it would cover what there is to watch. While it is partly open, a tap on space closes it, and a drag changes nothing. Only when somebody chooses or starts something, it comes up to say what that is. Closed, it still says that distances are not true in the row of planets, and why a probe is not there. That the places of stars are calculated stands on the flag above it. While something else is in its place, or the open card covers the flag, the bar says both.

What is in focus stands in the middle of the room between the bar and the box. When the box opens, closes, or shows something else, the middle moves there in one go, gaining and losing speed like something with a weight (`moveCenter`). A line of text more or less moves nothing (`boxHeight`), and neither does the ruler or a box that covers nearly everything. A pull ends where there is no more to show, so no box ever hangs in the air. How far out a link leads does not depend on how high the box is. The search is no sheet, because the keyboard of the phone comes from below and would cover it.

### Time

[`src/calendar.ts`](../src/calendar.ts)

Everything about time is in one place: the date and how fast it goes, backward, pause, and forward, a line of the years from 1950 to 2100, a field for a date and one for the time of day, and the way back to today. Each press on backward or forward is one step on a line of speeds that goes from a year per second backward, past real time, to a year per second forward. Light only goes one way, so on a ride the same two are called slower and faster. At both ends, one of them is dimmed and does nothing, and so it is on the first and the last day there is. While time runs, the text on the card changes, but not how many lines it has, so nothing else moves. Only while the date is not today, or time does not run as it does in reality, a sign says so at the upper edge. On a phone it stands beside the clock that opens all of this. A ride and a flash run by themselves, so they have the same controls below their name. They are about one moment only: the sign only appears at another date than today's, and there is no way from there to another date. The travel among the stars goes from moment to moment, so it has a player there: the moment before, play or pause, and the next moment.

### Layers and menu

[`src/menu.ts`](../src/menu.ts)

The layers have the ways to look at space, from the side and from above, below them the button that hides everything else, and a switch for everything that is drawn into space. The tilted view of the map has no button. The key 2 and older links lead to it. The menu begins with the settings, which are about the page and the picture and can all be set back at once, and its icon has a gear for them. After that come what there is to explore, what helps with that, and all about the site itself. Some switches stand for two settings that belong together, such as names and dots, and are on if any of them is. "Main names only" leaves out every name that is gray on the screen: of probes, of moons without a measured size, and of what has nothing to do with the chosen object. Only the planets keep theirs then, or nobody would know where they are. Tours show theirs, because their words may be about one of them. So do the Lagrange points while a card is about them. "Nothing but names" wins over the other layers, whose switches rest until it is off again, and hides the brackets, too. Names of what is only a line, such as constellations and borders, go along with their lines, and what somebody picks of them still shows. What was chosen keeps its small name instead of the brackets. A tap then only finds what can be seen. Escape, the arrow, and on a phone the system's way back lead one level up, from the music to the settings and from there to the list (`Menu.up`), and whoever has opened a part directly, like the tours from the card of the solar system, gets out of it at once. On a phone, the arrow stands where the cross would be, a pull down closes the whole menu from any level, and the menu covers the button of the layers. Time and the picture go on behind all of these. Settings, and whether the first flight was seen, are kept in the browser's local storage, nothing is sent anywhere.

### Ruler

[`src/scale.ts`](../src/scale.ts)

A logarithmic ruler along the lower edge, with stops at sizes that many people know. Its place on the ruler is how much space the screen shows from top to bottom, and screen readers get that number. For the eye, the flag has a length and a line that is as long, like the scale of a map: the longest one of 1, 2, or 5 with zeros that fits. In the free view, where sizes only hold at one distance, that is the edge of what is in focus (`depthOf` in [`src/camera.ts`](../src/camera.ts)): the rim of a globe, or the ground at the edge of the screen once the globe is larger than that. For a spacecraft it is the middle, because one looks through between its panels. A stop leads to what it names. Dragging the ruler zooms, and the arrow keys do the same.

On a phone the ruler moves below its flag, with arrows where it goes on, and the stops for the whole system and the galaxy wait at its ends. While nobody needs it, all of it folds up into the flag, in the lower right corner. The first touch there unfolds it, and it follows from the first pixel, because a drag counts from where it began and not from where the ruler is. While somebody rides a light, it is the way from the Sun instead, with the planets at their true shares of it. On a wide screen, it is the way of a route while one is open.

### Signs

[`src/signs.ts`](../src/signs.ts)

Where nothing but the marker of the chosen object is on the screen, or a spacecraft up close, signs at the edge give the direction of the Sun and Earth, and how far they are from it. Where a small phone has no room that way, the sign stands on the other side, and its arrow is right all the same. What stands in the middle gets no sign, even if the flag of the ruler covers it there. A tap zooms out until both ends are in view.

### Brackets

[`src/brackets.ts`](../src/brackets.ts)

Four yellow corners stand around what the card is about, or around both ends of a route. They stay around what somebody has chosen while the card is closed. If nothing is chosen, that is the Sun for the solar system and the stars, and the black hole for the galaxy.

### Names

[`src/labels.ts`](../src/labels.ts)

At a stop of a tour, probes, asteroids, and borders that its text is not about go without a name. Planets always get theirs if there is room, everything else by importance until the screen has enough, about 11 names on a phone. Other stars have none until the view is 3 light-years high, unless the view is about a constellation: a finger that misses a moon would hit one and leave the solar system. A name comes or goes only after its place has been free or taken for a fifth of a second, or names would flash while the view flies. The Sun, the planets, and the center of the galaxy are bold, and what is only a point here, like all other stars, is gray. Once a planet or a moon is chosen, everything that does not belong to that planet steps back: gray names, and orbits half as bright. Names and dots can be switched off, then only what is pointed at has a name.

### Values

Below the actions, the card shows what most people want to know. Mass, speed, distances in au, and the rest come with "More values", and stay for all cards until somebody wants fewer. Notes about what a picture changes are always there. Two rows compare with what everybody knows: how many Earths would fit across, or how often it fits across Earth, and how long a car would need.

### Search

[`src/search.ts`](../src/search.ts), [`src/shelves.ts`](../src/shelves.ts), [`src/lists.ts`](../src/lists.ts), [`src/almost.ts`](../src/almost.ts)

While nothing is typed, the search shows everything there is on ten shelves, and places to start. `shelves.ts` says what belongs where, also for the page that lists all objects, and `lists.ts` in which order and what stands beside a name. The places to start, like the largest moon, are not picked by anybody: they are calculated from the data for the date on the clock, and follow it. Each has to be true of everything there is, and not only of what is here, so “closest to the Sun” is not among them: JPL’s path of BepiColombo ends where it reaches Mercury. What belongs to the thing in view comes first, moons with their disks if there are at least two to compare. All disks in a list have the same scale, and what would be too small to see has none. It opens with the shelves every time, whatever somebody has chosen from. Long lists are made 60 lines at a time while somebody scrolls.

Typing finds a name first, then lists like the moons of Saturn, and then kinds of objects. Several words can come in any order, like “saturn moons” or “largest moon”, and words like “the” do not count. If no name is even nearly right, but one of the words is a name, that is what comes, and the search says so. What was typed goes first, with Escape, the cross, or a step back, and the list behind it is as it was. If nothing has the name, it offers what is spelled nearly the same or has the same consonants, so that “Beetlejuice” leads to Betelgeuse. The stars that go by a number come last, and as soon as their file has arrived. Among the largest stars, those whose size is only an estimate have a part of their own. With fingers, the keyboard waits until somebody taps the field, because it covers half of the screen, and goes when they scroll.

Whoever looks for the Enterprise gets a few words about the first space shuttle ([`src/enterprise.ts`](../src/enterprise.ts)), while Earth turns to New York, where it stands in a museum. It is nothing in space, so it has no address, no mark, and no place on a shelf.

Nobody would look through a list of all stars that go by a number, so there is none, and the lists say how many there are and how to find them. Two short ones have some of them: the 100 nearest, and those with planets. [`scripts/build-lists.ts`](../scripts/build-lists.ts) makes them from the files of the stars, 21 kB, and they come when somebody opens one.

Ctrl or Command with K opens the search from everywhere, / does so while shortcuts are on.

### Icons in motion

[`src/motion.ts`](../src/motion.ts)

An icon in a control moves once when somebody points at it, reaches it by keyboard, or presses it. Icons elsewhere stay still, because motion means that something can be pressed. Each one has a line with its keyframes and what they sound like. The times of the sound are shares of the motion, so both stay together: what goes up or out rises in pitch, what goes to a side is heard from there. With reduced motion, both are left out.

### Sounds

[`src/sound.ts`](../src/sound.ts), [`src/answers.ts`](../src/answers.ts)

Plain tones and noise made by the browser, only after the first click or key, and off in the menu. They belong to the controls, to light that arrives, and to the planets of the first flight, and none claims to be a sound from space, which is silent. One place lets every button, fold, switch, and link answer, so a new one needs nothing. A new sound is a line in `SOUNDS`.

### Music

[`src/albums.ts`](../src/albums.ts), [`src/music.ts`](../src/music.ts), [`scripts/build-music.ts`](../scripts/build-music.ts)

One album for the solar system, another for everything beyond. It counts how far from the Sun the view is or how wide, whichever is more: past 120 AU the other album fades in, and below 100 AU it changes back, so that Eris at up to 98 AU and Gonggong at up to 100 AU still belong to the planets. A trip counts by where it leads. The tracks of an album come in a new order with every visit and every round. Since any of them can come first, those that begin almost silent are played from where they can be heard. Each album pauses and later goes on where it was. Music begins with the first press, because browsers are silent until then, loads only what is played and what comes next, pauses while the page is out of sight, and is never kept for use without a connection. With the data saver of a browser it counts as off until somebody switches it on, in the settings or with the key M. The settings say what is playing and who made it. All fading is done by the audio engine of the browser, not once per frame.

### Languages

[`src/words.ts`](../src/words.ts), [`src/de.ts`](../src/de.ts), [`src/vi.ts`](../src/vi.ts)

American English is written in the code, and German and Vietnamese each in a dictionary whose keys are the English texts. A browser set to one of them gets it by itself, and an option changes it. Whole sentences are translated, with numbers and names put in, and a test finds what is missing or still English. Names of planets, constellations, and stars are those of the Wikipedia in that language, and what has none there keeps its international name. Oxanium has no Vietnamese letters, so Saira takes its place. The page for search engines, the imprint, the privacy policy, and the names of sources stay English, and links are the same in all languages.

German changes words by their place in a sentence. Where a name or a length of time is put in, its dictionary can ask for a case: `{0d}` is the dative, `{0a}` the accusative, and `{0g}` the genitive. So “zu {0d}” becomes “zum Mars” and “zur Erde”, and “3 Tage” becomes “3 Tagen”. Most names have no article. Those that need one within a sentence are listed in `inSentence`. Visitors are addressed with “du”.

### Units and time

[`src/units.ts`](../src/units.ts), [`src/calendar.ts`](../src/calendar.ts), [`src/main.ts`](../src/main.ts)

Metric and 24 hours, with US units and 12 hours as settings. Values are converted first and rounded then. The clock shows the time of the place where the visitor is, as the browser knows it. A screen reader hears every change of the pace, and every date that somebody goes to. Dates in texts and links are in UTC, the same for everybody. Light-years, astronomical units, and wavelengths in millimeters stay as they are.

The fields for a date and a time are those of the browser. Below them is the time zone of that day, because summer has another one than winter. The search understands a year or a date, too. The view stays, the speed goes back to real time, and a link takes the moment along. Whoever searches for their real star sign gets the same fields with one button more: it says which constellation the Sun is in front of by then, by the official borders, and leads there. Until then, space stays at its own date. The constellation is rarely the sign of a horoscope, and the card of the constellation says why.

## The site

### First visit

[`src/main.ts`](../src/main.ts)

The planets, their large moons and the stars come first, about 1.5 MB. The paths of the likely dwarf planets, small moons, asteroids and probes, and the numbers and sizes of the stars without a name, follow after the first picture. The stars for binoculars only come for whoever leaves for the stars or asks for one. The large moons cannot wait, because they decide where their planet stands. Whoever asks for something that is still on its way gets it as soon as it is there.

### What comes when it is needed

[`src/supply.ts`](../src/supply.ts)

Whatever is too much for everybody waits in one line, in which what matters most comes first: what somebody waits for, then what is in view, then what may be needed next. Six pieces come at a time. What nobody needs any more by the time it is its turn is left out, what did not arrive is tried again after ten seconds, and what has not been needed for the longest time goes when there is too much. Browsers set to save data get nothing that is only a guess, and not the dots of all stars for binoculars, but whoever asks for one of these gets it. The speeds of all stars, 1.5 MB, come when somebody opens the timeline. For now, the stars are the only ones that use it. Maps, models, and paths each still have a way of their own.

### Without a connection

[`src/service-worker.ts`](../src/service-worker.ts)

After the first visit, the browser keeps the files of the site, 9 MB with a small map of every surface and all shapes. Larger maps, the models of spacecraft, and the stars for binoculars are kept once seen. The page itself is always asked for first, so that an update shows right away. Browsers set to save data are left alone.

[`src/install.ts`](../src/install.ts)

The menu has a line that puts the site among the apps. Chrome, Edge, and Samsung Internet offer that to a page with an event, which can come before the app has started, so a script in `index.html` keeps it. Then the line is a button. On iPhones and iPads, on a Mac with Safari, and on Android without that event, it leads to the steps, because there only the browser itself can do it. Where nothing of this works, and in the app itself, there is no such line.

### Links

[`src/share.ts`](../src/share.ts)

A view is written into the part of the address after `#`, which browsers never send to a server. Everything read from there is checked first.

### Addresses

[`src/addresses.ts`](../src/addresses.ts)

Everything that can be chosen has one, like `/saturn/`, and the address bar goes along with what is chosen. Where two share a name, what is less close to home gets its kind added: `/hydra/` is the moon, `/hydra-constellation/` the figure. The planets side by side and each tour have one too. Other sites link to them, so they must not change. Stars without a name have no page. Their address is that of the start page with their number, like `/#hip-418`.

### Back and forward

[`src/main.ts`](../src/main.ts)

Going to another object, a ride, the sizes, another route, or the next stop of a tour is a step in the browser's history; moving, zooming, and closing are none. Going back shows exactly the view that was left, with its date, and so does loading the page again. For that, the view is kept in the entry of the history, once a second when it has changed. An empty entry is a link that somebody has just opened in the running page, and nothing is written there until it has been read. The view never leaves the browser.

### Pages

[`scripts/pages.ts`](../scripts/pages.ts), [`src/about.ts`](../src/about.ts), `objects/`

The build writes a page for each address, and one that lists them all. It is the same app, with the facts of the card and their sources as text and as data for search engines, screen readers, and anyone without 3D. Once the app has started, that text is hidden, but stays in the page, because Google starts the app before it reads. What changes with time stands under the minute it was calculated for. `sitemap.xml` comes from the same list and gives that minute, too; [`public/llms.txt`](../public/llms.txt) explains the links to programs that read.

### Previews

[`scripts/build-preview.ts`](../scripts/build-preview.ts)

The pictures that other sites show for a link are drawn by the app itself, at true scale. Objects that would only be a dot share the picture of Saturn. The pictures in the README come from the same script.

### On the server

[`public/.htaccess`](../public/.htaccess), [`404.html`](../404.html), [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml), [`docs/releases`](releases)

Hostinger's web server keeps files with their content in their name for a year and has everything else asked for again. A security policy makes the browser refuse anything from other servers. After a push to `main` with a new number in `package.json`, GitHub runs the checks, builds the site, copies it there, and creates the release with the notes from `docs/releases`. A heading above the notes is the name of the version, and becomes part of the title of the release. A number is new until it has a tag, and what goes online is the commit that has set it. Any other push to `main` only runs the checks, so what is there can be ahead of the site. The pages therefore link to these docs as they were for their version.

### Feedback

[`src/feedback.ts`](../src/feedback.ts)

The menu and every card link to the forms on GitHub, with the view and the version of the site filled in.

### Credits

[`public/credits.txt`](../public/credits.txt), [`src/facts.ts`](../src/facts.ts)

The build puts the credits beside the site, along with the license texts of three.js and of the typefaces. The Sources panel lists the same makers in the app.
