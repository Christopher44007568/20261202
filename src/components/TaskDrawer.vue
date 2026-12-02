<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type {
  AttachmentKind,
  AttachmentRef,
  Role,
  ShiftTask,
  TaskField,
  TaskNote,
  TaskPriority,
  TaskStatus,
} from '../types'
import { formatShortDateTime, fromLocalInputValue, toLocalInputValue } from '../utils/date'
import { makeId } from '../utils/id'
import { clone } from '../utils/clone'
import AppIcon from './AppIcon.vue'
import type { TaskDraft } from '../composables/useDesk'

const props = defineProps<{
  task: ShiftTask | null
  role: Role
}>()

const emit = defineEmits<{
  close: []
  save: [draft: TaskDraft]
  delete: [taskId: string]
  toggleProtection: [taskId: string, field: TaskField]
}>()

const form = reactive({
  title: '',
  detail: '',
  status: 'pending' as TaskStatus,
  priority: 'normal' as TaskPriority,
  dueAt: '',
  takeoverAllowed: true,
  tags: '',
  notes: [] as TaskNote[],
  attachments: [] as AttachmentRef[],
})

const noteText = ref('')
const attachmentName = ref('')
const attachmentReference = ref('')
const attachmentKind = ref<AttachmentKind>('file')
const validationError = ref('')
const originalDueAtInput = ref('')

const isEditing = computed(() => Boolean(props.task))
const isImported = computed(() => props.task?.origin === 'handover')

const fieldLabels: Record<TaskField, string> = {
  title: '标题',
  detail: '详情',
  status: '状态',
  priority: '优先级',
  tags: '标签',
  dueAt: '截止时间',
  takeoverAllowed: '接管权限',
}

function resetForm(task: ShiftTask | null): void {
  validationError.value = ''
  noteText.value = ''
  attachmentName.value = ''
  attachmentReference.value = ''
  form.title = task?.title ?? ''
  form.detail = task?.detail ?? ''
  form.status = task?.status ?? 'pending'
  form.priority = task?.priority ?? 'normal'
  form.dueAt = toLocalInputValue(task?.dueAt ?? null)
  originalDueAtInput.value = form.dueAt
  form.takeoverAllowed = task?.takeoverAllowed ?? true
  form.tags = task?.tags.join('、') ?? ''
  form.notes = clone(task?.notes ?? [])
  form.attachments = clone(task?.attachments ?? [])
}

watch(() => props.task, resetForm, { immediate: true })

function addNote(): void {
  const text = noteText.value.trim()
  if (!text) return
  form.notes.push({
    id: makeId('note'),
    text,
    authorRoleName: props.role.name,
    authorRoleId: props.role.id,
    createdAt: new Date().toISOString(),
  })
  noteText.value = ''
}

function addAttachment(): void {
  const name = attachmentName.value.trim()
  const reference = attachmentReference.value.trim()
  if (!name || !reference) {
    validationError.value = '添加附件引用时，请填写附件名称与本机引用地址。'
    return
  }
  form.attachments.push({
    id: makeId('att'),
    name,
    mime: attachmentKind.value === 'image' ? 'image/*' : 'application/octet-stream',
    reference,
    kind: attachmentKind.value,
    addedAt: new Date().toISOString(),
    note: '本机引用，不随交接包上传文件本体',
  })
  attachmentName.value = ''
  attachmentReference.value = ''
  attachmentKind.value = 'file'
  validationError.value = ''
}

function submit(): void {
  if (!form.title.trim()) {
    validationError.value = '请填写事项标题。'
    return
  }
  emit('save', {
    title: form.title,
    detail: form.detail,
    status: form.status,
    priority: form.priority,
    tags: form.tags
      .split(/[、,，]/)
      .map((tag) => tag.trim())
      .filter(Boolean),
    dueAt:
      form.dueAt === originalDueAtInput.value
        ? (props.task?.dueAt ?? null)
        : fromLocalInputValue(form.dueAt),
    takeoverAllowed: form.takeoverAllowed,
    notes: clone(form.notes),
    attachments: clone(form.attachments),
  })
}
</script>

