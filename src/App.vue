<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppHeader from './components/AppHeader.vue'
import WorkspaceHero from './components/WorkspaceHero.vue'
import HandoverBanner from './components/HandoverBanner.vue'
import FilterBar from './components/FilterBar.vue'
import TaskBoard from './components/TaskBoard.vue'
import TaskDrawer from './components/TaskDrawer.vue'
import EmptyWorkspace from './components/EmptyWorkspace.vue'
import ImportDialog from './components/ImportDialog.vue'
import ExportDialog from './components/ExportDialog.vue'
import MergeReportDialog from './components/MergeReportDialog.vue'
import RoleDialog from './components/RoleDialog.vue'
import ToastStack from './components/ToastStack.vue'
import AppIcon from './components/AppIcon.vue'
import { useDesk, type TaskDraft } from './composables/useDesk'
import type {
  HandoverPackage,
  MergeReport,
  TaskField,
  TaskStatus,
  ToastMessage,
} from './types'

const deskApi = useDesk()
const {
  desk,
  activeRole,
  workspace,
  summary,
  allTags,
  switchRole,
  addRole,
  patchView,
  saveTask,
  setTaskStatus,
  deleteTask,
  exportPackage,
  importPackage,
  applyHandoverView,
  buildDemoPackage,
  toggleProtectedField,
} = deskApi

const editingTaskId = ref<string | null>(null)
const drawerOpen = ref(false)
const showImport = ref(false)
const showExport = ref(false)
const showRoleDialog = ref(false)
const currentReport = ref<MergeReport | null>(null)
const toasts = ref<ToastMessage[]>([])
let toastSequence = 0
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>()

const editingTask = computed(
  () =>
    workspace.value.tasks.find((task) => task.id === editingTaskId.value) ??
    null,
)

