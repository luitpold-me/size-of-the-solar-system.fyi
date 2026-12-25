import { ALBUMS, musicConfig, type Track, type Zone } from './albums.ts'
import { audioContext } from './sound.ts'

const FILES = `${import.meta.env.BASE_URL}music/`
const STEPS = 24
/** After a whole album has failed, a press starts another try, but not each of many presses. */
const RETRY_MS = 5000
/** Both sides of a crossfade together stay equally loud. */
const equalPower = (level: number) => Math.sin((level * Math.PI) / 2)

type Param = Pick<AudioParam, 'cancelScheduledValues' | 'setValueAtTime' | 'linearRampToValueAtTime'>

/** The way of one volume between 0 and 1. It can turn around at any time, and goes on from where it is. */
export class Fader {
  private from: number
  private to: number
  private start = 0
  private length = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private readonly param: Param
  private readonly now: () => number
  private readonly gainOf: (level: number) => number

  constructor(param: Param, now: () => number, level = 0, gainOf = equalPower) {
    [this.param, this.now, this.gainOf, this.from, this.to] = [param, now, gainOf, level, level]
    param.setValueAtTime(gainOf(level), 0)
  }

  get level() {
    const share = this.length ? Math.min(1, (this.now() - this.start) / this.length) : 1
    return this.from + (this.to - this.from) * share
  }

  /** All of the way from 0 to 1 takes so many ms, and a part of it less. So both sides of a crossfade stay together when it turns around. */
  go(to: number, ms: number, then?: () => void) {
    const [now, from] = [this.now(), this.level]
    this.length = (Math.abs(to - from) * ms) / 1000;
    [this.from, this.to, this.start] = [from, to, now]
    this.param.cancelScheduledValues(now)
    this.param.setValueAtTime(this.gainOf(this.length ? from : to), now)
    for (let i = 1; i <= STEPS && this.length; i++) this.param.linearRampToValueAtTime(this.gainOf(from + ((to - from) * i) / STEPS), now + (this.length * i) / STEPS)
    clearTimeout(this.timer)
    this.timer = then && setTimeout(then, this.length * 1000 + 50)
  }
}

interface Deck { audio: HTMLAudioElement; fader: Fader; /** Which track lies on it. */ at: number; broken: boolean }

/** All numbers below `count` in a new order. It does not begin with `last`, or that one would be heard twice in a row. */
export function shuffled(count: number, last = -1) {
  const order = Array.from({ length: count }, (_, i) => i)
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  if (order[0] === last) order.push(order.shift()!)
  return order
}

/** Plays one album over and over, each time in another order, on two decks that take turns. */
class Player {
  readonly fader: Fader
  private readonly tracks: Track[]
  private readonly decks: [Deck, Deck]
  /** What is played now comes first. */
  private order: number[]
  private playing = false
  /** Tracks in a row that could not be played. */
  private failed = 0
  private gaveUp = 0
  /** The browser wants another press first. */
  blocked = false
  private readonly heard: () => void

  constructor(ctx: AudioContext, out: AudioNode, zone: Zone, heard: () => void) {
    this.tracks = ALBUMS[zone].tracks
    this.order = shuffled(this.tracks.length)
    this.heard = heard
    const gain = ctx.createGain()
    gain.connect(out)
    this.fader = new Fader(gain.gain, () => ctx.currentTime)
    const deck = (level: number): Deck => {
      const [audio, volume] = [new Audio(), ctx.createGain()]
      audio.preload = 'none'
      // Safari only lets those play later that were touched during a press. Without a file, nothing is loaded.
      audio.load()
      ctx.createMediaElementSource(audio).connect(volume).connect(gain)
      const one = { audio, fader: new Fader(volume.gain, () => ctx.currentTime, level), at: -1, broken: false }
      audio.addEventListener('timeupdate', () => this.follow(one))
      audio.addEventListener('ended', () => one === this.deck && this.next())
      audio.addEventListener('error', () => this.skip(one, one.at))
      audio.addEventListener('playing', () => {
        this.failed = 0
        this.blocked = false
        if (one === this.deck) this.heard()
      })
      return one
    }
    this.decks = [deck(1), deck(0)]
  }

  private get deck() {
    return this.decks[0]
  }

  private get at() {
    return this.order[0]
  }

  /** Nothing of the album could be loaded. */
  get lost() {
    return this.failed >= this.tracks.length
  }

  get track() {
    return this.lost ? null : this.tracks[this.at]
  }

  /** Gets the track that is next to be heard here. */
  load(deck = this.deck, at = this.at) {
    if (deck.at === at) return
    Object.assign(deck, { at, broken: false })
    deck.audio.preload = 'auto'
    const { file, from } = this.tracks[at]
    deck.audio.src = `${FILES}${file}#t=${from}`
  }

  play() {
    if (this.lost) {
      if (performance.now() - this.gaveUp < RETRY_MS) return
      this.failed = 0
    }
    this.playing = true
    const { deck } = this
    // What has failed gets another try when its turn comes.
    if (deck.broken) deck.at = -1
    this.load()
    const { at } = deck
    deck.audio.play().catch((e: DOMException) => {
      if (e.name === 'NotAllowedError') this.blocked = true
      // Otherwise something else was asked for in the meantime.
      else if (e.name !== 'AbortError') this.skip(deck, at)
    })
  }

