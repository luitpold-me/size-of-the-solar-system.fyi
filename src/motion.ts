import type { Part } from './sound.ts'
import type { IconName } from './ui.ts'

/** One part of an icon on its way, and back to where it rests. */
interface Move {
  /** Which part of the drawing. Without it, all of it. */
  part?: number
  ms: number
  /** Starts so many ms after the first one. */
  late?: number
  /** Around this point of the 24 px grid instead of its middle. */
  around?: string
  easing?: string
  frames: Keyframe[]
}
interface Motion {
  readonly moves: readonly Move[]
  /** What it sounds like. Times are shares of the whole motion, so that both stay together when one of them changes. */
  voice: Part[]
}

type Pose = (share: number) => string
const at = (pose: Pose, share: number, offset?: number, easing?: string): Keyframe => ({ transform: pose(share), ...(offset === undefined ? {} : { offset }), ...(easing ? { easing } : {}) })
const [OUT, HOME] = ['cubic-bezier(0.2, 0.7, 0.3, 1)', 'cubic-bezier(0.45, 0, 0.4, 1)']
/** Out, back a little too far, and home. */
const bump = (pose: Pose) => [at(pose, 0, 0, OUT), at(pose, 1, 0.38, HOME), at(pose, -0.2, 0.72, 'ease-in-out'), at(pose, 0, 1)]
/** The same after a run-up in the other direction. */
const leap = (pose: Pose) => [at(pose, 0, 0, 'ease-out'), at(pose, -0.38, 0.22, 'cubic-bezier(0.3, 0, 0.2, 1)'), at(pose, 1, 0.58, HOME), at(pose, 0, 1)]
/** To and fro, less each time. */
const rock = (pose: Pose) => [at(pose, 0), at(pose, 1, 0.28), at(pose, -0.55, 0.6), at(pose, 0.2, 0.82), at(pose, 0)]
/** Turned by an angle after which it looks the same, so it ends there. */
const round = (degrees: number): Keyframe[] => [{ transform: 'rotate(0deg)' }, { transform: `rotate(${degrees}deg)` }]
const AWAY = 'cubic-bezier(0.35, 0, 0.2, 1)'
const right = (px: number): Pose => (x) => `translateX(${px * x}px)`
const grow = (by: number): Pose => (x) => `scale(${1 + by * x})`

// The cube of the free view, which turns by a quarter for real. Its top is a square whose corners lie on a circle of this
// radius, in px, seen from above at an angle.
const [WIDE, FLAT] = [9.9, Math.sqrt(1 / 3)]
const DEGREE = Math.PI / 180
/** Where an upright edge of it stands: 0 is in front, 90 to the right. */
const edge = (degrees: number) => [WIDE * Math.sin(degrees * DEGREE), WIDE * FLAT * Math.cos(degrees * DEGREE)]
/** A side between two edges, a quarter apart, on its way to another place. Not a matrix: from one that is almost flat, browsers go astray. */
const side = (from: number, to: number) => {
  const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = [from, from + 90, to, to + 90].map(edge)
  const [wide, steep] = [(dx - cx) / (bx - ax), (dy - cy - by + ay) / (bx - ax)]
  const [x, y, slope, share] = [cx - wide * ax, cy - ay - steep * ax, Math.atan(steep) / DEGREE, wide].map((n) => n.toFixed(4))
  return `translate(${x}px, ${y}px) scaleX(${share}) skewY(${slope}deg)`
}
/** Its top lies this far above its middle, px. */
const HIGH = (WIDE * FLAT).toFixed(4)
const lid = (turned: number) => `translateY(-${HIGH}px) scaleY(${FLAT}) rotate(${-turned}deg) scaleY(${1 / FLAT}) translateY(${HIGH}px)`
/** A side during a part of the turn. The steps are short enough that straight lines between them do. */
const sides = (from: number, to: number, start: number, end: number): Keyframe[] => Array.from({ length: (end - start) / 7.5 + 1 }, (_, i) => {
  const turned = start + i * 7.5
  return { transform: side(from, to + turned), offset: turned / 90 }
})

/** When each beep of a satellite begins, as a share of the motion, and how long it lasts. */
const BEEPS = [0.02, 0.35, 0.68]
const LONG = 0.17
const beeps = (pose: (on: boolean) => Keyframe): Keyframe[] => [
  { ...pose(false), offset: 0, easing: 'step-end' }, ...BEEPS.flatMap((start) => [{ ...pose(true), offset: start, easing: 'step-end' }, { ...pose(false), offset: start + LONG, easing: 'step-end' }]), { ...pose(false), offset: 1 },
]

