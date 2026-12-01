<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type {
  DragState,
  DropTarget,
  NewTaskInput,
  ResearchTask,
  StageId,
} from './types'
import { PEOPLE, STAGES } from './data/seed'
import { formatSavedTime, getDependents, moveTask, wouldCreateCycle } from './lib/board'
import { loadBoard, saveBoard } from './lib/storage'
import AppIcon from './components/AppIcon.vue'
import BoardColumn from './components/BoardColumn.vue'
import TaskEditor from './components/TaskEditor.vue'
import CreateTaskDialog from './components/CreateTaskDialog.vue'
import DeleteTaskDialog from './components/DeleteTaskDialog.vue'

interface Toast {
  id: number
  message: string
  tone: 'success' | 'warning'
}

const loaded = loadBoard()
const tasks = ref<ResearchTask[]>(loaded.state.tasks)
const restoredAtLoad = loaded.restored
const searchQuery = ref('')
const assigneeFilter = ref('all')
const selectedTaskId = ref<string | null>(null)
const createStage = ref<StageId | null>(null)
const deleteTaskId = ref<string | null>(null)
const dragging = ref<DragState | null>(null)
const dropTarget = ref<DropTarget | null>(null)
const isOnline = ref(navigator.onLine)
const networkNotice = ref<'offline' | 'restored' | null>(null)
const lastSavedAt = ref<Date | null>(null)
const storageError = ref(loaded.error)
const toasts = ref<Toast[]>([])
const timers: ReturnType<typeof setTimeout>[] = []

const selectedTask = computed(
  () => tasks.value.find((task) => task.id === selectedTaskId.value) ?? null,
)
const taskToDelete = computed(
  () => tasks.value.find((task) => task.id === deleteTaskId.value) ?? null,
)
const deleteDependents = computed(() =>
  taskToDelete.value ? getDependents(tasks.value, taskToDelete.value.id) : [],
)
const selectedDependents = computed(() =>
  selectedTask.value ? getDependents(tasks.value, selectedTask.value.id) : [],
)
const isFiltered = computed(
  () => searchQuery.value.trim().length > 0 || assigneeFilter.value !== 'all',
)
const visibleTasks = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase('zh-CN')
  return tasks.value.filter((task) => {
    if (assigneeFilter.value !== 'all' && task.assigneeId !== assigneeFilter.value) {
      return false
    }
    if (!query) return true
    const person = PEOPLE.find((candidate) => candidate.id === task.assigneeId)
    return [task.code, task.title, task.summary, task.noteDraft, person?.name ?? '']
      .join(' ')
      .toLocaleLowerCase('zh-CN')
      .includes(query)
  })
})
const criticalCount = computed(
  () => tasks.value.filter((task) => task.priority === 'high').length,
)
const dirtyNoteCount = computed(
  () => tasks.value.filter((task) => task.noteDraft !== task.note).length,
)
const savedLabel = computed(() => {
  if (storageError.value) return '本机写入失败'
  if (lastSavedAt.value) return `已保存至本机 ${formatSavedTime(lastSavedAt.value)}`
  if (restoredAtLoad) return '已从本机恢复'
  return '等待本机写入'
})
const onlineLabel = computed(() => (isOnline.value ? '网络可用' : '当前离线'))

const tasksForStage = (stage: StageId) =>
  visibleTasks.value.filter((task) => task.stage === stage)

const showToast = (message: string, tone: Toast['tone'] = 'success') => {
  const id = Date.now() + Math.random()
  toasts.value.push({ id, message, tone })
  const timer = setTimeout(() => {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }, 3400)
  timers.push(timer)
}

const persist = () => {
  const wasError = storageError.value
  const saved = saveBoard({ version: 1, tasks: tasks.value })
  storageError.value = !saved
  if (saved) {
    lastSavedAt.value = new Date()
  } else if (!wasError) {
    showToast('浏览器本地存储不可用，当前更改可能无法保留。', 'warning')
  }
}

watch(tasks, persist, { deep: true, flush: 'sync' })

const updateTask = (patch: Partial<ResearchTask>) => {
  const task = selectedTask.value
  if (!task) return
  const nextStage = patch.stage
  tasks.value = tasks.value.map((candidate) =>
    candidate.id === task.id ? { ...candidate, ...patch } : candidate,
  )
  if (nextStage && nextStage !== task.stage) {
    tasks.value = moveTask(tasks.value, task.id, nextStage, null)
  }
}

