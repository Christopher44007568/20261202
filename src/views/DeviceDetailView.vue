<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import NoteFormModal from '@/components/NoteFormModal.vue'
import StepFormModal from '@/components/StepFormModal.vue'
import { useInspectionStore } from '@/stores/inspection'
import type { AbnormalNote, InspectionStep, Severity } from '@/types'

const route = useRoute()
const store = useInspectionStore()
const deviceId = String(route.params.id)

const showStepForm = ref(false)
const editingStep = ref<InspectionStep | null>(null)
const showNoteForm = ref(false)
const noteContextStepId = ref('')
const editingNote = ref<AbnormalNote | null>(null)

const device = computed(() => store.deviceById(deviceId))
const deviceSteps = computed(() =>
  device.value ? store.stepsOfDevice(device.value.id) : [],
)

const statusText: Record<InspectionStep['status'], string> = {
  pending: '待检查',
  normal: '正常',
  abnormal: '异常',
}

const severityText: Record<Severity, string> = {
  low: '一般',
  medium: '较重',
  high: '紧急',
}

function openCreateStep() {
  editingStep.value = null
  showStepForm.value = true
}

function openEditStep(step: InspectionStep) {
  editingStep.value = step
  showStepForm.value = true
}

function submitStep(payload: {
  id?: string
  deviceId: string
  title: string
  detail: string
  order: number
  status?: InspectionStep['status']
}) {
  store.saveStep(payload)
  showStepForm.value = false
}

function removeStep(step: InspectionStep) {
  if (window.confirm(`删除步骤「${step.title}」及其异常说明？`)) {
    store.deleteStep(step.id)
  }
}

function openCreateNote(stepId: string) {
  noteContextStepId.value = stepId
  editingNote.value = null
  showNoteForm.value = true
}

function openEditNote(note: AbnormalNote) {
  noteContextStepId.value = note.stepId
  editingNote.value = note
  showNoteForm.value = true
}

function submitNote(payload: {
  id?: string
  stepId: string
  deviceId: string
  description: string
  severity: Severity
  handled?: boolean
}) {
  store.saveNote(payload)
  showNoteForm.value = false
}
</script>

<template>
  <section v-if="device">
    <div class="row" style="justify-content: space-between">
      <div>
        <RouterLink to="/devices">← 返回设备清单</RouterLink>
        <h2 style="margin: 8px 0 4px">
          {{ device.code }} · {{ device.name }}
        </h2>
        <p class="muted" style="margin: 0">{{ device.location }}｜{{ device.remark }}</p>
      </div>
      <button class="primary" @click="openCreateStep">新增检查步骤</button>
    </div>

    <div class="grid" style="margin-top: 18px">
      <div v-for="step in deviceSteps" :key="step.id" class="card">
        <div class="row" style="justify-content: space-between">
          <div>
            <strong>#{{ step.order + 1 }} {{ step.title }}</strong>
            <span class="badge" :class="step.status" style="margin-left: 10px">
              {{ statusText[step.status] }}
            </span>
          </div>
          <div class="row">
            <button
              :class="step.status === 'normal' ? 'primary' : ''"
              @click="store.setStepStatus(step.id, 'normal')"
            >
              标记正常
            </button>
            <button
              :class="step.status === 'abnormal' ? 'danger' : ''"
              @click="store.setStepStatus(step.id, 'abnormal')"
            >
              标记异常
            </button>
            <button @click="openEditStep(step)">编辑</button>
            <button class="danger" @click="removeStep(step)">删除</button>
          </div>
        </div>
        <p class="muted" style="margin: 10px 0">{{ step.detail || '未填写检查内容' }}</p>

        <div style="border-top: 1px solid var(--line); padding-top: 12px; margin-top: 8px">
          <div class="row" style="justify-content: space-between; margin-bottom: 8px">
            <strong>异常说明（{{ store.notesOfStep(step.id).length }}）</strong>
            <button @click="openCreateNote(step.id)">登记异常</button>
          </div>
          <div
            v-for="note in store.notesOfStep(step.id)"
            :key="note.id"
            class="list-item"
          >
            <div>
              <span class="badge" :class="note.handled ? 'normal' : 'abnormal'">
                {{ severityText[note.severity] }}
              </span>
              <span class="muted" style="margin-left: 8px; font-size: 12px">
                {{ new Date(note.createdAt).toLocaleString('zh-CN', { hour12: false }) }}
              </span>
              <p style="margin: 6px 0">{{ note.description }}</p>
              <button
                style="padding: 4px 10px; font-size: 12px"
                @click="store.toggleNoteHandled(note.id)"
              >
                {{ note.handled ? '撤销处理标记' : '标记已处理' }}
              </button>
            </div>
            <div class="row">
              <button @click="openEditNote(note)">编辑</button>
              <button class="danger" @click="store.deleteNote(note.id)">删除</button>
            </div>
          </div>
          <p v-if="store.notesOfStep(step.id).length === 0" class="muted" style="font-size: 13px">
            暂无异常说明。
          </p>
        </div>
      </div>

      <div v-if="deviceSteps.length === 0" class="card muted">
        该设备还没有检查步骤，点击右上角“新增检查步骤”。
      </div>
    </div>

    <StepFormModal
      v-if="showStepForm"
      :device-id="device.id"
      :step="editingStep"
      :next-order="deviceSteps.length"
      @submit="submitStep"
      @close="showStepForm = false"
    />
    <NoteFormModal
      v-if="showNoteForm"
      :device-id="device.id"
      :step-id="noteContextStepId"
      :note="editingNote"
      @submit="submitNote"
      @close="showNoteForm = false"
    />
  </section>
  <section v-else class="card">
    设备不存在或已被删除。<RouterLink to="/devices">返回清单</RouterLink>
  </section>
</template>
