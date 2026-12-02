import type {
  AttachmentRef,
  HandoverItem,
  HandoverPackage,
  ItemDecision,
  MergeReport,
  ShiftTask,
  TaskField,
  TaskNote,
  WorkspaceState,
} from '../types'
import { normalizeViewState } from './package'
import { clone } from './clone'

const CORE_FIELDS: TaskField[] = [
  'title',
  'detail',
  'status',
  'priority',
  'tags',
  'dueAt',
  'takeoverAllowed',
]

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function uniqueNotes(current: TaskNote[], incoming: TaskNote[]): {
  merged: TaskNote[]
  added: TaskNote[]
} {
  const existingIds = new Set(current.map((note) => note.id))
  const added = incoming.filter((note) => !existingIds.has(note.id))
  return { merged: [...current, ...added], added }
}

function uniqueAttachments(
  current: AttachmentRef[],
  incoming: AttachmentRef[],
): { merged: AttachmentRef[]; added: AttachmentRef[] } {
  const existingIds = new Set(current.map((attachment) => attachment.id))
  const added = incoming.filter((attachment) => !existingIds.has(attachment.id))
  return { merged: [...current, ...added], added }
}

function itemFromPackage(
  item: HandoverItem,
  packageId: string,
  now: string,
): ShiftTask {
  return {
    ...clone(item),
    protectedFields: [],
    importedAt: now,
    importedPackageId: packageId,
    origin: 'handover',
  }
}

interface MergeResult {
  workspace: WorkspaceState
  report: MergeReport
}

export function mergeHandoverPackage(
  workspace: WorkspaceState,
  handover: HandoverPackage,
  targetRoleName: string,
): MergeResult {
  const tasks = clone(workspace.tasks)
  const now = new Date().toISOString()
  const report: MergeReport = {
    packageId: handover.packageId,
    sourceRoleName: handover.exporter.roleName,
    targetRoleName,
    created: 0,
    updated: 0,
    unchanged: 0,
    protectedFields: 0,
    skipped: 0,
    notesMerged: 0,
    attachmentsMerged: 0,
    decisions: [],
  }

  for (const incoming of handover.items) {
    const existingIndex = tasks.findIndex((task) => task.id === incoming.id)

    if (existingIndex < 0) {
      tasks.push(itemFromPackage(incoming, handover.packageId, now))
      report.created += 1
      report.notesMerged += incoming.notes.length
      report.attachmentsMerged += incoming.attachments.length
      report.decisions.push({
        itemId: incoming.id,
        title: incoming.title,
        kind: 'created',
        protectedFields: [],
        syncedOnly: !incoming.takeoverAllowed,
      })
      continue
    }

    const existing = tasks[existingIndex]
    if (!incoming.takeoverAllowed) {
      report.skipped += 1
      report.decisions.push({
        itemId: incoming.id,
        title: existing.title,
        kind: 'skipped',
        protectedFields: [],
        syncedOnly: true,
      })
      continue
    }

    const conflictFields: TaskField[] = []
    const protectedValues: Partial<Record<TaskField, string>> = {}
    let coreChanged = false

    for (const field of CORE_FIELDS) {
      const localValue = existing[field]
      const incomingValue = incoming[field]
      if (sameValue(localValue, incomingValue)) continue

      if (existing.protectedFields.includes(field)) {
        conflictFields.push(field)
        protectedValues[field] = formatProtectedValue(field, localValue)
        continue
      }

      assignField(existing, field, incomingValue)
      coreChanged = true
    }

    const notes = uniqueNotes(existing.notes, incoming.notes)
    const attachments = uniqueAttachments(
      existing.attachments,
      incoming.attachments,
    )
    if (notes.added.length > 0) {
      existing.notes = notes.merged
      report.notesMerged += notes.added.length
    }
    if (attachments.added.length > 0) {
      existing.attachments = attachments.merged
      report.attachmentsMerged += attachments.added.length
    }

    if (coreChanged) {
      existing.updatedAt = incoming.updatedAt
      existing.sourceRoleId = incoming.sourceRoleId
      existing.sourceRoleName = incoming.sourceRoleName
      existing.importedAt = now
      existing.importedPackageId = handover.packageId
    }

    const contentChanged =
      coreChanged || notes.added.length > 0 || attachments.added.length > 0
    if (contentChanged) report.updated += 1
    else report.unchanged += 1
    report.protectedFields += conflictFields.length

    report.decisions.push({
      itemId: existing.id,
      title: existing.title,
      kind:
        conflictFields.length > 0
          ? 'protected'
          : contentChanged
            ? 'updated'
            : 'unchanged',
      protectedFields: conflictFields,
      protectedValues,
      syncedOnly: false,
    })
  }

  return {
    workspace: {
      tasks,
      view: normalizeViewState(handover.viewState),
      lastHandover: {
        packageId: handover.packageId,
        sourceRoleName: handover.exporter.roleName,
        importedAt: now,
        importedByRoleId: '',
        view: normalizeViewState(handover.viewState),
        report,
      },
    },
    report,
  }
}

function assignField(
  task: ShiftTask,
  field: TaskField,
  value: ShiftTask[TaskField],
): void {
  switch (field) {
    case 'title':
      task.title = value as string
      break
    case 'detail':
      task.detail = value as string
      break
    case 'status':
      task.status = value as ShiftTask['status']
      break
    case 'priority':
      task.priority = value as ShiftTask['priority']
      break
    case 'tags':
      task.tags = [...(value as string[])]
      break
    case 'dueAt':
      task.dueAt = value as string | null
      break
    case 'takeoverAllowed':
      task.takeoverAllowed = value as boolean
      break
  }
}

function formatProtectedValue(field: TaskField, value: unknown): string {
  if (field === 'dueAt') {
    return value ? new Date(value as string).toLocaleString('zh-CN') : '未设置'
  }
  if (field === 'tags') return (value as string[]).join('、')
  if (field === 'takeoverAllowed') return value ? '可接管' : '仅同步'
  return String(value)
}

export function markChangedFields(
  task: ShiftTask,
  before: ShiftTask,
  after: ShiftTask,
): void {
  for (const field of CORE_FIELDS) {
    if (!sameValue(before[field], after[field]) && !task.protectedFields.includes(field)) {
      task.protectedFields.push(field)
    }
  }
}

export function createEmptyDecision(): ItemDecision {
  return {
    itemId: '',
    title: '',
    kind: 'unchanged',
    protectedFields: [],
    syncedOnly: false,
  }
}