<template>
  <Teleport to="body">
    <div class="drawer-backdrop" @click.self="emit('close')">
      <aside class="task-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <header class="drawer-head">
          <div>
            <p class="eyebrow">{{ isEditing ? 'TASK DETAIL' : 'NEW TASK' }}</p>
            <h2 id="drawer-title">{{ isEditing ? '编辑事项' : '新建事项' }}</h2>
          </div>
          <button class="drawer-close" type="button" aria-label="关闭" @click="emit('close')">
            <AppIcon name="x" :size="18" />
          </button>
        </header>

        <div class="drawer-body">
          <div v-if="isImported" class="handover-origin">
            <AppIcon name="swap" :size="14" />
            <span>来自 {{ task?.sourceRoleName }} 的交接事项</span>
            <strong>{{ task?.takeoverAllowed ? '可接管' : '仅同步' }}</strong>
          </div>

          <div v-if="task?.protectedFields.length" class="protection-panel" data-testid="protected-fields-summary">
            <div class="protection-title">
              <AppIcon name="shield" :size="15" />
              <strong>受保护字段</strong>
            </div>
            <p>
              {{ task.protectedFields.map((field) => fieldLabels[field]).join('、') }}
              ；重复导入交接包时将保留本机值
            </p>
            <div class="field-locks">
              <button
                v-for="field in task.protectedFields"
                :key="field"
                type="button"
                class="field-lock"
                title="点击解除保护"
                :data-protected-field="field"
                @click="emit('toggleProtection', task!.id, field)"
              >
                <AppIcon name="shield" :size="11" />
                {{ fieldLabels[field] }}
              </button>
            </div>
          </div>

          <form class="task-form" @submit.prevent="submit">
            <label class="field">
              <span class="field-label">事项标题 <em>*</em></span>
              <input
                v-model="form.title"
                class="text-input"
                type="text"
                maxlength="120"
                data-testid="task-title-input"
              />
            </label>

            <label class="field">
              <span class="field-label">详细说明</span>
              <textarea
                v-model="form.detail"
                class="textarea-input"
                rows="4"
                data-testid="task-detail-input"
              />
            </label>

            <div class="form-grid">
              <label class="field">
                <span class="field-label">状态</span>
                <select v-model="form.status" class="select-input" data-testid="task-status-input">
                  <option value="pending">待处理</option>
                  <option value="in_progress">进行中</option>
                  <option value="blocked">受阻</option>
                  <option value="done">已完成</option>
                </select>
              </label>
              <label class="field">
                <span class="field-label">优先级</span>
                <select v-model="form.priority" class="select-input" data-testid="task-priority-input">
                  <option value="urgent">紧急</option>
                  <option value="high">高</option>
                  <option value="normal">普通</option>
                  <option value="low">低</option>
                </select>
              </label>
            </div>

            <div class="form-grid">
              <label class="field">
                <span class="field-label">截止时间</span>
                <input
                  v-model="form.dueAt"
                  class="text-input"
                  type="datetime-local"
                  step="1"
                  data-testid="task-due-input"
                />
              </label>
              <label class="field">
                <span class="field-label">标签（顿号分隔）</span>
                <input
                  v-model="form.tags"
                  class="text-input"
                  type="text"
                  placeholder="急诊、床位、护理交接"
                  data-testid="task-tags-input"
                />
              </label>
            </div>

            <label class="takeover-control">
              <span>
                <strong>允许下一班接管</strong>
                <small>关闭后，其他角色重复导入时仅同步，不覆盖本事项。</small>
              </span>
              <input
                v-model="form.takeoverAllowed"
                type="checkbox"
                data-testid="takeover-allowed-input"
              />
            </label>

            <section class="form-section">
              <div class="section-head">
                <h3><AppIcon name="note" :size="14" /> 备注 <span>{{ form.notes.length }}</span></h3>
              </div>
              <div v-if="form.notes.length" class="note-list">
                <article v-for="note in form.notes" :key="note.id" class="note-item">
                  <p>{{ note.text }}</p>
                  <footer>
                    <span>{{ note.authorRoleName }} · {{ formatShortDateTime(note.createdAt) }}</span>
                    <button type="button" title="删除备注" @click="form.notes = form.notes.filter((entry) => entry.id !== note.id)">
                      <AppIcon name="trash" :size="11" />
                    </button>
                  </footer>
                </article>
              </div>
              <div class="note-compose">
                <textarea
                  v-model="noteText"
                  class="textarea-input"
                  rows="2"
                  placeholder="补充一条交接备注..."
                  data-testid="note-input"
                />
                <button class="btn btn-secondary" type="button" data-testid="add-note" @click="addNote">
                  <AppIcon name="plus" :size="13" />
                  添加备注
                </button>
              </div>
            </section>

            <section class="form-section">
              <div class="section-head">
                <h3><AppIcon name="paperclip" :size="14" /> 附件引用 <span>{{ form.attachments.length }}</span></h3>
                <small>仅保存引用，不上传文件</small>
              </div>
              <div v-if="form.attachments.length" class="attachment-list">
                <div v-for="file in form.attachments" :key="file.id" class="attachment-item">
                  <span class="attachment-icon" :class="`attachment-${file.kind}`">
                    <AppIcon :name="file.kind === 'link' ? 'link' : file.kind === 'image' ? 'image' : 'file'" :size="13" />
                  </span>
                  <span class="attachment-copy">
                    <strong>{{ file.name }}</strong>
                    <small>{{ file.reference }}</small>
                  </span>
                  <button type="button" title="移除引用" @click="form.attachments = form.attachments.filter((entry) => entry.id !== file.id)">
                    <AppIcon name="x" :size="12" />
                  </button>
                </div>
              </div>
              <div class="attachment-compose">
                <select v-model="attachmentKind" class="select-input kind-select" aria-label="引用类型">
                  <option value="file">文件</option>
                  <option value="link">链接</option>
                  <option value="image">图片</option>
                </select>
                <input v-model="attachmentName" class="text-input" type="text" placeholder="附件名称" />
                <input v-model="attachmentReference" class="text-input reference-input" type="text" placeholder="本机路径或引用地址" />
                <button class="btn btn-secondary" type="button" @click="addAttachment">
                  <AppIcon name="plus" :size="13" />
                  添加引用
                </button>
              </div>
            </section>

            <p v-if="validationError" class="validation-error">{{ validationError }}</p>
          </form>
        </div>

        <footer class="drawer-foot">
          <button
            v-if="task"
            class="btn btn-danger delete-button"
            type="button"
            @click="emit('delete', task.id)"
          >
            <AppIcon name="trash" :size="13" />
            删除事项
          </button>
          <span class="foot-spacer"></span>
          <button class="btn btn-secondary" type="button" @click="emit('close')">取消</button>
          <button class="btn btn-primary" type="button" data-testid="save-task" @click="submit">
            <AppIcon name="save" :size="14" />
            保存事项
          </button>
        </footer>
      </aside>
    </div>
  </Teleport>
