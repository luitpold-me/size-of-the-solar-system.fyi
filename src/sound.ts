/** One tone: hertz, when it starts and how long it rings in seconds, how loud, and the pitch it slides to. */
type Tone = [hertz: number, start: number, length: number, loud: number, to?: number]

/** Short answers of the controls, made up of plain tones. None of them claims to be a sound from space. */
const SOUNDS = {
  tap: [[1568, 0, 0.07, 0.3]],
  go: [[392, 0, 0.42, 0.34, 587], [784, 0.07, 0.38, 0.16]],
  step: [[587, 0, 0.16, 0.36], [1174, 0, 0.09, 0.1]],
  pause: [[587, 0, 0.2, 0.34, 440]],
  play: [[440, 0, 0.2, 0.34, 587]],
  ride: [[523, 0, 0.5, 0.26], [784, 0.07, 0.55, 0.24], [1047, 0.14, 0.7, 0.22], [1568, 0.21, 0.9, 0.16]],
  flash: [[1047, 0, 1.5, 0.36], [2097, 0, 0.7, 0.1], [523, 0, 0.5, 0.16]],
  reach: [[880, 0, 0.7, 0.2], [1764, 0, 0.3, 0.05]],
  arrive: [[523, 0, 0.9, 0.24], [659, 0.05, 0.9, 0.2], [784, 0.1, 1, 0.2], [1047, 0.15, 1.2, 0.16]],
  done: [[1047, 0, 0.1, 0.28], [1568, 0.08, 0.26, 0.24]],
  no: [[277, 0, 0.13, 0.36], [233, 0.12, 0.24, 0.36]],
} satisfies Record<string, Tone[]>
export type SoundName = keyof typeof SOUNDS

const VOLUME = 0.4
/** Two answers to one action would blur into each other, in seconds. */
const APART = 0.06
/** An answer that comes later than this belongs to nothing anymore, in seconds. */
const LATE = 0.5
const IDLE_MS = 5000

/** The way to the speaker: a soft echo, and a limit for when many tones meet. */
export function room(ctx: BaseAudioContext) {
  const [input, echo, damp, again, limit] = [ctx.createGain(), ctx.createDelay(1), ctx.createBiquadFilter(), ctx.createGain(), ctx.createDynamicsCompressor()]
  input.gain.value = VOLUME
  echo.delayTime.value = 0.13
  damp.frequency.value = 1800
  again.gain.value = 0.24
  input.connect(limit)
  input.connect(echo).connect(damp).connect(again).connect(limit)
  again.connect(echo)
  limit.connect(ctx.destination)
  return input
}

/** Plays a sound now. `up` raises it by so many semitones. */
export function strike(ctx: BaseAudioContext, out: AudioNode, name: SoundName, up = 0) {
  for (const [hertz, start, length, loud, to] of SOUNDS[name] as Tone[]) {
    const at = ctx.currentTime + start
    const [tone, volume] = [ctx.createOscillator(), ctx.createGain()]
    const pitch = 2 ** (up / 12)
    tone.frequency.setValueAtTime(hertz * pitch, at)
    if (to) tone.frequency.exponentialRampToValueAtTime(to * pitch, at + length * 0.6)
    // Starting or ending at full volume would click.
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(loud, at + 0.006)
    volume.gain.exponentialRampToValueAtTime(1e-4, at + length)
    tone.connect(volume).connect(out)
    tone.start(at)
    tone.stop(at + length)
  }
}

export class Sound {
  on = true
  private ctx: AudioContext | null = null
  private out: AudioNode | null = null
  private last = -Infinity
  private rest = 0

  play(name: SoundName, up = 0) {
    // Browsers stay silent until somebody has touched the page, and complain about earlier attempts.
    if (!this.on || !navigator.userActivation?.hasBeenActive) return
    const now = performance.now() / 1000
    if (now - this.last < APART) return
    this.last = now
    try {
      const ctx = (this.ctx ??= new AudioContext())
      const out = (this.out ??= room(ctx))
      if (ctx.state === 'running') strike(ctx, out, name, up)
      // Safari may hold this back until the next tap. By then a pile of old tones would sound at once.
      else ctx.resume().then(() => { if (performance.now() / 1000 - now < LATE) strike(ctx, out, name, up) }, () => {})
    } catch { /* No sound on this device, and nothing depends on it. */ }
    // A waiting audio device drains a phone.
    clearTimeout(this.rest)
    this.rest = window.setTimeout(() => this.ctx?.suspend().catch(() => {}), IDLE_MS)
  }
}
