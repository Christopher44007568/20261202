export type ID = string

export interface Device {
  id: ID
  code: string
  name: string
  location: string
  remark: string
  createdAt: number
  updatedAt: number
}

export type StepStatus = 'pending' | 'normal' | 'abnormal'

export interface InspectionStep {
  id: ID
  deviceId: ID
  title: string
  detail: string
  order: number
  status: StepStatus
  updatedAt: number
}

export type Severity = 'low' | 'medium' | 'high'

export interface AbnormalNote {
  id: ID
  stepId: ID
  deviceId: ID
  description: string
  severity: Severity
  handled: boolean
  createdAt: number
  updatedAt: number
}

export type SyncEntityType = 'device' | 'step' | 'note'
export type SyncAction = 'create' | 'update' | 'delete'
export type SyncStatus = 'queued' | 'syncing' | 'failed'

export interface SyncOperation {
  id: ID
  seq: number
  entity: SyncEntityType
  action: SyncAction
  entityId: ID
  payload: unknown
  createdAt: number
  status: SyncStatus
  error: string | null
  attempts: number
}

export type StoreName = 'devices' | 'steps' | 'notes' | 'syncQueue' | 'meta'

export interface PendingChange {
  store: StoreName
  key: ID
  data?: unknown
  deleted?: boolean
}

export interface MetaRecord {
  key: string
  value: unknown
}

export interface CrashReport {
  crashAt: number
  lastFlushAt: number
  gapMs: number
  withinTolerance: boolean
}
