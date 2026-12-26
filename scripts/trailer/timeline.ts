/** What happens when, in seconds of the film. The cuts are on the beat of the music. */
export const CUTS = {
  take: [0, 37.49],
  voyager: [37.49, 40.95],
  orion: [40.95, 44.41],
  galaxy: [44.41, 54],
} as const
/** When the last words come. */
export const TITLE = 49.03
export type ShotName = keyof typeof CUTS

export const LINES: readonly (readonly [from: number, to: number, text: string])[] = [
  [8.2, 11.6, 'True scale.'],
  [12.2, 16.2, 'Nothing enlarged.'],
  [19, 24.4, 'All eight planets are in this picture.'],
  [25, 28.1, 'The solar system is mostly nothing.'],
  [33.6, 38, 'Every value has a source.'],
  [37.5, 41.4, 'Any day from 1950 to 2100.'],
]
