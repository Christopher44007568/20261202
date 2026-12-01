<script lang="ts">
  import { conflicts, resolveConflict } from './store';

  const LABEL: Record<string, string> = { approved: '通过', returned: '退回' };

  function fmt(at: number) {
    return new Date(at).toLocaleTimeString();
  }
</script>

{#if $conflicts.length > 0}
  <div class="conflicts">
    <h3>⚠ 检测到 {$conflicts.length} 个跨标签页冲突</h3>
    {#each $conflicts as c (c.itemId)}
      <div class="conflict">
        <span class="id">{c.itemId}</span>
        <span>本标签页：{LABEL[c.local.status]}（{fmt(c.local.at)}）</span>
        <span>另一标签页：{LABEL[c.remote.status]}（{fmt(c.remote.at)}）</span>
        <button on:click={() => resolveConflict(c.itemId, 'mine')}>保留我的</button>
        <button on:click={() => resolveConflict(c.itemId, 'theirs')}>接受对方</button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .conflicts {
    border: 1px solid #d29922;
    background: #2d2307;
    border-radius: 6px;
    padding: 8px 12px;
  }
  h3 { margin: 0 0 6px; font-size: 0.95em; color: #d29922; }
  .conflict {
    display: flex;
    gap: 10px;
    align-items: center;
    padding: 4px 0;
    flex-wrap: wrap;
  }
  .id { font-family: monospace; color: #8b949e; }
</style>
