<script>
  import { studio } from '../lib/studio.svelte.js';
  import { branchFlags } from '../lib/validation.js';
  import { findField } from '../lib/model.js';

  let { node, position } = $props();

  const isActive = $derived(studio.trace.activeNodeIds.includes(node.id));
  const isSelected = $derived(studio.selectedId === node.id);
  const issues = $derived(studio.validation.nodeIssueMap[node.id] ?? []);
  const hasError = $derived(issues.some((issue) => issue.severity === 'error'));
  const field = $derived(
    node.type === 'condition' ? findField(studio.model, node.fieldId) : null
  );
  const serial = $derived(
    Object.keys(studio.model.nodes)
      .filter((id) => studio.model.nodes[id].type === node.type)
      .indexOf(node.id) + 1
  );

  function branchActive(branch) {
    return studio.trace.activeEdges.some(
      (edge) => edge.from === node.id && edge.branchId === branch.id
    );
  }

  function defaultActive() {
    return studio.trace.activeEdges.some(
      (edge) => edge.from === node.id && edge.kind === 'default'
    );
  }
</script>

<div
  class="card"
  class:condition={node.type === 'condition'}
  class:leaf={node.type === 'leaf'}
  class:active={isActive}
  class:selected={isSelected}
  class:error={hasError}
  style:width={position.width}
  style:height={position.height}
  onclick={() => studio.select(node.id)}
  onkeydown={(event) => {
    if (event.key === 'Enter' || event.key === ' ') studio.select(node.id);
  }}
  role="button"
  tabindex="0"
>
  {#if node.type === 'condition'}
    <div class="card-head">
      <span class="type-label">CONDITION</span>
      <span class="serial">
        2.{String(serial).padStart(2, '0')}
      </span>
    </div>
    <div class="name-row">
      <strong>{node.name}</strong>
      {#if isActive}
        <span class="hit">● 命中</span>
      {/if}
      {#if hasError}
        <span class="error-dot" title={issues.map((item) => item.title).join('\n')}>!</span>
      {/if}
    </div>
    <div class="field-chip">
      <span class="f-mark">ƒ</span>
      {field?.name ?? '(失效字段)'}
    </div>
    <div class="rows">
      {#each node.branches as branch, index (branch.id)}
        {@const flags = branchFlags(studio.validation, node.id, branch.id)}
        <div
          class="row"
          class:row-active={branchActive(branch)}
          class:dup={flags.duplicate}
          class:dead={flags.unreachable}
        >
          <span class="priority">P{index + 1}</span>
          <span class="row-label">{branch.label}</span>
          <span class="row-values">{branch.values.join(' / ') || '—'}</span>
        </div>
      {/each}
      <div class="row default-row" class:row-active={defaultActive()}>
        <span class="default-mark">✦</span>
        <span class="row-label">默认分支</span>
        <span class="row-values">其余取值</span>
      </div>
    </div>
  {:else}
    <div class="card-head">
      <span class="type-label result">RESULT</span>
      <span class="serial">R.{String(serial).padStart(2, '0')}</span>
    </div>
    <div class="name-row leaf-name">
      <span class="play">▶</span>
      <strong>{node.name}</strong>
      {#if isActive}
        <span class="hit">✓ 命中</span>
      {/if}
    </div>
    <p class="desc">{node.description}</p>
    <div class="tags">
      {#each node.tags as tag (tag)}
        <span class="tag">{tag}</span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .card {
    width: 100%;
    height: 100%;
    border-radius: 14px;
    border: 1px solid var(--border-strong);
    background: linear-gradient(160deg, #16203a, #111829);
    padding: 14px 16px;
    cursor: pointer;
    overflow: hidden;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .card.selected {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px rgba(240, 180, 90, 0.5), var(--shadow);
  }
  .card.active {
    border-color: var(--accent);
    box-shadow: 0 0 24px rgba(240, 180, 90, 0.28);
  }
  .card.error {
    border-color: rgba(239, 107, 107, 0.65);
  }
  .card.leaf {
    border-left: 3px solid var(--green);
  }
  .card.condition {
    border-left: 3px solid var(--purple);
  }
  .card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .type-label {
    font-size: 10px;
    letter-spacing: 1.5px;
    color: var(--text-faint);
  }
  .type-label.result {
    color: rgba(70, 201, 143, 0.8);
  }
  .serial {
    font-size: 11px;
    color: var(--text-faint);
  }
  .name-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 10px 0 8px;
  }
  .name-row strong {
    font-size: 15px;
  }
  .leaf-name {
    gap: 8px;
  }
  .play {
    color: var(--green);
    font-size: 12px;
  }
  .hit {
    margin-left: auto;
    font-size: 10px;
    color: var(--accent);
    background: var(--accent-soft);
    border: 1px solid rgba(240, 180, 90, 0.4);
    padding: 2px 7px;
    border-radius: 999px;
  }
  .error-dot {
    margin-left: auto;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: rgba(239, 107, 107, 0.18);
    color: var(--red);
    font-weight: 700;
    font-size: 11px;
  }
  .field-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 8px;
    background: rgba(157, 123, 216, 0.14);
    border: 1px solid rgba(157, 123, 216, 0.3);
    color: var(--purple);
    font-size: 11px;
    font-weight: 600;
  }
  .f-mark {
    font-style: italic;
  }
  .rows {
    margin-top: 10px;
    display: flex;
    flex-direction: column;
  }
  .row {
    height: 46px;
    display: grid;
    grid-template-columns: 34px 1fr auto;
    align-items: center;
    gap: 8px;
    border-radius: 8px;
    padding: 0 8px;
    font-size: 12px;
    border: 1px solid transparent;
  }
  .row-active {
    background: rgba(240, 180, 90, 0.14);
    border-color: rgba(240, 180, 90, 0.45);
  }
  .row.dup .priority {
    color: var(--red);
  }
  .row.dead .row-label {
    color: var(--text-faint);
    text-decoration: line-through;
  }
  .priority {
    background: rgba(240, 180, 90, 0.16);
    color: var(--accent);
    border-radius: 6px;
    text-align: center;
    font-size: 11px;
    font-weight: 700;
    padding: 3px 0;
  }
  .row-label {
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .row-values {
    color: var(--text-faint);
    font-size: 11px;
    white-space: nowrap;
  }
  .default-row {
    color: var(--text-dim);
    border-style: dashed;
  }
  .default-mark {
    text-align: center;
    color: var(--text-faint);
  }
  .desc {
    margin: 6px 0 10px;
    color: var(--text-dim);
    font-size: 11px;
    line-height: 1.6;
  }
  .tags {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .tag {
    font-size: 10px;
    padding: 3px 8px;
    border-radius: 6px;
    background: rgba(74, 184, 213, 0.12);
    color: var(--cyan);
    border: 1px solid rgba(74, 184, 213, 0.3);
  }
</style>
