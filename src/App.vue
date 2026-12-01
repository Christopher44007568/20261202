<script setup lang="ts">
import { ref } from 'vue'
import VersionManager from './components/VersionManager.vue'
import ReviewPanel from './components/ReviewPanel.vue'

const activeTab = ref<'review' | 'versions'>('review')
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <h1>离线排期变更审阅器</h1>
      <p class="subtitle">对比本地排期版本 · 逐项决定 · 数据仅存于浏览器</p>
      <nav class="tabs">
        <button
          :class="{ active: activeTab === 'review' }"
          type="button"
          @click="activeTab = 'review'"
        >
          变更审阅
        </button>
        <button
          :class="{ active: activeTab === 'versions' }"
          type="button"
          @click="activeTab = 'versions'"
        >
          本地版本
        </button>
      </nav>
    </header>

    <main>
      <ReviewPanel v-show="activeTab === 'review'" />
      <VersionManager v-show="activeTab === 'versions'" />
    </main>
  </div>
</template>
