<script lang="ts">
  import type { Issue } from '../lib/types';
  import { quizStore } from '../lib/store.svelte';

  let { errors, warnings }: { errors: Issue[]; warnings: Issue[] } = $props();
</script>

<aside class="panel">
  <h2>问题定位</h2>
  <p class="hint">点击条目可滚动并高亮对应卡片 / 分组</p>

  <div class="counts">
    <span class="chip error">{errors.length} 个错误</span>
    <span class="chip warning">{warnings.length} 个警告</span>
  </div>

  {#if errors.length === 0 && warnings.length === 0}
    <div class="empty">校验通过，可以进入学员预览</div>
  {/if}

  {#each errors as issue (issue.id)}
    <button class="issue error" onclick={() => quizStore.locate(issue)}>
      <span class="dot error"></span>
      <span>{issue.message}</span>
    </button>
  {/each}
  {#each warnings as issue (issue.id)}
    <button class="issue warning" onclick={() => quizStore.locate(issue)}>
      <span class="dot warning"></span>
      <span>{issue.message}</span>
    </button>
  {/each}
</aside>

<style>
  .panel {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 16px;
    position: sticky;
    top: 16px;
    max-height: calc(100vh - 40px);
    overflow: auto;
  }
  h2 {
    margin: 0 0 4px;
    font-size: 16px;
  }
  .hint {
    font-size: 12px;
    color: var(--muted);
    margin: 0 0 12px;
  }
  .counts {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
  }
  .chip {
    font-size: 12px;
    padding: 3px 10px;
    border-radius: 999px;
  }
  .chip.error {
    background: var(--danger-soft);
    color: var(--danger);
  }
  .chip.warning {
    background: var(--warning-soft);
    color: var(--warning);
  }
  .issue {
    width: 100%;
    display: flex;
    align-items: flex-start;
    gap: 8px;
    text-align: left;
    margin-bottom: 8px;
    padding: 9px 10px;
    font-size: 13px;
    line-height: 1.45;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-top: 5px;
    flex: none;
  }
  .dot.error {
    background: var(--danger);
  }
  .dot.warning {
    background: var(--warning);
  }
  .empty {
    font-size: 13px;
    color: var(--success);
    background: var(--success-soft);
    border-radius: 8px;
    padding: 12px;
  }
</style>
