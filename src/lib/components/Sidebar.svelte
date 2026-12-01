<script>
  import { createEventDispatcher } from 'svelte';
  import Icon from './Icon.svelte';

  export let library;
  export let network;
  export let duplicates = [];
  export let filteredNodes = [];
  export let selectedIds = [];
  export let activeClusterId = null;
  export let filter = 'all';
  export let search = '';
  export let merges = [];
  export let history = [];

  const dispatch = createEventDispatcher();
  const palette = ['#d96f43', '#36786c', '#c29a34', '#5878a4', '#9b6c9f', '#728649', '#b75f76', '#4b8c98'];
  let tab = 'entries';

  $: selectedSet = new Set(selectedIds);
  $: duplicateNodeIds = new Set(
    duplicates.flatMap((group) =>
      group.entryIds.flatMap((entryId) =>
        network.nodes.filter((node) => node.entryIds.includes(entryId)).map((node) => node.id)
      )
    )
  );
  $: activeMergeNodes = merges
    .map((merge) => network.nodeMap.get(`merge:${merge.id}`))
    .filter(Boolean);

  const filters = [
    { id: 'all', label: '全部' },
    { id: 'uncited', label: '未引用' },
    { id: 'duplicates', label: '待合并' },
    { id: 'merged', label: '已合并' }
  ];

  function filterCount(id) {
    if (id === 'uncited') return network.uncitedNodes.length;
    if (id === 'duplicates') return duplicateNodeIds.size;
    if (id === 'merged') return network.metrics.mergedCount;
    return network.nodes.length;
  }

  function clusterColor(index) {
    return palette[index % palette.length];
  }

  function shortDate(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ''
      : new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit' }).format(date);
  }

  function nodeById(id) {
    return network.nodeMap.get(id);
  }
</script>

