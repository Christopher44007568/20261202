<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue'
import { cueTypeCounts, cueTypeMeta, cueTypes, production } from '@/data/show'
import type { Act, CueType, RunStatus } from '@/types'

defineProps<{
  activeTypes: Record<CueType, boolean>
  currentAct: Act
  currentNumber: number
  totalCues: number
  recordedCount: number
  progress: number
  status: RunStatus
  storageError: boolean
}>()

const emit = defineEmits<{
  toggleType: [type: CueType]
  showAll: []
}>()
</script>

<template>
  <aside class="show-sidebar">
    <section class="sidebar-section status-overview">
      <div class="section-heading">
        <span>演出状态</span>
        <span class="eyebrow">SHOW STATUS</span>
      </div>

      <div class="show-state-row">
        <span
          class="show-state"
          :class="status === 'interrupted' ? 'is-paused' : 'is-live'"
        >
          <span class="status-light" />
          {{ status === 'interrupted' ? '已中断' : '进行中' }}
        </span>
        <span class="cue-position">
          {{ String(currentNumber).padStart(2, '0') }}
          <i>/</i>
          {{ totalCues }}
        </span>
      </div>

      <div class="progress-track">
        <span :style="{ width: `${Math.max(progress * 100, 2)}%` }" />
      </div>

      <div class="overview-stats">
        <div>
          <strong>{{ currentAct.index }}</strong>
          <span>当前幕次</span>
        </div>
        <div>
          <strong>{{ recordedCount }}</strong>
          <span>已记录</span>
        </div>
      </div>
    </section>

    <section class="sidebar-section type-filter-section">
      <div class="section-heading">
        <span>时间线筛选</span>
        <button type="button" class="section-link" @click="emit('showAll')">
          全部显示
        </button>
      </div>

      <div class="type-filter-list">
        <button
          v-for="type in cueTypes"
          :key="type"
          type="button"
          class="type-filter"
          :class="{ active: activeTypes[type] }"
          :aria-pressed="activeTypes[type]"
          :style="{ '--type-color': cueTypeMeta[type].color }"
          @click="emit('toggleType', type)"
        >
          <span class="filter-indicator">
            <span />
          </span>
          <span class="filter-icon">
            <AppIcon :name="type === 'line' ? 'mic' : type === 'lighting' ? 'light' : type === 'sound' ? 'volume' : 'users'" :size="15" />
          </span>
          <span class="filter-name">{{ cueTypeMeta[type].label }}</span>
          <span class="filter-count">{{ cueTypeCounts[type] }}</span>
        </button>
      </div>
    </section>

    <section class="sidebar-section show-info">
      <div class="section-heading">
        <span>本场信息</span>
        <span class="eyebrow">RUN INFO</span>
      </div>
      <dl class="info-list">
        <div>
          <dt>场地</dt>
          <dd>{{ production.stage }}</dd>
        </div>
        <div>
          <dt>日期</dt>
          <dd>{{ production.date }}</dd>
        </div>
        <div>
          <dt>时长</dt>
          <dd>{{ production.totalRuntime }}</dd>
        </div>
        <div>
          <dt>舞台监督</dt>
          <dd>{{ production.stageManager }}</dd>
        </div>
      </dl>
    </section>

    <section class="sidebar-section shortcut-card">
      <div class="section-heading">
        <span>快捷键</span>
        <AppIcon name="keyboard" :size="14" />
      </div>
      <div class="shortcut-list">
        <span><kbd>M</kbd> 标记当前</span>
        <span><kbd>J</kbd> 临时跳转</span>
        <span><kbd>I</kbd> 中断 / 恢复</span>
        <span><kbd>→</kbd> 下一条</span>
      </div>
    </section>

    <div class="sidebar-foot">
      <span class="local-dot" :class="{ error: storageError }" />
      {{ storageError ? '本地存储不可用' : '本地运行 · 自动保存' }}
    </div>
  </aside>
</template>
