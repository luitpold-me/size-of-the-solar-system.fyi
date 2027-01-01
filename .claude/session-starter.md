# Session starter

Start a session with: *"Read `.claude/session-starter.md` and follow it. Tasks: …"*. The tasks are in that message;
this file is the procedure. `CLAUDE.md` binds everything below. Adapted from the one in the `lui.vn` repo.

## 1. Size of a task

- **Small:** one value, a wording, a fix in one file with nothing open. Do it, check it, commit it. No review.
- **Normal:** everything else. Full verification and one independent review.
- **Large:** a new kind of object, a new data source, a new view, or anything that touches more than about ten files.
  Plan first, then split (section 3). Several reviewers with separate areas.

When unsure, it is normal.

## 2. Before you start

1. Read `CLAUDE.md`, and the parts of `docs/` that cover what the tasks touch.
2. Ask only what the code, the sources or a sensible default cannot answer, all in one round, recommended answer first.
3. Say so before you start if a part is worth `xhigh` effort: coordinate frames, curve fitting, flybys, precision.

## 3. Working with several agents

Parallel agents save time only when their work does not meet. Otherwise do it yourself.

- **Split by files.** Each agent owns a list of files nobody else edits. If two parts need the same file, one agent
  does both. `src/main.ts` always stays with the main session, which also joins the parts.
- **Agree on the seams first.** Write the shared types and function signatures before anyone starts, and put them into
  every brief.
- **Brief fully:** goal, files owned, files to read, signatures, sources to use, how to verify, and what is out of
  scope. An agent knows nothing else.
- **Good to split:** surface maps for different bodies, research on different sources, separate modules with a fixed
  interface, tests for finished code. **Bad to split:** camera, input and rendering, which only make sense together.
- **Never in parallel:** requests to JPL Horizons, data builds, commits, dev servers.
- At most four at once. Agents do not commit. The main session reads every result, runs the checks itself and is
  responsible for what goes in.

## 4. Verify

1. `npm run check`. If behavior changed, run the browser tests of the files it touches, then push: GitHub runs all of
   them in three engines. Read what failed there with `gh api repos/{owner}/{repo}/actions/jobs/{id}/logs`. Before
   shipping, the complete run on a computer with a graphics card counts.
2. Look at it: screenshots at 390 and 1440 px, more when layout changed. Console clean.
3. Whatever moves or accepts input: keyboard, touch, reduced motion, in Chromium, Firefox and WebKit.
4. Anything per frame: measure with the processor slowed down four times. 60 frames per second is the bar.
5. New data: compare with an independent answer, not with the input of the fit.

Real phones and the final look are the user's part. Say what was not checked.

## 5. Independent review

For normal and large tasks, after your own checks pass and before calling the work done.

- **Who:** `general-purpose` agents that did not write the code. Fresh ones, never a fork, because a fork shares your
  blind spots. One for a normal task; for a large one or a full audit up to four, each with its own area:
  1. **Data and science:** values against their sources, units, frames, formulas, claims in the texts.
  2. **Behavior:** camera, input, time, state, edge cases, races, precision, cost per frame.
  3. **Interface:** layout on phones, accessibility, wording, honesty of what is shown.
  4. **Project:** security, dependencies, licenses, build, tests that prove nothing, needless complexity.
- **Brief:** the area, the range (`git diff main...HEAD`, or all files), `CLAUDE.md`, and the known limits. Give the
  code, not your opinion of it, and do not say what you expect them to find.
- **Limits:** reviewers read and run, but edit nothing in the repo, build no data and do not contact JPL. Notes and
  trial scripts go into the scratchpad.
- **Report:** each finding with `file:line`, the concrete case in which it goes wrong, the evidence (a command and its
  output, or the source), and a severity: *wrong* (shows or does something false), *weak* (works, but breaks easily or
  costs too much), *small*. No praise, no style remarks. "Nothing found" is a valid result.
- **Afterwards:** reproduce each finding before fixing it; reviewers are wrong too. Fix the confirmed ones, rerun the
  checks, and list for the user what was fixed, what was rejected and why, and what is left for later.