</template>

<style scoped>
.drawer-backdrop {
  position: fixed;
  z-index: 100;
  inset: 0;
  display: flex;
  justify-content: flex-end;
  background: rgba(18, 22, 49, 0.3);
  backdrop-filter: blur(2px);
  animation: fade-in 0.16s ease;
}

.task-drawer {
  display: flex;
  width: min(580px, 96vw);
  height: 100%;
  flex-direction: column;
  background: #f7f9fd;
  box-shadow: -15px 0 55px rgba(17, 23, 48, 0.19);
  animation: slide-in 0.2s ease;
}

.drawer-head {
  display: flex;
  align-items: center;
  min-height: 78px;
  padding: 15px 24px;
  border-bottom: 1px solid #e4e8f0;
  background: #fff;
}

.eyebrow {
  color: #9aa3b5;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.18em;
}

.drawer-head h2 {
  margin-top: 3px;
  color: #292e44;
  font-size: 19px;
}

.drawer-close {
  display: grid;
  width: 34px;
  height: 34px;
  margin-left: auto;
  border: 1px solid #e3e7ef;
  border-radius: 8px;
  color: #7f899d;
  background: #fff;
  place-items: center;
}

.drawer-close:hover {
  color: #3d465c;
  background: #f6f8fb;
}

.drawer-body {
  display: grid;
  flex: 1;
  gap: 15px;
  padding: 19px 24px 30px;
  overflow-y: auto;
}

.handover-origin {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 11px;
  border: 1px solid #d6ebe5;
  border-radius: 9px;
  color: #367567;
  background: #effaf6;
  font-size: 11px;
}

.handover-origin strong {
  margin-left: auto;
  color: #148b73;
  font-size: 10px;
}

.protection-panel {
  padding: 11px 13px;
  border: 1px solid #f0dfc5;
  border-radius: 10px;
  background: #fffaf1;
}

.protection-title {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #9a671e;
  font-size: 11px;
}

.protection-panel p {
  margin-top: 5px;
  color: #9a7744;
  font-size: 10px;
  line-height: 1.55;
}

