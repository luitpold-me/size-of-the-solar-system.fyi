# Session starter

Start a session with: *"Read `.claude/session-starter.md` and follow it. Tasks: …"*. The tasks are in that message;
this file is the procedure. `CLAUDE.md` binds everything below. Adapted from the one in the `lui.vn` repo.

## 1. Size of a task

- **Small:** one value, a wording, a fix in one file with nothing open. Do it, check it, ship it. No review.
- **Normal:** everything else. Full verification and one independent review.
- **Large:** a new kind of object, a new data source, a new view, or anything that touches more than about ten files.
  Plan first, then split (section 3). Several reviewers with separate areas.

When unsure, it is normal.

## 2. Before you start

1. Read `CLAUDE.md`, and the parts of `README.md` that cover what the tasks touch.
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

1. `npm run check`, then `npm run test:browser` if behavior changed.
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
- Merging to `main`, making the repo or the site public, and changes to other repos need a yes from the user first.
- Finds outside the task go into the report, not silently into the code.

## 7. Lessons

One line each, only what is not obvious from the code. Propose new ones at the end of a session.

- JPL's Sun-centered and planet-centered answers for old probes disagree by thousands of km. Compare the distance to the
  planet as well, not only the position (`scripts/tracks.ts`).
- NASA's kernel files write a single number with or without parentheses. A parser that expects them drops values
  silently.
- A test that fails only sometimes may be right: one of ours pointed to a freeze of 0.4 s, not to bad timing.
- JPL's probe files are put together from several solutions. Look for jumps where they meet before correcting anything
  across such a date.
- After a pause, the first animation frame can carry a time from before it. Two clocks for one gap count it twice.
- Read how a map was made before trusting its colors: the contrast of Viking's Mars was stretched until it looked blue.
- Test drawn pixels, not only formulas. A correct formula can still end up as a dark line across a moon.
- Browser tests run on today's date. Never expect what only today's positions give, or set the date in the test.