  /** It goes on from here later. */
  pause() {
    this.playing = false
    this.failed = 0
    for (const { audio } of this.decks) audio.pause()
  }

  private get following() {
    return this.order[1]
  }

  private advance() {
    this.order.shift()
    if (this.order.length === 1) this.order.push(...shuffled(this.tracks.length, this.at))
  }

  private follow(deck: Deck) {
    if (deck !== this.deck || !this.playing) return
    const left = (deck.audio.duration - deck.audio.currentTime) * 1000
    if (left < musicConfig.trackCrossfadeMs) this.next()
    else if (left < musicConfig.aheadMs) this.load(this.decks[1], this.following)
  }

  private next() {
    const [old, other] = this.decks
    this.advance()
    // Should it come next here again, it has to begin anew.
    old.at = -1
    this.decks.reverse()
    old.fader.go(0, musicConfig.trackCrossfadeMs, () => old.audio.pause())
    other.fader.go(1, musicConfig.trackCrossfadeMs)
    this.play()
  }

  /** For a file that is missing or damaged. If all of them are, it stays silent until somebody presses something again. Browsers report each one twice, and the second time can be late. */
  private skip(deck: Deck, at: number) {
    if (deck.broken || deck.at !== at) return
    deck.broken = true
    if (deck !== this.deck || !this.playing) return
    this.failed++
    this.advance()
    if (!this.lost) return this.play()
    this.gaveUp = performance.now()
    this.heard()
  }
}

/**
 * Quiet music, with one album for the solar system and one for everything beyond. Nothing is loaded before `start`, which
 * has to come from a press, because browsers stay silent until then. All fading is left to the browser, so frames cost nothing.
 */
export class Music {
  private ctx: AudioContext | null = null
  private players: Record<Zone, Player> | null = null
  private master: Fader | null = null
  private zone: Zone = 'system'
  private volume: number = musicConfig.defaultVolume
  private muted = false
  /** Meant to be heard now. */
  private awake = false
  private readonly heard: (track: Track | null, zone: Zone) => void

  /** `heard` learns what is playing whenever that may have changed, and `asked` when somebody uses the keys of a keyboard, a headset, or the system. */
  constructor(heard: (track: Track | null, zone: Zone) => void, asked: (on: boolean) => void) {
    this.heard = heard
    document.addEventListener('visibilitychange', this.look)
    navigator.mediaSession?.setActionHandler('play', () => asked(true))
    navigator.mediaSession?.setActionHandler('pause', () => asked(false))
  }

  /** On, but nothing could be loaded. */
  get lost() {
    return this.awake && this.players![this.zone].lost
  }

  get playing() {
    return this.awake && this.ctx?.state === 'running' && !this.players![this.zone].blocked
  }

  /** Begins, or goes on. Also tries again after a browser or a phone call has stopped it. */
  start() {
    if (this.muted || document.hidden || (this.playing && !this.lost) || !navigator.userActivation?.hasBeenActive) return
    try {
      this.ctx ??= audioContext()
    } catch {
      return
    }
    const { ctx } = this
    if (!this.players) {
      const master = ctx.createGain()
      master.connect(ctx.destination)
      this.master = new Fader(master.gain, () => ctx.currentTime, 0, (level) => level)
      const player = (zone: Zone) => new Player(ctx, master, zone, () => zone === this.zone && this.tell())
      this.players = { system: player('system'), beyond: player('beyond') }
      this.players[this.zone].fader.go(1, 0)
    }
    ctx.resume().catch(() => {})
    this.players[this.zone].play()
    if (!this.awake) this.master!.go(this.volume, musicConfig.trackCrossfadeMs)
    this.awake = true
  }

  setZone(zone: Zone) {
    if (zone === this.zone) return
    const before = this.zone
    this.zone = zone
    if (!this.players) return
    const [from, to] = [this.players[before], this.players[zone]]
    from.fader.go(0, musicConfig.zoneCrossfadeMs, () => from.pause())
    to.fader.go(1, musicConfig.zoneCrossfadeMs)
    if (!this.awake) return
    to.play()
    this.tell()
  }

  /** The other zone may be needed soon. */
  prepare(zone: Zone) {
    if (this.awake) this.players?.[zone].load()
  }

  setVolume(volume: number) {
    this.volume = volume
    if (this.awake) this.master!.go(volume, 100)
  }

  setMuted(muted: boolean) {
    this.muted = muted
    if (muted) this.sleep()
  }

  dispose() {
    document.removeEventListener('visibilitychange', this.look)
    this.setMuted(true)
    this.ctx?.close().catch(() => {})
  }

  /** On a phone, it would go on in the pocket. */
  private readonly look = () => {
    if (document.hidden) this.sleep()
    else if (this.players) this.start()
  }

  private sleep() {
    if (!this.awake) return
    this.awake = false
    this.master!.go(0, musicConfig.sleepMs, () => {
      for (const player of Object.values(this.players!)) player.pause()
      this.ctx!.suspend().catch(() => {})
    })
    this.tell()
  }

  private tell() {
    const track = this.awake ? this.players![this.zone].track : null
    const { by, title } = ALBUMS[this.zone]
    if (track && 'mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: by, album: title })
    this.heard(track, this.zone)
  }
}