const addDependency = (dependencyId: string) => {
  const task = selectedTask.value
  if (!task || task.dependsOn.includes(dependencyId)) return
  if (wouldCreateCycle(tasks.value, task.id, dependencyId)) {
    showToast('无法添加：这会产生循环依赖。', 'warning')
    return
  }
  updateTask({ dependsOn: [...task.dependsOn, dependencyId] })
  showToast('前置依赖已更新')
}

const removeDependency = (dependencyId: string) => {
  const task = selectedTask.value
  if (!task) return
  updateTask({ dependsOn: task.dependsOn.filter((id) => id !== dependencyId) })
  showToast('前置依赖已移除')
}

const saveNote = () => {
  const task = selectedTask.value
  if (!task) return
  updateTask({ note: task.noteDraft })
  showToast('备注已保存至本机')
}

const discardNote = () => {
  const task = selectedTask.value
  if (!task) return
  updateTask({ noteDraft: task.note })
  showToast('已恢复上次保存的备注')
}

const openTask = (taskId: string) => {
  selectedTaskId.value = taskId
}

const requestDelete = () => {
  if (!selectedTask.value) return
  deleteTaskId.value = selectedTask.value.id
}

const confirmDelete = () => {
  const target = taskToDelete.value
  if (!target) return
  const referenceCount = deleteDependents.value.length
  tasks.value = tasks.value
    .filter((task) => task.id !== target.id)
    .map((task) => ({
      ...task,
      dependsOn: task.dependsOn.filter((id) => id !== target.id),
    }))
  deleteTaskId.value = null
  selectedTaskId.value = null
  showToast(
    referenceCount > 0
      ? `已移除 ${referenceCount} 处依赖引用并删除任务`
      : '任务已从本机看板删除',
  )
}

const nextTaskCode = () => {
  const highest = tasks.value.reduce((max, task) => {
    const match = task.code.match(/(\d+)$/)
    return Math.max(max, match ? Number(match[1]) : 0)
  }, 0)
  return `EXP-${String(highest + 1).padStart(2, '0')}`
}