<div class="sidebar">
  <div class="sidebar-head">
    <div>
      <span class="eyebrow">LOCAL LIBRARY</span>
      <h2>文献工作台</h2>
    </div>
    <span class="count-badge">{network.nodes.length}</span>
  </div>

  <nav class="section-tabs" aria-label="文献工作台视图">
    <button class:active={tab === 'entries'} on:click={() => (tab = 'entries')}>
      <Icon name="book" size={15} />
      文献
    </button>
    <button class:active={tab === 'clusters'} on:click={() => (tab = 'clusters')}>
      <Icon name="cluster" size={15} />
      引用簇
      <span>{network.connectedClusters.length}</span>
    </button>
    <button class:active={tab === 'duplicates'} on:click={() => (tab = 'duplicates')}>
      <Icon name="merge" size={15} />
      合并
      {#if duplicates.length}<span class="alert-count">{duplicates.length}</span>{/if}
    </button>
  </nav>

  {#if tab === 'entries'}
    <div class="entries-view">
      <label class="search-box">
        <Icon name="search" size={16} />
        <input
          type="search"
          placeholder="搜索标题、作者或 DOI"
          aria-label="搜索文献"
          value={search}
          on:input={(event) => dispatch('search', { value: event.currentTarget.value })}
        />
        {#if search}
          <button
            class="search-clear"
            aria-label="清除搜索"
            on:click={() => dispatch('search', { value: '' })}
          >
            <Icon name="close" size={13} />
          </button>
        {/if}
      </label>

      <div class="filter-row" aria-label="筛选文献">
        {#each filters as item}
          <button
            class:active={filter === item.id}
            on:click={() => dispatch('filter', { value: item.id })}
          >
            {item.label}
            <span>{filterCount(item.id)}</span>
          </button>
        {/each}
      </div>

      {#if activeClusterId}
        <button class="cluster-filter-note" on:click={() => dispatch('cluster', { id: null })}>
          <span class="color-dot" style={`--dot:${clusterColor(network.clusters.find((c) => c.id === activeClusterId)?.index ?? 0)}`}></span>
          正在查看单个引用簇
          <Icon name="close" size={13} />
        </button>
      {/if}

      <div class="list-heading">
        <span>{filteredNodes.length} 条结果</span>
        <span class="hint"><kbd>Shift</kbd> 多选</span>
      </div>

      <div class="entry-list">
        {#each filteredNodes as node (node.id)}
          <button
            class:selected={selectedSet.has(node.id)}
            class:uncited={node.uncited}
            class="entry-row"
            on:click={(event) => dispatch('select', { id: node.id, event })}
          >
            <span
              class="entry-color"
              style={`--dot:${clusterColor(network.clusters.find((c) => c.id === node.clusterId)?.index ?? 0)}`}
            >
              {node.uncited ? '○' : node.isMerged ? `×${node.rawCount}` : ''}
            </span>
            <span class="entry-copy">
              <span class="entry-title">{node.title}</span>
              <span class="entry-meta">
                {node.authors[0] ?? '佚名'} · {node.year}
                {#if node.isMerged}<em>已合并</em>{/if}
                {#if node.uncited}<em class="uncited-tag">未被引用</em>{/if}
              </span>
            </span>
            <span class="entry-degree" title={`被引用 ${node.inDegree} 次`}>{node.inDegree}</span>
          </button>
        {:else}
          <div class="empty-list">
            <Icon name="search" size={22} />
            <strong>没有匹配的文献</strong>
            <span>试试清除搜索或切换筛选条件。</span>
          </div>
        {/each}
      </div>
    </div>
  {:else if tab === 'clusters'}
    <div class="tab-scroll">
      <p class="tab-intro">
        通过引用关系连通的文献会被归入同一引用簇。点击簇可在网络中聚焦。
      </p>
      <div class="cluster-list">
        {#each network.connectedClusters as cluster}
          <button
            class:active={activeClusterId === cluster.id}
            class="cluster-card"
            on:click={() => dispatch('cluster', { id: activeClusterId === cluster.id ? null : cluster.id })}
          >
            <span class="cluster-top">
              <span class="cluster-swatch" style={`--dot:${clusterColor(cluster.index)}`}>
                <Icon name="cluster" size={16} />
              </span>
              <span>
                <strong>引用簇 {cluster.index + 1}</strong>
                <small>{cluster.size} 篇文献 · {cluster.edgeCount} 条边</small>
              </span>
              <Icon name="chevron" size={15} />
            </span>
            <span class="cluster-preview">
              {#each cluster.nodeIds.slice(0, 3) as nodeId}
                <span>{nodeById(nodeId)?.title}</span>
              {/each}
            </span>
            <span class="cluster-footer">
              <span>{cluster.uncitedCount} 篇未被引用</span>
              <span class="mini-bar"><i style={`width:${Math.max(8, Math.round(((cluster.size - cluster.uncitedCount) / cluster.size) * 100))}%`}></i></span>
            </span>
          </button>
        {/each}
        {#if !network.connectedClusters.length}
          <div class="empty-list">
            <Icon name="cluster" size={22} />
            <strong>还没有引用簇</strong>
            <span>当文献之间存在引用边时会自动形成。</span>
          </div>
        {/if}
      </div>

      {#if network.clusters.some((cluster) => cluster.isolated)}
        <div class="isolated-block">
          <div class="block-heading">
            <span><Icon name="uncited" size={15} /> 孤立文献</span>
            <span>{network.clusters.filter((cluster) => cluster.isolated).length}</span>
          </div>
          {#each network.clusters.filter((cluster) => cluster.isolated) as cluster}
            {@const node = nodeById(cluster.nodeIds[0])}
            {#if node}
              <button class="isolated-row" on:click={(event) => dispatch('select', { id: node.id, event })}>
                <span class="color-dot" style={`--dot:${clusterColor(cluster.index)}`}></span>
                <span>{node.title}</span>
                <Icon name="chevron" size={13} />
              </button>
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  {:else}
    <div class="tab-scroll">
      <p class="tab-intro">
        DOI 或标题高度一致的记录会列为候选。合并不会改写原始引文，仅收起重复节点。
      </p>

      <div class="block-heading">
        <span><Icon name="sparkle" size={15} /> 重复候选</span>
        <span>{duplicates.length}</span>
      </div>

      {#if duplicates.length}
        <div class="duplicate-list">
          {#each duplicates as duplicate}
            <article class="duplicate-card">
              <div class="duplicate-meta">
                <span class="confidence">{Math.round(duplicate.confidence * 100)}%</span>
                <span>{duplicate.reason}</span>
              </div>
              <strong>{duplicate.title}</strong>
              <div class="duplicate-records">
                {#each duplicate.entries.slice(0, 3) as entry}
                  <span>{entry.authorText || '佚名'} · {entry.year || '—'}</span>
                {/each}
                {#if duplicate.entries.length > 3}
                  <span>+{duplicate.entries.length - 3}</span>
                {/if}
              </div>
              <button
                class="merge-button"
                on:click={() => dispatch('mergeDuplicate', { duplicate })}
              >
                <Icon name="merge" size={14} />
                合并为一条
              </button>
            </article>
          {/each}
        </div>
      {:else}
        <div class="all-clear">
          <span class="clear-icon"><Icon name="check" size={18} /></span>
          <strong>没有待处理的重复项</strong>
          <span>当前文献库中的重复记录均已合并。</span>
        </div>
      {/if}

      <div class="block-heading merge-heading">
        <span><Icon name="layers" size={15} /> 合并记录</span>
        <span>{activeMergeNodes.length}</span>
      </div>
      {#if activeMergeNodes.length}
        <div class="merge-history">
          {#each activeMergeNodes as node}
            <div class="merge-record">
              <span class="merge-record-icon">×{node.rawCount}</span>
              <span class="merge-record-copy">
                <strong>{node.title}</strong>
                <small>{node.entryIds.length} 条记录 · {shortDate(node.createdAt)}</small>
              </span>
              <button
                title="拆分这组合并"
                aria-label={`拆分 ${node.title}`}
                on:click={() => dispatch('split', { nodeId: node.id })}
              >
                <Icon name="split" size={15} />
              </button>
            </div>
          {/each}
        </div>
      {:else}
        <p class="quiet-note">还没有合并记录。</p>
      {/if}

      {#if history.length}
        <div class="activity">
          <span class="activity-label">最近操作</span>
          {#each history.slice(0, 4) as event}
            <div class="activity-row">
              <span class="activity-dot"></span>
              <span>
                <strong>{event.summary}</strong>
                <small>{event.detail}</small>
              </span>
              <time>{shortDate(event.createdAt)}</time>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}

  <div class="sidebar-footer">
    <span class="local-dot"></span>
    数据保存在此浏览器
    <span>{library.entries.length} 原始记录</span>
  </div>
</div>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    background: #fcfaf5;
  }

  .sidebar-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding: 18px 18px 13px;
  }

  .eyebrow {
    display: block;
    margin-bottom: 4px;
    color: #a09a8e;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 8px;
    font-weight: 650;
    letter-spacing: 0.16em;
  }

  h2 {
    margin: 0;
    color: #242c27;
    font-family: 'Fraunces', Georgia, serif;
    font-size: 20px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }

  .count-badge {
    display: grid;
    place-items: center;
    min-width: 27px;
    height: 23px;
    padding: 0 7px;
    border: 1px solid #ded8ca;
    border-radius: 7px;
    background: #f4f0e6;
    color: #5f665f;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 10px;
    font-weight: 650;
  }

  .section-tabs {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 3px;
    margin: 0 14px 10px;
    padding: 3px;
    border: 1px solid #e3ded2;
    border-radius: 10px;
    background: #f4f0e7;
  }

  .section-tabs button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    height: 31px;
    padding: 0 3px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: #7a7e76;
    font: inherit;
    font-size: 10px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }

  .section-tabs button:hover {
    color: #343c37;
  }

  .section-tabs button.active {
    background: #fffdf8;
    color: #28302b;
    box-shadow: 0 1px 4px rgba(39, 47, 42, 0.1);
  }

  .section-tabs button > span {
    min-width: 14px;
    padding: 1px 3px;
    border-radius: 5px;
    background: #e8e3d8;
    color: #787d75;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 8px;
  }

  .section-tabs .alert-count {
    background: #f5ddd1;
    color: #a54f2d;
  }

  .entries-view,
  .tab-scroll {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
  }

  .entries-view {
    padding: 0 12px;
  }

  .search-box {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 36px;
    padding: 0 10px;
    border: 1px solid #ddd7c9;
    border-radius: 9px;
    background: #fffdf8;
    color: #8b8e86;
    transition: border-color 150ms ease, box-shadow 150ms ease;
  }

  .search-box:focus-within {
    border-color: #9e9b8e;
    box-shadow: 0 0 0 3px rgba(63, 92, 78, 0.08);
  }

  .search-box input {
    width: 100%;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: #2b332e;
    font: inherit;
    font-size: 11px;
  }

  .search-box input::placeholder {
    color: #a3a196;
  }

  .search-clear {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 5px;
    background: #eee9dd;
    color: #7a7b73;
    cursor: pointer;
  }

  .filter-row {
    display: flex;
    gap: 4px;
    padding: 9px 0 10px;
  }

  .filter-row button {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 25px;
    padding: 0 7px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    color: #85887f;
    font: inherit;
    font-size: 9.5px;
    font-weight: 550;
    cursor: pointer;
  }

  .filter-row button:hover {
    background: #f1ede3;
  }

  .filter-row button.active {
    border-color: #d7d1c3;
    background: #fffdf8;
    color: #323a35;
    box-shadow: 0 1px 2px rgba(45, 54, 48, 0.06);
  }

  .filter-row button span {
    color: #a3a096;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 8px;
  }

  .cluster-filter-note {
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    margin: 0 0 8px;
    padding: 7px 9px;
    border: 1px dashed #d3cbbb;
    border-radius: 7px;
    background: #f8f4ea;
    color: #6c6f67;
    font: inherit;
    font-size: 9.5px;
    cursor: pointer;
  }

  .cluster-filter-note :global(svg) {
    margin-left: auto;
  }

  .color-dot {
    display: inline-block;
    flex: 0 0 auto;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--dot);
  }

  .list-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 1px 2px 7px;
    color: #98968d;
    font-size: 8.5px;
    font-weight: 600;
    letter-spacing: 0.03em;
  }

  .hint {
    color: #b1ada3;
    font-weight: 450;
  }

  kbd {
    padding: 1px 3px;
    border: 1px solid #ded8ca;
    border-radius: 3px;
    background: #f7f3ea;
    font-family: inherit;
    font-size: 7.5px;
  }

  .entry-list {
    flex: 1;
    min-height: 0;
    margin: 0 -4px;
    padding: 0 4px 8px;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: #d8d1c2 transparent;
  }

  .entry-row {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 9px;
    width: 100%;
    margin-bottom: 3px;
    padding: 9px 8px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 120ms ease, border-color 120ms ease;
  }

  .entry-row:hover {
    background: #f4f0e6;
  }

  .entry-row.selected {
    border-color: #d7d0c1;
    background: #fffdf8;
    box-shadow: 0 1px 4px rgba(44, 50, 45, 0.05);
  }

  .entry-row.selected::before {
    position: absolute;
    top: 10px;
    bottom: 10px;
    left: -1px;
    width: 2px;
    border-radius: 2px;
    background: #3e6f61;
    content: '';
  }

  .entry-color {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 23px;
    height: 23px;
    margin-top: 1px;
    border: 1px solid color-mix(in srgb, var(--dot), #fff 55%);
    border-radius: 50%;
    background: color-mix(in srgb, var(--dot), #fff 88%);
    color: var(--dot);
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7px;
    font-weight: 700;
  }

  .entry-copy {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 4px;
  }

  .entry-title {
    display: -webkit-box;
    overflow: hidden;
    color: #333b36;
    font-size: 10.5px;
    font-weight: 600;
    line-height: 1.35;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .entry-meta {
    display: flex;
    align-items: center;
    gap: 5px;
    overflow: hidden;
    color: #969289;
    font-size: 8.5px;
    white-space: nowrap;
  }

  .entry-meta em {
    padding: 1px 4px;
    border-radius: 3px;
    background: #e8f0eb;
    color: #527065;
    font-size: 7px;
    font-style: normal;
    font-weight: 650;
  }

  .entry-meta .uncited-tag {
    background: #f4e8d8;
    color: #9a6939;
  }

  .entry-degree {
    flex: 0 0 auto;
    padding-top: 4px;
    color: #aaa69b;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 8px;
  }

  .empty-list {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    padding: 32px 15px;
    color: #9a978e;
    text-align: center;
  }

  .empty-list strong {
    margin-top: 4px;
    color: #575e58;
    font-size: 11px;
  }

  .empty-list span {
    font-size: 9.5px;
    line-height: 1.5;
  }

  .tab-scroll {
    padding: 0 15px 10px;
    overflow-y: auto;
    scrollbar-width: thin;
  }

  .tab-intro {
    margin: 0 0 13px;
    color: #8c8b82;
    font-size: 9.5px;
    line-height: 1.55;
  }

  .block-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 7px;
    color: #777b73;
    font-size: 9px;
    font-weight: 650;
    letter-spacing: 0.03em;
  }

  .block-heading > span:first-child {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .block-heading > span:last-child {
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 8px;
  }

  .merge-heading {
    margin-top: 19px;
  }

  .duplicate-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .duplicate-card {
    padding: 10px;
    border: 1px solid #e0d9ca;
    border-radius: 9px;
    background: #fffdf8;
  }

  .duplicate-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 6px;
    color: #9a6c47;
    font-size: 8px;
    font-weight: 600;
  }

  .confidence {
    padding: 1px 4px;
    border-radius: 4px;
    background: #f4e4d8;
    color: #a45630;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7.5px;
  }

  .duplicate-card > strong {
    display: -webkit-box;
    overflow: hidden;
    color: #363d38;
    font-size: 10px;
    font-weight: 600;
    line-height: 1.35;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .duplicate-records {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 7px 0 9px;
  }

  .duplicate-records span {
    padding: 2px 5px;
    border-radius: 4px;
    background: #f3efe6;
    color: #777a72;
    font-size: 7.5px;
  }

  .merge-button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    width: 100%;
    height: 27px;
    border: 0;
    border-radius: 6px;
    background: #2f675b;
    color: #f8f6ee;
    font: inherit;
    font-size: 9px;
    font-weight: 600;
    cursor: pointer;
  }

  .merge-button:hover {
    background: #25564c;
  }

  .all-clear {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 18px 12px;
    border: 1px dashed #d9d3c5;
    border-radius: 10px;
    background: #faf7f0;
    color: #929087;
    text-align: center;
  }

  .clear-icon {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    margin-bottom: 7px;
    border-radius: 50%;
    background: #e4eee8;
    color: #477064;
  }

  .all-clear strong {
    margin-bottom: 3px;
    color: #4a514b;
    font-size: 10px;
  }

  .all-clear > span:last-child {
    font-size: 8.5px;
  }

  .merge-history {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .merge-record {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
    border: 1px solid #e5dfd2;
    border-radius: 8px;
    background: #fffdf8;
  }

  .merge-record-icon {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 25px;
    height: 25px;
    border-radius: 7px;
    background: #e6efe9;
    color: #38675c;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 8px;
    font-weight: 700;
  }

  .merge-record-copy {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 2px;
  }

  .merge-record-copy strong {
    overflow: hidden;
    color: #3d443f;
    font-size: 9px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .merge-record-copy small {
    color: #9b988e;
    font-size: 7.5px;
  }

  .merge-record button {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 1px solid #ddd7ca;
    border-radius: 6px;
    background: transparent;
    color: #767a72;
    cursor: pointer;
  }

  .merge-record button:hover {
    background: #f3eee4;
    color: #a45436;
  }

  .quiet-note {
    margin: 0;
    color: #a09d93;
    font-size: 9px;
  }

  .cluster-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .cluster-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    padding: 10px;
    border: 1px solid #e1dbce;
    border-radius: 10px;
    background: #fffdf8;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: border-color 120ms ease, box-shadow 120ms ease;
  }

  .cluster-card:hover,
  .cluster-card.active {
    border-color: #b9b2a2;
    box-shadow: 0 3px 12px rgba(44, 51, 46, 0.06);
  }

  .cluster-card.active {
    background: #fcf9f1;
  }

  .cluster-top {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .cluster-swatch {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 27px;
    height: 27px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--dot), #fff 86%);
    color: var(--dot);
  }

  .cluster-top > span:nth-child(2) {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
  }

  .cluster-top strong {
    color: #373f39;
    font-size: 10px;
    font-weight: 650;
  }

  .cluster-top small {
    color: #959289;
    font-size: 8px;
  }

  .cluster-top :global(svg) {
    color: #aaa69c;
  }

  .cluster-preview {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-left: 35px;
  }

  .cluster-preview span {
    overflow: hidden;
    color: #787b73;
    font-size: 8px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .cluster-footer {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-left: 35px;
    color: #9b978d;
    font-size: 7.5px;
  }

  .mini-bar {
    flex: 1;
    height: 3px;
    overflow: hidden;
    border-radius: 3px;
    background: #ece6da;
  }

  .mini-bar i {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: #6e998b;
  }

  .isolated-block {
    margin-top: 18px;
  }

  .isolated-row {
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    padding: 7px 5px;
    border: 0;
    border-bottom: 1px solid #ece7dc;
    background: transparent;
    color: #666c65;
    font: inherit;
    font-size: 8.5px;
    text-align: left;
    cursor: pointer;
  }

  .isolated-row:hover {
    background: #f5f1e7;
  }

  .isolated-row > span:nth-child(2) {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .isolated-row :global(svg) {
    color: #aaa69c;
  }

  .activity {
    margin-top: 18px;
    padding-top: 11px;
    border-top: 1px solid #e8e2d6;
  }

  .activity-label {
    display: block;
    margin-bottom: 6px;
    color: #a09c92;
    font-size: 8px;
    font-weight: 600;
    letter-spacing: 0.05em;
  }

  .activity-row {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    padding: 5px 0;
    color: #767a73;
  }

  .activity-dot {
    width: 5px;
    height: 5px;
    margin-top: 4px;
    border-radius: 50%;
    background: #9fb5a9;
  }

  .activity-row > span:nth-child(2) {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 1px;
  }

  .activity-row strong {
    font-size: 8.5px;
    font-weight: 550;
  }

  .activity-row small {
    overflow: hidden;
    color: #a5a198;
    font-size: 7.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .activity-row time {
    color: #b1ada3;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7px;
  }

  .sidebar-footer {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 31px;
    padding: 0 15px;
    border-top: 1px solid #e7e1d5;
    background: #f8f4eb;
    color: #9a978e;
    font-size: 8px;
  }

  .sidebar-footer > span:last-child {
    margin-left: auto;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7.5px;
  }

  .local-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #6b9c7f;
    box-shadow: 0 0 0 3px rgba(107, 156, 127, 0.12);
  }
</style>
