/**
 * One tone: hertz, when it starts and how long it rings, how loud, the pitch it slides to, and from which side it comes
 * (-1 is left). Times are in seconds, or shares of a motion for the sounds of icons.
 */
type Tone = [hertz: number, start: number, length: number, loud: number, to?: number, side?: number]
/** Something that moves through the air: noise whose pitch and side travel evenly through these points. */
interface Swish { air: [number, number, ...number[]]; start: number; length: number; loud: number; q?: number; pan?: [number, number, ...number[]] }
/** Two things that touch. */
interface Knock { knock: number; start: number; loud: number; pan?: number }
export type Part = Tone | Swish | Knock

/** Short answers of the controls, made up of plain tones and noise. None of them claims to be a sound from space. */
export const SOUNDS = {
  hover: [{ knock: 1500, start: 0, loud: 0.12 }],
  tap: [[1568, 0, 0.07, 0.3]],
  // A step on the ruler, or in a list.
  notch: [{ knock: 2300, start: 0, loud: 0.3 }, [1175, 0, 0.05, 0.08]],
  open: [{ knock: 1500, start: 0, loud: 0.25 }, [392, 0, 0.16, 0.2], [587, 0.05, 0.24, 0.2]],
  close: [{ knock: 1200, start: 0, loud: 0.25 }, [587, 0, 0.12, 0.17], [392, 0.05, 0.2, 0.19]],
  on: [{ knock: 2200, start: 0, loud: 0.3 }, [587, 0, 0.12, 0.2], [880, 0.055, 0.24, 0.2]],
  off: [{ knock: 1500, start: 0, loud: 0.28 }, [587, 0, 0.1, 0.17], [392, 0.05, 0.17, 0.19]],
  go: [[392, 0, 0.42, 0.34, 587], [784, 0.07, 0.38, 0.16]],
  // The first flight falls toward a planet, slows down after about 0.45 s, and speeds up again to the next one.
  pass: [{ air: [260, 1100, 240], start: 0, length: 1.4, loud: 0.16, q: 0.9, pan: [-0.5, 0, 0.5] }, [98, 0.38, 1.2, 0.34, 82], [196, 0.4, 1, 0.12], [587, 0.42, 1.1, 0.07]],
  away: [{ air: [190, 420, 1500, 300], start: 0, length: 1.5, loud: 0.15, q: 0.8, pan: [0.5, 0, -0.5] }, [73, 0.1, 1.2, 0.32, 110], [147, 0.12, 0.9, 0.1, 220]],
  step: [[587, 0, 0.16, 0.36], [1174, 0, 0.09, 0.1]],
  pause: [[587, 0, 0.2, 0.34, 440]],
  play: [[440, 0, 0.2, 0.34, 587]],
  ride: [[523, 0, 0.5, 0.26], [784, 0.07, 0.55, 0.24], [1047, 0.14, 0.7, 0.22], [1568, 0.21, 0.9, 0.16]],
  flash: [[1047, 0, 1.5, 0.36], [2097, 0, 0.7, 0.1], [523, 0, 0.5, 0.16]],
  reach: [[880, 0, 0.7, 0.2], [1764, 0, 0.3, 0.05]],
  arrive: [[523, 0, 0.9, 0.24], [659, 0.05, 0.9, 0.2], [784, 0.1, 1, 0.2], [1047, 0.15, 1.2, 0.16]],
  done: [[1047, 0, 0.1, 0.28], [1568, 0.08, 0.26, 0.24]],
  no: [[277, 0, 0.13, 0.36], [233, 0.12, 0.24, 0.36]],
} satisfies Record<string, Part[]>
export type SoundName = keyof typeof SOUNDS

const VOLUME = 0.4
/** A filter leaves little of the noise. With these, `loud` means about the same as for a tone. */
const [KNOCK, SWISH] = [3.5, 2]
/** They only say that something was touched, so the sound of what it does may follow at once. */
const SLIGHT: SoundName[] = ['hover', 'tap', 'notch']
/** Two answers to one action would blur into each other, in seconds. */
const APART = 0.06
/** An answer that comes later than this belongs to nothing anymore, in seconds. A motion is over much sooner. */
const [LATE, MOTION_LATE] = [0.5, 0.06]
const IDLE_MS = 5000

/** On an iPhone, it sounds along with other music, and is silent when the phone is. */
export function audioContext() {
  if ('audioSession' in navigator) (navigator.audioSession as { type: string }).type = 'ambient'
  return new AudioContext()
}

/** The way to the speaker: a soft echo, and a limit for when many tones meet. */
export function room(ctx: BaseAudioContext) {
  const [input, echo, damp, again, limit] = [ctx.createGain(), ctx.createDelay(1), ctx.createBiquadFilter(), ctx.createGain(), ctx.createDynamicsCompressor()]
  // Some sounds come from a side and some do not. A filter that changes between one and two channels can crackle.
  for (const node of [input, damp]) Object.assign(node, { channelCount: 2, channelCountMode: 'explicit' })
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

/**
 * Where the row of random numbers begins. A knock is so short that by chance, one would be three times as loud as the
 * next. So all of them are the same piece of noise, and this one is equally loud at every pitch in use.
 */
const SEED = 9098931
let noise: AudioBuffer | null = null
function noiseOf(ctx: BaseAudioContext) {
  if (noise?.sampleRate !== ctx.sampleRate) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate)
    const samples = noise.getChannelData(0)
    let next = SEED
    for (let i = 0; i < samples.length; i++) samples[i] = ((next = (next * 16807) % 2147483647) / 2147483647) * 2 - 1
  }
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  return source
}

