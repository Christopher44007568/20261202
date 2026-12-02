<script setup lang="ts">
import AppIcon from './AppIcon.vue'

withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    width?: string
  }>(),
  { subtitle: '', width: '690px' },
)

const emit = defineEmits<{
  close: []
}>()
</script>

<template>
  <Teleport to="body">
    <div class="modal-backdrop" @click.self="emit('close')">
      <section
        class="modal-card"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        :style="{ width }"
      >
        <header class="modal-head">
          <div>
            <h2>{{ title }}</h2>
            <p v-if="subtitle">{{ subtitle }}</p>
          </div>
          <button type="button" class="modal-close" aria-label="关闭" @click="emit('close')">
            <AppIcon name="x" :size="18" />
          </button>
        </header>
        <div class="modal-body">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="modal-foot">
          <slot name="footer" />
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  z-index: 120;
  inset: 0;
  display: grid;
  padding: 24px;
  overflow-y: auto;
  place-items: center;
  background: rgba(18, 22, 49, 0.38);
  backdrop-filter: blur(3px);
  animation: modal-fade 0.16s ease;
}

.modal-card {
  max-width: 100%;
  max-height: calc(100vh - 48px);
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 28px 75px rgba(21, 27, 57, 0.27);
  animation: modal-rise 0.2s ease;
}

.modal-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 20px 23px 16px;
  border-bottom: 1px solid #e9ecf2;
  background:
    radial-gradient(circle at 96% 0%, rgba(102, 88, 230, 0.09), transparent 38%),
    #fff;
}

.modal-head h2 {
  color: #292e44;
  font-size: 18px;
  font-weight: 730;
}

.modal-head p {
  margin-top: 4px;
  color: #8d96aa;
  font-size: 10px;
  line-height: 1.5;
}

.modal-close {
  display: grid;
  width: 32px;
  height: 32px;
  margin-left: auto;
  border: 1px solid #e5e8ef;
  border-radius: 8px;
  color: #80899b;
  background: #fff;
  place-items: center;
}

.modal-close:hover {
  color: #343c53;
  background: #f7f8fb;
}

.modal-body {
  max-height: calc(100vh - 200px);
  padding: 19px 23px;
  overflow-y: auto;
}

.modal-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 13px 23px;
  border-top: 1px solid #e8ebf1;
  background: #fafbfd;
}

@keyframes modal-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes modal-rise {
  from { opacity: 0; transform: translateY(9px) scale(0.99); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@media (max-width: 600px) {
  .modal-backdrop {
    padding: 10px;
    place-items: start center;
  }

  .modal-body {
    padding: 15px;
  }
}
</style>
