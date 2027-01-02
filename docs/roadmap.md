# Roadmap

What may come next, in this order, and why. It is a plan and no promise, so there are no dates. What the site does not show, or not exactly, is listed under [known limits](known-limits.md).

Whatever is built has to follow the two rules of the [README](../README.md#two-rules): true scale, and nothing made up. An idea without a source for its data stays an idea.

## Where this comes from

In December 2026, six testers used version 1.11.1 like visitors: somebody on a phone who comes from Google with one question, somebody curious without a goal, an amateur astronomer, a teacher who prepares a lesson, a student in Vietnam with a small phone, and somebody who is blind and uses a screen reader. All six were played by Claude, the AI that also wrote the code. They saw only what is on the screen, or what a screen reader says, and had to say what they expect before every click. An automated check of accessibility came on top.

That finds dead ends and unclear words. It says nothing about what only people can tell. So three people used version 1.13.0 after that, and left about fifty notes. Most of them had one cause: too much on the screen at once. Several asked what they were looking at. Nobody asked for comets or eclipses. That has changed the order below.

What was small has been fixed right away, and the controls have been arranged anew. After that came answers to what everybody had asked: which way is up, and why Pluto was not among the sizes. The rest is here.

## Now

### Cards that people like to read

The details are right, and hard to scan. A new card begins with a picture and three large numbers. Photos of spacecraft and surfaces come from NASA, which allows that with credit, and load only when a card opens. Flags say whose spacecraft it was. Logos of agencies do not, because they need a permission.

### The galaxy explains itself

- A legend on the screen for what is measured there one by one: pulsating stars, places where stars are born, and star clusters. Today, it is only in the details, where it is easy to miss.
- The arms show from the start, but nothing says why one half looks empty. One sentence would do: dust hides it from us.
- The way out no longer stops for the names of the stars, and the glow and the stars take less work. How smooth it is now has to be measured on real devices (`npm run compare`).
- A flash of light is a sphere and looks like a ring. The sphere should show, faintly.

### Earth up close

The map of Earth has 9.8 km per pixel, and 19.6 km on phones. From the height of the ISS, a pixel of the screen covers about 0.4 km, so behind the most detailed model of the site lies a blur. Earth also has no clouds, and it is always December 2004.

- **Sharper ground.** NASA's Blue Marble has 500 m per pixel, close to what can be seen from the height of the ISS. In tiles that load only when they are needed, that is about 110 MB on the server, or 28 MB down to 1 km. That estimate comes from 64 random tiles. The twelve months of the same source would bring the seasons.
- **Clouds of the day.** NASA publishes a picture of the whole Earth every day, half a megabyte at the size needed. It could come the way the orbits of the satellites do. It has gaps: the winter pole is dark, and the reflection of the Sun leaves stripes.
- **Open:** where the tiles live, because the repository already holds about 170 MB, and what to show on days without a picture. Clouds of another day would be made up.
- The tiles should work for every body. The Moon and Mars come next.

### Eclipses

Planets and moons throw no shadow on each other. All positions are here already, so the shadow of the Moon on Earth can be calculated, and so can eclipses of the Moon, the shadows of Jupiter's moons, and a list of dates to go to. The next total eclipse of the Sun is on August 2, 2027.

### Comets

None has a name or a card here, and the search does not say so. Only two that also count as centaurs, Chiron and Echeclus, are among the dots. JPL has orbits for Halley, Hale-Bopp, 67P, and the three visitors from other stars: 1I/ʻOumuamua, 2I/Borisov, and 3I/ATLAS. ESA has the measured shape of 67P, from Rosetta. Gas that streams out pushes comets off their course, so their paths need the same care as those of the probes. How a tail looks on a given day is hardly ever measured, so at first there may be none.

### Time that everybody can compare

The clock shows local time, while the dates in lists are in UTC. So a flyby on August 25 can begin on August 24. An option for UTC and a sign beside the clock would settle that. What is only a sentence on a card today, like the pass of Apophis on April 13, 2029, should be a moment to go to, as with the probes.

## Next

- **Where people and probes have landed.** On the Moon, two testers looked for the astronauts, and found nothing. The places of the landings on the Moon, Mars, Venus, and Titan are published, and a point with a card is enough.
- **Where the ISS is right now, in words.** Its card has the height and the speed, but does not say what lies below it. That was the question of one tester.
- **What there is to see.** “What you see here” says where a map comes from. It could begin with what everybody notices, like the dark plains of the Moon.
- **A lineup of your own.** The view with the planets side by side could hold any objects: only Earth and Neptune, or Bennu beside the ISS. That view already says that its distances are not true.
- **The star of your birthday.** The star whose light left when you were born. Everything it needs is here. The date would stay in the browser.
- **German and Vietnamese that can be found.** All languages share one address, so search engines only know the English pages. Each language needs addresses of its own.
- **For the classroom, and for friends.** A picture to send and not only a link, a short link and a code to scan, options that travel with a link, a view that other sites can embed, and a clear answer to the question of who may use the pictures.
- **Who else is at the Lagrange points.** Of all spacecraft there, only Webb is here. JPL has paths of SOHO, ACE, Wind, DSCOVR, Aditya-L1, and IMAP around L1, and of Euclid and Roman around L2. Some of their predictions end within weeks, so those need new data often.
- **Space is empty, also with asteroids.** Their dots make it look full. The first sight of them should say how large they really are.
- **What waits in the background.** A flash of light or the introduction comes back when a card is closed, even far away in the galaxy. It should end when somebody leaves for the stars.
- **After a tour.** A tour can change the way of looking at space. Whoever leaves it should get back the one they had.
- **Music.** Choose a track. The settings only say which one plays.
- **A better first minute.** Say in one sentence what this is, before the flight. One tester asked whether it is a game. The introduction that is offered after it has eight steps, which may be too many.
- **More words for ears.** Sizes in the view about sizes, and an introduction that explains the keys and not only the mouse.

## Later

- **The Sun of today.** Its spots are always those of May 2024. NASA's SDO has a new picture every day, but only of the side that faces Earth. What is behind would be up to weeks old, and has to look like that.
- **The sky from Earth.** Jupiter and its moons as in a telescope, and a planet as it stands in the sky tonight.
- **What circles the Moon and Mars.** These orbiters are missing, like Dawn at Vesta and Ceres and MESSENGER at Mercury.
- **Planets of other stars.** The search counts them, and the map does not have them. Many orbits are only half known, so it needs a way to show that honestly.
- **Rings, moons, and storms that are missing.** The strands of Saturn's F ring, the arc in its G ring, and its ring along the orbit of Phoebe, the moons of asteroids, and a newer Jupiter every year.

## Ideas

Not decided, and some of them may be nonsense.

- **Walk it.** A solar system as long as your street: the phone counts your steps by its location, which it keeps to itself, and says when you pass a planet.
- **Stand in it.** True scale in a headset, where a planet is as wide in the sky as it would be.
- **How far our radio has come.** A sphere around the Sun, as wide as the first strong signals have traveled, and the stars it has reached.
- **Hear the distance.** The empty way between two planets as silence of the right length.
- **A quiet screen.** The present, with nothing but space, for a wall or a museum.

## Not planned

- **Larger planets,** not even as an option.
- **Accounts, ads, and trackers.**
- **Points, badges, and quizzes.** Distances do not need them.
- **A chat with an AI.** It would say things without a source.
- **Moving planets around.** Other programs do that well. Here, everything is where it really is.
- **Walking on the ground.** For most bodies, nobody has measured it finely enough.

## Missing something?

[Tell me](https://github.com/luitpold-me/size-of-the-solar-system.fyi/issues/new/choose), or write to hi@lui.vn.
