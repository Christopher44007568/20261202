<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Role, ShiftTask, ViewState } from '../types'
import { formatShortDateTime } from '../utils/date'
import AppIcon from './AppIcon.vue'
import ModalShell from './ModalShell.vue'

const props = defineProps<{
  role: Role
  tasks: ShiftTask[]
  view: ViewState
}>()

const emit = defineEmits<{
  close: []
  export: [title: string, message: string]
}>()

const now = new Date()
const title = ref(
  `${props.role.name} · ${now.getMonth() + 1}月${now.getDate()}日班次交接`,
)
const message = ref('')

const unfinished = computed(() =>
  props.tasks.filter((task) => task.status !== 'done'),
)
const stats = computed(() => ({
  total: unfinished.value.length,
  notes: unfinished.value.reduce((total, task) => total + task.notes.length, 0),
  attachments: unfinished.value.reduce(
    (total, task) => total + task.attachments.length,
    0,
  ),
}))

const viewSummary = computed(() => {
  const mode = props.view.viewMode === 'board' ? '看板视图' : '列表视图'
  const status =
    props.view.statusFilter === 'unfinished'
      ? '未完成'
      : props.view.statusFilter === 'all'
        ? '全部状态'
        : props.view.statusFilter
  return `${mode} · ${status}`
})

function submit(): void {
  emit('export', title.value.trim() || '班次任务交接', message.value.trim())
}
</script>

<template>
  <ModalShell
    title="导出交接包"
    subtitle="将当前角色的未完成事项、备注、附件引用与视图状态打包为本地 JSON。"
    width="720px"
    @close="emit('close')"
  >
    <div class="export-dialog" data-testid="export-dialog">
      <section class="export-summary">
        <div class="summary-role">
          <span class="summary-avatar" :class="`avatar-${role.color}`">{{ role.shortName }}</span>
          <div>
            <strong>{{ role.name }}</strong>
            <p>只导出未完成事项，已完成内容仍保留在本机工作集</p>
          </div>
        </div>
        <div class="summary-stats">
          <span><strong>{{ stats.total }}</strong> 事项</span>
          <span><strong>{{ stats.notes }}</strong> 备注</span>
          <span><strong>{{ stats.attachments }}</strong> 附件引用</span>
        </div>
      </section>

      <div class="export-fields">
        <label class="field">
          <span class="field-label">交接标题</span>
          <input
            v-model="title"
            class="text-input"
            type="text"
            maxlength="80"
            data-testid="export-title-input"
          />
        </label>
        <label class="field">
          <span class="field-label">交接备注（可选）</span>
          <textarea
            v-model="message"
            class="textarea-input"
            rows="3"
            placeholder="给接手角色留一段整体说明..."
            data-testid="export-message-input"
          />
        </label>
      </div>

      <section class="package-checklist">
        <h3>交接包内容</h3>
        <div class="check-grid">
          <div class="check-item">
            <span><AppIcon name="check" :size="12" /></span>
            <div><strong>未完成事项</strong><small>{{ stats.total }} 个事项，含状态与优先级</small></div>
          </div>
          <div class="check-item">
            <span><AppIcon name="check" :size="12" /></span>
            <div><strong>备注与附件引用</strong><small>{{ stats.notes }} 条备注 · {{ stats.attachments }} 个引用</small></div>
          </div>
          <div class="check-item">
            <span><AppIcon name="check" :size="12" /></span>
            <div><strong>当前视图状态</strong><small>{{ viewSummary }}</small></div>
          </div>
          <div class="check-item">
            <span><AppIcon name="check" :size="12" /></span>
            <div><strong>接管授权</strong><small>逐事项标记可接管 / 仅同步</small></div>
          </div>
        </div>
      </section>

      <section class="included-items">
        <header>
          <h3>将打包的事项</h3>
          <span>{{ unfinished.length }} 项</span>
        </header>
        <div v-if="unfinished.length" class="included-list">
          <div v-for="task in unfinished" :key="task.id" class="included-row">
            <span class="include-dot" :class="`dot-${task.status}`"></span>
            <strong>{{ task.title }}</strong>
            <span>{{ formatShortDateTime(task.dueAt) }}</span>
            <span :class="{ readonly: !task.takeoverAllowed }">
              {{ task.takeoverAllowed ? '可接管' : '仅同步' }}
            </span>
          </div>
        </div>
        <p v-else class="empty-export">当前没有未完成事项，仍可导出带视图状态的空交接包。</p>
      </section>

      <p class="file-note">
        <AppIcon name="shield" :size="13" />
        文件只包含引用路径，不包含附件本体；不会上传或连接任何远程服务。
      </p>
    </div>

    <template #footer>
      <span class="foot-hint">生成的包可在另一角色中导入</span>
      <button class="btn btn-secondary" type="button" @click="emit('close')">取消</button>
      <button class="btn btn-primary" type="button" data-testid="confirm-export" @click="submit">
        <AppIcon name="download" :size="14" />
        下载 .json 交接包
      </button>
    </template>
  </ModalShell>
