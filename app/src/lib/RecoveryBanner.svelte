<script lang="ts">
  import type { DraftMirror } from './types';
  import { recoverOrphan, discardOrphan } from './store';

  export let mirrors: DraftMirror[] = [];

  function dirtyCount(mirror: DraftMirror): number {
    return Object.values(mirror.drafts).filter((d) => d.dirty).length;
  }
</script>

{#if mirrors.length > 0}
  <div class="banner">
    {#each mirrors as mirror (mirror.tabId)}
      <div class="row">
        <span>
          检测到标签页 {mirror.tabLabel} 异常关闭，留有 {dirtyCount(mirror)} 条未提交草稿
          （最后活动 {new Date(mirror.heartbeat).toLocaleTimeString()}）。
        </span>
        <button class="recover" on:click={() => recoverOrphan(mirror)}>恢复到本标签页</button>
        <button on:click={() => discardOrphan(mirror)}>丢弃</button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .banner {
    background: #fffbeb;
    border-bottom: 1px solid #f59e0b;
    padding: 8px 16px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
  }
  .row span {
    flex: 1;
  }
  .recover {
    background: #b45309;
    color: #fff;
    border: none;
    border-radius: 6px;
    padding: 4px 10px;
    cursor: pointer;
  }
</style>
