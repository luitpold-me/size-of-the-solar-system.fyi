import type { SourceId } from './facts.ts'
import { C_KM_S } from './system.ts'
import { formatHourly, formatSpeed, us } from './units.ts'
import { tr } from './words.ts'

interface Pace { name: string; speed: string; kmS: number; source: SourceId }
/** What most people know best. */
export const CAR: Pace = { name: tr('By car'), speed: formatHourly(130), kmS: 130 / 3600, source: 'autobahn' }
/** Speeds that people know, and the fastest there are, as their sources give them. */
export const PACES: Pace[] = [
  { name: tr('On foot'), speed: us ? tr('3.1 mph') : tr('1.4 m/s'), kmS: 0.0014, source: 'walking' },
  CAR,
  { name: 'Airbus A380', speed: formatHourly(903), kmS: 903 / 3600, source: 'a380' },
  { name: 'Concorde', speed: formatHourly(2154), kmS: 2154 / 3600, source: 'concorde' },
  { name: 'Voyager 1', speed: formatSpeed(16.9, 3), kmS: 16.9, source: 'voyager1' },
  { name: 'Parker Solar Probe', speed: tr`${formatSpeed(191, 3)}, its record`, kmS: 191, source: 'parker' },
  { name: tr('Light'), speed: formatSpeed(C_KM_S, 6), kmS: C_KM_S, source: 'light' },
]