const createTask = (input: NewTaskInput) => {
  const newTask: ResearchTask = {
    ...input,
    id: `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    code: nextTaskCode(),
    dependsOn: [],
    note: '',
    noteDraft: '',
    createdAt: new Date().toISOString(),
  }
  tasks.value = moveTask([...tasks.value, newTask], newTask.id, newTask.stage, null)
  searchQuery.value = ''
  assigneeFilter.value = 'all'
  createStage.value = null
  selectedTaskId.value = newTask.id
  showToast(`${newTask.code} 已创建并保存在本机`)
}

const onDragStart = (taskId: string) => {
  const task = tasks.value.find((candidate) => candidate.id === taskId)
  if (!task) return
  dragging.value = { taskId, fromStage: task.stage }
  dropTarget.value = null
}

const onCardHover = (taskId: string, position: 'before' | 'after') => {
  if (!dragging.value) return
  const task = tasks.value.find((candidate) => candidate.id === taskId)
  if (!task) return
  const stageTasks = tasks.value.filter((candidate) => candidate.stage === task.stage)
  const index = stageTasks.findIndex((candidate) => candidate.id === taskId)
  const beforeId =
    position === 'before' ? taskId : (stageTasks[index + 1]?.id ?? null)
  dropTarget.value = { stage: task.stage, beforeId }
}

const onStageHover = (stage: StageId) => {
  if (!dragging.value) return
  dropTarget.value = { stage, beforeId: null }
}

const onDrop = (stage: StageId) => {
  const activeDrag = dragging.value
  if (!activeDrag) return
  const target =
    dropTarget.value?.stage === stage
      ? dropTarget.value
      : { stage, beforeId: null }
  tasks.value = moveTask(tasks.value, activeDrag.taskId, stage, target.beforeId)
  dragging.value = null
  dropTarget.value = null
  showToast(
    activeDrag.fromStage === stage ? '任务顺序已保存至本机' : '阶段与布局已保存至本机',
  )
}

const onDragEnd = () => {
  dragging.value = null
  dropTarget.value = null
}

const clearFilters = () => {
  searchQuery.value = ''
  assigneeFilter.value = 'all'
}

const handleOnline = () => {
  isOnline.value = true
  networkNotice.value = 'restored'
}

const handleOffline = () => {
  isOnline.value = false
  networkNotice.value = 'offline'
}

onMounted(() => {
  if (!restoredAtLoad) persist()
  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)
  if (!navigator.onLine) networkNotice.value = 'offline'
  if (loaded.error) {
    showToast('本机数据读取失败，已载入示例计划。', 'warning')
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('online', handleOnline)
  window.removeEventListener('offline', handleOffline)
  timers.forEach((timer) => clearTimeout(timer))
})
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark"><AppIcon name="leaf" :size="20" :stroke-width="1.6" /></span>
        <span class="brand-word">
          <strong>FIELDNOTE</strong>
          <small>RESEARCH WORKSPACE</small>
        </span>
      </div>
      <div class="top-divider" />
      <div class="project-crumb">
        <span>研究项目</span>
        <span class="crumb-slash">/</span>
        <strong>2026 Q4</strong>
      </div>
      <div class="top-status">
        <span class="network-pill" :class="isOnline ? 'online' : 'offline'">
          <AppIcon :name="isOnline ? 'wifi' : 'wifi-off'" :size="13" />
          {{ onlineLabel }}
        </span>
        <span class="local-pill">
          <AppIcon name="hard-drive" :size="13" />
          本机工作区
        </span>
      </div>
    </header>

    <main>
      <section class="hero">
        <div class="hero-copy">
          <div class="hero-kicker">
            <span class="kicker-rule" />
            微生态材料研究 · PLAN 04
          </div>
          <h1>实验进度，留在<br /><em>自己的浏览器里。</em></h1>
          <p>
            按实验阶段组织任务，追踪前置依赖与负责人。拖动布局、编辑备注，
            所有内容自动保存在本机。
          </p>
        </div>
        <div class="hero-stats">
          <div class="stat-card main-stat">
            <span>ACTIVE TASKS</span>
            <strong>{{ tasks.length }}</strong>
            <small>项研究任务</small>
          </div>
          <div class="stat-stack">
            <div class="stat-card">
              <span>PEOPLE</span>
              <strong>{{ PEOPLE.length }}</strong>
              <small>位负责人</small>
            </div>
            <div class="stat-card">
              <span>CRITICAL</span>
              <strong>{{ criticalCount }}</strong>
              <small>项关键任务</small>
            </div>
          </div>
        </div>
      </section>

      <section class="local-rail" aria-label="本地存储状态">
        <div class="rail-lead">
          <span class="rail-icon"><AppIcon name="hard-drive" :size="18" /></span>
          <div>
            <div class="rail-title">
              本机工作区
              <span>LOCAL ONLY</span>
            </div>
            <p>数据只保存在当前浏览器，未连接任何外部同步服务。</p>
          </div>
        </div>
        <div class="rail-meta">
          <span v-if="dirtyNoteCount > 0" class="draft-count">
            {{ dirtyNoteCount }} 条未保存备注已存为草稿
          </span>
          <div class="save-state" :class="{ failed: storageError }">
            <span class="save-dot"><AppIcon :name="storageError ? 'warning' : 'check'" :size="10" /></span>
            <div>
              <strong>{{ savedLabel }}</strong>
              <span>{{ storageError ? '请检查浏览器存储设置' : '未配置外部同步' }}</span>
            </div>
          </div>
        </div>
      </section>

      <Transition name="banner">
        <div v-if="networkNotice" class="sync-banner" :class="networkNotice" role="status">
          <span class="banner-icon">
            <AppIcon :name="networkNotice === 'offline' ? 'wifi-off' : 'wifi'" :size="17" />
          </span>
          <div>
            <strong>
              {{ networkNotice === 'offline' ? '当前离线，看板仍可正常使用' : '网络已恢复，但这不代表外部同步' }}
            </strong>
            <p>
              {{
                networkNotice === 'offline'
                  ? '更改会立即保存在本机；网络恢复后也不会自动上传。'
                  : '看板仍未连接同步服务，所有任务与草稿依然只保存在当前浏览器。'
              }}
            </p>
          </div>
          <button type="button" aria-label="关闭提示" @click="networkNotice = null">
            <AppIcon name="close" :size="16" />
          </button>
        </div>
      </Transition>

      <section class="board-toolbar" aria-label="看板工具栏">
        <div class="toolbar-heading">
          <span class="view-pill">
            <AppIcon name="sliders" :size="14" />
            看板视图
          </span>
          <span class="drag-tip">
            <AppIcon name="grip" :size="14" />
            拖动卡片调整阶段与顺序，松手自动保存
          </span>
        </div>

        <div class="toolbar-actions">
          <label class="search-box">
            <AppIcon name="search" :size="15" />
            <input v-model="searchQuery" type="search" placeholder="搜索任务、编号或备注" />
          </label>
          <label class="filter-select">
            <AppIcon name="spark" :size="14" />
            <select v-model="assigneeFilter" aria-label="按负责人筛选">
              <option value="all">全部负责人</option>
              <option v-for="person in PEOPLE" :key="person.id" :value="person.id">
                {{ person.name }}
              </option>
            </select>
            <AppIcon name="chevron-down" :size="13" />
          </label>
          <button v-if="isFiltered" class="clear-filter" type="button" @click="clearFilters">
            清除筛选
          </button>
          <button class="new-task-button" type="button" @click="createStage = 'design'">
            <AppIcon name="plus" :size="15" />
            新建任务
          </button>
        </div>
      </section>

      <div v-if="isFiltered" class="filter-summary">
        <span>筛选结果</span>
        显示 {{ visibleTasks.length }} / {{ tasks.length }} 项任务
        <button type="button" @click="clearFilters">显示全部</button>
      </div>

      <div class="board-viewport">
        <div class="board-grid">
          <BoardColumn
            v-for="stage in STAGES"
            :key="stage.id"
            :stage="stage"
            :tasks="tasksForStage(stage.id)"
            :all-tasks="tasks"
            :dragging-id="dragging?.taskId ?? null"
            :drop-stage="dropTarget?.stage ?? null"
            :drop-before-id="dropTarget?.beforeId ?? null"
            :is-filtered="isFiltered"
            @open="openTask"
            @add="createStage = $event"
            @dragstart="onDragStart"
            @dragend="onDragEnd"
            @hover="onCardHover"
            @stage-hover="onStageHover"
            @drop="onDrop"
          />
        </div>
      </div>

      <footer class="board-footer">
        <span>
          <AppIcon name="hard-drive" :size="13" />
          刷新后会恢复任务顺序、负责人和未保存备注
        </span>
        <span class="footer-stamp">FIELDNOTE / LOCAL STORAGE / {{ tasks.length }} TASKS</span>
      </footer>
    </main>

    <TaskEditor
      v-if="selectedTask"
      :task="selectedTask"
      :tasks="tasks"
      :stages="STAGES"
      :people="PEOPLE"
      :dependents="selectedDependents"
      @close="selectedTaskId = null"
      @update="updateTask"
      @add-dependency="addDependency"
      @remove-dependency="removeDependency"
      @save-note="saveNote"
      @discard-note="discardNote"
      @request-delete="requestDelete"
    />

    <CreateTaskDialog
      v-if="createStage"
      :default-stage="createStage"
      :stages="STAGES"
      :people="PEOPLE"
      @close="createStage = null"
      @create="createTask"
    />

    <DeleteTaskDialog
      v-if="taskToDelete"
      :task="taskToDelete"
      :dependents="deleteDependents"
      @close="deleteTaskId = null"
      @confirm="confirmDelete"
    />

    <TransitionGroup tag="div" name="toast" class="toast-stack" aria-live="polite">
      <div v-for="toast in toasts" :key="toast.id" class="toast" :class="toast.tone">
        <span>
          <AppIcon :name="toast.tone === 'success' ? 'check' : 'warning'" :size="13" />
        </span>
        {{ toast.message }}
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
}

.topbar {
  position: sticky;
  z-index: 30;
  top: 0;
  display: flex;
  height: 59px;
  align-items: center;
  gap: 20px;
  padding: 0 30px;
  border-bottom: 1px solid rgba(66, 62, 51, 0.11);
  background: rgba(246, 243, 235, 0.86);
  backdrop-filter: blur(16px) saturate(120%);
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
}

.brand-mark {
  display: grid;
  width: 33px;
  height: 33px;
  place-items: center;
  border-radius: 9px 9px 9px 3px;
  background: #3f6753;
  color: #f6f3e9;
  box-shadow: 0 4px 12px rgba(48, 75, 61, 0.17);
}

.brand-word {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.brand-word strong {
  color: var(--ink-1);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.13em;
}

.brand-word small {
  color: #9a968b;
  font-family: var(--font-mono);
  font-size: 6.5px;
  letter-spacing: 0.14em;
}

.top-divider {
  width: 1px;
  height: 23px;
  background: var(--line);
}

.project-crumb {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #969186;
  font-size: 10.5px;
}

.project-crumb strong {
  color: var(--ink-2);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 600;
}

.crumb-slash {
  color: #c0bcb1;
}

.top-status {
  display: flex;
  margin-left: auto;
  align-items: center;
  gap: 7px;
}

.network-pill,
.local-pill {
  display: inline-flex;
  height: 27px;
  align-items: center;
  gap: 5px;
  padding: 0 9px;
  border: 1px solid rgba(66, 62, 51, 0.1);
  border-radius: 99px;
  font-size: 9.5px;
  font-weight: 600;
}

.network-pill.online {
  color: #657467;
}

.network-pill.offline {
  border-color: #ddcbb0;
  background: #f6ebd9;
  color: #93682e;
}

.local-pill {
  border-color: rgba(61, 91, 72, 0.13);
  background: rgba(228, 234, 221, 0.68);
  color: #486454;
}

main {
  width: min(1580px, 100%);
  margin: 0 auto;
  padding: 0 28px 30px;
}

.hero {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 35px;
  padding: 35px 2px 25px;
}

.hero-copy {
  max-width: 660px;
}

.hero-kicker {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 13px;
  color: #887a62;
  font-family: var(--font-mono);
  font-size: 8.5px;
  font-weight: 650;
  letter-spacing: 0.12em;
}

.kicker-rule {
  display: inline-block;
  width: 22px;
  height: 1px;
  background: #a28e6c;
}

.hero h1 {
  margin: 0;
  color: #2b2e28;
  font-family: var(--font-serif);
  font-size: clamp(34px, 3.15vw, 47px);
  font-weight: 500;
  letter-spacing: -0.045em;
  line-height: 1.12;
}

.hero h1 em {
  color: #536b55;
  font-style: italic;
  font-weight: 400;
}

.hero-copy > p {
  max-width: 485px;
  margin: 14px 0 0;
  color: var(--ink-3);
  font-size: 11.5px;
  line-height: 1.7;
}

.hero-stats {
  display: flex;
  flex: 0 0 auto;
  align-items: stretch;
  gap: 9px;
}

.stat-card {
  display: flex;
  min-width: 100px;
  flex-direction: column;
  padding: 11px 13px;
  border: 1px solid rgba(66, 62, 51, 0.1);
  border-radius: 11px;
  background: rgba(250, 249, 244, 0.6);
}

.stat-card.main-stat {
  min-width: 118px;
  justify-content: flex-end;
  background: #e8eadd;
}

.stat-card span {
  color: #989388;
  font-family: var(--font-mono);
  font-size: 6.5px;
  font-weight: 650;
  letter-spacing: 0.13em;
}

.stat-card strong {
  margin: 5px 0 1px;
  color: var(--ink-1);
  font-family: var(--font-serif);
  font-size: 25px;
  font-weight: 500;
  line-height: 1;
}

.stat-card.main-stat strong {
  font-size: 34px;
}

.stat-card small {
  color: var(--ink-3);
  font-size: 9px;
}

.stat-stack {
  display: grid;
  grid-template-columns: 1fr;
  gap: 6px;
}

.stat-stack .stat-card {
  min-width: 105px;
  flex-direction: row;
  align-items: baseline;
  gap: 5px;
  padding: 6px 10px;
}

.stat-stack .stat-card strong {
  order: -1;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 700;
}

.local-rail {
  display: flex;
  min-height: 59px;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 10px 16px;
  border: 1px solid rgba(62, 84, 67, 0.13);
  border-radius: 12px;
  background:
    linear-gradient(105deg, rgba(229, 235, 220, 0.82), rgba(241, 238, 228, 0.72));
}

.rail-lead {
  display: flex;
  align-items: center;
  gap: 10px;
}

.rail-icon {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  place-items: center;
  border: 1px solid rgba(65, 105, 82, 0.13);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.45);
  color: #416653;
}

.rail-title {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--ink-1);
  font-size: 11px;
  font-weight: 680;
}

.rail-title span {
  padding: 2px 5px;
  border: 1px solid rgba(65, 91, 70, 0.14);
  border-radius: 3px;
  color: #74816e;
  font-family: var(--font-mono);
  font-size: 6.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.rail-lead p {
  margin: 2px 0 0;
  color: #7b7c71;
  font-size: 9.5px;
}

.rail-meta {
  display: flex;
  align-items: center;
  gap: 18px;
}

.draft-count {
  padding: 4px 8px;
  border-radius: 99px;
  background: rgba(247, 235, 214, 0.8);
  color: #936d32;
  font-size: 9px;
  font-weight: 600;
}

.save-state {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 156px;
}

.save-dot {
  display: grid;
  width: 20px;
  height: 20px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  background: #dbe4d7;
  color: #47684f;
}

.save-state.failed .save-dot {
  background: #f3dfd5;
  color: #a05241;
}

.save-state > div {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.save-state strong {
  color: var(--ink-2);
  font-family: var(--font-mono);
  font-size: 8.5px;
  font-weight: 600;
}

.save-state span {
  color: #8a8b80;
  font-size: 8px;
}

.sync-banner {
  display: flex;
  align-items: center;
  gap: 11px;
  margin-top: 10px;
  padding: 10px 13px;
  border: 1px solid #ddc9aa;
  border-radius: 10px;
  background: #f7ecd9;
  color: #74552d;
}

.sync-banner.restored {
  border-color: #becbb8;
  background: #e9eee2;
  color: #46634e;
}

.banner-icon {
  display: grid;
  width: 29px;
  height: 29px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.48);
}

.sync-banner > div {
  flex: 1;
}

.sync-banner strong {
  display: block;
  font-size: 10.5px;
  font-weight: 680;
}

.sync-banner p {
  margin: 1px 0 0;
  font-size: 9.5px;
  line-height: 1.45;
  opacity: 0.86;
}

.sync-banner button {
  display: grid;
  width: 27px;
  height: 27px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: currentColor;
  cursor: pointer;
  opacity: 0.62;
}

.sync-banner button:hover {
  background: rgba(255, 255, 255, 0.45);
  opacity: 1;
}

.banner-enter-active,
.banner-leave-active {
  transition: all 180ms ease;
}

.banner-enter-from,
.banner-leave-to {
  transform: translateY(-5px);
  opacity: 0;
}

.board-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 24px 2px 11px;
}

.toolbar-heading {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 14px;
}

.view-pill {
  display: inline-flex;
  height: 30px;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: 1px solid rgba(62, 83, 67, 0.13);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.5);
  color: #3f5f4e;
  font-size: 10.5px;
  font-weight: 650;
  box-shadow: 0 1px 2px rgba(50, 47, 39, 0.03);
}

.drag-tip {
  display: flex;
  overflow: hidden;
  align-items: center;
  gap: 4px;
  color: #99958a;
  font-size: 9.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.toolbar-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 7px;
}

.search-box {
  display: flex;
  width: 215px;
  height: 32px;
  align-items: center;
  gap: 7px;
  padding: 0 9px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.54);
  color: #9b978c;
  transition:
    border-color 140ms ease,
    background 140ms ease,
    box-shadow 140ms ease;
}

.search-box:focus-within {
  border-color: rgba(62, 105, 80, 0.45);
  background: rgba(255, 255, 255, 0.82);
  box-shadow: 0 0 0 3px rgba(62, 105, 80, 0.07);
}

.search-box input {
  width: 100%;
  min-width: 0;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--ink-2);
  font-size: 9.5px;
}

.search-box input::placeholder {
  color: #a8a499;
}

.search-box input::-webkit-search-cancel-button {
  opacity: 0.5;
}

.filter-select {
  position: relative;
  display: flex;
  height: 32px;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.54);
  color: #8f8b80;
}

.filter-select select {
  min-width: 84px;
  height: 100%;
  padding: 0 18px 0 0;
  border: 0;
  outline: 0;
  appearance: none;
  background: transparent;
  color: var(--ink-2);
  font-size: 9.5px;
  cursor: pointer;
}

.filter-select > svg:last-child {
  position: absolute;
  right: 7px;
  pointer-events: none;
}

.clear-filter {
  height: 30px;
  padding: 0 7px;
  border: 0;
  background: transparent;
  color: #8f7b5c;
  font-size: 9px;
  cursor: pointer;
}

.clear-filter:hover {
  text-decoration: underline;
}

.new-task-button {
  display: inline-flex;
  height: 33px;
  align-items: center;
  gap: 5px;
  padding: 0 12px;
  border: 1px solid #345944;
  border-radius: 7px;
  background: #3f6753;
  color: #fbfaf4;
  font-size: 10px;
  font-weight: 650;
  cursor: pointer;
  box-shadow: 0 3px 10px rgba(53, 86, 67, 0.14);
  transition:
    background 140ms ease,
    transform 140ms ease;
}

.new-task-button:hover {
  background: #345945;
  transform: translateY(-1px);
}

.filter-summary {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 8px;
  padding: 7px 10px;
  border-radius: 7px;
  background: rgba(238, 235, 223, 0.8);
  color: var(--ink-3);
  font-size: 9.5px;
}

.filter-summary > span {
  padding: 2px 5px;
  border-radius: 3px;
  background: #e2ddce;
  color: #756c5b;
  font-weight: 650;
}

.filter-summary button {
  margin-left: auto;
  padding: 0;
  border: 0;
  background: transparent;
  color: #5c725e;
  font-size: 9.5px;
  font-weight: 650;
  cursor: pointer;
}

.filter-summary button:hover {
  text-decoration: underline;
}

.board-viewport {
  overflow-x: auto;
  margin: 0 -2px;
  padding: 2px 2px 8px;
  scrollbar-color: rgba(85, 80, 66, 0.2) transparent;
  scrollbar-width: thin;
}

.board-grid {
  display: grid;
  min-width: 1275px;
  grid-template-columns: repeat(5, minmax(245px, 1fr));
  gap: 11px;
}

.board-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 12px 2px 0;
  color: #969186;
  font-size: 8.5px;
}

.board-footer > span:first-child {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.footer-stamp {
  font-family: var(--font-mono);
  font-size: 7px;
  letter-spacing: 0.08em;
}

.toast-stack {
  position: fixed;
  z-index: 80;
  right: 20px;
  bottom: 20px;
  display: flex;
  width: min(330px, calc(100vw - 40px));
  flex-direction: column;
  align-items: flex-end;
  gap: 7px;
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px 9px 9px;
  border: 1px solid rgba(64, 74, 59, 0.13);
  border-radius: 9px;
  background: rgba(252, 251, 246, 0.96);
  box-shadow: 0 10px 30px rgba(43, 41, 34, 0.14);
  color: var(--ink-2);
  font-size: 9.5px;
  backdrop-filter: blur(10px);
}

.toast > span {
  display: grid;
  width: 22px;
  height: 22px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  background: #e3ebde;
  color: #47684f;
}

.toast.warning {
  border-color: #ead7bc;
}

.toast.warning > span {
  background: #f4e4ce;
  color: #956a30;
}

.toast-enter-active,
.toast-leave-active {
  transition: all 180ms ease;
}

.toast-enter-from,
.toast-leave-to {
  transform: translateY(8px);
  opacity: 0;
}

@media (max-width: 1120px) {
  .hero {
    align-items: center;
  }

  .hero-stats {
    display: none;
  }

  .board-toolbar {
    flex-wrap: wrap;
  }

  .toolbar-actions {
    width: 100%;
    flex-wrap: wrap;
  }

  .search-box {
    flex: 1;
    min-width: 180px;
  }
}

@media (max-width: 720px) {
  .topbar {
    height: 54px;
    padding: 0 16px;
  }

  .brand-word small,
  .top-divider,
  .project-crumb,
  .network-pill {
    display: none;
  }

  .local-pill {
    height: 25px;
  }

  main {
    padding-right: 14px;
    padding-left: 14px;
  }

  .hero {
    padding-top: 26px;
  }

  .hero h1 {
    font-size: 35px;
  }

  .hero-copy > p {
    font-size: 11px;
  }

  .local-rail {
    align-items: flex-start;
    flex-direction: column;
    gap: 9px;
  }

  .rail-meta {
    width: 100%;
    justify-content: space-between;
  }

  .save-state {
    min-width: 0;
  }

  .drag-tip {
    display: none;
  }

  .board-toolbar {
    padding-top: 18px;
  }

  .new-task-button {
    margin-left: auto;
  }

  .board-grid {
    min-width: 1205px;
    grid-template-columns: repeat(5, 233px);
  }

  .board-footer {
    align-items: flex-start;
    flex-direction: column;
    gap: 5px;
  }

  .toast-stack {
    right: 14px;
    bottom: 14px;
  }
}
</style>
