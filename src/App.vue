<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { autoAllocate, resetAll, state } from './store'
import StatsPanel from './components/StatsPanel.vue'
import AssignmentBoard from './components/AssignmentBoard.vue'

const notice = ref('')

onMounted(() => {
  if (state.assignments.length === 0) {
    autoAllocate()
    notice.value = '已根据回避关系、上限与已完成负载自动生成初始分配'
  }
})

function reallocate() {
  autoAllocate()
  notice.value = '已重新自动分配（手工调整已被覆盖）'
}

function reset() {
  resetAll()
  autoAllocate()
  notice.value = '已重置为种子数据并重新分配'
}
</script>

<template>
  <header class="topbar">
    <div>
      <h1>评审负载分配器</h1>
      <p class="muted">离线运行 · 分配状态自动保存在本地，刷新不丢失</p>
    </div>
    <div class="ops">
      <button class="primary" @click="reallocate">重新自动分配</button>
      <button class="danger" @click="reset">重置数据</button>
    </div>
  </header>
  <p v-if="notice" class="notice">{{ notice }}</p>
  <StatsPanel />
  <AssignmentBoard />
</template>

<style scoped>
.topbar {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
}

.topbar h1 {
  margin: 0 0 4px;
  font-size: 22px;
}

.topbar p {
  margin: 0;
}

.ops {
  display: flex;
  gap: 8px;
}

.notice {
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: var(--primary-dark);
  border-radius: 8px;
  padding: 8px 14px;
  margin: 0 0 16px;
}
</style>
