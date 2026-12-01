import { LitElement, css, html } from 'lit';
import './styles.css';
import {
  edgeOtherEnd,
  findEdge,
  findNode,
  makeEdge,
  makeNode,
} from './evac/model.js';
import { planEvacuation } from './evac/routing.js';
import {
  clearState,
  exportStateJSON,
  importStateJSON,
  loadState,
  saveState,
} from './evac/storage.js';
import './ui/graph-canvas.js';
import './ui/inspector-panel.js';
import './ui/planner-panel.js';

export class EvacApp extends LitElement {
  static properties = {
    graph: { state: true },
    selectedNodeId: { state: true },
    selectedEdgeId: { state: true },
    planner: { state: true },
    connectSourceId: { state: true },
    toast: { state: true },
  };

  static styles = css`
    :host {
      display: grid;
      grid-template-rows: auto 1fr;
      gap: 12px;
      padding: 14px;
      height: 100vh;
    }
    header {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 14px;
    }
    header h1 {
      font-size: 16px;
      margin: 0 12px 0 0;
      white-space: nowrap;
    }
    .group {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .divider {
      width: 1px;
      height: 24px;
      background: var(--border);
    }
    main {
      display: grid;
      grid-template-columns: 1fr 320px;
      gap: 12px;
      min-height: 0;
    }
    aside {
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow-y: auto;
      min-height: 0;
    }
    .toast {
      position: fixed;
      top: 16px;
      right: 16px;
      background: var(--panel-2);
      border: 1px solid var(--accent);
      border-radius: 10px;
      padding: 10px 14px;
      font-size: 13px;
      z-index: 10;
      max-width: 360px;
    }
    .save-state {
      margin-left: auto;
      font-size: 12px;
      color: var(--muted);
    }
    @media (max-width: 980px) {
      main {
        grid-template-columns: 1fr;
      }
    }
  `;

  constructor() {
    super();
    const state = loadState();
    this.graph = state.graph;
    this.selectedNodeId = state.selectedNodeId;
    this.selectedEdgeId = state.selectedEdgeId;
    this.planner = state.planner;
    this.connectSourceId = null;
    this.toast = '';
    this._saveTimer = null;
    this._toastTimer = null;
  }

  // ---- 持久化与提示 -------------------------------------------------

