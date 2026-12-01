<script lang="ts">
  import { tick } from 'svelte';
  import AddPackageModal from './components/AddPackageModal.svelte';
  import GraphCanvas from './components/GraphCanvas.svelte';
  import Icon from './components/Icon.svelte';
  import Inspector from './components/Inspector.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import {
    analyzeCycles,
    buildVisibleGraph,
    computeStats,
    findConflicts,
    getRootNode,
    normalizeProject,
  } from './lib/graph';
  import { parseDependencyFile, exportProject } from './lib/import';
  import { layoutProject } from './lib/layout';
  import { createSampleProject, createStressProject } from './lib/sample';
  import { downloadText, loadProject, saveProject } from './lib/storage';
  import type {
    DependencyEdge,
    DependencyKind,
    DependencyNode,
    DependencyProject,
    EdgeKind,
    ViewFilter,
  } from './lib/types';
  import { makeId, formatNumber, formatTimestamp } from './lib/utils';

  type CanvasApi = {
    fitToView: () => void;
    focusNode: (id: string, targetZoom?: number) => void;
    zoomIn: () => void;
    zoomOut: () => void;
    getZoom: () => number;
  };

  type AddPayload = {
    mode: 'new' | 'link';
    name?: string;
    version?: string;
    kind?: DependencyKind;
    targetId?: string;
    constraint: string;
    edgeKind: EdgeKind;
    connectFrom: boolean;
  };

  type Toast = { message: string; tone: 'success' | 'error' | 'info' };

  const storedProject = loadProject();
  const initial = layoutProject(storedProject ?? createSampleProject(), !storedProject);

  let project = $state<DependencyProject>(initial);
  let selectedId = $state<string | null>(getRootNode(initial)?.id ?? null);
  let filter = $state<ViewFilter>('all');
  let search = $state('');
  let zoom = $state(1);
  let revision = $state(0);
  let saveState = $state<'saved' | 'saving' | 'error'>('saved');
  let toast = $state<Toast | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let graphCanvas = $state<CanvasApi | undefined>();
  let fileInput: HTMLInputElement;
  let searchInput: HTMLInputElement;
  let modalOpen = $state(false);
  let modalMode = $state<'new' | 'link'>('new');
  let modalSourceId = $state<string | null>(null);
  let menuOpen = $state(false);
  let dragActive = $state(false);
  let lastSaved = $state(new Date());

  let conflicts = $derived(findConflicts(project.nodes));
  let cycles = $derived(analyzeCycles(project.nodes, project.edges));
  let stats = $derived(computeStats(project, conflicts, cycles));
  let visible = $derived(buildVisibleGraph(project, filter, search, conflicts, cycles));
  let conflictNodeIds = $derived(
    new Set(conflicts.flatMap((group) => [...group.nodeIds])),
  );
  let collapsedSet = $derived(new Set(project.collapsed));
  let childCounts = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const edge of project.edges) {
      counts.set(edge.from, (counts.get(edge.from) ?? 0) + 1);
    }
    return counts;
  });
  let selectedNode = $derived(
    project.nodes.find((node) => node.id === selectedId) ?? null,
  );
  let selectedConflict = $derived(
    selectedNode
      ? conflicts.find((group) => group.nodeIds.has(selectedNode!.id)) ?? null
      : null,
  );
  let selectedCycle = $derived(
    selectedNode
      ? cycles.groups.find((group) => group.nodeIds.includes(selectedNode!.id)) ?? null
      : null,
  );
  let selectedChildCount = $derived(
    selectedNode ? childCounts.get(selectedNode.id) ?? 0 : 0,
  );
  let queryActive = $derived(search.trim().length > 0);
  let modalSource = $derived(
    project.nodes.find((node) => node.id === modalSourceId) ?? null,
  );

  $effect(() => {
    revision;
    saveState = 'saving';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const ok = saveProject(project);
      saveState = ok ? 'saved' : 'error';
      if (ok) lastSaved = new Date();
    }, 420);
    return () => clearTimeout(saveTimer);
  });

  function touch(): void {
    revision += 1;
  }

  function notify(message: string, tone: Toast['tone'] = 'success'): void {
    toast = { message, tone };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast = null;
    }, 3200);
  }

  function replaceProject(next: DependencyProject, message: string): void {
    project = next;
    selectedId = getRootNode(next)?.id ?? next.nodes[0]?.id ?? null;
    filter = 'all';
    search = '';
    touch();
    notify(message);
    tick().then(() =>
      requestAnimationFrame(() => {
        const root = getRootNode(next);
        if (next.nodes.length > 300 && root) graphCanvas?.focusNode(root.id, 0.7);
        else graphCanvas?.fitToView();
      }),
    );
  }

  async function importFile(file: File): Promise<void> {
    try {
      if (file.size > 32 * 1024 * 1024) {
        throw new Error('文件超过 32 MB，请先精简依赖描述文件。');
      }
      const text = await file.text();
      const parsed = parseDependencyFile(file.name, text);
      const next = layoutProject(parsed, true);
      replaceProject(
        next,
        `已导入 ${file.name}：${formatNumber(next.nodes.length)} 个节点，${formatNumber(next.edges.length)} 条约束`,
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : '导入失败，请检查文件。', 'error');
    }
  }

  function handleFileInput(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) void importFile(file);
    input.value = '';
  }

  function handleDrop(event: DragEvent): void {
    event.preventDefault();
    dragActive = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) void importFile(file);
  }

  function loadSample(): void {
    menuOpen = false;
    replaceProject(layoutProject(createSampleProject(), true), '已载入内置示例图谱');
  }

  function loadStress(): void {
    menuOpen = false;
    replaceProject(
      layoutProject(createStressProject(), true),
      '已载入 1,100+ 节点压力样例，可测试折叠与筛选',
    );
  }

  function resetLayout(): void {
    menuOpen = false;
    project = layoutProject(project, true);
    touch();
    tick().then(() =>
      requestAnimationFrame(() => {
        const root = getRootNode(project);
        if (project.nodes.length > 300 && root) graphCanvas?.focusNode(root.id, 0.7);
        else graphCanvas?.fitToView();
      }),
    );
    notify('已重新计算分层布局');
  }

  function exportCurrent(): void {
    const safeName = project.name.replace(/[^a-zA-Z0-9@._-]+/g, '-');
    downloadText(`depmap-${safeName || 'graph'}.json`, exportProject(project));
    notify('已导出当前依赖图 JSON');
  }

  function updateNode(id: string, patch: Partial<DependencyNode>): void {
    const node = project.nodes.find((item) => item.id === id);
    if (!node) return;
    Object.assign(node, patch);
    touch();
  }

  function updateEdge(id: string, patch: Partial<DependencyEdge>): void {
    const edge = project.edges.find((item) => item.id === id);
    if (!edge) return;
    Object.assign(edge, patch);
    touch();
  }

  function deleteEdge(id: string): void {
    project.edges = project.edges.filter((edge) => edge.id !== id);
    touch();
  }

  function deleteNode(id: string): void {
    const node = project.nodes.find((item) => item.id === id);
    if (!node) return;
    const related = project.edges.filter((edge) => edge.from === id || edge.to === id).length;
    if (!window.confirm(`删除 ${node.name}@${node.version} 及其 ${related} 条约束？`)) return;
    project.nodes = project.nodes.filter((item) => item.id !== id);
    project.edges = project.edges.filter((edge) => edge.from !== id && edge.to !== id);
    project.collapsed = project.collapsed.filter((nodeId) => nodeId !== id);
    if (project.nodes.length > 0 && !project.nodes.some((item) => item.kind === 'root')) {
      project.nodes[0].kind = 'root';
    }
    if (selectedId === id) {
      selectedId = getRootNode(project)?.id ?? project.nodes[0]?.id ?? null;
    }
    touch();
    notify(`已删除 ${node.name}@${node.version}`);
  }

  function toggleCollapse(id: string): void {
    const next = new Set(project.collapsed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    project.collapsed = [...next];
    touch();
  }

  function collapseAll(): void {
    project.collapsed = project.nodes
      .filter((node) => node.kind !== 'root' && (childCounts.get(node.id) ?? 0) > 0)
      .map((node) => node.id);
    touch();
    notify('已折叠到根节点的一层依赖');
  }

  function expandAll(): void {
    project.collapsed = [];
    touch();
    notify('已展开全部子依赖');
  }

  function changeFilter(nextFilter: ViewFilter): void {
    filter = nextFilter;
    tick().then(() =>
      requestAnimationFrame(() => {
        if (visible.nodes.length > 90) {
          const target =
            selectedId && visible.visibleIds.has(selectedId)
              ? selectedId
              : visible.nodes[0]?.id;
          if (target) {
            graphCanvas?.focusNode(target, 0.68);
            return;
          }
        }
        graphCanvas?.fitToView();
      }),
    );
  }

  async function handleAddPackage(payload: AddPayload): Promise<void> {
    const source = project.nodes.find((node) => node.id === modalSourceId) ?? null;
    if (payload.mode === 'new') {
      const id = makeId('node');
      const outgoing = source ? childCounts.get(source.id) ?? 0 : 0;
      const bounds = project.nodes.reduce(
        (acc, node) => ({
          minX: Math.min(acc.minX, node.x),
          maxX: Math.max(acc.maxX, node.x),
          minY: Math.min(acc.minY, node.y),
          maxY: Math.max(acc.maxY, node.y),
        }),
        { minX: 0, maxX: 0, minY: 0, maxY: 0 },
      );
      const newNode: DependencyNode = {
        id,
        name: payload.name!,
        version: payload.version!,
        kind: payload.kind ?? 'runtime',
        x: source ? source.x + 340 : bounds.maxX + 360,
        y: source ? source.y + outgoing * 106 : bounds.maxY + 120,
      };
      project.nodes.push(newNode);
      if (source && payload.connectFrom) {
        project.edges.push({
          id: makeId('edge'),
          from: source.id,
          to: id,
          constraint: payload.constraint,
          kind: payload.edgeKind,
        });
      }
      selectedId = id;
      modalOpen = false;
      touch();
      notify(`已创建 ${newNode.name}@${newNode.version}`);
      await tick();
      requestAnimationFrame(() => graphCanvas?.fitToView());
      return;
    }

    const target = project.nodes.find((node) => node.id === payload.targetId);
    if (!source || !target) {
      notify('缺少约束来源或目标节点。', 'error');
      return;
    }
    const duplicate = project.edges.some(
      (edge) => edge.from === source.id && edge.to === target.id && edge.kind === payload.edgeKind,
    );
    if (duplicate) {
      notify('这两个节点之间已存在同类型约束。', 'error');
      return;
    }
    project.edges.push({
      id: makeId('edge'),
      from: source.id,
      to: target.id,
      constraint: payload.constraint,
      kind: payload.edgeKind,
    });
    selectedId = target.id;
    modalOpen = false;
    touch();
    notify(`已添加 ${source.name} → ${target.name} 的约束`);
  }

  function openAddDialog(sourceId: string | null, mode: 'new' | 'link' = 'new'): void {
    modalSourceId = sourceId;
    modalMode = mode;
    modalOpen = true;
  }

  function moveNode(id: string, x: number, y: number): void {
    const node = project.nodes.find((item) => item.id === id);
    if (!node) return;
    node.x = x;
    node.y = y;
    touch();
  }

  function clearGraph(): void {
    menuOpen = false;
    if (!window.confirm('清空当前图谱？数据仍可通过重新导入恢复。')) return;
    const empty: DependencyProject = normalizeProject({
      schemaVersion: 1,
      name: '空白依赖图',
      version: '1.0.0',
      source: '本地空白项目',
      importedAt: new Date().toISOString(),
      nodes: [],
      edges: [],
      collapsed: [],
    });
    project = empty;
    selectedId = null;
    filter = 'all';
    search = '';
    touch();
    notify('当前图谱已清空');
  }

  function handleGlobalKeydown(event: KeyboardEvent): void {
    if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === 'k') {
      event.preventDefault();
      searchInput?.focus();
    }
  }
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<div
  class="app-shell"
  class:drop-active={dragActive}
  role="application"
  aria-label="软件包依赖地图编辑器"
  ondragover={(event) => {
    event.preventDefault();
    dragActive = true;
  }}
  ondragleave={(event) => {
    if (event.target === event.currentTarget) dragActive = false;
  }}
  ondrop={handleDrop}
