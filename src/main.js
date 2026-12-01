import { createApp } from 'vue'
import App from './App.vue'
import { store, statuses, actions } from './store/graphStore.js'

// 暴露只读调试句柄，便于 e2e 与控制台验证状态。
window.__store = store
window.__statuses = statuses
window.__actions = actions

createApp(App).mount('#app')
