<script>
  import { view, ui, actions } from './graphStore.js';
  import { computeLayout } from './layout.js';

  $: layout = computeLayout($view);
  $: posOf = (id) => layout.positions.get(id);

  function edgePath(e) {
    const a = posOf(e.from);
    const b = posOf(e.to);
    if (!a || !b) return '';
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const bend = Math.abs(dx) > 1 ? 0.18 : 0.35;
    const mx = (a.x + b.x) / 2 - dy * bend;
    const my = (a.y + b.y) / 2 + dx * bend;
    return `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
  }

  function shortTitle(p) {
    return p.title.length > 22 ? `${p.title.slice(0, 22)}…` : p.title;
  }
</script>

<svg
  class="graph"
  viewBox="0 0 {layout.width} {layout.height}"
  role="img"
  aria-label="引用簇网络图"
>
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5"
      markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 9 5 L 0 9 z" fill="#8a93a6" />
    </marker>
    <marker id="arrow-unsourced" viewBox="0 0 10 10" refX="9" refY="5"
      markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 9 5 L 0 9 z" fill="#d98c8c" />
    </marker>
  </defs>

  {#each layout.columns as topic, i (topic.id)}
    {@const x = 120 + i * 320}
    <text class="topic-label" x={x} y={34} text-anchor="middle" fill={topic.color}>
      {topic.label}
    </text>
  {/each}

  {#each $view.edges as e (e.id)}
    <path
      class="edge"
      class:unsourced={!e.sourced}
      d={edgePath(e)}
      marker-end={e.sourced ? 'url(#arrow)' : 'url(#arrow-unsourced)'}
    >
      <title>{e.from} 引用 {e.to}{e.sourced ? '' : '（无来源）'}</title>
    </path>
  {/each}

  {#each $view.papers as p (p.id)}
    {@const pos = posOf(p.id)}
    {@const topic = $view.topics.find((t) => t.id === p.topicId)}
    {@const expanded = $ui.expanded.has(p.id)}
    <g
      class="node"
      class:selected={$ui.selectedId === p.id}
      class:merge-picked={$ui.mergeSelection.has(p.id)}
      transform="translate({pos.x}, {pos.y})"
    >
      <circle
        r={expanded ? 16 : 11}
        fill={topic?.color ?? '#999'}
        stroke={$ui.selectedId === p.id ? '#1d2733' : '#fff'}
        stroke-width={$ui.selectedId === p.id ? 3 : 1.5}
        on:click={() => actions.select(p.id)}
        on:dblclick={() => actions.toggleExpand(p.id)}
        role="button"
        tabindex="0"
        aria-label={p.title}
        on:keydown={(ev) => ev.key === 'Enter' && actions.select(p.id)}
      />
      {#if $ui.mergeSelection.has(p.id)}
        <text class="merge-badge" x="10" y="-10">⇄</text>
      {/if}
      {#if expanded}
        <text class="node-title" y="30" text-anchor="middle">{p.title}</text>
        <text class="node-meta" y="46" text-anchor="middle">
          {p.authors} · {p.year} · 来源: {p.source ?? '无'}
        </text>
        {#if p.mergedFrom?.length}
          <text class="node-meta merged" y="60" text-anchor="middle">
            已合并 {p.mergedFrom.length} 条重复
          </text>
        {/if}
      {:else}
        <text class="node-title" y="26" text-anchor="middle">{shortTitle(p)}</text>
      {/if}
      <g class="node-actions" transform="translate(14, -22)">
        <g role="button" tabindex="-1" aria-label="展开/收起"
          on:click|stopPropagation={() => actions.toggleExpand(p.id)}
          on:keydown|stopPropagation={(ev) => ev.key === 'Enter' && actions.toggleExpand(p.id)}>
          <circle r="9" class="action-btn" />
          <text y="3.5" text-anchor="middle" class="action-icon">{expanded ? '−' : '+'}</text>
        </g>
        <g role="button" tabindex="-1" aria-label="加入合并集" transform="translate(0, 20)"
          on:click|stopPropagation={() => actions.toggleMergeSelect(p.id)}
          on:keydown|stopPropagation={(ev) => ev.key === 'Enter' && actions.toggleMergeSelect(p.id)}>
          <circle r="9" class="action-btn merge" />
          <text y="3.5" text-anchor="middle" class="action-icon">⇄</text>
        </g>
      </g>
    </g>
  {/each}
</svg>

<style>
  .graph {
    width: 100%;
    height: 100%;
    background: #f7f8fa;
    border-radius: 10px;
  }
  .topic-label { font-size: 15px; font-weight: 700; }
  .edge {
    fill: none;
    stroke: #8a93a6;
    stroke-width: 1.6;
    opacity: 0.85;
  }
  .edge.unsourced {
    stroke: #d98c8c;
    stroke-dasharray: 5 4;
  }
  .node { transition: transform 0.25s ease; }
  .node circle { cursor: pointer; }
  .node-title { font-size: 11.5px; fill: #26303c; pointer-events: none; }
  .node-meta { font-size: 10px; fill: #6b7482; pointer-events: none; }
  .node-meta.merged { fill: #8a5cf6; }
  .merge-badge { font-size: 13px; fill: #8a5cf6; pointer-events: none; }
  .node-actions { opacity: 0; transition: opacity 0.15s; }
  .node:hover .node-actions, .node.selected .node-actions { opacity: 1; }
  .action-btn { fill: #fff; stroke: #9aa3b2; stroke-width: 1; cursor: pointer; }
  .action-btn.merge { stroke: #8a5cf6; }
  .action-icon { font-size: 11px; fill: #4a5462; cursor: pointer; user-select: none; }
</style>