/**
 * What each icon does when it is pressed or pointed at: once, in about half a second or less, and what it means. Up and out
 * rises in pitch, down and in falls, and what goes to a side is heard from there. The notes are G, A, B, D and E, which fit
 * to the answers of the controls (sound.ts).
 */
export const MOTIONS: Record<IconName, Motion> = {
  // Three bars that draw in, top to bottom, and the gear beside them goes on by two teeth.
  menu: {
    moves: [...[0, 1, 2].map((part) => ({ part, ms: 340, late: part * 50, around: '2px 12px', frames: bump((x) => `scaleX(${1 - 0.24 * x})`) })), { part: 3, ms: 440, easing: AWAY, around: '17.2px 16.2px', frames: round(120) }],
    voice: [[659, 0.04, 0.16, 0.05], [587, 0.16, 0.16, 0.05], [494, 0.28, 0.24, 0.055]],
  },
  // The lens looks around once.
  find: {
    moves: [{ ms: 480, easing: 'cubic-bezier(0.4, 0.1, 0.3, 1)', frames: Array.from({ length: 13 }, (_, i) => {
      const angle = (i / 12) * 2 * Math.PI
      return { transform: `translate(${(1.8 * (Math.cos(angle) - 1)).toFixed(2)}px, ${(1.8 * Math.sin(angle)).toFixed(2)}px)` }
    }) }],
    voice: [{ air: [700, 520, 760, 1500, 1250, 900, 760], start: 0, length: 0.95, loud: 0.08, q: 2, pan: [0, -0.3, -0.6, -0.4, -0.1, 0, 0] }],
  },
  // One orbit, counterclockwise as seen from the north, like all planets.
  overview: {
    moves: [{ part: 1, ms: 620, easing: AWAY, frames: round(-360) }],
    voice: [{ air: [900, 1300, 900, 600, 900], start: 0, length: 0.9, loud: 0.07, q: 2, pan: [0.4, 0, -0.5, 0, 0.4] }, [784, 0.62, 0.38, 0.05]],
  },
  // Half a turn, after which both arms have changed places. Their ends trail behind.
  galaxy: {
    moves: [{ part: 1, ms: 700, easing: AWAY, frames: round(-180) }],
    voice: [{ air: [420, 900, 560], start: 0, length: 1, loud: 0.08, q: 1.2, pan: [0.4, 0, -0.4] }, [196, 0.05, 0.9, 0.09], [294, 0.3, 0.7, 0.05]],
  },
  // The bright side goes around once, slow at first and at the end.
  hole: {
    moves: [{ part: 0, ms: 680, easing: AWAY, frames: round(360) }],
    voice: [{ air: [300, 620, 300], start: 0, length: 1, loud: 0.1, q: 1.4, pan: [0, -0.5, 0.5, 0] }, [98, 0, 0.95, 0.12, 82]],
  },
  // From small to large, and as deep as they are large.
  row: {
    moves: [['2.2px 12px', 0.3], ['8px 12px', 0.22], ['17.8px 12px', 0.14]].map(([around, by], part) => ({ part, ms: 320, late: part * 80, around: around as string, frames: bump(grow(by as number)) })),
    voice: [[988, 0.04, 0.16, 0.05, 988, -0.4], [659, 0.2, 0.2, 0.06, 659, -0.1], [330, 0.37, 0.45, 0.1, 320, 0.3]],
  },
  // The sign goes the way that its arrow points, and comes back.
  route: {
    moves: [{ part: 0, ms: 440, frames: leap(right(2.4)) }],
    voice: [{ air: [700, 1200], start: 0.15, length: 0.4, loud: 0.07, pan: [-0.3, 0.3] }, { knock: 820, start: 0.56, loud: 0.07, pan: 0.3 }, [587, 0.56, 0.4, 0.055, 659, 0.2]],
  },
  // Both go the way that they point, and come back.
  swap: {
    moves: [{ part: 0, ms: 360, frames: bump(right(-2)) }, { part: 1, ms: 360, late: 60, frames: bump(right(2)) }],
    voice: [{ air: [1200, 700], start: 0, length: 0.4, loud: 0.07, pan: [0.2, -0.5] }, { air: [700, 1200], start: 0.3, length: 0.5, loud: 0.07, pan: [-0.2, 0.5] }],
  },
  // Tilts a little and comes back to being seen from above.
  top: {
    moves: [{ part: 0, ms: 460, frames: bump((x) => `scale(${1 - 0.08 * x}, ${1 - 0.4 * x}) rotate(${45 * x}deg)`) }],
    voice: [{ air: [1100, 600], start: 0, length: 0.4, loud: 0.07 }, { air: [600, 1300], start: 0.38, length: 0.36, loud: 0.07 }, [587, 0.62, 0.3, 0.05]],
  },
  // It turns by a quarter, counterclockwise like the planets, and looks the same again. Halfway, the side that has left on the right comes back on the left.
  free: {
    moves: [[{ transform: lid(0) }, { transform: lid(90) }], sides(-90, -90, 0, 90), [...sides(0, 0, 0, 45), ...sides(0, -180, 45, 90)]].map((frames, part) => ({ part, ms: 660, easing: AWAY, frames })),
    voice: [{ air: [600, 1300, 700], start: 0, length: 0.8, loud: 0.09, pan: [-0.4, 0, 0.4] }, { knock: 1300, start: 0.78, loud: 0.08 }, [587, 0.78, 0.2, 0.04]],
  },
  // The upper sheet lifts off the lower one, and lies down again.
  layers: {
    moves: [{ part: 0, ms: 420, frames: bump((x) => `translateY(${-2.6 * x}px)`) }, { part: 1, ms: 420, late: 40, frames: bump((x) => `translateY(${1.2 * x}px)`) }],
    voice: [{ air: [900, 1500], start: 0.05, length: 0.24, loud: 0.06 }, [587, 0.1, 0.25, 0.05], [784, 0.4, 0.25, 0.05], { knock: 1300, start: 0.6, loud: 0.08 }],
  },
  // It falls a little, and lies where it was.
  stone: {
    moves: [{ part: 1, ms: 420, frames: bump((x) => `translateY(${1.5 * x}px)`) }, { part: 0, ms: 420, late: 30, frames: bump((x) => `scaleY(${1 - 0.35 * x})`), around: '12px 2px' }],
    voice: [{ air: [1300, 500], start: 0, length: 0.4, loud: 0.07 }, { knock: 620, start: 0.36, loud: 0.09 }],
  },
  // Both sides pull, and what is between them stays.
  pulls: {
    moves: [{ part: 1, ms: 400, frames: bump(right(-1.6)) }, { part: 2, ms: 400, frames: bump(right(1.6)) }],
    voice: [{ air: [600, 1100], start: 0, length: 0.45, loud: 0.06, pan: [0, -0.5] }, { air: [600, 1100], start: 0, length: 0.45, loud: 0.06, pan: [0, 0.5] }, [494, 0.4, 0.3, 0.05]],
  },
  // Once around, like the hands do in twelve hours.
  time: {
    moves: [{ part: 0, ms: 620, easing: AWAY, frames: round(360) }],
    voice: [{ knock: 1900, start: 0.1, loud: 0.09, pan: -0.3 }, { knock: 1500, start: 0.36, loud: 0.09, pan: 0.3 }, { knock: 1900, start: 0.62, loud: 0.09, pan: -0.3 }],
  },
  // The eye blinks.
  hide: {
    moves: [{ part: 0, ms: 380, frames: bump((x) => `scaleY(${1 - 0.72 * x})`) }],
    voice: [{ air: [1500, 700], start: 0, length: 0.4, loud: 0.07 }, { air: [700, 1500], start: 0.38, length: 0.36, loud: 0.05 }, [494, 0.62, 0.3, 0.04]],
  },
  // The same eye, and it ends higher.
  show: {
    moves: [{ part: 0, ms: 380, frames: bump((x) => `scaleY(${1 - 0.72 * x})`) }],
    voice: [{ air: [700, 1500], start: 0, length: 0.4, loud: 0.06 }, [494, 0.3, 0.3, 0.04], [659, 0.55, 0.4, 0.045]],
  },
  // It runs along the dashes, evenly.
  light: {
    moves: [0, 1, 2, 3].map((part) => ({ part, ms: 260, late: part * 60, frames: bump(right(part === 3 ? 2.6 : 1.8)) })),
    voice: [[784, 0.04, 0.12, 0.04, 784, -0.4], [988, 0.18, 0.12, 0.04, 988, -0.15], [1175, 0.32, 0.12, 0.04, 1175, 0.15], [1568, 0.46, 0.4, 0.05, 1568, 0.4]],
  },
  // It goes out from the middle, to all sides at once.
  flash: {
    moves: [{ part: 0, ms: 300, frames: bump(grow(0.28)) }, { part: 1, ms: 380, late: 80, frames: bump(grow(0.2)) }],
    voice: [[587, 0, 0.3, 0.09], [1175, 0.2, 0.7, 0.05], { air: [900, 2400], start: 0.18, length: 0.6, loud: 0.05 }],
  },
  // It drops, and the screen gives way a little.
  install: {
    moves: [{ part: 0, ms: 420, frames: leap((x) => `translateY(${2.2 * x}px)`) }, { part: 1, ms: 300, late: 150, frames: bump((x) => `translateY(${1.2 * x}px)`) }],
    voice: [{ air: [1500, 700], start: 0.1, length: 0.45, loud: 0.08 }, { knock: 900, start: 0.56, loud: 0.13 }, [392, 0.56, 0.4, 0.05]],
  },
  // Out of the box.
  share: {
    moves: [{ part: 1, ms: 420, frames: leap((x) => `translate(${3.2 * x}px, ${-3.2 * x}px)`) }],
    voice: [{ air: [700, 1900], start: 0.2, length: 0.45, loud: 0.09, pan: [0, 0.4] }, [659, 0.25, 0.4, 0.05, 988]],
  },
  // A sheet that is lifted off the pile.
  details: {
    moves: [{ part: 0, ms: 360, frames: bump((x) => `translateY(${-2.4 * x}px) rotate(${-5 * x}deg)`) }],
    voice: [{ air: [1000, 2400], start: 0, length: 0.42, loud: 0.09 }, { air: [1900, 1000], start: 0.38, length: 0.34, loud: 0.05 }, { knock: 1300, start: 0.7, loud: 0.09 }],
  },
  // The wings unfold.
  craft: {
    moves: [{ part: 1, ms: 460, frames: leap((x) => `scaleX(${1 + 0.16 * x})`) }],
    voice: [{ air: [900, 1700], start: 0, length: 0.4, loud: 0.07 }, [494, 0.2, 0.3, 0.045, 587, -0.4], [587, 0.32, 0.4, 0.05, 784, 0.4]],
  },
  // Beep, beep, beep.
  satellites: {
    moves: [{ part: 1, ms: 700, around: '9.2px 9.2px', frames: beeps((on) => ({ transform: `scale(${on ? 1.12 : 1})` })) }, { part: 2, ms: 700, frames: beeps((on) => ({ opacity: on ? 1 : 0 })) }],
    voice: BEEPS.map((start) => [1319, start, LONG, 0.05]),
  },
  // The brackets close around the middle.
  center: {
    moves: [{ part: 0, ms: 420, frames: bump(grow(-0.2)) }, { part: 1, ms: 300, late: 120, frames: bump(grow(0.3)) }],
    voice: [[587, 0, 0.3, 0.05, 784, -0.4], [988, 0, 0.3, 0.04, 784, 0.4], [784, 0.36, 0.45, 0.07], { knock: 1500, start: 0.36, loud: 0.08 }],
  },
  // A quarter turn that runs past its stop and drops back into it.
  close: {
    moves: [{ part: 0, ms: 420, frames: [at((x) => `rotate(${90 * x}deg)`, 0, 0, AWAY), at((x) => `rotate(${90 * x}deg)`, 1.15, 0.6, 'ease-in-out'), at((x) => `rotate(${90 * x}deg)`, 0.97, 0.82, 'ease-in-out'), at((x) => `rotate(${90 * x}deg)`, 1, 1)] }],
    voice: [{ air: [1300, 700], start: 0, length: 0.6, loud: 0.07 }, { knock: 1500, start: 0.6, loud: 0.09 }, [440, 0.6, 0.2, 0.035, 392]],
  },
  back: {
    moves: [{ part: 0, ms: 340, frames: bump(right(-2.8)) }],
    voice: [{ air: [1200, 600], start: 0, length: 0.45, loud: 0.09, pan: [0, -0.5] }, { knock: 900, start: 0.7, loud: 0.055 }],
  },
  // The star moves on, and what it leaves behind follows.
  ages: {
    moves: [{ part: 3, ms: 420, frames: bump(right(2.4)) }, ...[1, 0, 2].map((part, i) => ({ part, ms: 380, late: 50 + i * 40, frames: bump(right(1.6)) }))],
    voice: [{ air: [500, 1500], start: 0, length: 0.7, loud: 0.07, pan: [-0.4, 0.4] }, [494, 0.1, 0.5, 0.04, 587], [784, 0.45, 0.5, 0.04]],
  },
  // Two bars that settle, one after the other. The button shows it once time runs, so it has no pitch of its own.
  pause: {
    moves: [0, 1].map((part) => ({ part, ms: 300, late: part * 60, frames: bump((x) => `scaleY(${1 - 0.26 * x})`) })),
    voice: [{ knock: 700, start: 0.04, loud: 0.2, pan: -0.2 }, { knock: 700, start: 0.22, loud: 0.2, pan: 0.2 }],
  },
  play: {
    moves: [{ part: 0, ms: 380, frames: leap(right(3)) }],
    voice: [{ air: [800, 500], start: 0, length: 0.24, loud: 0.055, pan: [0, -0.3] }, { air: [600, 2000], start: 0.2, length: 0.5, loud: 0.11, pan: [-0.3, 0.5] }],
  },
  // The one ahead goes first.
  slower: {
    moves: [0, 1].map((part) => ({ part, ms: 300, late: part * 60, frames: bump(right(-2.4)) })),
    voice: [{ air: [1300, 800], start: 0, length: 0.4, loud: 0.07, pan: [0, -0.4] }, { air: [1100, 600], start: 0.2, length: 0.4, loud: 0.07, pan: [0, -0.5] }],
  },
  faster: {
    moves: [0, 1].map((part) => ({ part, ms: 300, late: part * 60, frames: bump(right(2.4)) })),
    voice: [{ air: [800, 1300], start: 0, length: 0.4, loud: 0.07, pan: [0, 0.4] }, { air: [900, 1700], start: 0.2, length: 0.4, loud: 0.07, pan: [0, 0.5] }],
  },
  // It runs up to the moment, which stops it.
  skipback: {
    moves: [{ part: 0, ms: 340, frames: bump(right(-1.7)) }, { part: 1, ms: 300, late: 90, frames: bump(right(-1.6)) }],
    voice: [{ air: [1300, 700], start: 0, length: 0.32, loud: 0.08, pan: [0.2, -0.4] }, { knock: 900, start: 0.3, loud: 0.12, pan: -0.4 }],
  },
  skip: {
    moves: [{ part: 0, ms: 340, frames: bump(right(1.7)) }, { part: 1, ms: 300, late: 90, frames: bump(right(1.6)) }],
    voice: [{ air: [700, 1500], start: 0, length: 0.32, loud: 0.08, pan: [-0.2, 0.4] }, { knock: 900, start: 0.3, loud: 0.12, pan: 0.4 }],
  },
  // The past and the future close in on the present.
  now: {
    moves: [[0, 1.6], [2, -1.6]].map(([part, by]) => ({ part, ms: 340, frames: bump(right(by)) })),
    voice: [{ air: [600, 1500], start: 0, length: 0.32, loud: 0.05, pan: [-0.5, -0.1] }, { air: [1500, 800], start: 0, length: 0.32, loud: 0.05, pan: [0.5, 0.1] }, { knock: 900, start: 0.3, loud: 0.16 }, [392, 0.3, 0.3, 0.06, 370]],
  },
  // The flag flaps at its pole.
  tour: {
    moves: [{ part: 1, ms: 480, easing: 'ease-in-out', around: '8px 8px', frames: rock((x) => `skewY(${-9 * x}deg) scaleX(${1 - 0.1 * Math.abs(x)})`) }],
    voice: [{ air: [500, 1000], start: 0.02, length: 0.3, loud: 0.09, q: 1 }, { air: [900, 480], start: 0.32, length: 0.28, loud: 0.07, q: 1 }, { air: [500, 760], start: 0.62, length: 0.24, loud: 0.04, q: 1 }],
  },
  // The gear goes on by two teeth.
  settings: {
    moves: [0, 1].map((part) => ({ part, ms: 460, easing: AWAY, frames: round(120) })),
    voice: [{ knock: 1500, start: 0.24, loud: 0.12, pan: -0.3 }, { knock: 1900, start: 0.45, loud: 0.12, pan: 0.3 }, [494, 0.24, 0.2, 0.04], [587, 0.45, 0.25, 0.04]],
  },
  // A thumb goes around the cross once.
  controls: {
    moves: [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([across, down], part) => ({ part, ms: 280, late: part * 90, frames: bump((x) => `translate(${2.2 * across * x}px, ${2.2 * down * x}px)`) })),
    voice: [{ knock: 1500, start: 0.08, loud: 0.11 }, { knock: 1300, start: 0.25, loud: 0.11, pan: 0.4 }, { knock: 1100, start: 0.41, loud: 0.11 }, { knock: 1300, start: 0.57, loud: 0.11, pan: -0.4 }],
  },
  // It sways on two beats.
  music: {
    moves: [{ part: 0, ms: 520, easing: 'ease-in-out', around: '12px 21px', frames: rock((x) => `rotate(${11 * x}deg)`) }],
    voice: [[587, 0.04, 0.4, 0.07, 587, -0.2], [880, 0.36, 0.6, 0.06, 880, 0.2]],
  },
  // The bar comes down on the note, which gives way.
  mute: {
    moves: [{ part: 0, ms: 340, frames: bump((x) => `translateY(${1.6 * x}px) scale(${1 - 0.08 * x})`) }, { part: 1, ms: 300, frames: bump((x) => `translate(${1.4 * x}px, ${1.4 * x}px)`) }],
    voice: [{ air: [1100, 600], start: 0, length: 0.4, loud: 0.06 }, { knock: 900, start: 0.36, loud: 0.12 }, [392, 0.36, 0.3, 0.05, 370]],
  },
  // A book that is about to close, and opens again.
  sources: {
    moves: [0, 1].map((part) => ({ part, ms: 380, frames: bump((x) => `scaleX(${1 - 0.24 * x})`) })),
    voice: [{ air: [1500, 900], start: 0, length: 0.4, loud: 0.07 }, { air: [900, 1900], start: 0.36, length: 0.4, loud: 0.08 }],
  },
  // Pops up from where somebody speaks.
  feedback: {
    moves: [{ part: 0, ms: 360, around: '6px 21px', frames: bump((x) => `scale(${1 + 0.12 * x}) rotate(${-4 * x}deg)`) }],
    voice: [[330, 0, 0.3, 0.1, 494], [587, 0.3, 0.4, 0.05]],
  },
  about: {
    moves: [{ part: 0, ms: 420, easing: 'ease-in-out', frames: rock((x) => `rotate(${-9 * x}deg)`) }],
    voice: [[494, 0.05, 0.3, 0.07, 485, -0.2], [392, 0.38, 0.3, 0.06, 385, 0.2], [440, 0.66, 0.3, 0.035]],
  },
  // It swings on its hole.
  version: {
    moves: [{ part: 0, ms: 460, easing: 'ease-in-out', around: '7px 7px', frames: rock((x) => `rotate(${12 * x}deg)`) }],
    voice: [[587, 0.05, 0.25, 0.06, 575, 0.2], [494, 0.34, 0.3, 0.055, 485, -0.2]],
  },
  licenses: {
    moves: [{ part: 1, ms: 480, easing: AWAY, frames: round(360) }],
    voice: [{ air: [900, 1300, 900], start: 0, length: 0.5, loud: 0.06, pan: [-0.3, 0, 0.3] }, [440, 0.3, 0.35, 0.06]],
  },
}

export const lengthOf = ({ moves }: Motion) => Math.max(...moves.map(({ ms, late = 0 }) => ms + late))

const running = new WeakMap<Element, Animation[]>()

/** The icon of a control, if it has one. Icons elsewhere stay still, because motion means that something can be pressed. */
export const iconOf = (control: Element | null) => control?.querySelector<SVGSVGElement>('svg.icon') ?? null

/** Until then, a press belongs to the motion that the pointer has just started, ms. */
const SAME = 250

/** Moves an icon once. False if it is still on its way: it ends that first, also when the pointer has left. Only a press can start it `again`. */
export function animate(svg: SVGSVGElement, again: boolean) {
  const before = running.get(svg)?.filter((a) => a.playState === 'running') ?? []
  if (before.some((a) => !again || Number(a.currentTime) < SAME)) return false
  for (const a of before) a.cancel()
  const { moves } = MOTIONS[svg.dataset.name as IconName]
  running.set(svg, moves.map(({ part, ms, late = 0, around, easing = 'linear', frames }) => {
    const el = part === undefined ? svg : svg.children[part]
    return el.animate(around ? frames.map((f) => ({ ...f, transformOrigin: around })) : frames, { duration: ms, delay: late, easing })
  }))
  return true
}
