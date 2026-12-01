import { ref } from 'vue'

/**
 * 网络状态服务：
 * 结合浏览器 online/offline 事件与手动离线开关，
 * 手动开关用于在在线环境中演示“网络不可用”场景。
 */
const offlineOverride = ref(false)
const browserOnline = ref(
  typeof navigator === 'undefined' ? true : navigator.onLine,
)

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    browserOnline.value = true
  })
  window.addEventListener('offline', () => {
    browserOnline.value = false
  })
}

export function useNetwork() {
  return {
    isOnline: () => browserOnline.value && !offlineOverride.value,
    setManualOffline(value: boolean) {
      offlineOverride.value = value
    },
    manualOffline: offlineOverride,
    browserOnline,
  }
}
