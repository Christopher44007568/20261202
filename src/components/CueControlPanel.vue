<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import { cueById, cueTypeMeta } from '@/data/show'
import type {
  Act,
  Cue,
  PlaybackRecord,
  ReturnPoint,
  RunMode,
  RunStatus,
} from '@/types'

const props = defineProps<{
  currentCue: Cue
  currentAct: Act
  currentRecorded: boolean
  nextCue: Cue | null
  history: PlaybackRecord[]
  status: RunStatus
  mode: RunMode
  returnPoint: ReturnPoint | null
  returnCue: Cue | null
  elapsedMs: number
  lastSavedAt: number
}>()

const emit = defineEmits<{
  primary: []
  jump: []
  toggleInterrupt: []
  returnToPoint: []
}>()

const typeMeta = computed(() => cueTypeMeta[props.currentCue.type])
const cueCode = computed(() => String(props.currentCue.number).padStart(2, '0'))
const nextCueCode = computed(() =>
  props.nextCue ? String(props.nextCue.number).padStart(2, '0') : '',
)
const isRunning = computed(() => props.status === 'running')
const primaryDisabled = computed(
  () => !isRunning.value || (props.currentRecorded && !props.nextCue),
)
const primaryLabel = computed(() => {
  if (!props.currentRecorded) return '标记当前提示'
  if (!props.nextCue) return '已到最后一条'
  return '下一条提示'
})
const primaryHint = computed(() => {
  if (!props.currentRecorded) return '记录播报 · 同一提示仅记一次'
  if (!props.nextCue) return '本场提示已全部就位'
  return `CUE ${nextCueCode.value} · ${props.nextCue.title}`
})
const primaryKey = computed(() => (props.currentRecorded ? '→' : 'M'))
const elapsedLabel = computed(() => {
  const totalSeconds = Math.floor(props.elapsedMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
})
const recentRecords = computed(() => props.history.slice(-5).reverse())
const savedTime = computed(() =>
  new Date(props.lastSavedAt).toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }),
)

function cueTime(cueId: string) {
  return cueById.get(cueId)?.time ?? '--:--:--'
}

function recordTypeLabel(record: PlaybackRecord) {
  return cueTypeMeta[record.cueType].label
}
</script>