  _persist() {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      saveState(this._snapshot());
    }, 300);
  }

  _snapshot() {
    return {
      graph: this.graph,
      selectedNodeId: this.selectedNodeId,
      selectedEdgeId: this.selectedEdgeId,
      planner: this.planner,
    };
  }

  _showToast(message) {
    this.toast = message;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => (this.toast = ''), 3200);
  }

  // 任何影响可达性/容量的结构变更都提升版本号，旧规划结果立即失效
  _bumpVersion() {
    this.graph = { ...this.graph, version: this.graph.version + 1 };
    this._invalidatePlan();
  }

  _invalidatePlan() {
    if (!this.planner.result) return;
    this.planner = { ...this.planner };
  }

  get _planStale() {
    return Boolean(
      this.planner?.result && this.planner.resultVersion !== this.graph.version,
    );
  }

  // ---- 节点操作 -----------------------------------------------------

  _addNode(type) {
    const node = makeNode({
      type,
      label: `${{ room: '房间', corridor: '走廊', stair: '楼梯', exit: '出口' }[type]} ${
        this.graph.nodes.length + 1
      }`,
      x: 180 + Math.random() * 480,
      y: 140 + Math.random() * 360,
    });
    this.graph = { ...this.graph, nodes: [...this.graph.nodes, node] };
    this.selectedNodeId = node.id;
    this.selectedEdgeId = null;
    this._bumpVersion();
    this._persist();
  }

  _updateNode(event) {
    const { nodeId, patch } = event.detail;
    const structural = 'type' in patch;
    this.graph = {
      ...this.graph,
      nodes: this.graph.nodes.map((node) =>
        node.id === nodeId ? { ...node, ...patch } : node,
      ),
    };
    if (structural) this._bumpVersion();
    this._persist();
  }

  _deleteNode(event) {
    const { nodeId } = event.detail;
    this.graph = {
      ...this.graph,
      nodes: this.graph.nodes.filter((node) => node.id !== nodeId),
      edges: this.graph.edges.filter(
        (edge) => edge.from !== nodeId && edge.to !== nodeId,
      ),
    };
    if (this.selectedNodeId === nodeId) this.selectedNodeId = null;
    if (this.planner.sourceId === nodeId) {
      this.planner = { sourceId: null, result: null, resultVersion: 0 };
    }
    this.connectSourceId = null;
    this._bumpVersion();
    this._persist();
  }

  _onNodeMove(event) {
    const { nodeId, x, y, committed } = event.detail;
    if (!committed) {
      this.graph = {
        ...this.graph,
        nodes: this.graph.nodes.map((node) =>
          node.id === nodeId ? { ...node, x, y } : node,
        ),
      };
      return;
    }
    this._bumpVersion();
    this._persist();
  }

  // ---- 路径操作 -----------------------------------------------------

  _addEdge() {
    this.connectSourceId = this.selectedNodeId;
    if (!this.connectSourceId) {
      this._showToast('请先选中一个节点作为路径起点，再点击“连接节点”。');
      return;
    }
    this.selectedEdgeId = null;
    this._showToast('连线模式：在画布中点击目标节点完成连接。');
  }

  _selectNode(event) {
    const { nodeId } = event.detail;
    if (this.connectSourceId) {
      this._completeConnection(nodeId);
      return;
    }
    this.selectedNodeId = nodeId;
    this.selectedEdgeId = null;
  }

  _completeConnection(targetId) {
    const sourceId = this.connectSourceId;
    this.connectSourceId = null;
    if (targetId === sourceId) {
      this._showToast('不能连接节点自身。');
      return;
    }
    const exists = this.graph.edges.some(
      (edge) =>
        (edge.from === sourceId && edge.to === targetId) ||
        (edge.from === targetId && edge.to === sourceId),
    );
    if (exists) {
      this._showToast('两个节点之间已存在路径。');
      return;
    }
    const edge = makeEdge({ from: sourceId, to: targetId, directed: false });
    this.graph = { ...this.graph, edges: [...this.graph.edges, edge] };
    this.selectedEdgeId = edge.id;
    this.selectedNodeId = null;
    this._bumpVersion();
    this._persist();
    this._showToast('路径已创建，可在右侧设置容量与单向限制。');
  }

  _updateEdge(event) {
    const { edgeId, patch } = event.detail;
    this.graph = {
      ...this.graph,
      edges: this.graph.edges.map((edge) =>
        edge.id === edgeId ? { ...edge, ...patch } : edge,
      ),
    };
    this._bumpVersion();
    this._persist();
  }

  _flipEdge(event) {
    const edge = findEdge(this.graph, event.detail.edgeId);
    if (!edge) return;
    this.graph = {
      ...this.graph,
      edges: this.graph.edges.map((item) =>
        item.id === edge.id ? { ...item, from: item.to, to: item.from } : item,
      ),
    };
    this._bumpVersion();
    this._persist();
    this._showToast(`路径方向已翻转：${edge.to} → ${edge.from}`);
  }

  _deleteEdge(event) {
    const { edgeId } = event.detail;
    this.graph = {
      ...this.graph,
      edges: this.graph.edges.filter((edge) => edge.id !== edgeId),
    };
    if (this.selectedEdgeId === edgeId) this.selectedEdgeId = null;
    this._bumpVersion();
    this._persist();
  }

  _selectEdge(event) {
    this.selectedEdgeId = event.detail.edgeId;
    this.selectedNodeId = null;
    this.connectSourceId = null;
  }

  _backgroundSelect() {
    this.selectedNodeId = null;
    this.selectedEdgeId = null;
    this.connectSourceId = null;
  }

  // ---- 疏散规划 -----------------------------------------------------

  _setPlanSource(event) {
    this.planner = { ...this.planner, sourceId: event.detail.sourceId || null };
    this._persist();
  }

  _runPlan() {
    if (!this.planner?.sourceId) return;
    const result = planEvacuation(this.graph, this.planner.sourceId);
    this.planner = {
      ...this.planner,
      result,
      resultVersion: this.graph.version,
    };
    this._persist();
    const messages = {
      ok: '已找到合法疏散路径。',
      capacity_insufficient: '路径可达但存在容量瓶颈，已用橙色/红色标出。',
      unreachable: '该房间在当前单向限制下不可达任何出口。',
      invalid: '查询无效。',
    };
    this._showToast(messages[result.status] || '规划完成。');
  }

  _clearPlan() {
    this.planner = { sourceId: this.planner?.sourceId || null, result: null, resultVersion: 0 };
    this._persist();
  }

  // ---- 数据管理 -----------------------------------------------------

  _resetSample() {
    if (!window.confirm('恢复内置测试数据将覆盖当前本地存档，确定继续？')) return;
    window.location.reload();
  }

  _hardReset() {
    if (!window.confirm('将清空本地存档并重新载入示例数据，确定继续？')) return;
    clearState();
    window.location.reload();
  }

  _exportJSON() {
    const blob = new Blob([exportStateJSON(this._snapshot())], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `evacuation-graph-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    this._showToast('已导出 JSON 文件。');
  }

  _onImportFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    file.text().then((text) => {
      try {
        const state = importStateJSON(text);
        this.graph = state.graph;
        this.selectedNodeId = state.selectedNodeId;
        this.selectedEdgeId = state.selectedEdgeId;
        this.planner = state.planner;
        this.connectSourceId = null;
        this._persist();
        this._showToast('导入成功，旧规划结果已作废。');
      } catch (error) {
        this._showToast(error.message || '导入失败。');
      } finally {
        event.target.value = '';
      }
    });
  }

  // ---- 渲染 ---------------------------------------------------------

  render() {
    const nodeCount = this.graph.nodes.length;
    const edgeCount = this.graph.edges.length;
    return html`
      <header>
        <h1>建筑疏散关系编辑器</h1>
        <div class="group">
          <button @click=${() => this._addNode('room')}>+ 房间</button>
          <button @click=${() => this._addNode('corridor')}>+ 走廊</button>
          <button @click=${() => this._addNode('stair')}>+ 楼梯</button>
          <button @click=${() => this._addNode('exit')}>+ 出口</button>
        </div>
        <div class="divider"></div>
        <div class="group">
          <button @click=${this._addEdge}>连接节点</button>
        </div>
        <div class="divider"></div>
        <div class="group">
          <button @click=${this._exportJSON}>导出</button>
          <button @click=${() => this.shadowRoot.querySelector('#import-file').click()}>
            导入
          </button>
          <input
            id="import-file"
            type="file"
            accept="application/json,.json"
            style="display:none"
            @change=${this._onImportFile}
          />
          <button @click=${this._hardReset}>重置存档</button>
        </div>
        <span class="save-state">
          ${nodeCount} 节点 · ${edgeCount} 路径 · 自动保存到 localStorage
        </span>
      </header>
      <main>
        <graph-canvas
          .graph=${this.graph}
          .selectedNodeId=${this.selectedNodeId}
          .selectedEdgeId=${this.selectedEdgeId}
          .planner=${this.planner}
          .connectSourceId=${this.connectSourceId}
          .stale=${this._planStale}
          @node-select=${this._selectNode}
          @edge-select=${this._selectEdge}
          @background-select=${this._backgroundSelect}
          @node-move=${this._onNodeMove}
          @node-update=${this._updateNode}
          @node-delete=${this._deleteNode}
          @edge-update=${this._updateEdge}
          @edge-flip=${this._flipEdge}
          @edge-delete=${this._deleteEdge}
        ></graph-canvas>
        <aside>
          <planner-panel
            .graph=${this.graph}
            .planner=${this.planner}
            .stale=${this._planStale}
            @plan-source=${this._setPlanSource}
            @plan-run=${this._runPlan}
            @plan-clear=${this._clearPlan}
          ></planner-panel>
          <inspector-panel
            .graph=${this.graph}
            .selectedNodeId=${this.selectedNodeId}
            .selectedEdgeId=${this.selectedEdgeId}
            @node-update=${this._updateNode}
            @node-delete=${this._deleteNode}
            @edge-update=${this._updateEdge}
            @edge-flip=${this._flipEdge}
            @edge-delete=${this._deleteEdge}
          ></inspector-panel>
        </aside>
      </main>
      ${this.toast ? html`<div class="toast">${this.toast}</div>` : ''}
    `;
  }
}

customElements.define('evac-app', EvacApp);

// 便于调试与测试访问
export { findNode, findEdge, edgeOtherEnd };