>
  <header class="topbar">
    <div class="brand">
      <div class="brand-mark">
        <span></span>
        <Icon name="package" size={18} strokeWidth={2} />
      </div>
      <div class="brand-name">
        <strong>DepMap</strong>
        <span>依赖地图</span>
      </div>
    </div>

    <div class="topbar-divider"></div>
    <div class="project-crumb">
      <span>项目</span>
      <strong>{project.name}</strong>
      <small>v{project.version}</small>
    </div>

    <div class="topbar-stats">
      <span class="stat-chip">
        <b>{formatNumber(stats.nodes)}</b>
        节点
      </span>
      <button
        class="stat-chip conflict-chip"
        class:active={filter === 'conflicts'}
        onclick={() => changeFilter('conflicts')}
      >
        <span class="status-dot danger"></span>
        <b>{stats.conflicts}</b>
        冲突
      </button>
      <button
        class="stat-chip cycle-chip"
        class:active={filter === 'cycles'}
        onclick={() => changeFilter('cycles')}
      >
        <span class="status-dot warn"></span>
        <b>{stats.cycles}</b>
        循环
      </button>
    </div>

    <div class="topbar-actions">
      <div class="save-state" class:error={saveState === 'error'}>
        <span class="save-dot"></span>
        {#if saveState === 'saving'}
          正在保存
        {:else if saveState === 'error'}
          保存空间不足
        {:else}
          已保存 · {formatTimestamp(lastSaved.toISOString())}
        {/if}
      </div>
      <details class="more-menu" bind:open={menuOpen}>
        <summary class="icon-button" aria-label="更多操作">
          <Icon name="more" size={18} />
        </summary>
        <div class="menu-panel">
          <button onclick={loadSample}>
            <Icon name="sparkles" size={15} />
            载入内置示例
          </button>
          <button onclick={loadStress}>
            <Icon name="layers" size={15} />
            1000+ 节点压力样例
          </button>
          <button onclick={resetLayout}>
            <Icon name="layout" size={15} />
            重新整理布局
          </button>
          <button onclick={exportCurrent}>
            <Icon name="download" size={15} />
            导出当前图谱
          </button>
          <div class="menu-separator"></div>
          <button class="danger-menu-item" onclick={clearGraph}>
            <Icon name="trash" size={15} />
            清空当前图谱
          </button>
        </div>
      </details>
      <button class="secondary-button topbar-button" onclick={exportCurrent}>
        <Icon name="download" size={15} />
        导出
      </button>
      <button class="primary-button topbar-button" onclick={() => fileInput.click()}>
        <Icon name="upload" size={15} />
        导入依赖
      </button>
      <input
        bind:this={fileInput}
        class="visually-hidden"
        type="file"
        accept=".json,application/json"
        onchange={handleFileInput}
      />
    </div>
  </header>

  <div class="workspace">
    <Sidebar
      {project}
      {stats}
      {conflicts}
      {cycles}
      {filter}
      visibleCount={visible.nodes.length}
      {selectedId}
      onfilter={changeFilter}
      onselect={(id) => (selectedId = id)}
      oncollapseall={collapseAll}
      onexpandall={expandAll}
    />

    <main class="stage">
      <GraphCanvas
        bind:this={graphCanvas}
        nodes={visible.nodes}
        edges={visible.edges}
        {selectedId}
        highlightedIds={visible.highlightedIds}
        contextIds={visible.contextIds}
        collapsed={collapsedSet}
        collapsedChildCount={visible.collapsedChildCount}
        {childCounts}
        {conflictNodeIds}
        cycleNodeIds={cycles.nodeIds}
        cycleEdgeIds={cycles.edgeIds}
        {queryActive}
        onselect={(id) => (selectedId = id)}
        onmove={moveNode}
        ontoggle={toggleCollapse}
        onzoom={(value) => (zoom = value)}
      />

      <div class="canvas-toolbar">
        <div class="search-field canvas-search">
          <Icon name="search" size={16} />
          <input
            bind:this={searchInput}
            bind:value={search}
            placeholder="搜索包名或版本…"
            spellcheck="false"
          />
          {#if search}
            <button class="search-clear" aria-label="清空搜索" onclick={() => (search = '')}>
              <Icon name="close" size={13} />
            </button>
          {:else}
            <kbd>⌘K</kbd>
          {/if}
        </div>
        <div class="toolbar-group">
          <button
            class="icon-button"
            title="缩小"
            aria-label="缩小"
            onclick={() => graphCanvas?.zoomOut()}
          >
            <Icon name="minus" size={17} />
          </button>
          <button class="zoom-readout" onclick={() => graphCanvas?.fitToView()}>
            {Math.round(zoom * 100)}%
          </button>
          <button
            class="icon-button"
            title="放大"
            aria-label="放大"
            onclick={() => graphCanvas?.zoomIn()}
          >
            <Icon name="plus" size={17} />
          </button>
          <span class="toolbar-separator"></span>
          <button
            class="icon-button"
            title="适应视图"
            aria-label="适应视图"
            onclick={() => graphCanvas?.fitToView()}
          >
            <Icon name="fit" size={16} />
          </button>
          <button
            class="icon-button"
            title="自动整理布局"
            aria-label="自动整理布局"
            onclick={resetLayout}
          >
            <Icon name="layout" size={16} />
          </button>
        </div>
        <button class="add-node-button" onclick={() => openAddDialog(null)}>
          <Icon name="plus" size={15} />
          新建包
        </button>
      </div>

      <div class="canvas-context">
        <span class="context-dot"></span>
        {#if queryActive}
          搜索 “{search}” · {visible.nodes.length} 个关联节点
        {:else if filter === 'conflicts'}
          版本冲突节点及直接关联
        {:else if filter === 'cycles'}
          循环依赖节点及直接关联
        {:else}
          {formatNumber(visible.nodes.length)} 个可见节点 · {formatNumber(visible.edges.length)} 条约束
        {/if}
      </div>

      {#if visible.nodes.length === 0}
        <div class="canvas-empty-state">
          <div class="empty-icon"><Icon name="search" size={23} /></div>
          <strong>{project.nodes.length === 0 ? '导入依赖文件开始绘制' : '没有匹配的节点'}</strong>
          <span>
            {project.nodes.length === 0
              ? '支持 package.json、package-lock.json 与 DepMap JSON。'
              : '调整搜索词或切换到全部节点。'}
          </span>
          {#if project.nodes.length === 0}
            <button class="primary-button" onclick={() => fileInput.click()}>
              <Icon name="upload" size={15} />
              选择本地文件
            </button>
          {:else}
            <button
              class="secondary-button"
              onclick={() => {
                search = '';
                filter = 'all';
              }}
            >
              重置筛选
            </button>
          {/if}
        </div>
      {/if}

      <div class="canvas-legend">
        <span><i class="legend-line runtime"></i>runtime</span>
        <span><i class="legend-line dev"></i>dev</span>
        <span><i class="legend-line peer"></i>peer</span>
        <span><i class="legend-line optional"></i>optional</span>
      </div>

      <div class="canvas-footer">
        <span><Icon name="info" size={13} /> 拖拽画布平移 · 拖拽节点调整位置</span>
        <span class="local-pill"><Icon name="shield" size={13} /> 本地处理</span>
      </div>
    </main>

    <Inspector
      {project}
      node={selectedNode}
      conflictGroup={selectedConflict}
      cycleGroup={selectedCycle}
      childCount={selectedChildCount}
      collapsed={selectedNode ? collapsedSet.has(selectedNode.id) : false}
      onupdate={updateNode}
      onupdateedge={updateEdge}
      ondeleteedge={deleteEdge}
      onaddedge={() => selectedNode && openAddDialog(selectedNode.id, 'link')}
      ondelete={deleteNode}
      ontoggle={toggleCollapse}
      onselect={(id) => (selectedId = id)}
    />
  </div>
</div>

{#if modalOpen}
  <AddPackageModal
    nodes={project.nodes}
    sourceNode={modalSource}
    initialMode={modalMode}
    onclose={() => (modalOpen = false)}
    onsubmit={handleAddPackage}
  />
{/if}

{#if toast}
  <div class="toast" class:error={toast.tone === 'error'} class:info={toast.tone === 'info'}>
    <span class="toast-icon">
      <Icon
        name={toast.tone === 'error' ? 'warning' : toast.tone === 'info' ? 'info' : 'check'}
        size={15}
      />
    </span>
    {toast.message}
  </div>
{/if}

{#if dragActive}
  <div class="drop-overlay">
    <div class="drop-target">
      <Icon name="upload" size={30} />
      <strong>松开以导入依赖文件</strong>
      <span>文件只在当前浏览器内解析</span>
    </div>
  </div>
{/if}
