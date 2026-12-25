import manifest from './data/swarm.json'
import type { GroupId } from './groups.ts'

const PART = 2048
/** Small bodies are calculated and drawn in parts, so that some are there early and none has to wait for all. The worker
 * reads this too, so it stays apart from the texts of the groups. In the order of the data. */
export const PARTS = manifest.groups.flatMap(({ id, shown, flatGapKm }) =>
  Array.from({ length: Math.ceil(shown / PART) }, (_, i) => ({ group: id as GroupId, flatGapKm, count: Math.min(PART, shown - i * PART) })))
