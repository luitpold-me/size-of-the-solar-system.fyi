/** The music: what is played where, and by whom. The player, the credits, and scripts/build-music.ts all read it from here. */
export type Zone = 'system' | 'beyond'

export const musicConfig = {
  /** Roughly where the heliosphere ends. */
  enterBeyondAU: 120,
  /** Less, so that nothing flips to and fro at the border. The whole system fills 78 AU, and Gonggong gets as far out as 99.9. */
  returnToSystemAU: 100,
  zoneDwellMs: 1500,
  zoneCrossfadeMs: 6000,
  trackCrossfadeMs: 3000,
  /** When the music is switched off, or the page goes out of sight. */
  sleepMs: 400,
  /** The next track is loaded this long before it is needed. */
  aheadMs: 30_000,
  defaultVolume: 0.35,
} as const

export interface Track {
  title: string
  /** Its number on the album. */
  no: number
  seconds: number
  file: string
  /** Where it is played from, s. Any of them can come first, and some stay almost silent for so long: 25 dB below the rest. */
  from: number
}
export interface Album { title: string; by: string; year: number; /** Where it was published. */ url: string; /** What the artist wants to be linked to. */ site: string; tracks: Track[] }

/** That of both. */
export const MUSIC_LICENSE = { name: 'Creative Commons Attribution 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' }

const track = (zone: Zone) => (no: number, title: string, length: string, name: string, from = 0): Track => {
  const [minutes, seconds] = length.split(':').map(Number)
  return { title, no, seconds: minutes * 60 + seconds, file: `${zone}/${String(no).padStart(2, '0')}-${name}.m4a`, from }
}
const [inside, outside] = [track('system'), track('beyond')]

/**
 * Numbers 3 and 9 of the first one, “Eternity” and its reprise, are left out: a voice in them reads from “Pale Blue Dot” by
 * Carl Sagan, all rights reserved, and the license of the music cannot cover that.
 */
export const ALBUMS: Record<Zone, Album> = {
  system: {
    title: 'Light Years', by: 'Stellardrone', year: 2013, url: 'https://stellardrone.bandcamp.com/album/light-years', site: 'https://stellardrone.bandcamp.com/album/light-years',
    tracks: [
      inside(1, 'Red Giant', '3:15', 'red-giant', 10),
      inside(2, 'Airglow', '5:16', 'airglow', 15),
      inside(4, 'Light Years', '6:04', 'light-years', 26),
      inside(5, 'In Time', '3:46', 'in-time', 4),
      inside(6, 'Cepheid', '4:32', 'cepheid', 5),
      inside(7, 'Comet Halley', '3:42', 'comet-halley', 2),
      inside(8, 'Ultra Deep Field', '5:44', 'ultra-deep-field', 4),
      inside(10, 'Messier 45', '2:26', 'messier-45', 14),
    ],
  },
  beyond: {
    title: 'I Want You to Think About Me', by: 'Chris Zabriskie', year: 2026, url: 'https://chriszabriskie.bandcamp.com/album/i-want-you-to-think-about-me', site: 'https://chriszabriskie.com',
    tracks: [
      outside(1, 'Are You Afraid of the Dark Content?', '9:34', 'are-you-afraid-of-the-dark-content'),
      outside(2, 'What If She Doesn’t Need a Scarf?', '8:07', 'what-if-she-doesnt-need-a-scarf'),
      outside(3, 'Made Me Smart, Told Me the Sky Wasn’t Blue', '6:36', 'made-me-smart'),
      outside(4, 'I Hope to Be Able to Live the Rest of My Life Without Ever Having to Make That Choice', '6:19', 'i-hope-to-be-able'),
      outside(5, 'The Definition of Insanity Is Doing Something Over and Over and Over, Right?', '7:18', 'the-definition-of-insanity'),
      outside(6, 'I Want You to Think About Me', '4:56', 'i-want-you-to-think-about-me'),
      outside(7, 'Anyway, Back to Salo', '9:44', 'anyway-back-to-salo'),
    ],
  },
}

/** Which album belongs to a view. It only changes once somebody has stayed on the other side of the border for a while. */
export class Zones {
  now: Zone | null = null
  private since: number | null = null

  /** `au` is how far the view reaches, and `ms` any clock. */
  at(au: number, ms: number): Zone {
    const { enterBeyondAU, returnToSystemAU, zoneDwellMs } = musicConfig
    const here: Zone = au > (this.now === 'beyond' ? returnToSystemAU : enterBeyondAU) ? 'beyond' : 'system'
    // Whoever starts out there does not have to wait.
    if (this.now === null) return (this.now = here)
    if (here === this.now) this.since = null
    else if (ms - (this.since ??= ms) >= zoneDwellMs) {
      this.now = here
      this.since = null
    }
    return this.now
  }

  /** Whether the other album may be needed soon. */
  near(au: number) {
    return this.now === 'beyond' ? au < musicConfig.enterBeyondAU : au > musicConfig.returnToSystemAU
  }
}
