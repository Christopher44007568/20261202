<script>
  import { createEventDispatcher } from 'svelte';
  import Icon from './Icon.svelte';

  export let network;
  export let selectedNodes = [];
  export let activeClusterId = null;
  export let duplicates = [];

  const dispatch = createEventDispatcher();
  const palette = ['#d96f43', '#36786c', '#c29a34', '#5878a4', '#9b6c9f', '#728649', '#b75f76', '#4b8c98'];

  $: selectedNode = selectedNodes.length === 1 ? selectedNodes[0] : null;
  $: selectedCluster = network.clusters.find((cluster) => cluster.id === activeClusterId);
  $: cluster = selectedNode
    ? network.clusters.find((candidate) => candidate.id === selectedNode.clusterId)
    : selectedCluster;
  $: outgoing = selectedNode
    ? network.edges.filter((edge) => edge.from === selectedNode.id)
    : [];
  $: incoming = selectedNode
    ? network.edges.filter((edge) => edge.to === selectedNode.id)
    : [];
  $: topCited = [...network.nodes].sort((left, right) => right.inDegree - left.inDegree).slice(0, 4);

  function clusterColor(clusterIndex) {
    return palette[(clusterIndex ?? 0) % palette.length];
  }

  function formatAuthors(node) {
    if (!node.authors.length) return '作者未知';
    return node.authors.length > 3
      ? `${node.authors.slice(0, 3).join('、')} 等`
      : node.authors.join('、');
  }

  function doiUrl(doi) {
    return `https://doi.org/${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, '')}`;
  }

  function kindLabel(type) {
    const labels = {
      article: '期刊论文',
      book: '专著',
      inproceedings: '会议论文',
      proceedings: '会议论文集',
      thesis: '学位论文',
      phdthesis: '博士论文',
      mastersthesis: '硕士论文',
      misc: '其他文献'
    };
    return labels[type] ?? '文献';
  }

  function copyCitation(node) {
    const citation = `${formatAuthors(node)} (${node.year}). ${node.primaryTitle}.${node.venue ? ` ${node.venue}.` : ''}`;
    dispatch('copy', { text: citation, label: '引用文本' });
  }
</script>