## 6. Ship

- Commit and push after every iteration, on the working branch. The message says what changed and why.
- Merging and shipping are two steps. Each needs a yes from the user first, and a yes to one is none to the other.
  Changes to other repos and to lui.vn need one, too.
- **Merging:** a push to `main` runs the checks and puts nothing online. Whatever is there goes along with the next
  version, so it has to be finished. Leave the version alone: another session may be about to take the same number.
- **Shipping:** a number in `package.json` that has no tag yet puts the site online, as of the commit that has set it,
  and then creates the tag and the release. Never create those by hand before. Usually once a day at most, but a fix for
  something broken does not have to wait for that.
  1. Get the newest `main` and do the complete browser run on it.
  2. Pick the number: `1.7.0` if there is something new to see, `1.6.1` if there are only fixes, `2.0.0` if it is
     basically a new site.
  3. Write the notes for visitors into `docs/releases/1.7.0.md`, about everything since the last tag
     (`git log v1.6.0..`), in the style of the ones before. Without them, the checks fail.
     A version with something new gets a name, a version with only fixes needs none. The name is a heading in the first
     line, like `# Here be dragons`, with an empty line below, and the release is then called "1.10.0: Here be dragons".
     It is short, in sentence case, and says or hints at what is new. The user picks it: suggest two or three.
  4. Set the number with `npm version 1.7.0 --no-git-tag-version`. Commit it with the notes and nothing else, and push
     to `main`. If `main` has moved on by then, begin again with what is new there.
  5. Look at the live site and at the release. The version in the menu leads there.
- **If shipping fails:** start the workflow "Deploy" by hand. It tries the same commit again. The next push to `main`
  does that, too. If the version cannot go online as it is, fix it and take the next number. If "Deploy" says that the
  commit of the number lacks its notes or the version before, set the number back, and then again on top of `main`.
- **Going back:** revert the commit of the version on `main` and start "Deploy" by hand. That copies the version before
  from its tag.
- Finds outside the task go into the report, not silently into the code.

## 7. Lessons

Short, and only what is not obvious from the code. Propose new ones at the end of a session, and take out those that a
test or the code has made needless.

### Sources and data

- JPL's Sun-centered and planet-centered answers for old probes disagree by thousands of km. Compare the distance to the
  planet as well, not only the position (`scripts/tracks.ts`).
- JPL's probe files are put together from several solutions. Look for jumps where they meet before correcting anything
  across such a date.
- Horizons says how uncertain a path is only when asked (`VEC_TABLE 2XA`). Read the sheet of the object, too, for words
  like "rough" or "prediction".
- NASA's kernel files write a single number with or without parentheses. A parser that expects them drops values
  silently.
- Check fits with moments they have not seen, and values against physics. Kepler's third law exposes impossible orbits
  and typing errors in catalogs.
- Cite the source that measured that very value. Look up every DOI and arXiv number by its title, and look for a newer
  paper by the same authors and for an online supplement. Open every link: of ten written from memory, four were missing
  or did not say it.
- The newest paper is not always right, and a smaller stated error is not the better measurement. Catalogs that collect
  values hold outdated ones. Recompute what a paper says it calculated.
- Masses of small moons on Wikipedia can come from an assumed density. Published rotation models of small moons drift
  within decades.
- Event times of missions may be the time at which the signal reached Earth.
- Read how a map was made before trusting its colors: the contrast of Viking's Mars was stretched until it looked blue.
  Read what a picture leaves out, too.
- "Farthest", "everything" and "always" need a point of view and a check against the known limits. "Largest" and
  "closest" have to hold for all there is, and not only for what is here. The text of a card must be true on every date
  from 1950 to 2100.
- Look up a star in another catalog together with its brighter neighbors, also those that are not shown. Alone, a
  companion gets the number, the type, and the planets of the star beside it.
- Do not trust a very small distance from Gaia unless a second measurement agrees. A bad fit can make a star that is
  far away look like one of our closest neighbors.
- Licenses of two sources may not mix, and the license of a piece of music may not cover the samples in it. Listen for
  voices.
