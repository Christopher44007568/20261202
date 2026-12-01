<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { FLUSH_INTERVAL_MS, LOSS_TOLERANCE_MS } from '@/services/autosave'
import { useInspectionStore } from '@/stores/inspection'

const store = useInspectionStore()
const nowTick = ref(Date.now())
const timer = setInterval(() => {
  nowTick.value = Date.now()
}, 250)
onUnmounted(() => clearInterval(timer))

const pendingAgeMs = computed(() =>
  store.pendingCount > 0 ? Math.max(0, nowTick.value - store.lastFlushAt) : 0,
)

function formatTime(ts: number): string {
  return ts ? new Date(ts).toLocaleTimeString('zh-CN', { hour12: false }) : '—'
}

async function manualFlush() {
  await store.flushNow()
}

function powerLoss() {
  const confirmed = window.confirm(
    '将立即模拟断电：不会执行自动保存，页面直接重载。最近 2 秒内尚未落盘的输入可能丢失，更早的数据必须保留。是否继续？',
  )
  if (confirmed) {
    store.simulatePowerLoss()
  }
}

function injectFailure() {
  store.failNextSync(1)
  store.syncMessage = '已注入一次同步失败：下一次同步的首个操作将失败并停留在队首。'
}

function simulateOfflineEdits() {
  store.network.setManualOffline(true)
  const stamp = Date.now()
  const device = store.saveDevice({
    code: `TEST-${stamp.toString(36).toUpperCase()}`,
    name: '离线临时巡检设备',
    location: '诊断页生成',
    remark: '该记录完全在离线状态下创建',
  })
  const step = store.saveStep({
    deviceId: device.id,
    title: '离线自检步骤',
    detail: '验证断网期间设备、步骤、异常均可编辑并落盘。',
    order: 0,
  })
  store.saveNote({
    stepId: step.id,
    deviceId: device.id,
    description: '离线登记的异常说明，用于验证恢复后顺序同步。',
    severity: 'low',
  })
}
</script>

<template>
  <section class="grid">
    <div class="card">
      <h2 style="margin: 0 0 12px; font-size: 18px">自动保存引擎</h2>
      <div class="kpi" style="margin-bottom: 0">
        <div class="card">
          <span class="muted">刷盘间隔</span>
          <strong>{{ FLUSH_INTERVAL_MS }} ms</strong>
        </div>
        <div class="card">
          <span class="muted">丢失容差</span>
          <strong>{{ LOSS_TOLERANCE_MS }} ms</strong>
        </div>
        <div class="card">
          <span class="muted">待落盘变更</span>
          <strong>{{ store.pendingCount }}</strong>
        </div>
        <div class="card">
          <span class="muted">最近落盘</span>
          <strong style="font-size: 18px">{{ formatTime(store.lastFlushAt) }}</strong>
        </div>
      </div>
      <p class="muted">
        编辑先更新内存并立即进入待落盘队列，每 {{ FLUSH_INTERVAL_MS }}ms 通过单个 IndexedDB
        事务原子提交。断电时最多丢失最后一次提交之后的输入（设计上限 {{ LOSS_TOLERANCE_MS }}ms）。
      </p>
      <p v-if="store.pendingCount > 0" class="muted">
        当前最早待落盘内容已等待约 {{ pendingAgeMs }}ms。
      </p>
      <div class="row">
        <button class="primary" @click="manualFlush">立即刷盘</button>
        <button class="danger" @click="powerLoss">模拟断电（不保存直接重载）</button>
      </div>
    </div>

    <div class="card">
      <h2 style="margin: 0 0 12px; font-size: 18px">离线与同步演练</h2>
      <p class="muted">
        下列操作不依赖任何网络请求；同步仅在显式触发时执行，并严格按队列顺序处理。
      </p>
      <div class="row">
        <button class="primary" @click="simulateOfflineEdits">
          离线生成一套设备/步骤/异常
        </button>
        <button @click="injectFailure">注入一次同步失败</button>
        <RouterLink to="/sync" class="badge queued" style="padding: 8px 14px">
          前往同步中心（{{ store.pendingCountQueue }} 项待同步）
        </RouterLink>
      </div>
      <p class="muted" style="margin-bottom: 0">
        提示：先点击“离线生成”，再“模拟断电”，重载后恢复报告会展示真实未保存窗口，
        且待同步队列的 seq 顺序保持不变。
      </p>
    </div>

    <div class="card">
      <h2 style="margin: 0 0 12px; font-size: 18px">断电恢复记录</h2>
      <table v-if="store.crashReport">
        <tbody>
          <tr>
            <th>断电时刻</th>
            <td>{{ formatTime(store.crashReport.crashAt) }}</td>
          </tr>
          <tr>
            <th>最后落盘</th>
            <td>{{ formatTime(store.crashReport.lastFlushAt) }}</td>
          </tr>
          <tr>
            <th>未保存窗口</th>
            <td>{{ store.crashReport.gapMs }} ms</td>
          </tr>
          <tr>
            <th>结论</th>
            <td>
              <span class="badge" :class="store.crashReport.withinTolerance ? 'normal' : 'failed'">
                {{ store.crashReport.withinTolerance ? '满足 2 秒约束' : '超出约束' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-else class="muted" style="margin-bottom: 0">
        本会话尚未发生模拟断电。
      </p>
    </div>
  </section>
</template>
