import type {
  HandoverItem,
  HandoverPackage,
  Role,
  ShiftCode,
  ShiftTask,
  ViewState,
} from '../types'
import { contentHash, makeId } from './id'
import { clone } from './clone'

interface BuildPackageOptions {
  role: Role
  tasks: ShiftTask[]
  viewState: ViewState
  title: string
  message: string
}

function toHandoverItem(task: ShiftTask): HandoverItem {
  return {
    id: task.id,
    title: task.title,
    detail: task.detail,
    status: task.status,
    priority: task.priority,
    tags: [...task.tags],
    dueAt: task.dueAt,
    takeoverAllowed: task.takeoverAllowed,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    sourceRoleId: task.sourceRoleId,
    sourceRoleName: task.sourceRoleName,
    notes: clone(task.notes),
    attachments: clone(task.attachments),
  }
}

export function buildHandoverPackage({
  role,
  tasks,
  viewState,
  title,
  message,
}: BuildPackageOptions): HandoverPackage {
  const unfinished = tasks.filter((task) => task.status !== 'done')
  const items = unfinished.map(toHandoverItem)
  const exportedAt = new Date().toISOString()
  const payload = {
    kind: 'shift-handover-package' as const,
    formatVersion: 1 as const,
    exporter: {
      roleId: role.id,
      roleName: role.name,
      shift: role.shift,
      appVersion: '1.0.0',
    },
    scope: 'unfinished' as const,
    items,
    viewState,
  }

  return {
    ...payload,
    exportedAt,
    handoverTitle: title,
    handoverMessage: message,
    packageId: makeId('pkg'),
    contentHash: contentHash(JSON.stringify(payload)),
    stats: {
      total: items.length,
      unfinished: items.length,
      notes: items.reduce((total, item) => total + item.notes.length, 0),
      attachments: items.reduce(
        (total, item) => total + item.attachments.length,
        0,
      ),
    },
  }
}

const STATUS_VALUES = new Set(['pending', 'in_progress', 'blocked', 'done'])
const PRIORITY_VALUES = new Set(['urgent', 'high', 'normal', 'low'])
const VIEW_MODES = new Set(['board', 'list'])
const STATUS_FILTERS = new Set([
  'unfinished',
  'all',
  'pending',
  'in_progress',
  'blocked',
  'done',
])
const PRIORITY_FILTERS = new Set(['all', 'urgent', 'high', 'normal', 'low'])
const SORTS = new Set(['dueAsc', 'dueDesc', 'updatedDesc', 'priorityDesc'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function normalizeNotes(value: unknown): HandoverItem['notes'] {
  return arrayValue(value).flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.text !== 'string') return []
    const fallbackKey = JSON.stringify([
      entry.text,
      text(entry.authorRoleId),
      text(entry.authorRoleName),
      text(entry.createdAt),
    ])
    return [
      {
        id: text(entry.id) || `note_${contentHash(fallbackKey)}`,
        text: entry.text,
        authorRoleName: text(entry.authorRoleName, '交接方'),
        authorRoleId: text(entry.authorRoleId, 'unknown-role'),
        createdAt: text(entry.createdAt, new Date().toISOString()),
      },
    ]
  })
}

function normalizeAttachments(value: unknown): HandoverItem['attachments'] {
  return arrayValue(value).flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.name !== 'string') return []
    if (typeof entry.reference !== 'string') return []
    const kind =
      entry.kind === 'file' || entry.kind === 'image' || entry.kind === 'link'
        ? entry.kind
        : 'file'
    const fallbackKey = JSON.stringify([
      entry.name,
      entry.reference,
      kind,
      text(entry.addedAt),
    ])
    return [
      {
        id: text(entry.id) || `att_${contentHash(fallbackKey)}`,
        name: entry.name,
        mime: text(entry.mime, 'application/octet-stream'),
        size: typeof entry.size === 'number' ? entry.size : undefined,
        reference: entry.reference,
        kind,
        addedAt: text(entry.addedAt, new Date().toISOString()),
        note: nullableText(entry.note) ?? undefined,
      },
    ]
  })
}

