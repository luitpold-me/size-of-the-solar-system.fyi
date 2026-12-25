import type { SourceId } from './facts.ts'
import { C_KM_S } from './system.ts'
import { tr } from './words.ts'

/** Speeds that people know, and the fastest there are, as their sources give them. */
export const PACES: { name: string; speed: string; kmS: number; source: SourceId }[] = [
  { name: tr('On foot'), speed: tr('1.4 m/s'), kmS: 0.0014, source: 'walking' },
  { name: tr('By car'), speed: '130 km/h', kmS: 130 / 3600, source: 'autobahn' },
  { name: 'Airbus A380', speed: '903 km/h', kmS: 903 / 3600, source: 'a380' },
  { name: 'Concorde', speed: tr('2,154 km/h'), kmS: 2154 / 3600, source: 'concorde' },
  { name: 'Voyager 1', speed: tr('16.9 km/s'), kmS: 16.9, source: 'voyager1' },
  { name: 'Parker Solar Probe', speed: tr('191 km/s, its record'), kmS: 191, source: 'parker' },
  { name: tr('Light'), speed: tr('299,792 km/s'), kmS: C_KM_S, source: 'light' },
]
