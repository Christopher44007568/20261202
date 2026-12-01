<script setup lang="ts">
import { computed } from 'vue'
import { store } from '../composables/storeInstance'
import type { FilterKey, ReviewStatus } from '../types'
import ChangeCard from './ChangeCard.vue'
import VersionPicker from './VersionPicker.vue'

const sameVersion = computed(
  () => store.oldVersionId && store.oldVersionId === store.newVersionId
)

const filterOptions: Array<{ key: FilterKey; label: string }> = [
  { key: 'remaining', label: '剩余差异' },
  { key: 'all', label: '全部项目' },
  { key: 'conflict', label: '仅冲突' }
]

function statusOf(taskId: string): ReviewStatus {
  return store.decisions[taskId] ?? 'pending'
}
</script>

<template>
  <section class="panel">
    <div class="toolbar">
      <VersionPicker
        label="旧版本（基线）"
        v-model="store.oldVersionId"
        :versions="store.versions"
        :disabled-id="store.newVersionId"
      />
      <span class="arrow">→</span>
      <VersionPicker
        label="新版本（候选）"
        v-model="store.newVersionId"
        :versions="store.versions"
        :disabled-id="store.oldVersionId"
      />
    </div>

    <div v-if="sameVersion" class="empty">请选择两个不同的本地版本进行对比。</div>

    <template v-else>
      <div class="summary">
        <div class="stat"><span class="stat-num">{{ store.diff.stats.added }}</span>新增</div>
        <div class="stat"><span class="stat-num">{{ store.diff.stats.moved }}</span>移动/调整</div>
        <div class="stat"><span class="stat-num">{{ store.diff.stats.removed }}</span>删除</div>
        <div class="stat stat-conflict">
          <span class="stat-num">{{ store.diff.stats.conflict }}</span>依赖冲突
        </div>
        <div class="stat"><span class="stat-num">{{ store.diff.stats.affected }}</span>依赖传导
        </div>
        <div class="progress">
          已决定 {{ store.decidedCount }} / 待处理 {{ store.remainingCount }}
        </div>
      </div>

      <div class="filter-row">
        <button
          v-for="option in filterOptions"
          :key="option.key"
          type="button"
          class="filter-btn"
          :class="{ active: store.filter === option.key }"
          @click="store.filter = option.key"
        >
          {{ option.label }}
        </button>
        <button
          type="button"
          class="btn btn-undo"
          :disabled="!store.session"
          @click="store.undoReview()"
        >
          撤销整次审阅
        </button>
      </div>

      <p v-if="store.session" class="hint">
        决定保存在浏览器本地（localStorage），原始版本数据不会被修改；部分接受后视图自动只显示剩余差异。
      </p>

      <div v-if="store.visibleChanges.length === 0" class="empty">
        当前筛选下没有差异，所有项目均已处理。
      </div>

      <div class="card-list">
        <ChangeCard
          v-for="change in store.visibleChanges"
          :key="change.taskId"
          :change="change"
          :status="statusOf(change.taskId)"
          @decide="(decision) => store.setDecision(change.taskId, decision)"
          @clear="store.clearDecision(change.taskId)"
        />
      </div>
    </template>
  </section>
</template>