<aside class="inspector">
  <div class="inspector-head">
    <div>
      <span class="eyebrow">INSPECTOR</span>
      <h2>
        {selectedNodes.length > 1
          ? '批量选择'
          : selectedNode
            ? '文献详情'
            : selectedCluster
              ? '引用簇'
              : '分析概览'}
      </h2>
    </div>
    {#if selectedNode}
      <span class="node-status" class:uncited={selectedNode.uncited}>
        <span></span>
        {selectedNode.uncited ? '未被引用' : '已被引用'}
      </span>
    {:else if selectedCluster}
      <button class="close-focus" aria-label="取消引用簇聚焦" on:click={() => dispatch('clusterClear')}>
        <Icon name="close" size={15} />
      </button>
    {/if}
  </div>

  <div class="inspector-body">
    {#if selectedNodes.length > 1}
      <section class="selection-hero">
        <span class="selection-icon"><Icon name="merge" size={22} /></span>
        <span class="kicker">MULTI SELECT</span>
        <h1>已选择 {selectedNodes.length} 个节点</h1>
        <p>将重复记录合并为一个节点。组内互引不会形成自引用，原始边会持续保留。</p>
      </section>

      <div class="selection-list">
        {#each selectedNodes as node}
          <div class="selection-row">
            <span class="row-index" style={`--dot:${clusterColor(network.clusters.find((c) => c.id === node.clusterId)?.index)}`}></span>
            <span>
              <strong>{node.title}</strong>
              <small>{node.authors[0] ?? '佚名'} · {node.year}</small>
            </span>
          </div>
        {/each}
      </div>

      <button class="primary-action" on:click={() => dispatch('mergeSelected')}>
        <Icon name="merge" size={16} />
        合并所选文献
      </button>
      <p class="safety-note"><Icon name="info" size={13} /> 可以在“合并记录”中随时拆解。</p>
    {:else if selectedNode}
      <section class="paper-hero">
        <div class="paper-topline">
          <span class="type-chip" style={`--accent:${clusterColor(cluster?.index)}`}>
            {kindLabel(selectedNode.type)}
          </span>
          {#if selectedNode.isMerged}
            <span class="merge-chip"><Icon name="merge" size={11} /> {selectedNode.rawCount} 条记录合并</span>
          {/if}
        </div>
        <h1>{selectedNode.title}</h1>
        <p class="authors">{formatAuthors(selectedNode)}</p>
        <p class="publication">
          <span>{selectedNode.year}</span>
          {#if selectedNode.venue}<span class="dot"></span><span>{selectedNode.venue}</span>{/if}
        </p>
        {#if selectedNode.doi}
          <a class="doi-link" href={doiUrl(selectedNode.doi)} target="_blank" rel="noreferrer">
            <span>DOI</span>
            {selectedNode.doi}
            <Icon name="external" size={11} />
          </a>
        {/if}
      </section>

      {#if selectedNode.uncited}
        <div class="uncited-callout">
          <span class="callout-icon"><Icon name="uncited" size={17} /></span>
          <span>
            <strong>此条目尚未被引用</strong>
            <small>在当前可见引用网络中没有入边。合并或拆分后会自动重新分析。</small>
          </span>
        </div>
      {/if}

      <div class="metric-grid">
        <div>
          <span>被引用</span>
          <strong>{selectedNode.inDegree}</strong>
          <small>incoming</small>
        </div>
        <div>
          <span>引用数</span>
          <strong>{selectedNode.outDegree}</strong>
          <small>outgoing</small>
        </div>
        <div>
          <span>簇内文献</span>
          <strong>{cluster?.size ?? 1}</strong>
          <small>cluster</small>
        </div>
      </div>

      {#if selectedNode.isMerged}
        <section class="section-block merged-block">
          <div class="section-title">
            <span><Icon name="layers" size={14} /> 合并成员</span>
            <span>{selectedNode.rawCount}</span>
          </div>
          <div class="member-list">
            {#each selectedNode.entries as entry, index}
              <div class="member-row">
                <span class="member-index">{String(index + 1).padStart(2, '0')}</span>
                <span>
                  <strong>{entry.title}</strong>
                  <small>{entry.authorText || '佚名'} · {entry.year || '—'} · {entry.key}</small>
                </span>
              </div>
            {/each}
          </div>
          <button class="split-action" on:click={() => dispatch('split', { nodeId: selectedNode.id })}>
            <Icon name="split" size={15} />
            拆分并恢复来源引用
          </button>
          <p class="safety-note">
            <Icon name="info" size={13} />
            拆分按原始来源文献重新映射边，同名互引会重新出现。
          </p>
        </section>
      {:else}
        <section class="section-block">
          <div class="section-title">
            <span><Icon name="network" size={14} /> 引用关联</span>
            <span>{outgoing.length + incoming.length}</span>
          </div>
          {#if outgoing.length || incoming.length}
            <div class="relation-list">
              {#each outgoing.slice(0, 3) as edge}
                {@const target = network.nodeMap.get(edge.to)}
                {#if target}
                  <button class="relation-row" on:click={() => dispatch('select', { id: target.id })}>
                    <span class="relation-arrow out"><Icon name="arrowUp" size={12} /></span>
                    <span>
                      <small>引用</small>
                      <strong>{target.title}</strong>
                    </span>
                  </button>
                {/if}
              {/each}
              {#each incoming.slice(0, 3) as edge}
                {@const source = network.nodeMap.get(edge.from)}
                {#if source}
                  <button class="relation-row" on:click={() => dispatch('select', { id: source.id })}>
                    <span class="relation-arrow in"><Icon name="arrowDown" size={12} /></span>
                    <span>
                      <small>被引用自</small>
                      <strong>{source.title}</strong>
                    </span>
                  </button>
                {/if}
              {/each}
            </div>
          {:else}
            <p class="quiet-copy">此文献与其他节点之间暂无引用边。</p>
          {/if}
        </section>
      {/if}

      <div class="action-row">
        <button on:click={() => copyCitation(selectedNode)}>
          <Icon name="copy" size={14} />
          复制引用
        </button>
        {#if selectedNode.doi}
          <a href={doiUrl(selectedNode.doi)} target="_blank" rel="noreferrer">
            <Icon name="external" size={14} />
            查看原文
          </a>
        {/if}
      </div>
    {:else if selectedCluster}
      {@const clusterNodes = selectedCluster.nodeIds.map((id) => network.nodeMap.get(id)).filter(Boolean)}
      <section class="cluster-hero" style={`--accent:${clusterColor(selectedCluster.index)}`}>
        <span class="cluster-art"><Icon name="cluster" size={25} /></span>
        <span class="kicker">CITATION CLUSTER {String(selectedCluster.index + 1).padStart(2, '0')}</span>
        <h1>{selectedCluster.size} 篇文献形成引用簇</h1>
        <p>这些文献通过直接或间接引用连成一个连通网络。</p>
        <div class="cluster-stats">
          <span><strong>{selectedCluster.edgeCount}</strong> 引用边</span>
          <span><strong>{selectedCluster.uncitedCount}</strong> 未被引用</span>
        </div>
      </section>
      <section class="section-block">
        <div class="section-title">
          <span><Icon name="book" size={14} /> 簇内文献</span>
          <span>{clusterNodes.length}</span>
        </div>
        <div class="cluster-node-list">
          {#each clusterNodes.sort((a, b) => b.inDegree - a.inDegree) as node}
            <button class="cluster-node" on:click={() => dispatch('select', { id: node.id })}>
              <span class="in-degree">{node.inDegree}</span>
              <span>
                <strong>{node.title}</strong>
                <small>{node.authors[0] ?? '佚名'} · {node.year}</small>
              </span>
              {#if node.uncited}<em>未引用</em>{/if}
            </button>
          {/each}
        </div>
      </section>
    {:else}
      <section class="overview-hero">
        <span class="kicker">NETWORK ANALYSIS</span>
        <h1>让引文关系<br />变得可见。</h1>
        <p>点击网络中的文献节点查看引用上下文。选中多个节点即可合并重复记录。</p>
        <div class="hero-orbit">
          <span class="orbit-node one"></span>
          <span class="orbit-node two"></span>
          <span class="orbit-node three"></span>
          <span class="orbit-core"><Icon name="network" size={20} /></span>
        </div>
      </section>

      <div class="overview-stats">
        <div>
          <span>文献节点</span>
          <strong>{network.metrics.nodeCount}</strong>
        </div>
        <div>
          <span>引用边</span>
          <strong>{network.metrics.edgeCount}</strong>
        </div>
        <div>
          <span>未被引用</span>
          <strong>{network.metrics.uncitedCount}</strong>
        </div>
      </div>

      <section class="section-block">
        <div class="section-title">
          <span><Icon name="arrowDown" size={14} /> 高被引文献</span>
          <span>TOP 4</span>
        </div>
        <div class="top-list">
          {#each topCited as node, index}
            <button on:click={() => dispatch('select', { id: node.id })}>
              <span class="rank">{String(index + 1).padStart(2, '0')}</span>
              <span>
                <strong>{node.title}</strong>
                <small>{node.year} · {node.inDegree} 次被引</small>
              </span>
            </button>
          {/each}
        </div>
      </section>

      {#if duplicates.length}
        <div class="overview-alert">
          <span><Icon name="sparkle" size={16} /></span>
          <span>
            <strong>发现 {duplicates.length} 组重复候选</strong>
            <small>在左侧“合并”标签中逐组确认。</small>
          </span>
        </div>
      {/if}

      <section class="tips">
        <div class="section-title"><span><Icon name="info" size={14} /> 操作提示</span></div>
        <p><kbd>点击</kbd> 选择文献，<kbd>Shift</kbd> 点击可多选。</p>
        <p>拖动空白处平移，滚轮缩放；点击左上角文件可重新导入。</p>
      </section>
    {/if}
  </div>

  <div class="inspector-footer">
    <span class="analysis-dot"></span>
    分析结果自动保存
    <span>{network.metrics.clusterCount} 簇 · {network.metrics.citationCount} 引用</span>
  </div>
</aside>

<style>
  .inspector {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    background: #fcfaf5;
  }

  .inspector-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding: 18px 17px 13px;
    border-bottom: 1px solid #ebe5da;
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

  .node-status {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 4px 7px;
    border-radius: 6px;
    background: #e6efe9;
    color: #4c7267;
    font-size: 8px;
    font-weight: 650;
  }

  .node-status > span {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #4d8a74;
  }

  .node-status.uncited {
    background: #f3e5d5;
    color: #9b6738;
  }

  .node-status.uncited > span {
    background: #c3884f;
  }

  .close-focus {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px solid #ded8cb;
    border-radius: 7px;
    background: #fffdf8;
    color: #777b73;
    cursor: pointer;
  }

  .inspector-body {
    flex: 1;
    min-height: 0;
    padding: 16px 17px 22px;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: #d8d1c2 transparent;
  }

  .paper-topline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    margin-bottom: 9px;
  }

  .type-chip,
  .merge-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 6px;
    border-radius: 5px;
    background: color-mix(in srgb, var(--accent, #68766f), #fff 88%);
    color: var(--accent, #596760);
    font-size: 8px;
    font-weight: 650;
    letter-spacing: 0.02em;
  }

  .merge-chip {
    --accent: #a65c3c;
    background: #f4e6dc;
    color: #9a583a;
  }

  .paper-hero h1,
  .cluster-hero h1,
  .overview-hero h1,
  .selection-hero h1 {
    margin: 0;
    color: #28302b;
    font-family: 'Fraunces', Georgia, serif;
    font-size: 22px;
    font-weight: 580;
    line-height: 1.2;
    letter-spacing: -0.025em;
  }

  .paper-hero h1 {
    font-size: 19px;
  }

  .authors {
    margin: 9px 0 5px;
    color: #626a63;
    font-size: 10px;
    font-weight: 550;
    line-height: 1.5;
  }

  .publication {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: #979289;
    font-size: 9px;
  }

  .publication .dot {
    width: 2px;
    height: 2px;
    border-radius: 50%;
    background: #aca79c;
  }

  .doi-link {
    display: flex;
    align-items: center;
    gap: 5px;
    width: 100%;
    margin-top: 11px;
    padding: 7px 8px;
    overflow: hidden;
    border: 1px solid #e7e0d4;
    border-radius: 7px;
    background: #faf7f0;
    color: #747a73;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 8px;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .doi-link span {
    flex: 0 0 auto;
    padding: 1px 4px;
    border-radius: 3px;
    background: #e8e3d7;
    color: #77786f;
    font-size: 7px;
    font-weight: 700;
  }

  .doi-link :global(svg) {
    flex: 0 0 auto;
    margin-left: auto;
  }

  .uncited-callout {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-top: 13px;
    padding: 9px;
    border: 1px solid #eadbc8;
    border-radius: 8px;
    background: #fbf4e9;
  }

  .callout-icon {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 25px;
    height: 25px;
    border-radius: 7px;
    background: #f2e3cf;
    color: #a66b38;
  }

  .uncited-callout > span:last-child {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .uncited-callout strong {
    color: #7d5736;
    font-size: 9px;
    font-weight: 650;
  }

  .uncited-callout small {
    color: #9b8067;
    font-size: 8px;
    line-height: 1.45;
  }

  .metric-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 5px;
    margin-top: 14px;
  }

  .metric-grid > div {
    display: flex;
    flex-direction: column;
    padding: 8px;
    border: 1px solid #e7e1d5;
    border-radius: 8px;
    background: #fffdf8;
  }

  .metric-grid span {
    color: #99958b;
    font-size: 7.5px;
  }

  .metric-grid strong {
    margin: 2px 0 1px;
    color: #313a34;
    font-family: 'Fraunces', Georgia, serif;
    font-size: 20px;
    font-weight: 600;
    line-height: 1;
  }

  .metric-grid small {
    color: #b1ada3;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 6.5px;
    letter-spacing: 0.04em;
  }

  .section-block {
    margin-top: 18px;
    padding-top: 13px;
    border-top: 1px solid #ebe5da;
  }

  .section-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
    color: #797d75;
    font-size: 8.5px;
    font-weight: 650;
    letter-spacing: 0.03em;
  }

  .section-title > span:first-child {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .section-title > span:last-child {
    color: #aaa69b;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7.5px;
  }

  .relation-list,
  .member-list,
  .cluster-node-list,
  .top-list {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .relation-row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 5px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .relation-row:hover,
  .cluster-node:hover,
  .top-list button:hover {
    background: #f4f0e7;
  }

  .relation-arrow {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 6px;
  }

  .relation-arrow.out {
    background: #f1e7dc;
    color: #a7663d;
  }

  .relation-arrow.in {
    background: #e5efea;
    color: #4e766b;
  }

  .relation-row > span:last-child {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 1px;
  }

  .relation-row small {
    color: #aaa69c;
    font-size: 7px;
  }

  .relation-row strong {
    overflow: hidden;
    color: #4c534e;
    font-size: 8.5px;
    font-weight: 550;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .member-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 6px 4px;
    border-bottom: 1px solid #eee8dc;
  }

  .member-row:last-child {
    border-bottom: 0;
  }

  .member-index {
    flex: 0 0 auto;
    padding-top: 3px;
    color: #b0ab9f;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7px;
  }

  .member-row > span:last-child {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
  }

  .member-row strong {
    color: #535a54;
    font-size: 8.5px;
    font-weight: 550;
    line-height: 1.4;
  }

  .member-row small {
    overflow: hidden;
    color: #a29e94;
    font-size: 7.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .split-action,
  .primary-action {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    height: 34px;
    margin-top: 9px;
    border: 1px solid #d7cfbf;
    border-radius: 8px;
    background: #fffdf8;
    color: #7b5e4d;
    font: inherit;
    font-size: 9px;
    font-weight: 600;
    cursor: pointer;
  }

  .split-action:hover {
    border-color: #c9b8a4;
    background: #faf3e9;
  }

  .primary-action {
    height: 37px;
    margin-top: 15px;
    border-color: #2f675b;
    background: #2f675b;
    color: #fbfaf4;
  }

  .primary-action:hover {
    background: #25564c;
  }

  .safety-note {
    display: flex;
    align-items: flex-start;
    gap: 4px;
    margin: 7px 0 0;
    color: #9c988e;
    font-size: 7.5px;
    line-height: 1.45;
  }

  .safety-note :global(svg) {
    flex: 0 0 auto;
    margin-top: 1px;
  }

  .quiet-copy {
    margin: 0;
    color: #a09d93;
    font-size: 8.5px;
    line-height: 1.5;
  }

  .action-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 5px;
    margin-top: 14px;
  }

  .action-row button,
  .action-row a {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 30px;
    border: 1px solid #ded8ca;
    border-radius: 7px;
    background: transparent;
    color: #747970;
    font: inherit;
    font-size: 8.5px;
    text-decoration: none;
    cursor: pointer;
  }

  .action-row button:hover,
  .action-row a:hover {
    background: #f2eee4;
    color: #363e38;
  }

  .selection-hero {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    padding-bottom: 14px;
  }

  .selection-icon {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    margin-bottom: 13px;
    border-radius: 13px;
    background: #e7eee9;
    color: #3c7063;
  }

  .kicker {
    margin-bottom: 8px;
    color: #9b988e;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7.5px;
    font-weight: 650;
    letter-spacing: 0.13em;
  }

  .selection-hero h1 {
    font-size: 21px;
  }

  .selection-hero p,
  .cluster-hero p,
  .overview-hero p {
    margin: 8px 0 0;
    color: #878a82;
    font-size: 9px;
    line-height: 1.6;
  }

  .selection-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 11px;
    border: 1px solid #e6e0d3;
    border-radius: 9px;
    background: #fffdf8;
  }

  .selection-row {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    padding: 4px;
  }

  .row-index {
    flex: 0 0 auto;
    width: 6px;
    height: 6px;
    margin-top: 4px;
    border-radius: 50%;
    background: var(--dot);
  }

  .selection-row > span:last-child {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
  }

  .selection-row strong {
    color: #4a514c;
    font-size: 8.5px;
    font-weight: 550;
    line-height: 1.4;
  }

  .selection-row small {
    color: #a09c92;
    font-size: 7.5px;
  }

  .cluster-hero {
    padding: 3px 0 15px;
  }

  .cluster-art {
    display: grid;
    place-items: center;
    width: 45px;
    height: 45px;
    margin-bottom: 14px;
    border-radius: 14px;
    background: color-mix(in srgb, var(--accent), #fff 87%);
    color: var(--accent);
  }

  .cluster-hero h1 {
    font-size: 21px;
  }

  .cluster-stats {
    display: flex;
    gap: 18px;
    margin-top: 14px;
    padding: 9px 11px;
    border: 1px solid #e6e0d3;
    border-radius: 8px;
    background: #fffdf8;
  }

  .cluster-stats span {
    color: #8d8b82;
    font-size: 8px;
  }

  .cluster-stats strong {
    margin-right: 2px;
    color: #343d37;
    font-family: 'Fraunces', Georgia, serif;
    font-size: 15px;
    font-weight: 600;
  }

  .cluster-node {
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    padding: 6px 4px;
    border: 0;
    border-bottom: 1px solid #eee8dc;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .cluster-node:last-child {
    border-bottom: 0;
  }

  .in-degree {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 23px;
    height: 23px;
    border-radius: 7px;
    background: #edf2ee;
    color: #4d7468;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 8px;
    font-weight: 700;
  }

  .cluster-node > span:nth-child(2) {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 2px;
  }

  .cluster-node strong {
    overflow: hidden;
    color: #4e554f;
    font-size: 8.5px;
    font-weight: 550;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .cluster-node small {
    color: #a09d93;
    font-size: 7.5px;
  }

  .cluster-node em {
    padding: 2px 4px;
    border-radius: 3px;
    background: #f3e6d7;
    color: #a06a39;
    font-size: 6.5px;
    font-style: normal;
    white-space: nowrap;
  }

  .overview-hero {
    position: relative;
    min-height: 180px;
    padding: 2px 0 16px;
  }

  .overview-hero h1 {
    font-size: 29px;
    line-height: 1.1;
  }

  .overview-hero p {
    max-width: 200px;
  }

  .hero-orbit {
    position: absolute;
    top: 23px;
    right: -6px;
    width: 105px;
    height: 105px;
    border: 1px dashed #d8d1c2;
    border-radius: 50%;
  }

  .orbit-node,
  .orbit-core {
    position: absolute;
    display: grid;
    place-items: center;
    border-radius: 50%;
  }

  .orbit-node {
    width: 11px;
    height: 11px;
    border: 2px solid #fcfaf5;
  }

  .orbit-node.one {
    top: 4px;
    left: 19px;
    background: #d96f43;
  }

  .orbit-node.two {
    top: 56px;
    right: -2px;
    background: #36786c;
  }

  .orbit-node.three {
    bottom: 3px;
    left: 22px;
    background: #c29a34;
  }

  .orbit-core {
    top: 34px;
    left: 34px;
    width: 37px;
    height: 37px;
    background: #26332d;
    color: #f7f4eb;
    box-shadow: 0 4px 14px rgba(34, 48, 41, 0.18);
  }

  .overview-stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    margin-bottom: 3px;
    border: 1px solid #e4ded1;
    border-radius: 9px;
    background: #fffdf8;
  }

  .overview-stats > div {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 9px;
    border-right: 1px solid #eee8dc;
  }

  .overview-stats > div:last-child {
    border-right: 0;
  }

  .overview-stats span {
    color: #9b978d;
    font-size: 7px;
  }

  .overview-stats strong {
    color: #333c36;
    font-family: 'Fraunces', Georgia, serif;
    font-size: 20px;
    font-weight: 600;
    line-height: 1;
  }

  .top-list button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 6px 4px;
    border: 0;
    border-bottom: 1px solid #eee8dc;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .top-list button:last-child {
    border-bottom: 0;
  }

  .rank {
    flex: 0 0 auto;
    color: #b3aea3;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7px;
  }

  .top-list button > span:last-child {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
  }

  .top-list strong {
    overflow: hidden;
    color: #4d544f;
    font-size: 8.5px;
    font-weight: 550;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .top-list small {
    color: #a09d93;
    font-size: 7.5px;
  }

  .overview-alert {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-top: 15px;
    padding: 9px;
    border: 1px solid #e8d8c4;
    border-radius: 8px;
    background: #fbf4e9;
  }

  .overview-alert > span:first-child {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 25px;
    height: 25px;
    border-radius: 7px;
    background: #f1e1cc;
    color: #a26938;
  }

  .overview-alert > span:last-child {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .overview-alert strong {
    color: #7e5a38;
    font-size: 9px;
  }

  .overview-alert small {
    color: #9c836a;
    font-size: 8px;
  }

  .tips {
    margin-top: 18px;
    padding-top: 13px;
    border-top: 1px solid #ebe5da;
  }

  .tips p {
    margin: 4px 0;
    color: #97948a;
    font-size: 8px;
    line-height: 1.55;
  }

  kbd {
    padding: 1px 3px;
    border: 1px solid #ddd7ca;
    border-radius: 3px;
    background: #f6f1e7;
    font-family: inherit;
    font-size: 7.5px;
  }

  .inspector-footer {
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

  .inspector-footer > span:last-child {
    margin-left: auto;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7.5px;
  }

  .analysis-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #6b9c7f;
    box-shadow: 0 0 0 3px rgba(107, 156, 127, 0.12);
  }
</style>