const filteredTasks = computed(() => {
  const view = workspace.value.view
  const query = view.query.trim().toLowerCase()
  let tasks = workspace.value.tasks.filter((task) => {
    if (view.statusFilter === 'unfinished' && task.status === 'done') return false
    if (
      view.statusFilter !== 'unfinished' &&
      view.statusFilter !== 'all' &&
      task.status !== view.statusFilter
    ) {
      return false
    }
    if (
      view.priorityFilter !== 'all' &&
      task.priority !== view.priorityFilter
    ) {
      return false
    }
    if (view.tagFilter && !task.tags.includes(view.tagFilter)) return false
    if (!query) return true
    const haystack = [
      task.title,
      task.detail,
      ...task.tags,
      ...task.notes.map((note) => note.text),
      ...task.attachments.map(
        (attachment) => `${attachment.name} ${attachment.reference}`,
      ),
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(query)
  })

  tasks = [...tasks].sort((left, right) => {
    if (view.sort === 'updatedDesc') {
      return Date.parse(right.updatedAt) - Date.parse(left.updatedAt)
    }
    if (view.sort === 'priorityDesc') {
      const order = { urgent: 0, high: 1, normal: 2, low: 3 }
      return order[left.priority] - order[right.priority]
    }
    const leftTime = left.dueAt ? Date.parse(left.dueAt) : Number.MAX_SAFE_INTEGER
    const rightTime = right.dueAt
      ? Date.parse(right.dueAt)
      : Number.MAX_SAFE_INTEGER
    return view.sort === 'dueDesc' ? rightTime - leftTime : leftTime - rightTime
  })
  return tasks
})

const hasAnyTask = computed(() => workspace.value.tasks.length > 0)
const hasFilteredResult = computed(() => filteredTasks.value.length > 0)

function pushToast(
  tone: ToastMessage['tone'],
  title: string,
  detail?: string,
): void {
  const id = ++toastSequence
  toasts.value.push({ id, tone, title, detail })
  const timer = setTimeout(() => dismissToast(id), 6200)
  toastTimers.set(id, timer)
}

function dismissToast(id: number): void {
  toasts.value = toasts.value.filter((toast) => toast.id !== id)
  const timer = toastTimers.get(id)
  if (timer) clearTimeout(timer)
  toastTimers.delete(id)
}

function reportToast(report: MergeReport, sourceRoleName: string): void {
  const detail = [
    `新建 ${report.created} · 更新 ${report.updated} · 未授权跳过 ${report.skipped}`,
    report.protectedFields
      ? `保护接收方改写字段 ${report.protectedFields}`
      : '',
    report.notesMerged || report.attachmentsMerged
      ? `并入 ${report.notesMerged} 备注 / ${report.attachmentsMerged} 附件`
      : '',
  ]
    .filter(Boolean)
    .join(' · ')
  pushToast('success', `导入完成（来自 ${sourceRoleName}）`, detail)
}

function openTask(taskId: string): void {
  editingTaskId.value = taskId
  patchView({ selectedTaskId: taskId })
  drawerOpen.value = true
}

function openNewTask(): void {
  editingTaskId.value = null
  drawerOpen.value = true
}

function closeDrawer(): void {
  drawerOpen.value = false
  editingTaskId.value = null
  patchView({ selectedTaskId: null })
}

function onSaveTask(draft: TaskDraft): void {
  const wasEditing = Boolean(editingTaskId.value)
  const task = saveTask(draft, editingTaskId.value ?? undefined)
  closeDrawer()
  pushToast('success', wasEditing ? '事项已保存' : '事项已新建', task.title)
}

function onDeleteTask(taskId: string): void {
  const title =
    workspace.value.tasks.find((task) => task.id === taskId)?.title ?? '事项'
  deleteTask(taskId)
  closeDrawer()
  pushToast('info', '事项已删除', title)
}

function onChangeStatus(taskId: string, status: TaskStatus): void {
  const task = workspace.value.tasks.find((entry) => entry.id === taskId)
  if (!task || task.status === status) return
  setTaskStatus(taskId, status)
  const labels: Record<TaskStatus, string> = {
    pending: '待处理',
    in_progress: '进行中',
    blocked: '受阻',
    done: '已完成',
  }
  pushToast('success', `已移至「${labels[status]}」`, task.title)
}

function onSwitchRole(roleId: string): void {
  if (roleId === desk.value.activeRoleId) return
  closeDrawer()
  switchRole(roleId)
  pushToast('info', `已切换到 ${activeRole.value.name}`, '独立本地工作集与视图状态')
}

function onCreateRole(name: string): void {
  const role = addRole(name)
  showRoleDialog.value = false
  pushToast('success', `角色「${role.name}」已创建`, '从空白工作集开始')
}

function onImport(handover: HandoverPackage): void {
  try {
    const report = importPackage(handover)
    currentReport.value = report
    showImport.value = false
    closeDrawer()
    reportToast(report, handover.exporter.roleName)
  } catch (reason) {
    pushToast(
      'error',
      '交接包导入失败',
      reason instanceof Error ? reason.message : '请检查交接包内容。',
    )
  }
}

function runDemo(): void {
  const handover = buildDemoPackage()
  switchRole('demo-role-evening')
  try {
    const report = importPackage(handover)
    currentReport.value = report
    showImport.value = false
    closeDrawer()
    reportToast(report, handover.exporter.roleName)
  } catch (reason) {
    pushToast(
      'error',
      '演示交接包导入失败',
      reason instanceof Error ? reason.message : '请刷新后重试。',
    )
  }
}

function onReapplyView(): void {
  applyHandoverView()
  pushToast('success', '已重新应用交接视图', '筛选与视图模式已恢复')
}

function downloadPackage(title: string, message: string): void {
  const handover = exportPackage(title, message)
  const json = JSON.stringify(handover, null, 2)
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const safeRole = activeRole.value.name.replace(/[\\/:*?"<>|\\s]+/g, '-')
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '')
  link.href = url
  link.download = `handover-${safeRole}-${date}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
  showExport.value = false
  pushToast(
    'success',
    '交接包已导出',
    `${handover.stats.total} 个未完成事项 · ${handover.stats.notes} 条备注 · ${handover.stats.attachments} 个附件引用`,
  )
}

function onToggleProtection(taskId: string, field: TaskField): void {
  toggleProtectedField(taskId, field)
  pushToast(
    'info',
    '字段保护已更新',
    editingTask.value?.protectedFields.includes(field)
      ? '该字段将拒绝后续交接包覆盖'
      : '该字段已解除保护',
  )
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  if (showRoleDialog.value) showRoleDialog.value = false
  else if (currentReport.value) currentReport.value = null
  else if (showImport.value) showImport.value = false
  else if (showExport.value) showExport.value = false
  else if (drawerOpen.value) closeDrawer()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  for (const timer of toastTimers.values()) clearTimeout(timer)
})
</script>

<template>
  <div class="app-shell">
    <AppHeader
      :active-role="activeRole"
      :roles="desk.roles"
      @switch-role="onSwitchRole"
      @new-role="showRoleDialog = true"
      @demo="runDemo"
      @import="showImport = true"
      @export="showExport = true"
    />

    <main class="workspace">
      <WorkspaceHero
        :role="activeRole"
        :tasks="workspace.tasks"
        :summary="summary"
        @filter-status="patchView({ statusFilter: $event })"
      />

      <HandoverBanner
        v-if="workspace.lastHandover"
        :handover="workspace.lastHandover"
        @reapply-view="onReapplyView"
        @show-record="currentReport = workspace.lastHandover?.report ?? null"
      />

      <FilterBar
        :view="workspace.view"
        :tags="allTags"
        @update-view="patchView"
        @new-task="openNewTask"
      />

      <EmptyWorkspace
        v-if="!hasAnyTask"
        @new-task="openNewTask"
        @import="showImport = true"
        @demo="runDemo"
      />

      <template v-else>
        <TaskBoard
          v-if="hasFilteredResult"
          :tasks="filteredTasks"
          :view-mode="workspace.view.viewMode"
          @open="openTask"
          @status-change="onChangeStatus"
        />
        <section v-else class="no-results panel">
          <span><AppIcon name="search" :size="24" /></span>
          <h2>没有符合条件的事项</h2>
          <p>尝试清空搜索词，或调整状态、优先级与标签筛选。</p>
          <button class="btn btn-secondary" type="button" @click="patchView({ query: '', statusFilter: 'unfinished', priorityFilter: 'all', tagFilter: null })">
            清空筛选
          </button>
        </section>
      </template>

      <footer class="workspace-footer">
        <span><AppIcon name="shield" :size="12" /> 所有事项、备注与引用只保存在本机浏览器</span>
        <span>交接包格式 v1 · 无远程账号 · 无模型 API</span>
      </footer>
    </main>

    <TaskDrawer
      v-if="drawerOpen"
      :task="editingTask"
      :role="activeRole"
      @close="closeDrawer"
      @save="onSaveTask"
      @delete="onDeleteTask"
      @toggle-protection="onToggleProtection"
    />

    <ImportDialog
      v-if="showImport"
      @close="showImport = false"
      @import="onImport"
    />

    <ExportDialog
      v-if="showExport"
      :role="activeRole"
      :tasks="workspace.tasks"
      :view="workspace.view"
      @close="showExport = false"
      @export="downloadPackage"
    />

    <MergeReportDialog
      v-if="currentReport"
      :report="currentReport"
      @close="currentReport = null"
    />

    <RoleDialog
      v-if="showRoleDialog"
      @close="showRoleDialog = false"
      @create="onCreateRole"
    />

    <ToastStack :toasts="toasts" @dismiss="dismissToast" />
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
}

.workspace {
  display: grid;
  width: min(1390px, calc(100% - 48px));
  gap: 11px;
  margin: 15px auto 0;
  padding-bottom: 35px;
}

.no-results {
  display: grid;
  min-height: 300px;
  padding: 30px;
  place-items: center;
  align-content: center;
  gap: 8px;
  border-style: dashed;
  text-align: center;
}

.no-results > span {
  display: grid;
  width: 50px;
  height: 50px;
  margin-bottom: 3px;
  place-items: center;
  border-radius: 13px;
  color: #7667e3;
  background: #f0edff;
}

.no-results h2 {
  color: #3e455c;
  font-size: 15px;
}

.no-results p {
  color: #8a94a8;
  font-size: 10px;
}

.no-results .btn {
  margin-top: 9px;
}

.workspace-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 4px 0;
  color: #9aa3b4;
  font-size: 8.5px;
}

.workspace-footer span {
  display: flex;
  align-items: center;
  gap: 5px;
}

@media (max-width: 760px) {
  .workspace {
    width: calc(100% - 24px);
    margin-top: 10px;
  }

  .workspace-footer {
    display: none;
  }
}
</style>
