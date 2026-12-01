<script setup lang="ts">
import { computed, ref } from 'vue'
import { assignmentsOf, state } from '../store'
import ReplaceDialog from './ReplaceDialog.vue'

const reviewerName = (id: string) => state.reviewers.find((r) => r.id === id)?.name ?? id
const reviewerOrg = (id: string) => state.reviewers.find((r) => r.id === id)?.org ?? ''

const rows = computed(() =>
  state.materials.map((m) => {
    const assigned = assignmentsOf(m.id)
    const avoid = state.avoidances.filter((a) => a.materialId === m.id)
    return { material: m, assigned, avoid, full: assigned.length >= m.required }
  }),
)

const dialog = ref<{ materialId: string; oldReviewerId: string } | null>(null)

function openReplace(materialId: string, reviewerId: string) {
  dialog.value = { materialId, oldReviewerId: reviewerId }
}
</script>

<template>
  <div class="panel">
    <h2>分配方案</h2>
    <table>
      <thead>
        <tr>
          <th style="width: 30%">待审材料</th>
          <th>需审人数</th>
          <th style="width: 34%">已分配评审人</th>
          <th>回避关系</th>
          <th>状态</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.material.id">
          <td>
            <div>{{ row.material.title }}</div>
            <div class="muted">{{ row.material.category }} · {{ row.material.id }}</div>
          </td>
          <td>{{ row.material.required }}</td>
          <td>
            <div v-if="row.assigned.length === 0" class="muted">未分配</div>
            <div v-for="a in row.assigned" :key="a.reviewerId" class="slot">
              <span class="tag" :class="a.manual ? 'warn' : 'ok'">
                {{ a.manual ? '手工' : '自动' }}
              </span>
              <span class="rname">{{ reviewerName(a.reviewerId) }}</span>
              <span class="muted">{{ reviewerOrg(a.reviewerId) }}</span>
              <button class="mini" @click="openReplace(row.material.id, a.reviewerId)">
                替换
              </button>
            </div>
          </td>
          <td>
            <div v-if="row.avoid.length === 0" class="muted">无</div>
            <div v-for="a in row.avoid" :key="a.reviewerId" class="muted avoid">
              {{ reviewerName(a.reviewerId) }}：{{ a.reason }}
            </div>
          </td>
          <td>
            <span class="tag" :class="row.full ? 'ok' : 'danger'">
              {{ row.assigned.length }} / {{ row.material.required }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>
    <ReplaceDialog
      v-if="dialog"
      :material-id="dialog.materialId"
      :old-reviewer-id="dialog.oldReviewerId"
      @close="dialog = null"
    />
  </div>
</template>

<style scoped>
.slot {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 0;
}

.rname {
  font-weight: 600;
}

.avoid {
  padding: 2px 0;
}

.mini {
  padding: 2px 10px;
  font-size: 12px;
  border-radius: 4px;
}
</style>
