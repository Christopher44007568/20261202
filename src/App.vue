<script setup lang="ts">
import { computed, nextTick, onMounted, onScopeDispose, reactive, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import CueControlPanel from '@/components/CueControlPanel.vue'
import JumpDialog from '@/components/JumpDialog.vue'
import ShowSidebar from '@/components/ShowSidebar.vue'
import TimelineCue from '@/components/TimelineCue.vue'
import { useCueRunner } from '@/composables/useCueRunner'
import { acts, cueTypes, production } from '@/data/show'
import type { CueType } from '@/types'

const {
  cues,
  activeCueId,
  status,
  mode,
  currentCue,
  currentAct,
  currentRecorded,
  nextCue,
  returnPoint,
  returnCue,
  history,
  recordedCueIds,
  progress,
  elapsedMs,
  now,
  lastSavedAt,
  storageError,
  restoredThisBoot,
  markCurrent,
  activateNext,
  jumpTo,
  returnToPoint,
  toggleInterrupt,
} = useCueRunner()

const jumpOpen = ref(false)
const activeTypes = reactive<Record<CueType, boolean>>({
  line: true,
  lighting: true,
  sound: true,
  crew: true,
})

interface Toast {
  id: number
  message: string
  tone: 'success' | 'warning' | 'info'
}

const toast = ref<Toast | null>(null)
let toastTimer: number | undefined
let toastId = 0

const timelineGroups = computed(() =>
  acts
    .map((act) => ({
      act,
      cues: cues.filter(
        (cue) =>
          cue.actId === act.id &&
          (activeTypes[cue.type] || cue.id === activeCueId.value),
      ),
    }))
    .filter((group) => group.cues.length > 0),
)

const visibleCueCount = computed(() =>
  timelineGroups.value.reduce((total, group) => total + group.cues.length, 0),
)

const clockTime = computed(() =>
  new Date(now.value).toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }),
)

const clockDate = computed(() =>
  new Date(now.value).toLocaleDateString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }),
)

function notify(message: string, tone: Toast['tone'] = 'success') {
  toastId += 1
  toast.value = { id: toastId, message, tone }
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.value = null
  }, 3600)
}

