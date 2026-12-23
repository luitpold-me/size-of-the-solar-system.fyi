/** Calculates where the small bodies are, beside the page, so that a jump over decades never stops the picture. */

import manifest from './data/swarm.json'
import { PARTS } from './groups.ts'
import { advance, type Tugs } from './swarm.ts'

export type Order = { file: string } | { step: number }
export type Answer = { part: number; step: number; state: Float32Array<ArrayBuffer> } | { failed: string }

let tugs: Tugs
/** Every part knows for which step it holds its state, and which one the page has. */
let parts: { state: Float64Array; at: number; sent: number }[] = []
let wanted = NaN
let busy = false
let turn = 0

async function load(file: string) {
  const res = await fetch(file)
  if (!res.ok) throw new Error(String(res.status))
  const all = new Float32Array(await res.arrayBuffer())
  let from = manifest.steps * (3 + 3 * manifest.gm.length)
  tugs = { ...manifest, pulls: Float64Array.from(all.subarray(0, from)) }
  parts = PARTS.map(({ count }) => ({ state: Float64Array.from(all.subarray(from, (from += count * 6))), at: 0, sent: NaN }))
}

async function work() {
  if (busy || Number.isNaN(wanted)) return
  busy = true
  // Always the next one, never the first again: at a year per second a slow device would not get past the first few.
  for (let done = 0; done < parts.length; turn = (turn + 1) % parts.length) {
    const p = parts[turn]
    const step = wanted
    if (p.sent === step) {
      done++
      continue
    }
    done = 0
    advance(p.state, p.at, step, tugs)
    p.at = p.sent = step
    const state = Float32Array.from(p.state)
    postMessage({ part: turn, step, state } satisfies Answer, { transfer: [state.buffer] })
    // The page may want another moment by now.
    await new Promise((r) => setTimeout(r))
  }
  busy = false
}

onmessage = ({ data }: MessageEvent<Order>) => {
  if ('step' in data) {
    wanted = data.step
    work()
  } else load(data.file).then(work, (error: unknown) => postMessage({ failed: String(error) } satisfies Answer))
}
