import { computed, ref, watch } from 'vue'
import { DEFAULT_VIEW, DEMO_ROLES, ROLE_COLORS } from '../data/roles'
import { createDemoWorkspaces } from '../data/demoTasks'
import type {
  AttachmentRef,
  HandoverPackage,
  MergeReport,
  PersistedDesk,
  Role,
  ShiftTask,
  TaskField,
  TaskNote,
  TaskPriority,
  TaskStatus,
  ViewState,
  WorkspaceState,
} from '../types'
import { makeId } from '../utils/id'
import { buildHandoverPackage, parseHandoverPackage } from '../utils/package'
import { markChangedFields, mergeHandoverPackage } from '../utils/merge'
import { clone } from '../utils/clone'

const STORAGE_KEY = 'shift-handover-desk:v1'

function emptyWorkspace(): WorkspaceState {
  return {
    tasks: [],
    view: clone(DEFAULT_VIEW),
    lastHandover: null,
  }
}

function createInitialDesk(): PersistedDesk {
  const taskSets = createDemoWorkspaces()
  const workspaces: Record<string, WorkspaceState> = {}
  for (const role of DEMO_ROLES) {
    workspaces[role.id] = {
      tasks: clone(taskSets[role.id] ?? []),
      view: clone(DEFAULT_VIEW),
      lastHandover: null,
    }
  }
  return {
    version: 1,
    activeRoleId: DEMO_ROLES[0].id,
    roles: clone(DEMO_ROLES),
    workspaces,
  }
}

function loadDesk(): PersistedDesk {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createInitialDesk()
    const parsed = JSON.parse(raw) as PersistedDesk
    if (
      parsed.version !== 1 ||
      !Array.isArray(parsed.roles) ||
      typeof parsed.workspaces !== 'object'
    ) {
      return createInitialDesk()
    }
    if (!parsed.roles.some((role) => role.id === parsed.activeRoleId)) {
      parsed.activeRoleId = parsed.roles[0]?.id ?? DEMO_ROLES[0].id
    }
    return parsed
  } catch {
    return createInitialDesk()
  }
}

export interface TaskDraft {
  title: string
  detail: string
  status: TaskStatus
  priority: TaskPriority
  tags: string[]
  dueAt: string | null
  takeoverAllowed: boolean
  notes: TaskNote[]
  attachments: AttachmentRef[]
}

