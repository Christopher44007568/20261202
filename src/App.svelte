<script>
  import { onMount, tick } from 'svelte';
  import Graph from './lib/components/Graph.svelte';
  import Sidebar from './lib/components/Sidebar.svelte';
  import Inspector from './lib/components/Inspector.svelte';
  import ImportDialog from './lib/components/ImportDialog.svelte';
  import Icon from './lib/components/Icon.svelte';
  import { createDemoLibrary, demoImportHistory } from './lib/demo.js';
  import { importBibliography, exportLibrary } from './lib/importers.js';
  import {
    analysisSnapshot,
    buildNetwork,
    findDuplicateGroups,
    mergeSelectedNodes,
    splitMergedNode
  } from './lib/model.js';
  import { loadWorkspace, saveWorkspace } from './lib/storage.js';

  let library = createDemoLibrary();
  let merges = [];
  let history = [{ ...demoImportHistory, id: 'history-demo' }];
  let hydrated = false;
  let search = '';
  let filter = 'all';
  let selectedIds = [];
  let activeClusterId = null;
  let importOpen = false;
  let importError = '';
  let importLoading = false;
  let saveLabel = '已保存';
  let saving = false;
  let saveTimer = null;
  let pendingWorkspace = null;
  let toast = null;
  let toastTimer = null;

  $: network = buildNetwork(library.entries, library.sourceEdges, merges);
  $: duplicates = findDuplicateGroups(library.entries, merges);
  $: selectedNodes = selectedIds
    .map((id) => network.nodeMap.get(id))
    .filter(Boolean);
  $: {
    const validSelection = selectedIds.filter((id) => network.nodeMap.has(id));
    if (validSelection.length !== selectedIds.length) selectedIds = validSelection;
  }
  $: duplicateNodeIds = new Set(
    duplicates.flatMap((duplicate) =>
      duplicate.entryIds.flatMap((entryId) =>
        network.nodes.filter((node) => node.entryIds.includes(entryId)).map((node) => node.id)
      )
    )
  );
  $: filteredNodes = network.nodes.filter((node) => {
    if (activeClusterId && node.clusterId !== activeClusterId) return false;
    if (filter === 'uncited' && !node.uncited) return false;
    if (filter === 'duplicates' && !duplicateNodeIds.has(node.id)) return false;
    if (filter === 'merged' && !node.isMerged) return false;
    const query = search.trim().toLowerCase();
    return !query || node.searchText.includes(query);
  });
  $: hasFocus = Boolean(search.trim()) || filter !== 'all' || Boolean(activeClusterId);
  $: matchedIds = hasFocus ? new Set(filteredNodes.map((node) => node.id)) : null;
  $: if (hydrated) queueSave(network);

  onMount(async () => {
    const saved = loadWorkspace();
    if (saved?.library?.entries?.length && Array.isArray(saved.library.sourceEdges)) {
      library = saved.library;
      merges = Array.isArray(saved.merges) ? saved.merges : [];
      history = Array.isArray(saved.history) ? saved.history : [];
      if (saved.ui?.search) search = saved.ui.search;
      if (['all', 'uncited', 'duplicates', 'merged'].includes(saved.ui?.filter)) {
        filter = saved.ui.filter;
      }
    }
    hydrated = true;
    await tick();
    const topNode = [...network.nodes].sort((left, right) => right.inDegree - left.inDegree)[0];
    if (topNode) selectedIds = [topNode.id];
    saveLabel = saved ? '已读取本地记录' : '已保存';
  });

  onMount(() => {
    const flush = () => {
      if (!pendingWorkspace) return;
      if (saveTimer) clearTimeout(saveTimer);
      saveWorkspace(pendingWorkspace);
      pendingWorkspace = null;
    };
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  });

  function queueSave(currentNetwork) {
    saving = true;
    saveLabel = '正在保存';
    if (saveTimer) clearTimeout(saveTimer);
    pendingWorkspace = {
      version: 1,
      savedAt: new Date().toISOString(),
      library,
      merges,
      history,
      analysis: analysisSnapshot(currentNetwork),
      ui: { search, filter }
    };
    saveTimer = setTimeout(() => {
      saveWorkspace(pendingWorkspace);
      pendingWorkspace = null;
      saving = false;
      saveLabel = '已保存';
    }, 260);
  }

  function recordEvent(type, summary, detail) {
    history = [
      {
        id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        summary,
        detail,
        createdAt: new Date().toISOString()
      },
      ...history
    ].slice(0, 30);
  }

  function showToast(message, type = 'success', detail = '') {
    toast = { message, detail, type };
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = null), 3600);
  }

  function handleSelect(event) {
    const { id, event: sourceEvent } = event.detail;
    if (!network.nodeMap.has(id)) return;
    const multi = sourceEvent?.shiftKey || sourceEvent?.metaKey || sourceEvent?.ctrlKey;
    if (multi) {
      selectedIds = selectedIds.includes(id)
        ? selectedIds.filter((selectedId) => selectedId !== id)
        : [...selectedIds, id];
    } else {
      selectedIds = selectedIds.length === 1 && selectedIds[0] === id ? [] : [id];
    }
    activeClusterId = null;
  }

  function clearSelection() {
    selectedIds = [];
    activeClusterId = null;
  }

  function selectCluster(event) {
    const nextId = event.detail.id;
    activeClusterId = activeClusterId === nextId ? null : nextId;
    selectedIds = [];
    filter = 'all';
    search = '';
  }

  function setFilter(event) {
    filter = event.detail.value;
    activeClusterId = null;
  }

  function setSearch(event) {
    search = event.detail.value;
  }

  function selectDefaultNode() {
    const topNode = [...network.nodes].sort((left, right) => right.inDegree - left.inDegree)[0];
    selectedIds = topNode ? [topNode.id] : [];
  }

  function mergeSelection() {
    if (selectedNodes.length < 2) return;
    const titles = selectedNodes.map((node) => node.title);
    const nextMerges = mergeSelectedNodes(merges, network, selectedNodes.map((node) => node.id), {
      origin: 'manual'
    });
    const newMerge = nextMerges[nextMerges.length - 1];
    merges = nextMerges;
    selectedIds = newMerge ? [`merge:${newMerge.id}`] : [];
    activeClusterId = null;
    recordEvent(
      'merge',
      `合并 ${selectedNodes.length} 条文献`,
      titles[0] + (titles.length > 1 ? ` 等 ${titles.length} 条` : '')
    );
    showToast(
      '合并完成',
      'success',
      '组内互引已隐藏；原始来源边完整保留，可随时拆分恢复。'
    );
  }

  function mergeDuplicate(event) {
    const duplicate = event.detail.duplicate;
    const nodeIds = [
      ...new Set(
        duplicate.entryIds
          .map((entryId) => network.nodes.find((node) => node.entryIds.includes(entryId)))
          .filter(Boolean)
          .map((node) => node.id)
      )
    ];
    if (nodeIds.length < 2) {
      showToast('无需合并', 'info', '这些记录已经位于同一个节点中。');
      return;
    }
    const nextMerges = mergeSelectedNodes(merges, network, nodeIds, {
      origin: 'duplicate',
      note: duplicate.reason,
      label: duplicate.title
    });
    const newMerge = nextMerges[nextMerges.length - 1];
    merges = nextMerges;
    selectedIds = newMerge ? [`merge:${newMerge.id}`] : [];
    activeClusterId = null;
    recordEvent(
      'merge',
      `按重复候选合并 ${nodeIds.length} 条`,
      `${duplicate.reason} · ${duplicate.title}`
    );
    showToast(
      '重复文献已合并',
      'success',
      '自引用已自动过滤，原始引用边仍保存在浏览器中。'
    );
  }

  function splitNode(event) {
    const node = network.nodeMap.get(event.detail.nodeId);
    if (!node?.mergeId) return;
    const restoredEdges = library.sourceEdges.filter(
      (edge) => node.entryIds.includes(edge.fromEntryId) || node.entryIds.includes(edge.toEntryId)
    ).length;
    const nextMerges = splitMergedNode(merges, node);
    merges = nextMerges;
    selectedIds = node.entryIds.map((entryId) => `entry:${entryId}`);
    activeClusterId = null;
    recordEvent(
      'split',
      `拆分 ${node.rawCount} 条合并记录`,
      `${node.title} · ${restoredEdges} 条来源引用重新映射`
    );
    showToast(
      '合并已拆解',
      'success',
      `${restoredEdges} 条原始引用已按来源文献恢复。`
    );
  }

  async function handleFile(event) {
    const { name, text } = event.detail;
    importError = '';
    importLoading = true;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const result = importBibliography(name, text);
    importLoading = false;
    if (!result.ok) {
      importError = result.error;
      return;
    }
    library = result.library;
    merges = [];
    history = [];
    activeClusterId = null;
    filter = 'all';
    search = '';
    importOpen = false;
    importError = '';
    await tick();
    selectDefaultNode();
    recordEvent(
      'import',
      `导入 ${result.library.name}`,
      `${result.library.entries.length} 条记录 · ${result.library.sourceEdges.length} 条引用边`
    );
    showToast(
      '书目导入完成',
      result.warnings.length ? 'warning' : 'success',
      result.warnings[0] ??
        `${result.library.entries.length} 条文献、${result.library.sourceEdges.length} 条引用边已生成。`
    );
  }

  function openDemo() {
    library = createDemoLibrary();
    merges = [];
    selectedIds = [];
    activeClusterId = null;
    importOpen = false;
    importError = '';
    search = '';
    filter = 'all';
    history = [
      {
        ...demoImportHistory,
        id: `demo-${Date.now()}`,
        createdAt: new Date().toISOString()
      }
    ];
    tick().then(() => selectDefaultNode());
    showToast('已载入示例书目', 'success', '可以尝试合并重复项，再拆分查看引用恢复。');
  }

  function downloadExport() {
    const content = exportLibrary(library, merges);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${library.name.replace(/\.[^.]+$/, '') || 'citeweave'}-workspace.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast('工作区已导出', 'success', '包含文献、引用边与当前合并记录。');
  }

  async function copyText(event) {
    const text = event.detail.text;
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制到剪贴板', 'success', event.detail.label);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      showToast('已复制到剪贴板', 'success', event.detail.label);
    }
  }

  function clusterColor(index) {
    return ['#d96f43', '#36786c', '#c29a34', '#5878a4', '#9b6c9f', '#728649', '#b75f76', '#4b8c98'][
      (index ?? 0) % 8
    ];
  }

  function formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  }

  function formatFormat(format) {
    return { bibtex: 'BibTeX', json: 'JSON', csv: 'CSV', tsv: 'TSV', ris: 'RIS' }[format] ?? '书目';
  }

  function filterByStatus(nextFilter) {
    filter = nextFilter;
    activeClusterId = null;
    selectedIds = [];
  }
