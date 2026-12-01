<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Application } from '../types'
import { state } from '../store/store'
import { formatTime } from '../domain/review'
import Modal from './Modal.vue'
import ReviewSnapshot from './ReviewSnapshot.vue'

const props = defineProps<{ open: boolean; app: Application | null }>()
const emit = defineEmits<{ (event: 'close'): void }>()

const selectedVersionNo = ref<number | null>(null)

const versions = computed(() => {
  if (!props.app) return []
  return state.reviews[props.app.id]?.versions ?? []
})

const ordered = computed(() => [...versions.value].sort((a, b) => b.versionNo - a.versionNo))

const selected = computed(() =>
  versions.value.find((version) => version.versionNo === selectedVersionNo.value) ?? versions.value.at(-1) ?? null
)

watch(
  () => props.open,
  (open) => {
    if (open) selectedVersionNo.value = versions.value.at(-1)?.versionNo ?? null
  }
)
</script>

<template>
  <Modal
    :open="open"
    :title="app ? `版本历史 · ${app.code}` : '版本历史'"
    width="960px"
    @close="emit('close')"
  >
    <div v-if="versions.length === 0" class="no-versions">
      该申请尚无已锁定的提交版本。完成校验并提交后，会在此生成不可变的只读快照。
    </div>
    <div v-else class="history-layout">
      <aside class="version-list" aria-label="版本列表">
        <button
          v-for="version in ordered"
          :key="version.versionNo"
          type="button"
          class="version-item"
          :class="{ active: selected?.versionNo === version.versionNo }"
          @click="selectedVersionNo = version.versionNo"
        >
          <div class="version-item-head">
            <strong>v{{ version.versionNo }}</strong>
            <span v-if="version.versionNo === versions.at(-1)?.versionNo" class="badge badge-green badge-plain">当前锁定</span>
            <span v-else class="badge badge-gray badge-plain">历史</span>
          </div>
          <span class="version-time">{{ formatTime(version.submittedAt) }}</span>
          <span class="version-meta">规则 v{{ version.rulesVersion }} · {{ version.percentTotal }} 分</span>
        </button>
      </aside>
      <div class="version-detail">
        <ReviewSnapshot v-if="selected" :version="selected" />
      </div>
    </div>
  </Modal>
</template>

<style scoped>
.no-versions {
  padding: 40px 20px;
  text-align: center;
  color: var(--ink-400);
  font-size: 13.5px;
  line-height: 1.8;
}
.history-layout {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.version-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  position: sticky;
  top: 0;
  max-height: 60vh;
  overflow-y: auto;
  padding-right: 4px;
}
.version-item {
  text-align: left;
  border: 1px solid var(--line);
  background: #fbfcfe;
  border-radius: 10px;
  padding: 11px 13px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: all 0.14s ease;
}
.version-item:hover { border-color: var(--brand); }
.version-item.active {
  border-color: var(--brand);
  background: var(--brand-soft);
  box-shadow: 0 0 0 2px rgba(47, 75, 179, 0.14);
}
.version-item-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.version-item-head strong { font-size: 15px; color: var(--brand-deep); }
.version-time { font-size: 12px; color: var(--ink-500); }
.version-meta { font-size: 11.5px; color: var(--ink-400); }
.version-detail { min-width: 0; }
@media (max-width: 760px) {
  .history-layout { grid-template-columns: 1fr; }
  .version-list { flex-direction: row; overflow-x: auto; max-height: none; }
  .version-item { min-width: 180px; }
}
</style>
