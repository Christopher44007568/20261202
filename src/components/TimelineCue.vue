<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import { cueTypeMeta } from '@/data/show'
import type { Cue } from '@/types'

const props = defineProps<{
  cue: Cue
  active: boolean
  recorded: boolean
}>()

const emit = defineEmits<{
  jump: [cueId: string]
}>()

const typeMeta = computed(() => cueTypeMeta[props.cue.type])
const cueNumber = computed(() => String(props.cue.number).padStart(2, '0'))
</script>

<template>
  <article
    class="timeline-cue"
    :class="{
      'is-active': active,
      'is-recorded': recorded && !active,
      'is-upcoming': !recorded && !active,
    }"
    :data-cue-id="cue.id"
    :aria-current="active ? 'step' : undefined"
  >
    <div class="cue-time">
      <span class="cue-time-value">{{ cue.time }}</span>
      <span v-if="cue.duration" class="cue-duration">+{{ cue.duration }}</span>
    </div>

    <div class="timeline-rail" aria-hidden="true">
      <span class="timeline-line" />
      <span class="timeline-dot">
        <AppIcon v-if="recorded && !active" name="check" :size="11" :stroke-width="2.4" />
        <span v-else-if="active" class="dot-core" />
      </span>
    </div>

    <div class="cue-card">
      <div class="cue-card-head">
        <div class="cue-meta">
          <span
            class="type-badge"
            :style="{
              color: typeMeta.color,
              background: typeMeta.softColor,
            }"
          >
            <span class="type-glyph">{{ typeMeta.shortLabel }}</span>
            {{ typeMeta.label }}
          </span>
          <span class="cue-code">CUE {{ cueNumber }}</span>
          <span class="scene-label">{{ cue.scene }}</span>
        </div>

        <div class="cue-status">
          <span v-if="active" class="current-badge">
            <span class="live-pulse" />
            当前提示
          </span>
          <span v-else-if="recorded" class="recorded-badge">
            <AppIcon name="check" :size="11" :stroke-width="2.5" />
            已播报
          </span>
          <span v-else class="upcoming-badge">待命</span>
        </div>
      </div>

      <div class="cue-card-content">
        <div class="cue-title-row">
          <h3>{{ cue.title }}</h3>
          <span class="cue-owner">{{ cue.owner }}</span>
        </div>
        <p>{{ cue.detail }}</p>
      </div>

      <div class="cue-card-foot">
        <span v-if="active" class="active-hint">
          <AppIcon name="keyboard" :size="13" />
          完成确认后按 M 标记
        </span>
        <span v-else-if="recorded" class="record-note">播报已记录 · 不重复</span>
        <span v-else class="record-note">等待执行</span>

        <button
          v-if="!active"
          type="button"
          class="text-action jump-action"
          :aria-label="`临时跳转到 CUE ${cueNumber} ${cue.title}`"
          @click="emit('jump', cue.id)"
        >
          <AppIcon name="jump" :size="13" />
          临时跳转
        </button>
      </div>
    </div>
  </article>
</template>
