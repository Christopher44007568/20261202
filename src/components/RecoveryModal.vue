<script setup lang="ts">
import { computed } from 'vue'
import { useInspectionStore } from '@/stores/inspection'

const store = useInspectionStore()

const report = computed(() => store.crashReport)

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false })
}
</script>

<template>
  <div v-if="store.showRecoveryModal && report" class="modal-mask">
    <div class="card modal">
      <h2 style="margin-top: 0">断电恢复报告</h2>
      <p class="muted">
        检测到上一会话为模拟断电终止，未执行落盘的内存编辑按设计可能丢失。
      </p>
      <table>
        <tbody>
          <tr>
            <th>断电时刻</th>
            <td>{{ formatTime(report.crashAt) }}</td>
          </tr>
          <tr>
            <th>最后成功落盘</th>
            <td>{{ formatTime(report.lastFlushAt) }}</td>
          </tr>
          <tr>
            <th>未保存窗口</th>
            <td>{{ report.gapMs }} ms（容差 2000 ms）</td>
          </tr>
          <tr>
            <th>数据完整性</th>
            <td>
              <span class="badge" :class="report.withinTolerance ? 'normal' : 'failed'">
                {{ report.withinTolerance ? '符合要求：仅丢失最近 2 秒内输入' : '超出容差' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="store.pendingCountQueue > 0" class="muted">
        另有 {{ store.pendingCountQueue }} 项待同步操作已按原始顺序保留，
        可在“同步中心”查看。
      </p>
      <div class="row" style="justify-content: flex-end; margin-top: 14px">
        <button class="primary" @click="store.dismissRecoveryModal()">查看本地数据</button>
      </div>
    </div>
  </div>
</template>
