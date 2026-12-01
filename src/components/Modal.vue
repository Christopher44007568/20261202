<script setup lang="ts">
import { watch, onBeforeUnmount } from 'vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    width?: string
    closable?: boolean
  }>(),
  { width: '720px', closable: true }
)

const emit = defineEmits<{ (event: 'close'): void }>()

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.closable) emit('close')
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      window.addEventListener('keydown', onKeydown)
      document.body.style.overflow = 'hidden'
    } else {
      window.removeEventListener('keydown', onKeydown)
      document.body.style.overflow = ''
    }
  }
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="open" class="modal-overlay" @click.self="closable && emit('close')">
        <div class="modal-panel card" :style="{ maxWidth: width }" role="dialog" aria-modal="true" :aria-label="title">
          <header class="modal-header">
            <h2>{{ title }}</h2>
            <button v-if="closable" type="button" class="modal-close" aria-label="关闭" @click="emit('close')">
              <svg viewBox="0 0 20 20" width="18" height="18"><path fill="currentColor" d="M10 8.6 15.3 3.3 16.7 4.7 11.4 10l5.3 5.3-1.4 1.4L10 11.4l-5.3 5.3-1.4-1.4L8.6 10 3.3 4.7l1.4-1.4z"/></svg>
            </button>
          </header>
          <div class="modal-body">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="modal-footer">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 48px 20px;
  overflow-y: auto;
  backdrop-filter: blur(2px);
}
.modal-panel {
  width: 100%;
  max-height: calc(100vh - 96px);
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  overflow: hidden;
}
.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 22px;
  border-bottom: 1px solid var(--line);
  background: linear-gradient(180deg, #fbfcff, #f4f6fc);
}
.modal-header h2 {
  font-size: 16.5px;
  font-weight: 700;
  color: var(--ink-900);
}
.modal-close {
  border: none;
  background: transparent;
  color: var(--ink-500);
  border-radius: 8px;
  padding: 6px;
  display: inline-flex;
}
.modal-close:hover { background: var(--line); color: var(--ink-900); }
.modal-body {
  padding: 20px 22px;
  overflow-y: auto;
}
.modal-footer {
  padding: 14px 22px;
  border-top: 1px solid var(--line);
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  background: #fafbfe;
}
.modal-enter-active, .modal-leave-active { transition: opacity 0.18s ease; }
.modal-enter-active .modal-panel, .modal-leave-active .modal-panel { transition: transform 0.2s ease; }
.modal-enter-from, .modal-leave-to { opacity: 0; }
.modal-enter-from .modal-panel, .modal-leave-to .modal-panel { transform: translateY(14px) scale(0.99); }
</style>
