<script setup lang="ts">
import { computed, ref } from 'vue'
import { useInspectionStore } from '@/stores/inspection'
import type { SyncAction, SyncEntityType } from '@/types'

const store = useInspectionStore()
const showList = ref(true)

const online = computed(() => store.network.isOnline())
const queue = computed(() => store.orderedQueue)

const entityText: Record<SyncEntityType, string> = {
  device: '设备',
  step: '检查步骤',
  note: '异常说明',
}

const actionText: Record<SyncAction, string> = {
  create: '新增',
  update: '更新',
  delete: '删除',
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleString('zh-CN', { hour12: false })
}

async function syncNow() {
  await store.runSync()
}

function toggleOffline() {
  store.network.setManualOffline(!store.network.manualOffline)
}
</script>

<template>
  <section class="grid">
    <div class="card">
      <div class="row" style="justify-content: space-between">
        <div>
          <h2 style="margin: 0 0 6px; font-size: 18px">网络与同步</h2>
          <span class="status-pill">
            <span class="dot" :class="online ? 'online' : 'offline'"></span>
            {{ online ? '在线' : '离线' }}
          </span>
        </div>
        <div class="row">
          <button @click="toggleOffline">
            {{ store.network.manualOffline ? '解除模拟离线' : '模拟网络不可用' }}
          </button>
          <button
            class="primary"
            :disabled="!online || store.syncing || queue.length === 0"
            @click="syncNow"
          >
            {{ store.syncing ? '同步中…' : '按顺序同步' }}
          </button>
        </div>
      </div>
      <p v-if="store.syncMessage" class="muted" style="margin-bottom: 0">
        {{ store.syncMessage }}
      </p>
      <p v-else class="muted" style="margin-bottom: 0">
        离线期间所有编辑均在本地可用并进入有序队列；网络恢复后此页先展示待同步清单，确认后再同步。
      </p>
    </div>

    <div class="card">
      <div class="row" style="justify-content: space-between; margin-bottom: 10px">
        <h2 style="margin: 0; font-size: 18px">
          待同步操作清单（{{ queue.length }}）
        </h2>
        <button @click="showList = !showList">
          {{ showList ? '收起清单' : '展开清单' }}
        </button>
      </div>
      <table v-if="showList">
        <thead>
          <tr>
            <th style="width: 70px">顺序</th>
            <th style="width: 110px">对象</th>
            <th style="width: 90px">操作</th>
            <th>对象 ID / 摘要</th>
            <th style="width: 170px">入队时间</th>
            <th style="width: 110px">状态</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="operation in queue" :key="operation.id">
            <td>#{{ operation.seq }}</td>
            <td>{{ entityText[operation.entity] }}</td>
            <td>{{ actionText[operation.action] }}</td>
            <td style="font-family: monospace; font-size: 12px">{{ operation.entityId }}</td>
            <td>{{ formatTime(operation.createdAt) }}</td>
            <td>
              <span class="badge" :class="operation.status === 'failed' ? 'failed' : 'queued'">
                {{ operation.status === 'failed' ? `失败（重试 ${operation.attempts}）` : '等待中' }}
              </span>
              <div v-if="operation.error" class="muted" style="font-size: 12px">
                {{ operation.error }}
              </div>
            </td>
          </tr>
          <tr v-if="queue.length === 0">
            <td colspan="6" class="muted" style="text-align: center; padding: 22px">
              队列为空，本地修改均已同步。
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="store.hasFailedOperation" class="muted" style="margin-bottom: 0">
        队首操作失败时后续操作保持等待，不会乱序；修复后再次点击“按顺序同步”即可重试。
      </p>
    </div>
  </section>
</template>