function scrollToCue(cueId: string) {
  nextTick(() => {
    document
      .querySelector<HTMLElement>(`[data-cue-id="${cueId}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
}

function handlePrimary() {
  if (status.value === 'interrupted') {
    notify('演出已中断，请先恢复演出。', 'warning')
    return
  }

  if (!currentRecorded.value) {
    const result = markCurrent()
    notify(result.message, result.ok ? 'success' : 'warning')
    return
  }

  if (nextCue.value) {
    const result = activateNext()
    notify(result.message, result.ok ? 'info' : 'warning')
    if (result.ok) scrollToCue(activeCueId.value)
    return
  }

  notify('已到最后一条提示。', 'warning')
}

function handleJump(cueId: string) {
  const result = jumpTo(cueId)
  jumpOpen.value = false
  notify(result.message, result.ok ? 'info' : 'warning')
  if (result.ok) scrollToCue(activeCueId.value)
}

function handleReturn() {
  const result = returnToPoint()
  notify(result.message, result.ok ? 'success' : 'warning')
  if (result.ok) scrollToCue(activeCueId.value)
}

function handleInterrupt() {
  const wasInterrupted = status.value === 'interrupted'
  toggleInterrupt()
  notify(
    wasInterrupted
      ? `已恢复演出 · 从 CUE ${String(currentCue.value.number).padStart(2, '0')} 继续`
      : '演出已中断 · 当前提示位置已冻结',
    wasInterrupted ? 'success' : 'warning',
  )
}

function toggleType(type: CueType) {
  const activeCount = cueTypes.filter((item) => activeTypes[item]).length
  if (activeTypes[type] && activeCount === 1) {
    notify('至少保留一种提示类型。', 'warning')
    return
  }
  activeTypes[type] = !activeTypes[type]
}

function showAllTypes() {
  cueTypes.forEach((type) => {
    activeTypes[type] = true
  })
}

function handleKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  if (
    jumpOpen.value ||
    target?.closest('input, textarea, select, [contenteditable="true"]') ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey
  ) {
    return
  }

  const key = event.key.toLowerCase()
  if (key === 'm') {
    event.preventDefault()
    if (currentRecorded.value) {
      notify('当前提示已有播报记录，不会重复记录。', 'warning')
      return
    }
    const result = markCurrent()
    notify(result.message, result.ok ? 'success' : 'warning')
  } else if (key === 'j') {
    event.preventDefault()
    jumpOpen.value = true
  } else if (key === 'i') {
    event.preventDefault()
    handleInterrupt()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    if (currentRecorded.value) {
      const result = activateNext()
      notify(result.message, result.ok ? 'info' : 'warning')
      if (result.ok) scrollToCue(activeCueId.value)
    } else {
      notify('请先标记当前提示，再前进。', 'warning')
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  if (restoredThisBoot) {
    notify(
      `已恢复到原提示位置 · CUE ${String(currentCue.value.number).padStart(2, '0')} ${currentCue.value.title}`,
      'info',
    )
  }
})

onScopeDispose(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.clearTimeout(toastTimer)
})
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">
          <span>CUE</span>
          <i />
        </div>
        <div class="brand-copy">
          <span>幕间 / MUJIAN</span>
          <strong>展演提示单</strong>
        </div>
      </div>

      <div class="production-title">
        <span class="production-eyebrow">{{ production.eyebrow }}</span>
        <strong>《{{ production.title }}》</strong>
        <span class="production-meta">{{ production.event }}</span>
      </div>

      <div class="topbar-actions">
        <div class="save-indicator" :class="{ error: storageError }">
          <AppIcon name="save" :size="13" />
          <span>{{ storageError ? '保存失败' : '自动保存' }}</span>
        </div>
        <div class="offline-pill">
          <AppIcon name="offline" :size="13" />
          离线可用
        </div>
        <div class="live-clock">
          <span class="clock-icon"><AppIcon name="clock" :size="16" /></span>
          <div>
            <strong class="mono">{{ clockTime }}</strong>
            <span>{{ clockDate }}</span>
          </div>
        </div>
      </div>
    </header>

    <div class="app-body">
      <ShowSidebar
        :active-types="activeTypes"
        :current-act="currentAct"
        :current-number="currentCue.number"
        :total-cues="cues.length"
        :recorded-count="history.length"
        :progress="progress"
        :status="status"
        :storage-error="storageError"
        @toggle-type="toggleType"
        @show-all="showAllTypes"
      />

      <main class="timeline-main">
        <div class="timeline-main-inner">
          <div class="main-heading">
            <div>
              <span class="main-kicker">
                <span class="kicker-dot" />
                LIVE CUE SHEET
                <i>/</i>
                {{ currentAct.index }} · {{ currentAct.title }}
              </span>
              <h1>提示时间线</h1>
              <p>台词、灯光、音响与人员提示，按演出时间顺序编排。</p>
            </div>

            <div class="heading-actions">
              <span class="visible-count">{{ visibleCueCount }} / {{ cues.length }} 条提示</span>
              <button type="button" class="outline-button" @click="jumpOpen = true">
                <AppIcon name="jump" :size="15" />
                跳转到提示
                <kbd>J</kbd>
              </button>
            </div>
          </div>

          <div v-if="returnPoint" class="jump-banner">
            <span class="jump-banner-icon"><AppIcon name="jump" :size="17" /></span>
            <div>
              <strong>临时跳转中</strong>
              <span>
                当前 CUE {{ String(currentCue.number).padStart(2, '0') }} ·
                返回点 CUE {{ String(returnPoint.cueNumber).padStart(2, '0') }} {{ returnPoint.title }}
              </span>
            </div>
            <button type="button" @click="handleReturn">
              <AppIcon name="arrow-left" :size="14" />
              返回原提示
            </button>
          </div>

          <div v-if="status === 'interrupted'" class="interrupt-banner">
            <span class="interrupt-banner-icon"><AppIcon name="pause" :size="16" /></span>
            <div>
              <strong>演出已中断</strong>
              <span>当前提示与计时已冻结，恢复后从原位置继续。</span>
            </div>
            <button type="button" @click="handleInterrupt">
              <AppIcon name="play" :size="14" />
              恢复演出
            </button>
          </div>

          <div class="timeline-shell">
            <section
              v-for="group in timelineGroups"
              :key="group.act.id"
              class="act-section"
              :class="{ 'is-current-act': group.act.id === currentAct.id }"
            >
              <header class="act-header">
                <div class="act-number">{{ group.act.index }}</div>
                <div class="act-heading">
                  <h2>{{ group.act.title }}</h2>
                  <span>{{ group.act.subtitle }}</span>
                </div>
                <div class="act-rule" />
                <span
                  v-if="group.act.id === currentAct.id"
                  class="act-live-tag"
                >
                  <span class="live-pulse" />
                  当前幕
                </span>
                <span class="act-time">{{ group.act.timeRange }}</span>
              </header>

              <div class="act-cues">
                <TimelineCue
                  v-for="cue in group.cues"
                  :key="cue.id"
                  :cue="cue"
                  :active="cue.id === activeCueId"
                  :recorded="recordedCueIds.has(cue.id)"
                  @jump="handleJump"
                />
              </div>
            </section>

            <div v-if="timelineGroups.length === 0" class="empty-timeline">
              <AppIcon name="layers" :size="26" />
              <strong>当前筛选下没有提示</strong>
              <button type="button" @click="showAllTypes">显示全部类型</button>
            </div>

            <div class="timeline-end">
              <span />
              本场提示结束 · {{ production.totalRuntime }}
              <span />
            </div>
          </div>
        </div>
      </main>

      <CueControlPanel
        :current-cue="currentCue"
        :current-act="currentAct"
        :current-recorded="currentRecorded"
        :next-cue="nextCue"
        :history="history"
        :status="status"
        :mode="mode"
        :return-point="returnPoint"
        :return-cue="returnCue"
        :elapsed-ms="elapsedMs"
        :last-saved-at="lastSavedAt"
        @primary="handlePrimary"
        @jump="jumpOpen = true"
        @toggle-interrupt="handleInterrupt"
        @return-to-point="handleReturn"
      />
    </div>

    <JumpDialog
      :open="jumpOpen"
      :active-cue-id="activeCueId"
      :return-point="returnPoint"
      :recorded-cue-ids="recordedCueIds"
      @close="jumpOpen = false"
      @jump="handleJump"
    />

    <Transition name="toast">
      <div v-if="toast" :key="toast.id" class="toast-message" :class="`is-${toast.tone}`">
        <span class="toast-icon">
          <AppIcon
            :name="toast.tone === 'warning' ? 'info' : toast.tone === 'info' ? 'jump' : 'check'"
            :size="14"
            :stroke-width="2.2"
          />
        </span>
        <span>{{ toast.message }}</span>
      </div>
    </Transition>
  </div>
</template>
