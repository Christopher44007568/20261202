<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useInspectionStore } from '@/stores/inspection'
import RecoveryModal from '@/components/RecoveryModal.vue'

const store = useInspectionStore()

onMounted(() => {
  void store.hydrate()
})

const online = computed(() => store.network.isOnline())

watch(
  () => store.network.browserOnline,
  (isOnline) => {
    if (isOnline && !store.network.manualOffline && store.pendingCountQueue > 0) {
      store.showRecoveryModal = false
    }
  },
)
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div>
        <h1 style="margin: 0 0 4px; font-size: 22px">偏远设备巡检离线记录</h1>
        <span class="muted" style="font-size: 13px">
          本地 IndexedDB 持久化 · 断网全功能可用 · 自动保存
        </span>
      </div>
      <div class="row">
        <span class="status-pill">
          <span class="dot" :class="online ? 'online' : 'offline'"></span>
          {{ online ? '在线（可同步）' : '离线（本地工作）' }}
        </span>
        <RouterLink class="badge queued" to="/sync">
          待同步 {{ store.pendingCountQueue }}
        </RouterLink>
      </div>
    </header>

    <nav class="nav" style="margin-bottom: 22px">
      <RouterLink to="/devices">设备清单</RouterLink>
      <RouterLink to="/sync">同步中心</RouterLink>
      <RouterLink to="/diagnostics">离线与断电诊断</RouterLink>
    </nav>

    <main v-if="store.ready">
      <RouterView />
    </main>
    <div v-else class="card">正在加载本地数据…</div>

    <RecoveryModal />
  </div>
</template>