</template>

<style scoped>
.export-dialog {
  display: grid;
  gap: 17px;
}

.export-summary {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px;
  border: 1px solid #e3e8f2;
  border-radius: 11px;
  background:
    radial-gradient(circle at 100% 0%, rgba(107, 91, 235, 0.07), transparent 40%),
    #f9faff;
}

.summary-role {
  display: flex;
  align-items: center;
  gap: 10px;
}

.summary-avatar {
  display: grid;
  width: 39px;
  height: 39px;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(145deg, #ffc25a, #e99a1e);
  font-size: 15px;
  font-weight: 700;
}

.avatar-orange {
  background: linear-gradient(145deg, #ffab50, #e67313);
}

.avatar-green {
  background: linear-gradient(145deg, #54c99d, #14946c);
}

.avatar-blue {
  background: linear-gradient(145deg, #6ca7f5, #316bc9);
}

.avatar-purple {
  background: linear-gradient(145deg, #ab89f5, #7352d1);
}

.summary-role div {
  display: grid;
  gap: 3px;
}

.summary-role strong {
  color: #3d445d;
  font-size: 12px;
}

.summary-role p {
  color: #9099ac;
  font-size: 9px;
}

.summary-stats {
  display: flex;
  margin-left: auto;
}

.summary-stats span {
  display: grid;
  min-width: 67px;
  gap: 2px;
  padding: 0 10px;
  border-left: 1px solid #e0e5ef;
  color: #858fa4;
  font-size: 8px;
  text-align: center;
}

.summary-stats strong {
  color: #393f58;
  font-size: 16px;
}

.export-fields {
  display: grid;
  gap: 11px;
}

.package-checklist {
  display: grid;
  gap: 9px;
}

.package-checklist h3,
.included-items h3 {
  color: #424b63;
  font-size: 11px;
}

.check-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
}

.check-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 10px;
  border: 1px solid #e5e9f1;
  border-radius: 8px;
  background: #fff;
}

.check-item > span {
  display: grid;
  width: 21px;
  height: 21px;
  flex: 0 0 21px;
  place-items: center;
  border-radius: 50%;
  color: #168c73;
  background: #e8f8f2;
}

.check-item div {
  display: grid;
  min-width: 0;
  gap: 2px;
}

.check-item strong {
  color: #596278;
  font-size: 9.5px;
}

.check-item small {
  overflow: hidden;
  color: #9ba3b4;
  font-size: 8px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.included-items {
  display: grid;
  gap: 7px;
}

.included-items header {
  display: flex;
  align-items: center;
}

.included-items header span {
  margin-left: auto;
  color: #929baf;
  font-size: 9px;
}

.included-list {
  display: grid;
  overflow: hidden;
  border: 1px solid #e4e8f0;
  border-radius: 9px;
}

.included-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 35px;
  padding: 6px 10px;
  color: #7e879a;
  background: #fff;
  font-size: 8.5px;
}

.included-row + .included-row {
  border-top: 1px solid #eef0f5;
}

.included-row strong {
  flex: 1;
  overflow: hidden;
  color: #576075;
  font-size: 9.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.included-row > span:last-child {
  min-width: 44px;
  color: #208e72;
  text-align: right;
}

.included-row > span.readonly {
  color: #8b94a6;
}

.include-dot {
  width: 5px;
  height: 5px;
  flex: 0 0 5px;
  border-radius: 50%;
  background: #9ca5b7;
}

.dot-in_progress {
  background: #4d7edb;
}

.dot-blocked {
  background: #e55768;
}

.empty-export {
  padding: 14px;
  border: 1px dashed #dde3ed;
  border-radius: 8px;
  color: #969fb1;
  font-size: 9.5px;
  text-align: center;
}

.file-note {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #8b95a8;
  font-size: 9px;
}

:deep(.modal-foot) {
  justify-content: flex-end;
}

.foot-hint {
  margin-right: auto;
  color: #99a1b2;
  font-size: 9px;
}

@media (max-width: 600px) {
  .export-summary {
    flex-wrap: wrap;
  }

  .summary-stats {
    width: 100%;
    margin-left: 0;
  }

  .summary-stats span {
    flex: 1;
    border-left: 0;
  }

  .check-grid {
    grid-template-columns: 1fr;
  }

  .foot-hint {
    display: none;
  }
}
</style>
