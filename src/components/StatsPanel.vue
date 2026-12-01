<script setup lang="ts">
import { computed } from 'vue'
import { assignedCount, remainingCapacity, state, summary } from '../store'

const rows = computed(() =>
  state.reviewers.map((r) => ({
    ...r,
    assigned: assignedCount(r.id),
    remaining: remainingCapacity(r.id),
    total: r.completed + assignedCount(r.id),
  })),
)

function barWidth(assigned: number, cap: number): string {
  const pct = cap > 0 ? Math.min(100, Math.round((assigned / cap) * 100)) : 0
  return pct + '%'
}
</script>

<template>
  <div class="panel">
    <h2>负载统计</h2>
    <div class="summary">
      <span class="tag">材料 {{ summary.materials }} 项</span>
      <span class="tag ok">已分配席位 {{ summary.filled }} / {{ summary.totalSlots }}</span>
      <span class="tag" :class="summary.fullyStaffed === summary.materials ? 'ok' : 'warn'">
        配齐材料 {{ summary.fullyStaffed }} / {{ summary.materials }}
      </span>
    </div>
    <table>
      <thead>
        <tr>
          <th>评审人</th>
          <th>单位</th>
          <th>已完成</th>
          <th>本次待办</th>
          <th>合计负载</th>
          <th>剩余额度</th>
          <th style="width: 160px">待办 / 上限</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in rows" :key="r.id">
          <td>{{ r.name }}</td>
          <td class="muted">{{ r.org }}</td>
          <td>{{ r.completed }}</td>
          <td>
            <span class="tag" :class="r.assigned >= r.cap ? 'danger' : r.assigned > 0 ? 'ok' : ''">
              {{ r.assigned }}
            </span>
          </td>
          <td>{{ r.total }}</td>
          <td>{{ r.remaining }}</td>
          <td>
            <div class="bar">
              <div
                class="bar-fill"
                :class="{ full: r.assigned >= r.cap }"
                :style="{ width: barWidth(r.assigned, r.cap) }"
              ></div>
              <span class="bar-label">{{ r.assigned }} / {{ r.cap }}</span>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.summary {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.bar {
  position: relative;
  height: 18px;
  background: #eef1f6;
  border-radius: 4px;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  background: var(--primary);
  transition: width 0.25s ease;
}

.bar-fill.full {
  background: var(--danger);
}

.bar-label {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  color: var(--text);
}
</style>