<template>
  <aside class="control-panel">
    <div class="control-scroll">
      <section
        class="current-cue-card"
        :class="{ 'is-interrupted': status === 'interrupted' }"
        :style="{ '--cue-type': typeMeta.color, '--cue-soft': typeMeta.softColor }"
      >
        <div class="current-card-head">
          <span class="current-kicker">
            <span class="live-pulse" />
            NOW / 当前提示
          </span>
          <span class="current-code">CUE {{ cueCode }}</span>
        </div>

        <div class="current-type-line">
          <span class="current-type">
            <AppIcon
              :name="currentCue.type === 'line' ? 'mic' : currentCue.type === 'lighting' ? 'light' : currentCue.type === 'sound' ? 'volume' : 'users'"
              :size="15"
            />
            {{ typeMeta.label }}提示
          </span>
          <span class="current-owner">{{ currentCue.owner }}</span>
        </div>

        <h2>{{ currentCue.title }}</h2>
        <p class="current-detail">{{ currentCue.detail }}</p>

        <div class="current-metrics">
          <div>
            <span>提示时间</span>
            <strong class="mono">{{ currentCue.time }}</strong>
          </div>
          <div>
            <span>{{ status === 'interrupted' ? '已冻结' : '已保持' }}</span>
            <strong class="mono">{{ elapsedLabel }}</strong>
          </div>
        </div>

        <div class="current-card-foot">
          <span>
            <AppIcon name="pin" :size="12" />
            {{ currentAct.index }} · {{ currentCue.scene }}
          </span>
          <span v-if="currentRecorded" class="recorded-state">
            <AppIcon name="check" :size="11" :stroke-width="2.5" />
            播报已记录
          </span>
          <span v-else class="pending-state">待标记</span>
        </div>
      </section>

      <div v-if="status === 'interrupted'" class="interrupted-note">
        <span class="interrupted-icon"><AppIcon name="pause" :size="13" /></span>
        <div>
          <strong>演出已中断</strong>
          <p>时间与提示位置已冻结，恢复后从 CUE {{ cueCode }} 继续。</p>
        </div>
        <button type="button" @click="emit('toggleInterrupt')">恢复</button>
      </div>

      <section class="control-actions">
        <button
          type="button"
          class="primary-control"
          :class="{ 'is-next': currentRecorded }"
          :disabled="primaryDisabled"
          @click="emit('primary')"
        >
          <span class="primary-icon">
            <AppIcon
              :name="!currentRecorded ? 'check' : nextCue ? 'arrow-right' : 'flag'"
              :size="18"
              :stroke-width="2.2"
            />
          </span>
          <span class="primary-copy">
            <strong>{{ primaryLabel }}</strong>
            <small>{{ primaryHint }}</small>
          </span>
          <kbd v-if="!primaryDisabled">{{ primaryKey }}</kbd>
        </button>

        <div class="secondary-actions">
          <button type="button" class="secondary-control" @click="emit('jump')">
            <AppIcon name="jump" :size="17" />
            <span>临时跳转</span>
            <kbd>J</kbd>
          </button>
          <button
            type="button"
            class="secondary-control"
            :class="{ 'interrupt-control': status === 'running', 'resume-control': status === 'interrupted' }"
            @click="emit('toggleInterrupt')"
          >
            <AppIcon :name="status === 'running' ? 'pause' : 'play'" :size="17" />
            <span>{{ status === 'running' ? '中断演出' : '恢复演出' }}</span>
            <kbd>I</kbd>
          </button>
        </div>
      </section>

      <section v-if="returnPoint && returnCue" class="return-point-card">
        <div class="return-card-head">
          <span class="return-kicker">
            <AppIcon name="jump" :size="13" />
            临时跳转中
          </span>
          <span class="return-locked">
            <AppIcon name="save" :size="11" />
            返回点已锁定
          </span>
        </div>
        <div class="return-body">
          <span class="return-cue-code">
            {{ String(returnPoint.cueNumber).padStart(2, '0') }}
          </span>
          <div>
            <span>原始返回点</span>
            <strong>{{ returnPoint.title }}</strong>
          </div>
        </div>
        <button type="button" class="return-button" @click="emit('returnToPoint')">
          <AppIcon name="arrow-left" :size="15" />
          返回到 CUE {{ String(returnPoint.cueNumber).padStart(2, '0') }}
        </button>
        <p class="return-note">继续跳转不会覆盖此返回点，也不会重复记录播报。</p>
      </section>

      <section v-if="nextCue" class="up-next-card">
        <div class="mini-section-head">
          <span>接下来</span>
          <span class="eyebrow">UP NEXT</span>
        </div>
        <div class="up-next-body">
          <span
            class="up-next-type"
            :style="{
              color: cueTypeMeta[nextCue.type].color,
              background: cueTypeMeta[nextCue.type].softColor,
            }"
          >
            {{ cueTypeMeta[nextCue.type].label }}
          </span>
          <div>
            <strong>
              <span>CUE {{ nextCueCode }}</span>
              {{ nextCue.title }}
            </strong>
            <small>{{ nextCue.time }} · {{ nextCue.owner }}</small>
          </div>
          <AppIcon name="chevron-right" :size="15" />
        </div>
      </section>

      <section class="playback-log">
        <div class="mini-section-head">
          <span>播报记录</span>
          <span class="log-count">
            {{ history.length }} 条
            <i>· 去重</i>
          </span>
        </div>

        <div v-if="recentRecords.length" class="log-list">
          <article v-for="record in recentRecords" :key="record.id" class="log-row">
            <span
              class="log-dot"
              :style="{ color: cueTypeMeta[record.cueType].color }"
            >
              <AppIcon name="check" :size="10" :stroke-width="2.6" />
            </span>
            <div class="log-copy">
              <strong>
                <span>CUE {{ String(record.cueNumber).padStart(2, '0') }}</span>
                {{ record.title }}
              </strong>
              <small>{{ cueTime(record.cueId) }} · {{ recordTypeLabel(record) }}</small>
            </div>
            <span class="log-source">
              {{ record.source === 'jump' ? '跳转' : record.source === 'initial' ? '联排' : '标记' }}
            </span>
          </article>
        </div>
        <div v-else class="empty-log">
          <AppIcon name="radio" :size="18" />
          <span>标记当前提示后，将在这里留下播报记录。</span>
        </div>
      </section>

      <div class="panel-save-state">
        <AppIcon name="save" :size="12" />
        <span>已自动保存 {{ savedTime }}</span>
        <i>关闭后恢复原位置</i>
      </div>
    </div>
  </aside>
</template>
