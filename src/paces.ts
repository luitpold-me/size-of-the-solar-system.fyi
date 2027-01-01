import type { SourceId } from './facts.ts'
import { C_KM_S } from './system.ts'
import { formatHourly, formatSpeed, us } from './units.ts'
import { tr } from './words.ts'

export interface Pace {
  /** In links, so it must not change. */
  id: string
  name: string
  /** How a sentence begins: "Walking from Earth to Uranus takes". */
  verb: string
  /** Behind a time: "189 years on foot". */
  tail: string
  /** How fast that is, and what the number stands for where that is not clear. */
  speed: string
  kmS: number
  source: SourceId
}
/** What most people know best. */
export const CAR: Pace = { id: 'car', name: tr('By car'), verb: tr('Driving'), tail: tr('by car'), speed: formatHourly(130), kmS: 130 / 3600, source: 'autobahn' }
/** Speeds that people know, and the fastest there are, as their sources give them. */
export const PACES: Pace[] = [
  { id: 'foot', name: tr('On foot'), verb: tr('Walking'), tail: tr('on foot'), speed: us ? tr('3.1 mph') : formatHourly(5), kmS: 5 / 3600, source: 'walking' },
  { id: 'motorbike', name: tr('By motorbike'), verb: tr('Riding a motorbike'), tail: tr('by motorbike'), speed: tr`${formatHourly(60)}, country roads in Vietnam`, kmS: 60 / 3600, source: 'motorbike' },
  CAR,
  { id: 'jet', name: tr('By jet'), verb: tr('Flying in a jet'), tail: tr('by jet'), speed: `Airbus A380, ${formatHourly(903)}`, kmS: 903 / 3600, source: 'a380' },
  { id: 'parker', name: tr('Like Parker Solar Probe'), verb: tr('Flying like Parker Solar Probe'), tail: tr('like Parker Solar Probe'), speed: tr`${formatSpeed(191, 3)}, its record close to the Sun`, kmS: 191, source: 'parker' },
  { id: 'light', name: tr('At light speed'), verb: tr('Traveling at light speed'), tail: tr('at light speed'), speed: formatSpeed(C_KM_S, 6), kmS: C_KM_S, source: 'light' },
]