export function useDesk() {
  const desk = ref<PersistedDesk>(loadDesk())
  const activeRole = computed(
    () => desk.value.roles.find((role) => role.id === desk.value.activeRoleId)!,
  )
  const workspace = computed(
    () =>
      desk.value.workspaces[desk.value.activeRoleId] ??
      (desk.value.workspaces[desk.value.activeRoleId] = emptyWorkspace()),
  )

  watch(
    desk,
    (value) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    },
    { deep: true },
  )

  const summary = computed(() => {
    const tasks = workspace.value.tasks
    return {
      unfinished: tasks.filter((task) => task.status !== 'done').length,
      notes: tasks.reduce((total, task) => total + task.notes.length, 0),
      attachments: tasks.reduce(
        (total, task) => total + task.attachments.length,
        0,
      ),
    }
  })

  const allTags = computed(() => {
    const tags = new Set<string>()
    for (const task of workspace.value.tasks) {
      for (const tag of task.tags) tags.add(tag)
    }
    return [...tags].sort((left, right) => left.localeCompare(right, 'zh-CN'))
  })

  function switchRole(roleId: string): void {
    if (!desk.value.workspaces[roleId]) {
      desk.value.workspaces[roleId] = emptyWorkspace()
    }
    desk.value.activeRoleId = roleId
  }

  function addRole(name: string): Role {
    const trimmed = name.trim() || `新角色 ${desk.value.roles.length + 1}`
    const role: Role = {
      id: makeId('role'),
      name: trimmed,
      shortName: trimmed.slice(0, 1),
      shift: 'custom',
      color: ROLE_COLORS[desk.value.roles.length % ROLE_COLORS.length],
    }
    desk.value.roles.push(role)
    desk.value.workspaces[role.id] = emptyWorkspace()
    desk.value.activeRoleId = role.id
    return role
  }

  function patchView(patch: Partial<ViewState>): void {
    Object.assign(workspace.value.view, patch)
  }

  function resetView(): void {
    workspace.value.view = clone(DEFAULT_VIEW)
  }

  function saveTask(
    draft: TaskDraft,
    taskId?: string,
  ): ShiftTask {
    const now = new Date().toISOString()
    const existing = taskId
      ? workspace.value.tasks.find((task) => task.id === taskId)
      : undefined

    if (existing) {
      const before = clone(existing)
      const after: ShiftTask = {
        ...existing,
        title: draft.title.trim(),
        detail: draft.detail.trim(),
        status: draft.status,
        priority: draft.priority,
        tags: draft.tags.map((tag) => tag.trim()).filter(Boolean),
        dueAt: draft.dueAt,
        takeoverAllowed: draft.takeoverAllowed,
        notes: clone(draft.notes),
        attachments: clone(draft.attachments),
        updatedAt: now,
      }
      markChangedFields(after, before, after)
      Object.assign(existing, after)
      return existing
    }

    const task: ShiftTask = {
      id: makeId('task'),
      title: draft.title.trim() || '未命名事项',
      detail: draft.detail.trim(),
      status: draft.status,
      priority: draft.priority,
      tags: draft.tags.map((tag) => tag.trim()).filter(Boolean),
      dueAt: draft.dueAt,
      takeoverAllowed: draft.takeoverAllowed,
      createdAt: now,
      updatedAt: now,
      notes: clone(draft.notes),
      attachments: clone(draft.attachments),
      protectedFields: [],
      origin: 'local',
    }
    workspace.value.tasks.push(task)
    return task
  }

  function setTaskStatus(taskId: string, status: TaskStatus): void {
    const task = workspace.value.tasks.find((entry) => entry.id === taskId)
    if (!task || task.status === status) return
    const before = clone(task)
    task.status = status
    task.updatedAt = new Date().toISOString()
    markChangedFields(task, before, task)
  }

  function deleteTask(taskId: string): void {
    workspace.value.tasks = workspace.value.tasks.filter(
      (task) => task.id !== taskId,
    )
    if (workspace.value.view.selectedTaskId === taskId) {
      workspace.value.view.selectedTaskId = null
    }
  }

  function exportPackage(title: string, message: string): HandoverPackage {
    return buildHandoverPackage({
      role: activeRole.value,
      tasks: workspace.value.tasks,
      viewState: clone(workspace.value.view),
      title,
      message,
    })
  }

  function importPackage(input: unknown): MergeReport {
    const handover = parseHandoverPackage(input)
    const result = mergeHandoverPackage(
      workspace.value,
      handover,
      activeRole.value.name,
    )
    const lastHandover = result.workspace.lastHandover!
    lastHandover.importedByRoleId = activeRole.value.id
    workspace.value.tasks = result.workspace.tasks
    workspace.value.view = result.workspace.view
    workspace.value.lastHandover = lastHandover
    return result.report
  }

  function applyHandoverView(): void {
    if (!workspace.value.lastHandover) return
    workspace.value.view = clone(workspace.value.lastHandover.view)
  }

  function buildDemoPackage(): HandoverPackage {
    const sourceRole = desk.value.roles.find(
      (role) => role.id === 'demo-role-morning',
    )!
    const sourceWorkspace =
      desk.value.workspaces[sourceRole.id] ??
      (desk.value.workspaces[sourceRole.id] = emptyWorkspace())
    return buildHandoverPackage({
      role: sourceRole,
      tasks: sourceWorkspace.tasks,
      viewState: clone(DEFAULT_VIEW),
      title: '早班 · 周敏 · 12月2日班次交接',
      message: '夜间重点：先核对留观床位，再完成呼吸机自检。',
    })
  }

  function toggleProtectedField(taskId: string, field: TaskField): void {
    const task = workspace.value.tasks.find((entry) => entry.id === taskId)
    if (!task) return
    const index = task.protectedFields.indexOf(field)
    if (index >= 0) task.protectedFields.splice(index, 1)
    else task.protectedFields.push(field)
  }

  return {
    desk,
    activeRole,
    workspace,
    summary,
    allTags,
    switchRole,
    addRole,
    patchView,
    resetView,
    saveTask,
    setTaskStatus,
    deleteTask,
    exportPackage,
    importPackage,
    applyHandoverView,
    buildDemoPackage,
    toggleProtectedField,
  }
}