/** Swells quickly and dies away slowly, like the speed of a thing let go. */
const SWELL = Array.from({ length: 33 }, (_, i) => Math.sin(Math.PI * (i / 32) ** 0.6) ** 2)

/** Plays the parts of a sound now. `up` raises it by so many semitones, and `length` is what one unit of its times takes, in seconds. */
export function strike(ctx: BaseAudioContext, out: AudioNode, parts: readonly Part[], up = 0, length = 1) {
  const pitch = 2 ** (up / 12)
  /** Where a part goes: straight on, or to one side. */
  const from = (side = 0) => {
    if (!side) return out
    const pan = ctx.createStereoPanner()
    pan.pan.value = side
    pan.connect(out)
    return pan
  }
  // Starting or ending at full volume would click.
  const fade = (at: number, rise: number, long: number, loud: number) => {
    const volume = ctx.createGain()
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(loud, at + rise)
    volume.gain.exponentialRampToValueAtTime(1e-4, at + long)
    return volume
  }
  for (const part of parts) {
    if (Array.isArray(part)) {
      const [hertz, start, share, loud, to, side] = part
      const [at, long] = [ctx.currentTime + start * length, Math.max(0.03, share * length)]
      const tone = ctx.createOscillator()
      tone.frequency.setValueAtTime(hertz * pitch, at)
      if (to) tone.frequency.exponentialRampToValueAtTime(to * pitch, at + long * 0.6)
      tone.connect(fade(at, 0.006, long, loud)).connect(from(side))
      tone.start(at)
      tone.stop(at + long)
      continue
    }
    const at = ctx.currentTime + part.start * length
    const [source, filter] = [noiseOf(ctx), ctx.createBiquadFilter()]
    filter.type = 'bandpass'
    if ('knock' in part) {
      filter.Q.value = 1.6
      filter.frequency.value = part.knock * pitch
      source.connect(filter).connect(fade(at, 0.001, 0.016, part.loud * KNOCK)).connect(from(part.pan))
      source.start(at)
      source.stop(at + 0.02)
      continue
    }
    const long = part.length * length
    const [volume, pan] = [ctx.createGain(), ctx.createStereoPanner()]
    filter.Q.value = part.q ?? 1.4
    filter.frequency.setValueCurveAtTime(part.air.map((hertz) => hertz * pitch), at, long)
    volume.gain.value = 0
    volume.gain.setValueCurveAtTime(SWELL.map((x) => x * part.loud * SWISH), at, long)
    pan.pan.setValueCurveAtTime(part.pan ?? [0, 0], at, long)
    source.connect(filter).connect(volume).connect(pan).connect(out)
    source.start(at, Math.random() * 0.1)
    source.stop(at + long)
  }
}

export class Sound {
  on = true
  private ctx: AudioContext | null = null
  private out: AudioNode | null = null
  private last = -Infinity
  private slight = -Infinity
  /** The icon that is heard now. The next one takes its place, or a row of buttons would pile up. */
  private moving: GainNode | null = null
  private rest = 0

  play(name: SoundName, up = 0) {
    const now = performance.now() / 1000
    const slight = SLIGHT.includes(name)
    if (now - this.last < APART || (slight && now - this.slight < APART)) return
    this.start(LATE, (ctx, out) => strike(ctx, out, SOUNDS[name], up))
    if (slight) this.slight = now
    else this.last = now
  }

  /** What an icon sounds like while it moves for so many ms. */
  move(voice: readonly Part[], ms: number, loud: number) {
    this.start(MOTION_LATE, (ctx, out) => {
      this.moving?.gain.setTargetAtTime(0, ctx.currentTime, 0.01)
      this.moving = ctx.createGain()
      this.moving.gain.value = loud
      this.moving.connect(out)
      strike(ctx, this.moving, voice, 0, ms / 1000)
    })
  }

  private start(late: number, make: (ctx: AudioContext, out: AudioNode) => void) {
    // Browsers stay silent until somebody has touched the page, and complain about earlier attempts.
    if (!this.on || !navigator.userActivation?.hasBeenActive) return
    const asked = performance.now() / 1000
    try {
      const ctx = (this.ctx ??= audioContext())
      const out = (this.out ??= room(ctx))
      if (ctx.state === 'running') make(ctx, out)
      // Safari may hold this back until the next tap. By then a pile of old tones would sound at once.
      else ctx.resume().then(() => { if (this.on && performance.now() / 1000 - asked < late) make(ctx, out) }).catch(() => {})
    } catch { /* No sound on this device, and nothing depends on it. */ }
    // A waiting audio device drains a phone.
    clearTimeout(this.rest)
    this.rest = window.setTimeout(() => this.ctx?.suspend().catch(() => {}), IDLE_MS)
  }
}
