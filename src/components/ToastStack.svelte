<script lang="ts">
  import { quizStore } from '../lib/store.svelte';
</script>

<div class="toasts" aria-live="polite">
  {#each quizStore.toasts as toast (toast.id)}
    <div class="toast {toast.kind}">{toast.text}</div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    right: 24px;
    bottom: 24px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    z-index: 50;
    max-width: 420px;
  }
  .toast {
    padding: 10px 14px;
    border-radius: 10px;
    background: var(--panel);
    box-shadow: var(--shadow);
    border-left: 4px solid var(--primary);
    font-size: 13px;
    line-height: 1.5;
  }
  .toast.error {
    border-left-color: var(--danger);
    background: var(--danger-soft);
  }
  .toast.success {
    border-left-color: var(--success);
    background: var(--success-soft);
  }
</style>
