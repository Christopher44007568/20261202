<script lang="ts">
  import GraphCanvas from './components/GraphCanvas.svelte';
  import NodeInspector from './components/NodeInspector.svelte';
  import OverlapPanel from './components/OverlapPanel.svelte';
  import RoleDeleteModal from './components/RoleDeleteModal.svelte';
  import Toolbar from './components/Toolbar.svelte';
  import TracePanel from './components/TracePanel.svelte';
  import { downloadJson, saveGraph, saveSamples } from './lib/storage';
  import { store } from './lib/store.svelte';
  import { FIELDS } from './lib/samples';
  import type { Graph, GraphNode, SampleValue } from './lib/types';

  let rightTab = $state<'inspect' | 'trace' | 'overlap'>('inspect');
  let toast = $state<string>('');

  $effect(() => {
    saveGraph(store.graph);
  });
  $effect(() => {
    saveSamples(store.samples);
  });

  const showToast = (message: string) => {
    toast = message;
    setTimeout(() => {
      if (toast === message) toast = '';
    }, 2600);
  };

  function addNode(type: GraphNode['type']): void {
    const offset = store.graph.nodes.length * 18;
    store.addNode(type, 120 + offset, 120 + offset);
    rightTab = 'inspect';
  }

  function focusNode(nodeId: string): void {
    store.selectNode(nodeId);
    rightTab = 'inspect';
  }

  function exportRules(): void {
    downloadJson('approval-rules.json', store.graph);
    showToast('规则已导出为 JSON（浏览器本地下载）');
  }

  function exportTraces(): void {
    downloadJson('approval-traces.json', {
      generatedAt: new Date().toISOString(),
      graph: store.graph,
      overlaps: store.overlaps,
      traces: store.traces
    });
    showToast('追踪结果已导出');
  }

  function importRules(file: File): void {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Graph;
        if (!Array.isArray(parsed.nodes)) throw new Error('invalid');
        store.importGraph(parsed);
        showToast('规则导入成功');
      } catch {
        showToast('导入失败：文件不是有效的规则 JSON');
      }
    };
    reader.readAsText(file);
  }

  function resetAll(): void {
    if (window.confirm('确定恢复内置示例规则与样例数据？当前修改会被覆盖。')) {
      store.resetAll();
      showToast('已重置为内置示例');
    }
  }

  function updateSampleValue(field: string, raw: string): void {
    const sample = store.samples[store.selectedSampleIndex];
    if (!sample) return;
    const meta = FIELDS.find((item) => item.name === field);
    let value: SampleValue = raw;
    if (meta?.kind === 'number') value = raw === '' ? 0 : Number(raw);
    if (meta?.kind === 'boolean') value = raw === 'true';
    sample.data[field] = value;
  }

  function valueForInput(field: string): string {
    const sample = store.samples[store.selectedSampleIndex];
    const value = sample?.data[field];
    return value === undefined ? '' : String(value);
  }

  const activeTrace = $derived(store.selectedTrace ?? null);
  const overlapCount = $derived(store.overlaps.length);
</script>

