export type CheckStatus = 'pending' | 'pass' | 'issue' | 'na'

export type Severity = 'blocker' | 'major' | 'minor' | 'advice'

export type AttachmentSource = 'upload' | 'seed'

export interface AttachmentRef {
  id: string
  name: string
  mime: string
  size: number
  createdAt: string
  snapshotId: string
  source: AttachmentSource
  assetPath?: string
}

export interface Zone {
  id: string
  code: string
  name: string
  description: string
}

export interface ChecklistItem {
  id: string
  zoneId: string
  title: string
  description: string
  standard: string
  status: CheckStatus
  severity: Severity
  notes: string
  assignee: string
  attachments: AttachmentRef[]
  updatedAt: string
}

export interface Snapshot {
  id: string
  version: number
  label: string
  createdAt: string
  inspector: string
  note: string
  parentId: string | null
  items: ChecklistItem[]
}

export interface DraftSnapshot {
  id: string
  baseSnapshotId: string
  label: string
  updatedAt: string
  items: ChecklistItem[]
}

export interface AuditProject {
  id: string
  title: string
  venue: string
  address: string
  date: string
  inspector: string
  weather: string
  zones: Zone[]
}

export interface PersistedState {
  snapshots: Snapshot[]
  draft: DraftSnapshot
}

export interface ImportedEvidence {
  ref: AttachmentRef
  blob: Blob
}

export interface CopyResult {
  items: ChecklistItem[]
  copiedItemCount: number
  copiedAttachmentCount: number
  missingAttachmentCount: number
}

export interface SnapshotSaveResult {
  snapshot: Snapshot
  missingAttachmentCount: number
}
