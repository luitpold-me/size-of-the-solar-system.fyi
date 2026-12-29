/** Calculates where thousands of satellites are, beside the page. */
import type { SatRec } from 'satellite.js'
import { readSwarm } from './set-files.ts'
import { recordOf, stateAt, toEcliptic } from './sets.ts'

/** The file from today, the one that came with the site, when that was made, in seconds since 1970, and how many km the unit of the answers has. */
export type Order = { live: string; own: string; made: number; unit: number } | { step: number }
export type Answer = { file: ArrayBuffer } | { step: number; state: Float32Array<ArrayBuffer> } | { failed: string }

/** Steps per day. Between two of them, each satellite follows its ellipse. That Earth is flat at the poles moves it by 100 m until the next one. */
export const STEPS_PER_DAY = 288
/** Whose orbit has ended by now stays inside of Earth, where nobody sees it. In the unit of the answers, an au. */
const GONE = 1e-6

let records: { record: SatRec; epoch: number }[] | null = null
let wanted = NaN
let unit = 1
let busy = false

async function open(url: string) {
  const res = await fetch(url, { cache: 'no-cache' })
  if (!res.ok) throw new Error(String(res.status))
  return new Response(res.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
async function load({ live, own, made, unit: km }: Extract<Order, { live: string }>) {
  unit = km
  // Whatever is wrong with the file from today, there is another one.
  const fresh = await open(live).then((file) => (readSwarm(file).made > made ? file : null)).catch(() => null)
  const file = fresh ?? (await open(own))
  records = readSwarm(file).sets.map((set) => ({ record: recordOf(set), epoch: set.epoch }))
  postMessage({ file } satisfies Answer, { transfer: [file] })
}

async function work() {
  if (busy || !records) return
  busy = true
  for (let done = NaN; done !== wanted && !Number.isNaN(wanted);) {
    const step = wanted
    const t = step / STEPS_PER_DAY
    const state = new Float32Array(records.length * 6)
    records.forEach(({ record, epoch }, i) => {
      const s = stateAt(record, (t - epoch) * 1440)
      if (!s) return state.set([GONE, 0, 0, 0, GONE, 0], i * 6)
      const [p, v] = [toEcliptic(s.place, t), toEcliptic(s.speed, t)]
      for (let k = 0; k < 3; k++) {
        state[i * 6 + k] = p[k] / unit
        state[i * 6 + 3 + k] = (v[k] * 86400) / unit
      }
    })
    postMessage({ step, state } satisfies Answer, { transfer: [state.buffer] })
    done = step
    // The page may want another moment by now.
    await new Promise((r) => setTimeout(r))
  }
  busy = false
}

onmessage = ({ data }: MessageEvent<Order>) => {
  if ('step' in data) {
    wanted = data.step
    work()
  } else load(data).then(work, (error: unknown) => postMessage({ failed: String(error) } satisfies Answer))
}
