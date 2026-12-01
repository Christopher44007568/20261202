<script setup lang="ts">
import type { RecusalRecord } from '../types'
import { conflictLabel } from '../domain/conflict'
import { formatTime } from '../domain/review'
import { withdrawRecusal } from '../store/store'

defineProps<{ appId: string; record: RecusalRecord }>()
</script>

<template>
  <section class="card recusal-panel fade-up">
    <div class="recusal-head">
      <span class="recusal-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26">
          <path fill="currentColor" d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3zm-1.2 14.2-3-3 1.4-1.4 1.6 1.6 4.6-4.6 1.4 1.4-6 6z"/>
        </svg>
      </span>
      <div>
        <h2>该申请已登记利益冲突回避</h2>
        <p class="muted tiny">登记时间：{{ formatTime(record.at) }} · 回避后无需评分，申请不会进入你的提交队列</p>
      </div>
      <span class="badge badge-violet">已回避 · 终态记录</span>
    </div>
    <div class="recusal-types">
      <span v-for="type in record.conflictTypes" :key="type" class="recusal-type">{{ conflictLabel(type) }}</span>
    </div>
    <blockquote class="recusal-reason">{{ record.reason }}</blockquote>
    <div class="recusal-actions">
      <button type="button" class="btn" @click="withdrawRecusal(appId)">撤销回避登记，返回评审</button>
      <span class="tiny muted">撤销后原草稿（如有）仍保留，可改为“豁免继续”或修正声明</span>
    </div>
  </section>
</template>

<style scoped>
.recusal-panel { padding: 22px 24px; display: flex; flex-direction: column; gap: 14px; border-color: #d9ccf4; background: linear-gradient(160deg, #fff, #faf7ff); }
.recusal-head { display: flex; align-items: center; gap: 14px; }
.recusal-icon {
  width: 48px; height: 48px; border-radius: 14px; background: var(--violet); color: #fff;
  display: inline-flex; align-items: center; justify-content: center; flex: none;
}
.recusal-head h2 { font-size: 17px; margin-bottom: 4px; }
.recusal-head .badge { margin-left: auto; }
.recusal-types { display: flex; flex-wrap: wrap; gap: 8px; }
.recusal-type {
  font-size: 12.5px; font-weight: 700; color: var(--violet);
  background: var(--violet-soft); border-radius: 999px; padding: 4px 12px;
}
.recusal-reason {
  margin: 0; padding: 14px 16px; border-radius: 10px;
  background: #fff; border: 1px dashed #cbb8ee;
  font-size: 14px; line-height: 1.9; color: #4c3a75;
}
.recusal-actions { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
</style>