<div class="app">
  <Toolbar
    onadd={addNode}
    onexport={exportRules}
    onimport={importRules}
    onexporttrace={exportTraces}
    onreset={resetAll}
  />

  <div class="layout">
    <main class="canvas-wrap">
      <GraphCanvas
        nodes={store.graph.nodes}
        rootId={store.graph.rootId}
        selectedNodeId={store.selectedNodeId}
        activeTrace={activeTrace}
        onselect={(id) => store.selectNode(id)}
        onmove={(id, x, y) => store.updateNodePosition(id, x, y)}
        onsetroot={(id) => {
          store.setRoot(id);
          showToast('已切换入口节点');
        }}
      />
      <div class="canvas-hint">
        拖拽节点调整布局 · 单击选中 · 双击设为入口 · 右侧选择样例后高亮命中路径
      </div>
    </main>

    <aside class="sidebar">
      <nav class="tabs">
        <button class:active={rightTab === 'inspect'} onclick={() => (rightTab = 'inspect')}>
          节点配置
        </button>
        <button class:active={rightTab === 'trace'} onclick={() => (rightTab = 'trace')}>
          路径追踪
        </button>
        <button class:active={rightTab === 'overlap'} onclick={() => (rightTab = 'overlap')}>
          重叠检查
          {#if overlapCount > 0}<span class="tab-badge">{overlapCount}</span>{/if}
        </button>
      </nav>

      <div class="tab-body">
        {#if rightTab === 'inspect'}
          {#if store.selectedNode}
            <NodeInspector
              node={store.selectedNode}
              graph={store.graph}
              onreorder={(id, from, to) => store.reorderBranch(id, from, to)}
              onaddbranch={(id) => store.addBranch(id)}
              onsetroot={(id) => store.setRoot(id)}
              onrequestdelete={(id) => store.requestDeleteNode(id)}
            />
          {:else}
            <div class="empty">
              <p>未选中节点。</p>
              <p class="muted">在画布中单击节点进行配置，或从顶部工具栏新增条件、角色、结果节点。</p>
            </div>
          {/if}
        {:else if rightTab === 'trace'}
          <TracePanel
            samples={store.samples}
            traces={store.traces}
            selectedIndex={store.selectedSampleIndex}
            graph={store.graph}
            onselect={(index) => (store.selectedSampleIndex = index)}
            onaddsample={() => store.addSample()}
            onremovesample={(index) => store.removeSample(index)}
          />
          {#if store.samples[store.selectedSampleIndex]}
            <div class="sample-editor">
              <h4>编辑当前样例数据</h4>
              <label class="se-field">
                <span>样例名称</span>
                <input bind:value={store.samples[store.selectedSampleIndex].name} />
              </label>
              {#each FIELDS as field (field.name)}
                <label class="se-field">
                  <span>{field.label}（{field.name}）</span>
                  {#if field.kind === 'boolean'}
                    <select
                      value={valueForInput(field.name)}
                      onchange={(event) => updateSampleValue(field.name, event.currentTarget.value)}
                    >
                      <option value="true">true</option>
                      <option value="false">false</option>
                    </select>
                  {:else}
                    <input
                      type={field.kind === 'number' ? 'number' : 'text'}
                      value={valueForInput(field.name)}
                      oninput={(event) => updateSampleValue(field.name, event.currentTarget.value)}
                    />
                  {/if}
                </label>
              {/each}
            </div>
          {/if}
        {:else}
          <OverlapPanel
            warnings={store.overlaps}
            graph={store.graph}
            samples={store.samples}
            onfocusnode={focusNode}
          />
        {/if}
      </div>
    </aside>
  </div>

  {#if store.pendingRoleDelete}
    <RoleDeleteModal
      pending={store.pendingRoleDelete}
      graph={store.graph}
      onconfirm={(target) => {
        store.confirmDeleteRole(target);
        showToast(target === null ? '已清空引用并删除角色' : '已重新分配引用并删除角色');
      }}
      oncancel={() => {
        store.cancelDeleteRole();
        showToast('已阻止删除：角色仍被引用');
      }}
    />
  {/if}

  {#if toast}
    <div class="toast" role="status">{toast}</div>
  {/if}
</div>

<style>
  .app {
    height: 100vh;
    display: flex;
    flex-direction: column;
    background: #f4f6fa;
  }
  .layout {
    flex: 1;
    display: grid;
    grid-template-columns: 1fr 380px;
    min-height: 0;
  }
  .canvas-wrap {
    position: relative;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .canvas-hint {
    padding: 6px 14px;
    font-size: 11px;
    color: #8a94a6;
    background: #fff;
    border-top: 1px solid #eef0f4;
  }
  .sidebar {
    background: #fff;
    border-left: 1px solid #e6e9ef;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .tabs {
    display: flex;
    border-bottom: 1px solid #e6e9ef;
    flex: none;
  }
  .tabs button {
    flex: 1;
    padding: 11px 4px;
    border: none;
    background: none;
    font-size: 13px;
    color: #6b7488;
    cursor: pointer;
    border-bottom: 2px solid transparent;
  }
  .tabs button.active {
    color: #3b6fe0;
    border-bottom-color: #3b6fe0;
    font-weight: 700;
  }
  .tab-badge {
    display: inline-block;
    background: #e0455a;
    color: #fff;
    border-radius: 9px;
    font-size: 10px;
    padding: 1px 6px;
    margin-left: 3px;
  }
  .tab-body {
    padding: 14px;
    overflow-y: auto;
    flex: 1;
  }
  .empty {
    color: #4a5468;
    font-size: 13px;
  }
  .muted {
    color: #8a94a6;
    font-size: 12px;
    line-height: 1.7;
  }
  .sample-editor {
    margin-top: 14px;
    border-top: 1px solid #eef0f4;
    padding-top: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .sample-editor h4 {
    margin: 0;
    font-size: 13px;
    color: #38425a;
  }
  .se-field {
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 11px;
    color: #8a94a6;
  }
  .se-field input,
  .se-field select {
    padding: 6px 8px;
    border: 1px solid #cfd6e0;
    border-radius: 6px;
    font-size: 12px;
  }
  .toast {
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    background: #1f2733;
    color: #fff;
    padding: 9px 18px;
    border-radius: 20px;
    font-size: 13px;
    z-index: 60;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.3);
  }
  @media (max-width: 980px) {
    .layout {
      grid-template-columns: 1fr;
      grid-template-rows: 1fr auto;
    }
  }
</style>
