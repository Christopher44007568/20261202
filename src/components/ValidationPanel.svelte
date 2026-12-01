<script>
  import { studio } from '../lib/studio.svelte.js';

  const tabs = [
    { key: 'all', label: '全部' },
    { key: 'uncovered', label: '未覆盖' },
    { key: 'duplicate', label: '重复优先级' },
    { key: 'unreachable', label: '不可达' }
  ];

  const counts = $derived(studio.validation.counts);
  const visibleIssues = $derived(
    studio.filter === 'all'
      ? studio.validation.issues
      : studio.validation.issues.filter((issue) => issue.category === studio.filter)
  );

  const toneIcon = {
    error: '⛔',
    warning: '⚠',
    info: 'ℹ'
  };

  function tabCount(key) {
    if (key === 'all') return counts.all;
    return counts[key] ?? 0;
  }
</script>

<section class="panel block">
  <div class="head">
    <div>
      <div class="en">VALIDATION</div>
      <h3>配置诊断</h3>
    </div>
    {#if counts.all === 0}
      <span class="badge badge-green">ALL CLEAR</span>
    {:else}
      <span class="badge badge-accent">{counts.all} ISSUES</span>
    {/if}
  </div>

  <div class="tabs">
    {#each tabs as tab (tab.key)}
      <button
        class="tab"
        class:on={studio.filter === tab.key}
        onclick={() => (studio.filter = tab.key)}
      >
        {tab.label}
        <span class="tab-count">{tabCount(tab.key)}</span>
      </button>
    {/each}
  </div>

  <div class="issue-list">
    {#each visibleIssues as issue (issue.id)}
      <button
        class="issue"
        class:error={issue.severity === 'error'}
        class:warning={issue.severity === 'warning'}
        onclick={() => issue.nodeId && studio.select(issue.nodeId)}
      >
        <span class="tone">{toneIcon[issue.severity]}</span>
        <div>
          <strong>{issue.title}</strong>
          <p>{issue.detail}</p>
        </div>
      </button>
    {/each}
    {#if visibleIssues.length === 0}
      <div class="clear">
        <span class="check">✓</span>
        <div>
          <strong>
            {studio.filter === 'all' ? '三项检查均已通过' : '该类别没有问题'}
          </strong>
          <p>取值覆盖完整，没有重复优先级或不可达节点。</p>
        </div>
      </div>
    {/if}
  </div>
</section>

<style>
  .block {
    padding: 16px;
  }
  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    margin-bottom: 12px;
  }
  .en {
    font-size: 10px;
    letter-spacing: 2px;
    color: var(--text-faint);
  }
  h3 {
    margin: 4px 0 0;
    font-size: 16px;
  }
  .tabs {
    display: flex;
    gap: 6px;
    margin-bottom: 12px;
  }
  .tab {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 7px 4px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg-card);
    color: var(--text-faint);
    font-size: 11px;
  }
  .tab.on {
    color: var(--accent);
    border-color: rgba(240, 180, 90, 0.5);
    background: var(--accent-soft);
  }
  .tab-count {
    font-weight: 700;
  }
  .issue-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .issue {
    display: flex;
    gap: 10px;
    text-align: left;
    padding: 10px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg-card);
  }
  .issue.error {
    border-color: rgba(239, 107, 107, 0.45);
    background: rgba(239, 107, 107, 0.07);
  }
  .issue.warning {
    border-color: rgba(240, 180, 90, 0.4);
    background: rgba(240, 180, 90, 0.07);
  }
  .tone {
    flex-shrink: 0;
  }
  .issue strong {
    font-size: 12px;
    line-height: 1.5;
  }
  .issue p {
    margin: 4px 0 0;
    font-size: 11px;
    color: var(--text-dim);
    line-height: 1.6;
  }
  .clear {
    display: flex;
    gap: 10px;
    padding: 14px 10px;
    border-radius: 10px;
    border: 1px solid rgba(70, 201, 143, 0.35);
    background: rgba(70, 201, 143, 0.07);
  }
  .check {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: rgba(70, 201, 143, 0.18);
    color: var(--green);
    flex-shrink: 0;
  }
  .clear strong {
    font-size: 12px;
  }
  .clear p {
    margin: 4px 0 0;
    font-size: 11px;
    color: var(--text-faint);
  }
</style>
