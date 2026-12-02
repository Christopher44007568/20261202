<script setup lang="ts">
import type { ToastMessage } from '../types'
import AppIcon from './AppIcon.vue'

defineProps<{
  toasts: ToastMessage[]
}>()

const emit = defineEmits<{
  dismiss: [id: number]
}>()

const icons = {
  success: 'check',
  info: 'refresh',
  warning: 'warning',
  error: 'warning',
}
</script>

<template>
  <Teleport to="body">
    <div class="toast-stack" aria-live="polite">
      <TransitionGroup name="toast">
        <article
          v-for="toast in toasts"
          :key="toast.id"
          class="toast-item"
          :class="`toast-${toast.tone}`"
          :data-testid="`toast-${toast.tone}`"
        >
          <span class="toast-icon">
            <AppIcon :name="icons[toast.tone]" :size="17" />
          </span>
          <div>
            <strong>{{ toast.title }}</strong>
            <p v-if="toast.detail">{{ toast.detail }}</p>
          </div>
          <button type="button" aria-label="关闭提示" @click="emit('dismiss', toast.id)">
            <AppIcon name="x" :size="13" />
          </button>
        </article>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-stack {
  position: fixed;
  z-index: 200;
  right: 24px;
  bottom: 26px;
  display: grid;
  width: min(430px, calc(100vw - 32px));
  gap: 8px;
  pointer-events: none;
}

.toast-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 13px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  color: #f4fff9;
  background: linear-gradient(110deg, #146c5f, #0c8d75);
  box-shadow: 0 13px 34px rgba(19, 42, 45, 0.25);
  pointer-events: auto;
}

.toast-info {
  background: linear-gradient(110deg, #334aa0, #4d65c8);
}

.toast-warning {
  color: #fffaf0;
  background: linear-gradient(110deg, #a96b1d, #c88a2e);
}

.toast-error {
  background: linear-gradient(110deg, #9c3544, #c34b5a);
}

.toast-icon {
  display: grid;
  width: 27px;
  height: 27px;
  flex: 0 0 27px;
  place-items: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.15);
}

.toast-item div {
  display: grid;
  gap: 3px;
}

.toast-item strong {
  font-size: 11px;
  font-weight: 650;
}

.toast-item p {
  color: rgba(241, 255, 249, 0.76);
  font-size: 9px;
  line-height: 1.45;
}

.toast-item button {
  display: grid;
  width: 24px;
  height: 24px;
  margin-left: auto;
  border: 0;
  border-radius: 5px;
  color: rgba(255, 255, 255, 0.65);
  background: transparent;
  place-items: center;
}

.toast-item button:hover {
  background: rgba(255, 255, 255, 0.1);
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

@media (max-width: 600px) {
  .toast-stack {
    right: 16px;
    bottom: 16px;
  }
}
</style>