- The error of a fit says nothing about what the fit has left out. Count that, too, and say what is shown there.
- A text that several objects share has to be true for each of them. Hubble has no engines, and where Chandra will be is
  known for months.
- Catalogs give a fragment the launch of what it was once a part of, and a small satellite that the ISS has let go of
  the launch of the ISS in 1998.
- Sites that limit requests get few, large ones. When `BODIES` grows, rerun every build script that loops over it.

### Numbers and drawing

- Test drawn pixels, not only formulas. A correct formula can still end up as a dark line across a moon.
- Differences of numbers near 1 lose everything in 32-bit shaders. At the center of the galaxy, even 64 bits are only
  good to about 32 km.
- Light below 1/255 vanishes, and overlapping dots that add up fake brightness. Compare brightness as light, not as
  pixel values.
- The sign of a value that is 0 in theory is decided by rounding and flips from frame to frame. Round after converting
  units, not before.
- Values that belong together are rounded together. The moment of an orbit, rounded alone, moved satellites by 1.5 km.
  Test what is read back from the file.
- Take speed and direction from the model, not from two places. At the end of the data and where two orbits meet, their
  difference is nothing or a jump.
- Among thousands of objects, some have no value at some moment, like a satellite that has burned up. One of them is
  enough to throw in every frame.
- A sampled path must include its last moment. A search for a maximum needs steps shorter than the fastest event.
- Turning by half a circle needs to be told the side. A state that may be 0 is compared with null.
- After a pause, the first animation frame can carry a time from before it. Two clocks for one gap count it twice.
- What glides in real time follows the time, never the number of frames, and has to be tested that way.
- Count what is worked on per frame after adding many objects. Many new things in one frame freeze the page, so give
  such work a time budget.
- Compare frame times with the version before. If all of them have doubled, the computer is busy.

### Interface

- Look at new markers and controls in every view, up close to a planet, and while a flight is under way. What works from
  the top can fail in the free view.
- Look at every layout at 360 × 640 in German and Vietnamese, on a phone on its side, with a crowded date, and with
  forced colors. A longer label pushes others out of room.
- Links have to wait for data that arrives late. What it replaces has to leave the scene, and not only the list.
- Where no frames run, as behind the menu, buttons do not refresh their state by themselves. An option must show at once
  there, too.
- Shared rules with an id beat rules for a state with a class. Search the whole stylesheet for a new class name first. A
  raised `z-index` makes the whole box catch clicks.
- Names are longer in Vietnamese. Room kept for them on both sides once made the planets in Sizes half as large, and no
  test in English saw it.
- The box that is tested for room must be the box that is drawn. Measure text only after its font has loaded.
- A visually hidden button can still be reached by keyboard, and one that looks free can be covered.
- Popovers stand above everything, so close them when the focus or a sheet changes. A dialog that is not modal needs its
  own `inert`, Escape and way back.
- Act on `click`, not on release. A tap that closes something must not reach what is below it. What slides under a
  resting pointer was not pointed at.
- Two fingers are reported one after the other. Judge a gesture only after both have been heard.
- Animate icons with a list of `translate`, `scaleX` and `skewY`, not with `matrix()`. Between two steps, that one can
  throw lines far out of an icon that is nearly flat.
- Before adding a mechanism, look for one that the browser or this code already has.
- Write whole sentences in the code, so that they can be translated, and keep the English key apart from the name that
  is shown.
- After a change of look or behavior, search the cards, the list of controls, `docs/` and the README for sentences that
  describe the old one.

### Browsers

- iOS sends no `click` for the bare background, and `:hover` stays after a tap. `beforetoggle` comes with the press, but
  `toggle` much later in WebKit, and `close` of a dialog later, too.
- `backdrop-filter` on hundreds of hidden elements stops Safari for seconds. A cache with room for fewer things than are
  needed at once reloads forever.