export function normalizeViewState(value: unknown): ViewState {
  const source = isRecord(value) ? value : {}
  const statusFilter = text(source.statusFilter)
  return {
    query: text(source.query),
    statusFilter: STATUS_FILTERS.has(statusFilter)
      ? (statusFilter as ViewState['statusFilter'])
      : 'unfinished',
    priorityFilter: PRIORITY_FILTERS.has(text(source.priorityFilter))
      ? (text(source.priorityFilter) as ViewState['priorityFilter'])
      : 'all',
    tagFilter: nullableText(source.tagFilter),
    sort: SORTS.has(text(source.sort))
      ? (text(source.sort) as ViewState['sort'])
      : 'dueAsc',
    viewMode: VIEW_MODES.has(text(source.viewMode))
      ? (text(source.viewMode) as ViewState['viewMode'])
      : 'board',
    selectedTaskId: nullableText(source.selectedTaskId),
  }
}

export function parseHandoverPackage(input: unknown): HandoverPackage {
  if (typeof input === 'string') {
    let parsed: unknown
    try {
      parsed = JSON.parse(input)
    } catch {
      throw new Error('这不是有效的 JSON 文件，请检查交接包内容。')
    }
    return parseHandoverPackage(parsed)
  }
  if (!isRecord(input)) {
    throw new Error('交接包格式无效：根节点必须是 JSON 对象。')
  }
  if (input.kind !== 'shift-handover-package') {
    throw new Error('文件类型不匹配：请选择 .shift-handover.json 交接包。')
  }
  if (input.formatVersion !== 1) {
    throw new Error('交接包版本不受支持：当前仅支持 formatVersion 1。')
  }
  if (!Array.isArray(input.items)) {
    throw new Error('交接包格式无效：缺少 items 事项列表。')
  }

  const exporter = isRecord(input.exporter) ? input.exporter : {}
  const roleId = text(exporter.roleId)
  if (!roleId) throw new Error('交接包格式无效：缺少导出角色信息。')

  const parsedItems = input.items.flatMap((entry) => {
    if (!isRecord(entry)) return []
    if (typeof entry.id !== 'string' || typeof entry.title !== 'string') return []
    const status = text(entry.status, 'pending')
    const priority = text(entry.priority, 'normal')
    if (!STATUS_VALUES.has(status) || !PRIORITY_VALUES.has(priority)) return []
    return [
      {
        id: entry.id,
        title: entry.title,
        detail: text(entry.detail),
        status: status as HandoverItem['status'],
        priority: priority as HandoverItem['priority'],
        tags: arrayValue(entry.tags).filter(
          (tag): tag is string => typeof tag === 'string',
        ),
        dueAt: nullableText(entry.dueAt),
        takeoverAllowed: entry.takeoverAllowed === true,
        createdAt: text(entry.createdAt, new Date().toISOString()),
        updatedAt: text(entry.updatedAt, new Date().toISOString()),
        sourceRoleId: nullableText(entry.sourceRoleId) ?? roleId,
        sourceRoleName:
          nullableText(entry.sourceRoleName) ??
          text(exporter.roleName, '交接方'),
        notes: normalizeNotes(entry.notes),
        attachments: normalizeAttachments(entry.attachments),
      },
    ]
  })
  const items = [...new Map(parsedItems.map((item) => [item.id, item])).values()]

  const scope = 'unfinished' as const
  const packageId = text(input.packageId) || makeId('pkg')
  const shift: ShiftCode =
    exporter.shift === 'morning' || exporter.shift === 'evening'
      ? exporter.shift
      : 'custom'
  const normalizedPayload = {
    kind: 'shift-handover-package' as const,
    formatVersion: 1 as const,
    exporter: {
      roleId,
      roleName: text(exporter.roleName, '未知交接角色'),
      shift,
      appVersion: text(exporter.appVersion, 'unknown'),
    },
    scope,
    items,
    viewState: normalizeViewState(input.viewState),
  }
  const expectedHash = contentHash(JSON.stringify(normalizedPayload))

  return {
    ...normalizedPayload,
    exportedAt: text(input.exportedAt, new Date().toISOString()),
    handoverTitle: text(input.handoverTitle, '班次任务交接'),
    handoverMessage: text(input.handoverMessage),
    packageId,
    contentHash: expectedHash,
    stats: {
      total: items.length,
      unfinished: items.length,
      notes: items.reduce((total, item) => total + item.notes.length, 0),
      attachments: items.reduce(
        (total, item) => total + item.attachments.length,
        0,
      ),
    },
  }
}
