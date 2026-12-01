<script>
  import { studio } from '../lib/studio.svelte.js';
</script>

<div class="toast-layer">
  {#each studio.toasts as toast (toast.id)}
    <div class="toast" class:error={toast.tone === 'error'}>
      <span class="mark">{toast.tone === 'error' ? '⛔' : '✓'}</span>
      <span>{toast.message}</span>
    </div>
  {/each}
</div>

<style>
  .toast-layer {
    position: fixed;
    right: 24px;
    bottom: 28px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    z-index: 50;
    max-width: 380px;
  }
  .toast {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 12px 16px;
    border-radius: 12px;
    background: rgba(18, 28, 48, 0.96);
    border: 1px solid rgba(70, 201, 143, 0.45);
    box-shadow: var(--shadow);
    color: var(--text);
    font-size: 12px;
    line-height: 1.6;
    animation: slide-in 0.22s ease;
  }
  .toast.error {
    border-color: rgba(239, 107, 107, 0.55);
  }
  .mark {
    color: var(--green);
  }
  .toast.error .mark {
    color: var(--red);
  }
  @keyframes slide-in {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
</style>