- Browsers freeze `history.state` before `pagehide`. Test an entry of the history by leaving it for the second time.
- `\b` in regular expressions only knows ASCII letters, so it fails in Vietnamese.
- `npm run dev` working does not mean that the build works. A running server keeps the old Vite config and the old
  `scripts/pages.ts`. What a worker imports is bundled a second time, and importing a constant from the file of a worker
  runs that file in the page.

### Tests

- Prove a new test by breaking the code on purpose. Aim it at the hard case, and take the expected value from outside
  the code.
- Browser tests run on today's date. Never expect what only today's positions give, or set the date in the test. Set the
  time zone, and pick by name, not by place in a list.
- Set the clock three weeks ahead, and let the server answer late or never. That is how a version looks after a while.
- A cast to a type hides a field that is missing in a JSON file.
- Browser tests need port 5173. The settings that skip the first visit belong to that address.
- A test that fails only sometimes may be right: one of ours pointed to a freeze of 0.4 s, not to bad timing. If it
  fails alone as well, it is real. Then try it on the last commit before searching the new code.
- `| tail`, `| grep` and `;` hide a failing exit code: chain with `&&` before a commit. A log that ends in the middle of
  a line is a full disk or a dead process, and a result that looks too good may be a crash.
- Things that last only a moment must be recorded in the page, not asked for from outside. To find flicker, film it and
  look for frames that go A, B, A. Pictures of an animation wait for its end.
- Playwright: `evaluate` counts as a gesture of the user, media in WebKit bypasses `route`, and its polling uses
  `requestAnimationFrame` itself. `window.app` can be called with what no visitor can reach.
- A test must not leave or reload a page before it is complete. WebKit reports the files that no longer arrive.
- In the cloud, only Chromium runs. Firefox and WebKit are only seen on GitHub, so push early.
- Two quick taps must neither wait for frames in between nor come with no gap at all.
- Test the first visit with empty storage and read the address bar. Being offline is only honest with the server
  stopped. Drawing without a graphics card can drop tiles, so compare with the canvas before hunting a fault.
- Without a graphics card, draw with Mesa (`--use-angle=gl-egl`, as in `playwright.config.ts`). SwiftShader, which
  Chromium brings along, needs nearly three times as long. Run a new failure alone, and on the last commit, before
  searching the code.
- A slow machine finds what a fast one hides: a test that reads a place before the next picture, and once a style that
  only won until the ruler had folded up. Wait for the state, not for a time, before reaching for `@local`.
- `npm run data:preview readme` opens eight pages first that it does not need, which is too much for a slow computer.
- Real files show what placeholders hide: the music came in 96 kHz.
- Leave `src` alone while browser tests, reviewers or the user's phone are on the development server. With a checkout of
  their own (`git worktree add`), the work can go on beside them. Below `.claude/worktrees`, `git add -A` takes it
  along, and the unit tests run twice. A checkout that only links to `node_modules` gives one font two addresses, and
  browsers warn about that. Unit tests with time limits do not run beside browser tests, and GitHub's
  machines are slower.

### Reviews and release

- A reviewer who plays a first-time visitor finds what readers of the code do not. Proofreaders do not know the code, so
  check what they correct. Look for files that reviewers left behind.
- The complete browser run comes once, after the last change of a round and before the push, not after every small fix.
- A mistake in `public/.htaccess` takes the whole site down. Try it in a local Apache first, with a copy of `dist`.
- Hostinger does not always answer GitHub's machines: run the job again. When one read the site itself, the answer was
  403, so a workflow gets what it needs from the server over SSH. The delivery network repacks JPG and PNG and does not
  pass on `Accept`, so an address has one content only.
- Try each request of a new workflow from GitHub's machines before the release that needs it, also those to our own
  site. "Satellites" runs the script of the newest version, so a fix to that only counts once it is online.
- An older npm than that of the Node in `.nvmrc` drops lines from `package-lock.json`. Look at the changes before a
  commit.
- Compare the live files with the build, byte for byte. The first time, this showed pages that named a day but gave
  values for a minute.
- Deployment has its own key. Never use one of the user's.
- A page made for the user is a single file that needs nothing else, looks right in Firefox and WebKit, too, and has its
  facts checked against the repo.