.field-locks {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 8px;
}

.field-lock {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border: 1px solid #eed8b7;
  border-radius: 5px;
  color: #92651f;
  background: #fffdf7;
  font-size: 9px;
}

.field-lock:hover {
  border-color: #dfc295;
}

.task-form {
  display: grid;
  gap: 15px;
}

.field-label em {
  color: #df5361;
  font-style: normal;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.takeover-control {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 11px 13px;
  border: 1px solid #e1e6ef;
  border-radius: 9px;
  background: #fff;
}

.takeover-control span {
  display: grid;
  gap: 3px;
}

.takeover-control strong {
  color: #454e65;
  font-size: 11px;
}

.takeover-control small {
  color: #929bad;
  font-size: 9px;
}

.takeover-control input {
  width: 34px;
  height: 19px;
  margin-left: auto;
  accent-color: #5b4ce6;
  cursor: pointer;
}

.form-section {
  display: grid;
  gap: 9px;
  padding-top: 15px;
  border-top: 1px solid #e7ebf2;
}

.section-head {
  display: flex;
  align-items: center;
  gap: 7px;
}

.section-head h3 {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #434b62;
  font-size: 12px;
}

.section-head h3 span {
  display: grid;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  place-items: center;
  border-radius: 9px;
  color: #6c7590;
  background: #edf0f6;
  font-size: 9px;
}

.section-head small {
  margin-left: auto;
  color: #9da5b5;
  font-size: 9px;
}

.note-list {
  display: grid;
  gap: 7px;
}

.note-item {
  padding: 9px 11px;
  border: 1px solid #e5e9f1;
  border-radius: 8px;
  background: #fff;
}

.note-item p {
  color: #596379;
  font-size: 10px;
  line-height: 1.65;
}

.note-item footer {
  display: flex;
  align-items: center;
  margin-top: 6px;
  color: #9ca4b5;
  font-size: 9px;
}

.note-item footer button,
.attachment-item > button {
  display: grid;
  width: 22px;
  height: 22px;
  margin-left: auto;
  border: 0;
  border-radius: 5px;
  color: #a0a8b8;
  background: transparent;
  place-items: center;
}

.note-item footer button:hover,
.attachment-item > button:hover {
  color: #d05260;
  background: #fff0f2;
}

.note-compose {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.note-compose .textarea-input {
  flex: 1;
  min-height: 58px;
}

.attachment-list {
  display: grid;
  gap: 6px;
}

.attachment-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 9px;
  border: 1px solid #e5e9f1;
  border-radius: 8px;
  background: #fff;
}

.attachment-icon {
  display: grid;
  width: 27px;
  height: 27px;
  flex: 0 0 27px;
  place-items: center;
  border-radius: 6px;
  color: #6474d8;
  background: #eef0ff;
}

.attachment-image {
  color: #b2762e;
  background: #fff6e8;
}

.attachment-link {
  color: #278b73;
  background: #eaf8f3;
}

.attachment-copy {
  display: grid;
  min-width: 0;
  gap: 2px;
}

.attachment-copy strong {
  color: #525c72;
  font-size: 10px;
}

.attachment-copy small {
  overflow: hidden;
  color: #9ba3b3;
  font-size: 8.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attachment-compose {
  display: grid;
  grid-template-columns: 76px 1fr;
  gap: 7px;
}

.attachment-compose .reference-input {
  grid-column: 1 / -1;
}

.attachment-compose .btn {
  grid-column: 1 / -1;
}

.kind-select {
  font-size: 10px;
}

.validation-error {
  padding: 8px 10px;
  border-radius: 7px;
  color: #c84151;
  background: #fff0f2;
  font-size: 10px;
}

.drawer-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 67px;
  padding: 12px 24px;
  border-top: 1px solid #e2e7ef;
  background: #fff;
  box-shadow: 0 -5px 20px rgba(31, 40, 74, 0.04);
}

.foot-spacer {
  flex: 1;
}

@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes slide-in {
  from { transform: translateX(30px); opacity: 0.7; }
  to { transform: translateX(0); opacity: 1; }
}

@media (max-width: 560px) {
  .task-drawer {
    width: 100vw;
  }

  .drawer-head,
  .drawer-body,
  .drawer-foot {
    padding-right: 16px;
    padding-left: 16px;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  .delete-button {
    padding: 0 9px;
  }
}
</style>
