export type TaskStatus = 'pending' | 'in_progress' | 'blocked' | 'done'
export type TaskPriority = 'urgent' | 'high' | 'normal' | 'low'
export type ShiftCode = 'morning' | 'evening' | 'custom'
export type ViewMode = 'board' | 'list'
export type SortMode = 'dueAsc' | 'dueDesc' | 'updatedDesc' | 'priorityDesc'
export type StatusFilter = TaskStatus | 'unfinished' | 'all'
export type TaskField =
  | 'title'
  | 'detail'
  | 'status'
  | 'priority'
  | 'tags'
  | 'dueAt'
  | 'takeoverAllowed'

export interface TaskNote {
  id: string
  text: string
  authorRoleName: string
  authorRoleId: string
  createdAt: string
}

export type AttachmentKind = 'file' | 'link' | 'image'

export interface AttachmentRef {
  id: string
  name: string
  mime: string
  size?: number
  reference: string
  kind: AttachmentKind
  addedAt: string
  note?: string
}

export interface ShiftTask {
  id: string
  title: string
  detail: string
  status: TaskStatus
  priority: TaskPriority
  tags: string[]
  dueAt: string | null
  takeoverAllowed: boolean
  createdAt: string
  updatedAt: string
  sourceRoleId?: string
  sourceRoleName?: string
  notes: TaskNote[]
  attachments: AttachmentRef[]
  protectedFields: TaskField[]
  importedAt?: string
  importedPackageId?: string
  origin: 'local' | 'handover'
}

export interface Role {
  id: string
  name: string
  shortName: string
  shift: ShiftCode
  color: 'amber' | 'orange' | 'green' | 'blue' | 'purple'
}

export interface ViewState {
  query: string
  statusFilter: StatusFilter
  priorityFilter: TaskPriority | 'all'
  tagFilter: string | null
  sort: SortMode
  viewMode: ViewMode
  selectedTaskId: string | null
}

export interface HandoverPackage {
  kind: 'shift-handover-package'
  formatVersion: 1
  exportedAt: string
  exporter: {
    roleId: string
    roleName: string
    shift: ShiftCode
    appVersion: string
  }
  handoverTitle: string
  handoverMessage: string
  scope: 'unfinished'
  items: HandoverItem[]
  viewState: ViewState
  packageId: string
  contentHash: string
  stats: {
    total: number
    unfinished: number
    notes: number
    attachments: number
  }
}

export type HandoverItem = Omit<
  ShiftTask,
  'protectedFields' | 'importedAt' | 'importedPackageId' | 'origin'
>

export interface LastHandover {
  packageId: string
  sourceRoleName: string
  importedAt: string
  importedByRoleId: string
  view: ViewState
  report: MergeReport
}

export interface MergeReport {
  packageId: string
  sourceRoleName: string
  targetRoleName: string
  created: number
  updated: number
  unchanged: number
  protectedFields: number
  skipped: number
  notesMerged: number
  attachmentsMerged: number
  decisions: ItemDecision[]
}

export type ItemDecisionKind =
  | 'created'
  | 'updated'
  | 'unchanged'
  | 'protected'
  | 'skipped'

export interface ItemDecision {
  itemId: string
  title: string
  kind: ItemDecisionKind
  protectedFields: TaskField[]
  protectedValues?: Partial<Record<TaskField, string>>
  syncedOnly: boolean
}

export interface WorkspaceState {
  tasks: ShiftTask[]
  view: ViewState
  lastHandover: LastHandover | null
}

export interface PersistedDesk {
  version: 1
  activeRoleId: string
  roles: Role[]
  workspaces: Record<string, WorkspaceState>
}

export interface ToastMessage {
  id: number
  tone: 'success' | 'info' | 'warning' | 'error'
  title: string
  detail?: string
}
