<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import {
  acts,
  cueTypeMeta,
  cueTypes,
  cues,
} from '@/data/show'
import type { CueType, ReturnPoint } from '@/types'

const props = defineProps<{
  open: boolean
  activeCueId: string
  returnPoint: ReturnPoint | null
  recordedCueIds: Set<string>
}>()

const emit = defineEmits<{
  close: []
  jump: [cueId: string]
}>()

const search = ref('')
const filter = ref<CueType | 'all'>('all')
const searchInput = ref<HTMLInputElement | null>(null)

const filteredCues = computed(() => {
  const keyword = search.value.trim().toLowerCase()
  return cues.filter((cue) => {
    const matchesType = filter.value === 'all' || cue.type === filter.value
    const matchesKeyword =
      !keyword ||
      `${cue.time} ${cue.title} ${cue.detail} ${cue.owner} ${cue.scene}`
        .toLowerCase()
        .includes(keyword)
    return matchesType && matchesKeyword
  })
})

const groupedCues = computed(() =>
  acts
    .map((act) => ({
      act,
      cues: filteredCues.value.filter((cue) => cue.actId === act.id),
    }))
    .filter((group) => group.cues.length > 0),
)

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    search.value = ''
    filter.value = 'all'
    await nextTick()
    searchInput.value?.focus()
  },
)

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) {
    emit('close')
  }
}

function selectCue(cueId: string) {
  emit('jump', cueId)
}

window.addEventListener('keydown', handleKeydown)
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog">
      <div
        v-if="open"
        class="dialog-backdrop"
        role="presentation"
        @mousedown.self="emit('close')"
      >
        <section
          class="jump-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="jump-title"
        >
          <header class="dialog-header">
            <div>
              <span class="dialog-kicker">
                <AppIcon name="jump" :size="14" />
                TEMPORARY JUMP
              </span>
              <h2 id="jump-title">临时跳转</h2>
              <p>
                {{
                  returnPoint
                    ? `将保留原返回点：CUE ${String(returnPoint.cueNumber).padStart(2, '0')} · ${returnPoint.title}`
                    : '跳转前会自动保存当前提示为返回点。'
                }}
              </p>
            </div>
            <button
              type="button"
              class="icon-button"
              aria-label="关闭跳转面板"
              @click="emit('close')"
            >
              <AppIcon name="close" :size="18" />
            </button>
          </header>

          <div class="jump-toolbar">
            <label class="search-field">
              <AppIcon name="search" :size="16" />
              <input
                ref="searchInput"
                v-model="search"
                type="search"
                placeholder="搜索时间、台词、人员或提示内容"
                aria-label="搜索提示"
              />
              <kbd>ESC</kbd>
            </label>

            <div class="filter-chips" aria-label="按提示类型筛选">
              <button
                type="button"
                class="filter-chip"
                :class="{ active: filter === 'all' }"
                @click="filter = 'all'"
              >
                全部
              </button>
              <button
                v-for="type in cueTypes"
                :key="type"
                type="button"
                class="filter-chip"
                :class="{ active: filter === type }"
                :style="filter === type ? { color: cueTypeMeta[type].color } : undefined"
                @click="filter = type"
              >
                <span
                  class="chip-dot"
                  :style="{ background: cueTypeMeta[type].color }"
                />
                {{ cueTypeMeta[type].label }}
              </button>
            </div>
          </div>

          <div class="jump-results">
            <div v-if="groupedCues.length === 0" class="empty-results">
              <AppIcon name="search" :size="22" />
              <span>没有找到匹配的提示</span>
              <button type="button" @click="search = ''; filter = 'all'">清除筛选</button>
            </div>

            <section
              v-for="group in groupedCues"
              :key="group.act.id"
              class="jump-act"
            >
              <div class="jump-act-label">
                <span>{{ group.act.index }}</span>
                <strong>{{ group.act.title }}</strong>
                <i />
              </div>

              <button
                v-for="cue in group.cues"
                :key="cue.id"
                type="button"
                class="jump-row"
                :class="{
                  'is-current': cue.id === activeCueId,
                  'is-return': cue.id === returnPoint?.cueId,
                }"
                :disabled="cue.id === activeCueId"
                @click="selectCue(cue.id)"
              >
                <span class="jump-row-time">{{ cue.time }}</span>
                <span
                  class="jump-type"
                  :style="{
                    color: cueTypeMeta[cue.type].color,
                    background: cueTypeMeta[cue.type].softColor,
                  }"
                >
                  {{ cueTypeMeta[cue.type].label }}
                </span>
                <span class="jump-copy">
                  <strong>
                    <span class="jump-number">CUE {{ String(cue.number).padStart(2, '0') }}</span>
                    {{ cue.title }}
                  </strong>
                  <small>{{ cue.detail }}</small>
                </span>
                <span class="jump-row-state">
                  <span v-if="cue.id === activeCueId" class="state-current">当前</span>
                  <span v-else-if="cue.id === returnPoint?.cueId" class="state-return">
                    返回点
                  </span>
                  <span v-else-if="recordedCueIds.has(cue.id)" class="state-recorded">
                    <AppIcon name="check" :size="11" />
                    已记
                  </span>
                  <span v-else class="state-go">
                    跳转
                    <AppIcon name="arrow-right" :size="12" />
                  </span>
                </span>
              </button>
            </section>
          </div>

          <footer class="dialog-footer">
            <AppIcon name="info" :size="14" />
            返回点独立保存；重复进入同一提示不会新增播报记录。
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
