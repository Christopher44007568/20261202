<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    onClose,
    children
  }: {
    title: string;
    onClose: () => void;
    children: Snippet;
  } = $props();
</script>

<div
  class="modal-backdrop"
  role="presentation"
  onclick={(event) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  }}
  onkeydown={(event) => {
    if (event.key === 'Escape') {
      onClose();
    }
  }}
>
  <div class="modal" role="dialog" aria-modal="true" aria-label={title}>
    <h3>{title}</h3>
    {@render children()}
  </div>
</div>
