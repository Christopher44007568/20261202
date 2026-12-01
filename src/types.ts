export type CueType = 'line' | 'lighting' | 'sound' | 'crew'

export type RunStatus = 'running' | 'interrupted'

export type RunMode = 'live' | 'jump'

export type PlaybackSource = 'initial' | 'advance' | 'jump'

export interface Act {
  id: string
  index: string
  title: string
  subtitle: string
  timeRange: string
}

export interface Cue {
  id: string
  number: number
  time: string
  actId: string
  scene: string
  type: CueType
  title: string
  detail: string
  owner: string
  duration?: string
}

export interface PlaybackRecord {
  id: string
  cueId: string
  cueNumber: number
  cueType: CueType
  title: string
  recordedAt: number
  source: PlaybackSource
}

export interface ReturnPoint {
  cueId: string
  cueNumber: number
  title: string
  savedAt: number
  activeSince: number
}

export interface PersistedRunState {
  version: 1
  productionId: string
  activeCueId: string
  activeSince: number
  status: RunStatus
  mode: RunMode
  pausedAt: number | null
  returnPoint: ReturnPoint | null
  history: PlaybackRecord[]
  updatedAt: number
}

export interface CueTypeMeta {
  label: string
  shortLabel: string
  color: string
  softColor: string
}
