<script lang="ts">
  import type { Revision } from './types';

  export let revisions: Revision[] = [];

  function fmt(value: unknown): string {
    if (Array.isArray(value)) return (value as string[]).map((t) => `#${t}`).join(' ');
    if (typeof value === 'boolean') return value ? '是' : '否';
    const text = String(value ?? '');
    return text.length > 60 ? text.slice(0, 60) + '…' : text;
  }

  const FIELD_LABELS: Record<string, string> = {
    content: '内容',
    tags: '标签',
    needsVerify: '待核实',
    verifyComment: '核实说明'
  };
</script>

<div class="history">
  {#if revisions.length === 0}
    <p class="empty">暂无修订记录。</p>
  {:else}
    <ol reversed>
      {#each [...revisions].reverse() as rev (rev.id)}
        <li>
          <div class="head">
            v{rev.version} · {new Date(rev.at).toLocaleString()} · 标签页 {rev.by.slice(-4)}
          </div>
          <ul>
            {#each rev.changes as change}
              <li>
                <strong>{FIELD_LABELS[change.field] ?? change.field}</strong>:
                <span class="from">{fmt(change.from)}</span>
                →
                <span class="to">{fmt(change.to)}</span>
              </li>
            {/each}
          </ul>
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  .history {
    border-top: 1px dashed #d9dee3;
    padding-top: 8px;
    font-size: 12px;
    max-height: 200px;
    overflow-y: auto;
  }
  .empty {
    color: #9aa5b1;
    margin: 4px 0;
  }
  ol {
    margin: 0;
    padding-left: 18px;
  }
  ul {
    margin: 4px 0 8px;
    padding-left: 14px;
  }
  .head {
    color: #374151;
    font-weight: 600;
  }
  .from {
    color: #b91c1c;
    text-decoration: line-through;
  }
  .to {
    color: #047857;
  }
</style>
