<script setup lang="ts">
import { onMounted, ref } from 'vue'
import TopBar from './components/TopBar.vue'
import ApplicationSidebar from './components/ApplicationSidebar.vue'
import AppWorkspace from './components/AppWorkspace.vue'
import RuleManager from './components/RuleManager.vue'
import ToastHost from './components/ToastHost.vue'
import { loadErrorMessage, pushToast } from './store/store'

const rulesOpen = ref(false)

onMounted(() => {
  if (loadErrorMessage) {
    pushToast(loadErrorMessage, 'warning', 6000)
  }
})
</script>

<template>
  <div class="app-shell">
    <TopBar @open-rules="rulesOpen = true" />
    <div class="workspace-layout">
      <ApplicationSidebar />
      <main class="main-scroll">
        <AppWorkspace />
      </main>
    </div>
    <RuleManager :open="rulesOpen" @close="rulesOpen = false" />
    <ToastHost />
  </div>
</template>

<style scoped>
.app-shell {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.workspace-layout {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: stretch;
}
.main-scroll {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  scroll-behavior: smooth;
}
@media (max-width: 980px) {
  .workspace-layout {
    flex-direction: column;
    overflow-y: auto;
  }
  .main-scroll {
    overflow: visible;
  }
}
</style>