</script>

<svelte:head>
  <title>{library.name} · CiteWeave</title>
</svelte:head>

<div class="app-shell">
  <header class="topbar">
    <div class="brand">
      <span class="brand-mark">
        <Icon name="network" size={21} strokeWidth={1.7} />
      </span>
      <span class="brand-copy">
        <strong>CiteWeave</strong>
        <small>引文网络编辑器</small>
      </span>
    </div>

    <button class="file-context" on:click={() => (importOpen = true)} title="导入其他书目">
      <span class="file-icon"><Icon name="file" size={16} /></span>
      <span class="file-copy">
        <strong>{library.name}</strong>
        <small>{formatFormat(library.sourceFormat)} · {formatDate(library.importedAt)} · {library.entries.length} 条记录</small>
      </span>
      <Icon name="chevron" size={14} />
    </button>

    <div class="top-actions">
      <span class:saving class="save-state" title="合并记录和分析结果会写入浏览器 localStorage">
        <span class="save-dot"></span>
        {saveLabel}
      </span>
      <button class="button secondary" on:click={downloadExport}>
        <Icon name="download" size={15} />
        导出
      </button>
      <button class="button primary" on:click={() => (importOpen = true)}>
        <Icon name="upload" size={15} />
        导入书目
      </button>
    </div>
  </header>

  <main class="workspace">
    <aside class="sidebar-column">
      <Sidebar
        {library}
        {network}
        {duplicates}
        {filteredNodes}
        {selectedIds}
        {activeClusterId}
        {filter}
        {search}
        {merges}
        {history}
        on:select={handleSelect}
        on:search={setSearch}
        on:filter={setFilter}
        on:cluster={selectCluster}
        on:mergeDuplicate={mergeDuplicate}
        on:split={splitNode}
      />
    </aside>

    <section class="canvas-column" aria-label="引用网络工作区">
      <div class="metrics-strip">
        <div class="metric-card">
          <span class="metric-icon green"><Icon name="book" size={16} /></span>
          <span class="metric-copy">
            <small>文献节点</small>
            <strong>{network.metrics.nodeCount}</strong>
          </span>
          <span class="metric-detail">{network.metrics.entryCount} 条原始记录</span>
        </div>
        <div class="metric-card">
          <span class="metric-icon orange"><Icon name="network" size={16} /></span>
          <span class="metric-copy">
            <small>引用关系</small>
            <strong>{network.metrics.edgeCount}</strong>
          </span>
          <span class="metric-detail">{network.metrics.citationCount} 条来源引文</span>
        </div>
        <div class="metric-card">
          <span class="metric-icon blue"><Icon name="cluster" size={16} /></span>
          <span class="metric-copy">
            <small>引用簇</small>
            <strong>{network.metrics.clusterCount}</strong>
          </span>
          <span class="metric-detail">{network.clusters.filter((cluster) => cluster.isolated).length} 条孤立</span>
        </div>
        <button
          class:active={filter === 'uncited'}
          class="metric-card metric-button"
          on:click={() => filterByStatus('uncited')}
        >
          <span class="metric-icon amber"><Icon name="uncited" size={16} /></span>
          <span class="metric-copy">
            <small>未被引用</small>
            <strong>{network.metrics.uncitedCount}</strong>
          </span>
          <span class="metric-detail">点击查看 →</span>
        </button>
      </div>

      <div class="graph-card">
        <div class="graph-head">
          <div class="graph-title">
            <span class="live-dot"></span>
            <span>
              <strong>引用关系网络</strong>
              <small>
                {#if activeClusterId}
                  聚焦引用簇 {network.clusters.find((cluster) => cluster.id === activeClusterId)?.index + 1}
                {:else if filter !== 'all' || search}
                  已筛选 · {filteredNodes.length} 个节点
                {:else}
                  全部文献 · 点击节点查看详情
                {/if}
              </small>
            </span>
          </div>
          <div class="graph-tools">
            {#if duplicates.length}
              <button class="suggestion-pill" on:click={() => filterByStatus('duplicates')}>
                <Icon name="sparkle" size={13} />
                {duplicates.length} 组重复候选
              </button>
            {/if}
            {#if hasFocus}
              <button class="clear-filter" on:click={() => (search = '', filter = 'all', activeClusterId = null)}>
                <Icon name="close" size={12} />
                清除筛选
              </button>
            {/if}
          </div>
        </div>

        <div class="graph-canvas">
          <Graph
            {network}
            {selectedIds}
            {activeClusterId}
            {matchedIds}
            on:select={handleSelect}
            on:clear={clearSelection}
          />
        </div>

        <div class="cluster-legend-bar" aria-label="引用簇图例">
          {#each network.connectedClusters as cluster, index}
            <button
              class:active={activeClusterId === cluster.id}
              on:click={() => selectCluster({ detail: { id: cluster.id } })}
            >
              <span style={`--dot:${clusterColor(cluster.index)}`}></span>
              簇 {String(index + 1).padStart(2, '0')}
              <em>{cluster.size}</em>
            </button>
          {/each}
          {#if network.clusters.some((cluster) => cluster.isolated)}
            <span class="legend-isolated">
              <i></i>
              {network.clusters.filter((cluster) => cluster.isolated).length} 条孤立
            </span>
          {/if}
        </div>
      </div>
    </section>

    <aside class="inspector-column">
      <Inspector
        {network}
        {selectedNodes}
        {activeClusterId}
        {duplicates}
        on:split={splitNode}
        on:mergeSelected={mergeSelection}
        on:copy={copyText}
        on:select={handleSelect}
        on:clusterClear={() => (activeClusterId = null)}
      />
    </aside>
  </main>
</div>

<ImportDialog
  open={importOpen}
  error={importError}
  loading={importLoading}
  on:close={() => {
    importOpen = false;
    importError = '';
  }}
  on:file={handleFile}
  on:demo={openDemo}
/>

{#if toast}
  <div class:warning={toast.type === 'warning'} class:info={toast.type === 'info'} class="toast" role="status">
    <span class="toast-icon">
      <Icon name={toast.type === 'warning' ? 'warning' : toast.type === 'info' ? 'info' : 'check'} size={16} />
    </span>
    <span>
      <strong>{toast.message}</strong>
      {#if toast.detail}<small>{toast.detail}</small>{/if}
    </span>
    <button aria-label="关闭提示" on:click={() => (toast = null)}>
      <Icon name="close" size={13} />
    </button>
  </div>
{/if}

<style>
  .app-shell {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100vh;
    min-height: 660px;
    overflow: hidden;
    background: #f0ede5;
  }

  .topbar {
    display: flex;
    align-items: center;
    gap: 20px;
    height: 62px;
    flex: 0 0 auto;
    padding: 0 18px;
    border-bottom: 1px solid #ded8ca;
    background: rgba(249, 246, 238, 0.96);
    backdrop-filter: blur(12px);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 0 0 auto;
    width: 244px;
  }

  .brand-mark {
    display: grid;
    place-items: center;
    width: 37px;
    height: 37px;
    border-radius: 11px;
    background: #26332d;
    color: #f7f2e7;
    box-shadow: 0 3px 9px rgba(30, 41, 35, 0.16);
  }

  .brand-copy {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .brand-copy strong {
    color: #25302a;
    font-family: 'Fraunces', Georgia, serif;
    font-size: 18px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }

  .brand-copy small {
    color: #98948a;
    font-size: 8px;
    font-weight: 550;
    letter-spacing: 0.08em;
  }

  .file-context {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
    max-width: 440px;
    height: 40px;
    padding: 0 11px 0 8px;
    border: 1px solid transparent;
    border-radius: 9px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .file-context:hover {
    border-color: #dfd9cc;
    background: #fbf8f0;
  }

  .file-icon {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 27px;
    height: 29px;
    border: 1px solid #ddd5c6;
    border-radius: 6px;
    background: #fffdf8;
    color: #7d857e;
  }

  .file-copy {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 2px;
  }

  .file-copy strong {
    overflow: hidden;
    color: #424a45;
    font-size: 10px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file-copy small {
    overflow: hidden;
    color: #9b978d;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file-context :global(svg) {
    flex: 0 0 auto;
    color: #aaa69c;
  }

  .top-actions {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-left: auto;
  }

  .save-state {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-right: 4px;
    color: #8e948c;
    font-size: 8px;
    white-space: nowrap;
  }

  .save-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #6b9c7f;
  }

  .save-state.saving .save-dot {
    background: #c59b48;
    animation: save-pulse 1s ease-in-out infinite;
  }

  .button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 33px;
    padding: 0 12px;
    border-radius: 8px;
    font: inherit;
    font-size: 9px;
    font-weight: 600;
    cursor: pointer;
  }

  .button.secondary {
    border: 1px solid #d9d2c4;
    background: #fffdf8;
    color: #606760;
  }

  .button.secondary:hover {
    background: #f4efe5;
  }

  .button.primary {
    border: 1px solid #2a3a32;
    background: #293a32;
    color: #fbf7ed;
    box-shadow: 0 2px 5px rgba(33, 48, 40, 0.14);
  }

  .button.primary:hover {
    background: #1e2c25;
  }

  .workspace {
    display: grid;
    grid-template-columns: 278px minmax(0, 1fr) 334px;
    flex: 1;
    min-height: 0;
    gap: 8px;
    padding: 8px;
  }

  .sidebar-column,
  .inspector-column,
  .canvas-column {
    min-width: 0;
    min-height: 0;
  }

  .sidebar-column,
  .inspector-column {
    overflow: hidden;
    border: 1px solid #ded8ca;
    border-radius: 12px;
    box-shadow: 0 2px 10px rgba(43, 50, 45, 0.035);
  }

  .canvas-column {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .metrics-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    flex: 0 0 auto;
  }

  .metric-card {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    height: 60px;
    padding: 9px 10px;
    border: 1px solid #ded8ca;
    border-radius: 10px;
    background: #fbf9f3;
    box-shadow: 0 1px 4px rgba(45, 52, 47, 0.03);
    text-align: left;
  }

  .metric-icon {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 31px;
    height: 31px;
    border-radius: 8px;
  }

  .metric-icon.green {
    background: #e4eee8;
    color: #3f7063;
  }

  .metric-icon.orange {
    background: #f4e4d8;
    color: #ac603a;
  }

  .metric-icon.blue {
    background: #e7eaf2;
    color: #5a6990;
  }

  .metric-icon.amber {
    background: #f4ead5;
    color: #a37b32;
  }

  .metric-copy {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 1px;
  }

  .metric-copy small {
    color: #929087;
    font-size: 7.5px;
    font-weight: 550;
  }

  .metric-copy strong {
    color: #2f3832;
    font-family: 'Fraunces', Georgia, serif;
    font-size: 22px;
    font-weight: 600;
    line-height: 1;
  }

  .metric-detail {
    margin-left: auto;
    color: #aaa69b;
    font-size: 7px;
    white-space: nowrap;
  }

  .metric-button {
    font: inherit;
    cursor: pointer;
  }

  .metric-button:hover,
  .metric-button.active {
    border-color: #c7b492;
    background: #fbf6ec;
  }

  .metric-button.active {
    box-shadow: 0 0 0 2px rgba(196, 157, 86, 0.1);
  }

  .graph-card {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid #ded8ca;
    border-radius: 12px;
    background: #fbfaf6;
    box-shadow: 0 2px 12px rgba(41, 49, 44, 0.045);
  }

  .graph-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 47px;
    padding: 8px 11px 7px 14px;
    border-bottom: 1px solid #e9e3d7;
    background: rgba(252, 250, 245, 0.92);
  }

  .graph-title {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .live-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #5c927d;
    box-shadow: 0 0 0 4px rgba(92, 146, 125, 0.12);
  }

  .graph-title > span:last-child {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 1px;
  }

  .graph-title strong {
    color: #353e38;
    font-family: 'Fraunces', Georgia, serif;
    font-size: 13px;
    font-weight: 600;
  }

  .graph-title small {
    overflow: hidden;
    color: #9c988e;
    font-size: 7.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .graph-tools {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .suggestion-pill,
  .clear-filter {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 25px;
    padding: 0 8px;
    border: 1px solid #e4d3be;
    border-radius: 6px;
    background: #f9efe3;
    color: #9a603a;
    font: inherit;
    font-size: 8px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }

  .suggestion-pill:hover {
    background: #f5e6d5;
  }

  .clear-filter {
    border-color: #d8d2c5;
    background: transparent;
    color: #83877f;
  }

  .clear-filter:hover {
    background: #f1ece2;
  }

  .graph-canvas {
    flex: 1;
    min-height: 0;
  }

  .cluster-legend-bar {
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 34px;
    padding: 5px 12px;
    overflow-x: auto;
    border-top: 1px solid #e9e3d7;
    background: #faf7f0;
    scrollbar-width: none;
  }

  .cluster-legend-bar::-webkit-scrollbar {
    display: none;
  }

  .cluster-legend-bar button {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 5px;
    height: 22px;
    padding: 0 7px;
    border: 1px solid transparent;
    border-radius: 5px;
    background: transparent;
    color: #7e827a;
    font: inherit;
    font-size: 7.5px;
    cursor: pointer;
  }

  .cluster-legend-bar button:hover,
  .cluster-legend-bar button.active {
    border-color: #ddd7ca;
    background: #fffdf8;
    color: #424a44;
  }

  .cluster-legend-bar button > span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--dot);
  }

  .cluster-legend-bar em {
    color: #aaa69c;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 6.5px;
    font-style: normal;
  }

  .legend-isolated {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 5px;
    margin-left: 5px;
    color: #a29e94;
    font-size: 7.5px;
  }

  .legend-isolated i {
    width: 6px;
    height: 6px;
    border: 1px dashed #8c9189;
    border-radius: 50%;
  }

  .toast {
    display: flex;
    position: fixed;
    z-index: 80;
    right: 18px;
    bottom: 18px;
    align-items: flex-start;
    gap: 9px;
    width: min(360px, calc(100vw - 36px));
    padding: 11px;
    border: 1px solid #cfdbd3;
    border-radius: 11px;
    background: #f8fbf7;
    box-shadow: 0 14px 42px rgba(27, 40, 33, 0.18);
    animation: toast-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .toast-icon {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 8px;
    background: #e1efe6;
    color: #467861;
  }

  .toast > span:nth-child(2) {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
  }

  .toast strong {
    color: #39463e;
    font-size: 10px;
  }

  .toast small {
    color: #818b83;
    font-size: 8.5px;
    line-height: 1.45;
  }

  .toast > button {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: #9ca49d;
    cursor: pointer;
  }

  .toast.warning {
    border-color: #e6d2ba;
    background: #fcf6ec;
  }

  .toast.warning .toast-icon {
    background: #f1e2ce;
    color: #a46d38;
  }

  .toast.info {
    border-color: #d9dce5;
    background: #f7f8fb;
  }

  .toast.info .toast-icon {
    background: #e6e9f1;
    color: #5e6e96;
  }

  @keyframes save-pulse {
    50% {
      opacity: 0.3;
      transform: scale(0.75);
    }
  }

  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
  }

  @media (max-width: 1240px) {
    .workspace {
      grid-template-columns: 250px minmax(0, 1fr) 300px;
    }

    .brand {
      width: 212px;
    }

    .metric-detail {
      display: none;
    }
  }

  @media (max-width: 1040px) {
    .workspace {
      grid-template-columns: 240px minmax(0, 1fr);
    }

    .inspector-column {
      display: none;
    }

    .file-context {
      max-width: 320px;
    }
  }

  @media (max-width: 760px) {
    .app-shell {
      min-height: 100dvh;
      height: auto;
      overflow: auto;
    }

    .topbar {
      flex-wrap: wrap;
      height: auto;
      gap: 8px;
      padding: 10px 12px;
    }

    .brand {
      width: auto;
    }

    .file-context {
      order: 3;
      width: 100%;
      max-width: none;
    }

    .save-state,
    .button.secondary {
      display: none;
    }

    .workspace {
      display: flex;
      height: auto;
      min-height: calc(100dvh - 108px);
      flex-direction: column;
    }

    .canvas-column {
      order: -1;
    }

    .metrics-strip {
      grid-template-columns: repeat(2, 1fr);
    }

    .metric-card {
      height: 54px;
    }

    .graph-card {
      min-height: 560px;
    }

    .sidebar-column {
      height: 560px;
    }

    .inspector-column {
      display: block;
      height: 680px;
    }
  }
</style>
