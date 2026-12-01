<script lang="ts">
  import { counts, filter, setFilter, batchDecide, undo, undoStack, setNotice } from './store';
  import type { FilterKey } from './types';

  const TABS: { key: FilterKey; label: string }[] = [
    { key: 'pending', label: '待处理' },
    { key: 'approved', label: '已通过' },
    { key: 'returned', label: '已退回' },
    { key: 'all', label: '全部' },
    { key: 'orphaned', label: '孤立清单' },
  ];

  function batch(status: 'approved' | 'returned') {
    const n = batchDecide(status);
    setNotice(n > 0 ? `已批量${status === 'approved' ? '通过' : '退回'} ${n} 项（可按 U 撤销）` : '当前筛选下没有待处理项');
  }

  function doUndo() {
    const entry = undo();
    setNotice(entry ? `已撤销：${entry.label}` : '没有可撤销的批量操作');
  }
</script>

<div class="filterbar">
  <div class="tabs">
    {#each TABS as tab}
      <button
        class:active={$filter === tab.key}
        on:click={() => setFilter(tab.key)}
      >
        {tab.label} <span class="count">{$counts[tab.key]}</span>
      </button>
    {/each}
  </div>
  <div class="actions">
    <button on:click={() => batch('approved')}>批量通过</button>
    <button on:click={() => batch('returned')}>批量退回</button>
    <button disabled={$undoStack.length === 0} on:click={doUndo}>
      撤销 ({$undoStack.length})
    </button>
  </div>
</div>

<style>
  .filterbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
    flex-wrap: wrap;
  }
  .tabs { display: flex; gap: 4px; flex-wrap: wrap; }
  .tabs button.active {
    background: #1f6feb;
    color: #fff;
    border-color: #1f6feb;
  }
  .count { opacity: 0.7; font-size: 0.85em; margin-left: 2px; }
  .actions { display: flex; gap: 4px; }
</style>
