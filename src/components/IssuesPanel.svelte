<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import { ZONE_BY_ID } from '../lib/catalog';

  function resubmit(): void {
    store.requestSubmit();
  }
</script>

{#if store.showIssues}
  <div class="issues-drawer" role="dialog" aria-modal="false" aria-label="提交前必须处理的问题"
    tabindex="-1" data-testid="issues-drawer">
    <header class="issues-head">
      <span style="font-size:18px;">🚫</span>
      <h3>最终提交被阻止：{store.issues.length} 项问题</h3>
      <span class="spacer"></span>
      <button type="button" class="icon-btn" aria-label="关闭问题列表" data-testid="issues-close"
        onclick={() => store.dismissIssues()}>×</button>
    </header>
    <div class="issues-list">
      {#each store.issues as issue (issue.zoneId + issue.itemId + issue.kind + issue.message)}
        <div class="issue-row" data-testid={`issue-row-${issue.itemId}`}>
          <span class="issue-zone-tag">{ZONE_BY_ID.get(issue.zoneId)?.code ?? issue.zoneId} 区</span>
          <span class="issue-message">{issue.message}</span>
          <button type="button" class="btn btn-secondary btn-sm"
            data-testid={`issue-locate-${issue.itemId}`}
            onclick={() => store.locateIssue(issue)}>前往处理</button>
        </div>
      {/each}
      {#if store.issues.length === 0}
        <div class="issue-row" style="background:var(--success-soft);">
          <span class="issue-message" style="color:#065f46;">所有必填项已满足，可以重新提交。</span>
          <button type="button" class="btn btn-primary btn-sm" onclick={resubmit}>重新提交</button>
        </div>
      {/if}
    </div>
    <div style="padding:10px 18px;border-top:1px solid #fecaca;display:flex;justify-content:flex-end;gap:8px;">
      <button type="button" class="btn btn-secondary btn-sm" onclick={() => store.dismissIssues()}>稍后处理</button>
      <button type="button" class="btn btn-primary btn-sm" data-testid="issues-resubmit" onclick={resubmit}>
        重新校验并提交
      </button>
    </div>
  </div>
{/if}
