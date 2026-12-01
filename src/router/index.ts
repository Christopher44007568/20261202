import { createRouter, createWebHashHistory } from 'vue-router'
import DeviceListView from '@/views/DeviceListView.vue'
import SyncCenterView from '@/views/SyncCenterView.vue'
import DiagnosticsView from '@/views/DiagnosticsView.vue'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/devices' },
    { path: '/devices', name: 'devices', component: DeviceListView },
    { path: '/devices/:id', name: 'device-detail', component: () => import('@/views/DeviceDetailView.vue') },
    { path: '/sync', name: 'sync', component: SyncCenterView },
    { path: '/diagnostics', name: 'diagnostics', component: DiagnosticsView },
  ],
})
