/**
 * A clock that only moves when it is told to. While a picture is drawn and saved, no time passes for the app, so it can
 * take as long as it needs and the film still runs evenly.
 */
let now = 0
let began = 0
let frames: FrameRequestCallback[] = []
let timers: { id: number; at: number; run: () => void }[] = []
/** Far from those of the browser. */
let nextId = 1e9
/** When each animation of the style sheet was first seen. */
const seen = new WeakMap<Animation, number>()

const realFrame = requestAnimationFrame.bind(window)
const realClear = clearTimeout.bind(window)

/** From here on, everything on the page goes by this clock. */
export async function stopTime() {
  now = performance.now()
  began = Date.now() - now
  performance.now = () => now
  Date.now = () => began + now
  window.requestAnimationFrame = (run) => frames.push(run)
  const later = (run: () => void, ms = 0) => {
    timers.push({ id: ++nextId, at: now + ms, run })
    return nextId
  }
  Object.assign(window, {
    setTimeout: later,
    clearTimeout: (id?: number) => {
      if (id !== undefined && id < 1e9) realClear(id)
      timers = timers.filter((timer) => timer.id !== id)
    },
  })
  // What was asked for before comes once more, and then waits here.
  await painted()
}

/** Until the browser has shown what is there now. */
export const painted = () => new Promise((done) => realFrame(() => realFrame(done)))

/** One picture later. */
export function tick(ms: number) {
  now += ms
  const due = timers.filter(({ at }) => at <= now)
  timers = timers.filter(({ at }) => at > now)
  for (const { run } of due) run()
  const all = frames
  frames = []
  for (const run of all) run(now)
  for (const animation of document.getAnimations()) {
    const since = seen.get(animation)
    if (since === undefined) {
      seen.set(animation, now)
      animation.pause()
      animation.currentTime = 0
    } else if (now - since < Number(animation.effect!.getComputedTiming().endTime)) animation.currentTime = now - since
    else animation.finish()
  }
}
