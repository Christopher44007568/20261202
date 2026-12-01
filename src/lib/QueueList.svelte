<script lang="ts">
  import { filteredItems, cursorId, setCursor, openDetail, statusOf } from './store';
  import { tick } from 'svelte';

  let listEl: HTMLDivElement | null = null;

  $: $cursorId, scrollToCursor();

  async function scrollToCursor() {
    await tick();
    listEl?.querySelector('.row.cursor')?.scrollIntoView({ block: 'nearest' });
  }

  const STATUS_LABEL: Record<string, string> = {
    pending: '待处理',
    approved: '通过',
    returned: '退回',
  };
</script>

<div class="queue" bind:this={listEl}>
  {#each $filteredItems as item (item.id)}
    <div
      class="row"
      class:cursor={$cursorId === item.id}
      class:drifted={item.anchor.drifted}
      role="button"
      tabindex="-1"
      on:click={() => setCursor(item.id)}
      on:keydown={(e) => e.key === 'Enter' && openDetail(item.id)}
      on:dblclick={() => openDetail(item.id)}
    >
      <span class="seq">#{item.seq}</span>
      <span class="title">{item.title}</span>
      <span class="doc">{item.docId}</span>
      {#if item.anchor.drifted}<span class="badge warn">锚点漂移</span>{/if}
      {#if item.orphaned}<span class="badge danger">孤立</span>{/if}
      {#if item.refs.length > 0}<span class="badge">引用×{item.refs.length}</span>{/if}
      {#if item.annotations.length > 0}<span class="badge">批注×{item.annotations.length}</span>{/if}
      <span class="status status-{statusOf(item)}">{STATUS_LABEL[statusOf(item)]}</span>
    </div>
  {/each}
  {#if $filteredItems.length === 0}
    <div class="empty">当前筛选下没有审校项</div>
  {/if}
</div>

<style>
  .queue {
    flex: 1;
    overflow-y: auto;
    border: 1px solid #30363d;
    border-radius: 6px;
    min-height: 200px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 10px;
    border-bottom: 1px solid #21262d;
    cursor: default;
    user-select: none;
    white-space: nowrap;
  }
  .row.cursor { background: #1f3a5f; }
  .row.drifted .title { color: #d29922; }
  .seq { color: #8b949e; width: 60px; }
  .title { flex: 1; overflow: hidden; text-overflow: ellipsis; }
  .doc { color: #8b949e; font-size: 0.85em; }
  .badge {
    font-size: 0.75em;
    border: 1px solid #30363d;
    border-radius: 10px;
    padding: 0 6px;
    color: #8b949e;
  }
  .badge.warn { color: #d29922; border-color: #d29922; }
  .badge.danger { color: #f85149; border-color: #f85149; }
  .status { font-size: 0.8em; width: 48px; text-align: right; }
  .status-approved { color: #3fb950; }
  .status-returned { color: #f85149; }
  .status-pending { color: #8b949e; }
  .empty { padding: 24px; text-align: center; color: #8b949e; }
</style>
