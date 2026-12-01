import { AutoSaveEngine } from '@/services/autosave'

import type { PendingChange } from '@/types'

const META_LAST_FLUSH = 'lastFlushAt'

let currentEngine = new AutoSaveEngine({
  beforeCommit: (at, changes): PendingChange[] => [
    ...changes,
    {
      store: 'meta',
      key: META_LAST_FLUSH,
      data: { key: META_LAST_FLUSH, value: at },
    },
  ],
})

export function getAutoSaveEngine(): AutoSaveEngine {
  return currentEngine
}

export function setAutoSaveEngineForTest(engine: AutoSaveEngine): void {
  currentEngine = engine
}
