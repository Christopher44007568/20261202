<script setup lang="ts">
import { dismissToast, toasts } from '../store/store'
</script>

<template>
  <div class="toast-host" aria-live="polite">
    <TransitionGroup name="toast">
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="toast"
        :class="`toast-${toast.type}`"
        role="status"
      >
        <span class="toast-icon" aria-hidden="true">
          <svg v-if="toast.type === 'success'" viewBox="0 0 20 20" width="16" height="16">
            <path fill="currentColor" d="M8 13.2 4.8 10 3.6 11.2 8 15.6 16.4 7.2 15.2 6z" />
          </svg>
          <svg v-else-if="toast.type === 'error'" viewBox="0 0 20 20" width="16" height="16">
            <path fill="currentColor" d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm1 12H9v-2h2v2zm0-4H9V6h2v4z" />
          </svg>
          <svg v-else-if="toast.type === 'warning'" viewBox="0 0 20 20" width="16" height="16">
            <path fill="currentColor" d="M10 2 1.5 17h17L10 2zm0 5c.5 0 .9.4.9.9v4.2a.9.9 0 1 1-1.8 0V7.9c0-.5.4-.9.9-.9zm0 8.2a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z" />
          </svg>
          <svg v-else viewBox="0 0 20 20" width="16" height="16">
            <path fill="currentColor" d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm1 12H9v-6h2v6zm0-8H9V4h2v2z" />
          </svg>
        </span>
        <span class="toast-message">{{ toast.message }}</span>
        <button class="toast-close" type="button" aria-label="关闭提示" @click="dismissToast(toast.id)">×</button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-host {
  position: fixed;
  top: 72px;
  right: 20px;
  z-index: 2000;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(420px, calc(100vw - 32px));
  pointer-events: none;
}
.toast {
  pointer-events: auto;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #1c2748;
  color: #f2f5ff;
  box-shadow: var(--shadow-lg);
  font-size: 13px;
  line-height: 1.55;
  animation: toast-in 0.22s ease both;
  border-left: 4px solid #7c8aae;
}
.toast-success { border-left-color: #34d399; }
.toast-error { border-left-color: #f87171; }
.toast-warning { border-left-color: #fbbf24; }
.toast-info { border-left-color: #7aa2ff; }
.toast-icon { display: inline-flex; margin-top: 1px; opacity: 0.95; }
.toast-success .toast-icon { color: #34d399; }
.toast-error .toast-icon { color: #f87171; }
.toast-warning .toast-icon { color: #fbbf24; }
.toast-info .toast-icon { color: #7aa2ff; }
.toast-message { flex: 1; }
.toast-close {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.6);
  font-size: 18px;
  line-height: 1;
  padding: 0 2px;
}
.toast-close:hover { color: #fff; }
.toast-enter-active,
.toast-leave-active { transition: all 0.22s ease; }
.toast-enter-from { opacity: 0; transform: translateX(24px); }
.toast-leave-to { opacity: 0; transform: translateX(24px); }
</style>
