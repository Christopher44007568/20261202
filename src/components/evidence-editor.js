// 编辑器外壳：状态管理、localStorage 持久化、事件编排与报告导出。

import './evidence-graph.js';
import './evidence-inspector.js';
import './evidence-panel.js';
import {
  addEdge,
  addMaterialVersion,
  addNode,
  attachBasis,
  createDocument,
  detachBasis,
  rebaseBasis,
  removeEdge,
  removeNode,
  setActiveMaterialVersion,
  updateNode,
  activeMaterialVersion,
} from '../engine.js';
import { analyze, findAffectedNodes } from '../analysis.js';
import { exportJSON, exportMarkdown } from '../report.js';
import { loadDocument, saveDocument, clearDocument } from '../storage.js';
import { buildSampleDocument } from '../sample-data.js';

const TYPE_OPTIONS = [
  ['material', '原始材料'],
  ['process', '处理步骤'],
  ['assertion', '断言'],
  ['conclusion', '结论'],
];

export class EvidenceEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.doc = null;
    this.analysis = { statuses: {}, staleNodes: [], cycles: [] };
    this.selectedId = null;
    this.selectedEdgeId = null;
    this.connecting = null;
    this.impact = [];
  }

  connectedCallback() {
    this.doc = loadDocument() || buildSampleDocument();
    this.refresh({ persist: false });
    this.renderShell();
    this.bindShell();
    this.syncChildren();
  }

  refresh(options = {}) {
    this.analysis = analyze(this.doc);
    if (options.persist !== false) saveDocument(this.doc);
  }

  syncChildren() {
    this.graph.setData({
      doc: this.doc,
      statuses: this.analysis.statuses,
      selectedId: this.selectedId,
      selectedEdgeId: this.selectedEdgeId,
      connecting: this.connecting,
    });
    this.inspector.setData({
      doc: this.doc,
      analysis: this.analysis,
      selectedId: this.selectedId,
      selectedEdgeId: this.selectedEdgeId,
    });
    this.panel.setData({ doc: this.doc, analysis: this.analysis, impact: this.impact });
  }

  commit() {
    this.refresh();
    this.syncChildren();
  }

  renderShell() {
    this.shadowRoot.innerHTML = `
      <style>${this.styles()}</style>
      <div class="app">
        <toolbar class="toolbar">
          <strong>证据溯源图编辑器</strong>
          <select id="node-type">
            ${TYPE_OPTIONS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
          </select>
          <button id="add-node">添加节点</button>
          <span class="divider"></span>
          <button id="link-support" class="support">连线：支持</button>
          <button id="link-refute" class="refute">连线：反驳</button>
          <span class="divider"></span>
          <button id="reset-view" class="secondary">复位视图</button>
          <button id="export-md" class="secondary">导出 Markdown</button>
          <button id="export-json" class="secondary">导出 JSON</button>
          <button id="load-sample" class="secondary">载入示例</button>
          <button id="clear-all" class="danger">清空</button>
        </toolbar>
        <main class="layout">
          <section class="canvas-wrap"><evidence-graph></evidence-graph></section>
          <aside class="inspector"><evidence-inspector></evidence-inspector></aside>
          <aside class="panel-wrap"><evidence-panel></evidence-panel></aside>
        </main>
      </div>`;
  }

  get graph() { return this.shadowRoot.querySelector('evidence-graph'); }
  get inspector() { return this.shadowRoot.querySelector('evidence-inspector'); }
  get panel() { return this.shadowRoot.querySelector('evidence-panel'); }

  styles() {
    return `
      :host { display:block; height:100vh; }
      .app { display:flex; flex-direction:column; height:100%; }
      .toolbar { display:flex; align-items:center; gap:8px; padding:8px 12px; background:#0f172a; color:#fff; flex-wrap:wrap; }
      .toolbar strong { margin-right:8px; }
      button, select { border-radius:6px; border:1px solid transparent; padding:6px 10px; font:13px system-ui; cursor:pointer; }
      button { background:#2563eb; color:#fff; }
      button.secondary { background:#1e293b; color:#e2e8f0; border-color:#334155; }
      button.support { background:#15803d; }
      button.refute { background:#b91c1c; }
      button.danger { background:#7f1d1d; }
      .divider { width:1px; height:22px; background:#334155; margin:0 4px; }
      .layout { flex:1; display:grid; grid-template-columns:1fr 320px 360px; min-height:0; }
      .canvas-wrap { min-width:0; border-right:1px solid #e2e8f0; }
      .inspector { border-right:1px solid #e2e8f0; background:#fff; min-height:0; overflow:hidden; }
      .panel-wrap { background:#fff; min-height:0; overflow:hidden; }
      @media (max-width:1200px) { .layout { grid-template-columns:1fr 300px; } .panel-wrap { display:none; } }
    `;
  }
}

window.customElements.define('evidence-editor', EvidenceEditor);

Object.assign(EvidenceEditor.prototype, {
  bindShell() {
    const root = this.shadowRoot;
    root.getElementById('add-node').addEventListener('click', () => {
      const type = root.getElementById('node-type').value;
      const node = addNode(this.doc, {
        type,
        title: `${TYPE_OPTIONS.find((item) => item[0] === type)[1]} ${this.doc.nodes.length + 1}`,
        x: 120 + Math.random() * 160,
        y: 120 + Math.random() * 160,
      });
      if (type === 'material') {
        addMaterialVersion(this.doc, node.id, { content: '', note: '初始版本' }, node);
      }
      this.selectedId = node.id;
      this.selectedEdgeId = null;
      this.commit();
    });

    root.getElementById('link-support').addEventListener('click', () => this.startConnecting('supports'));
    root.getElementById('link-refute').addEventListener('click', () => this.startConnecting('refutes'));
    root.getElementById('reset-view').addEventListener('click', () => this.graph.resetView());
    root.getElementById('export-md').addEventListener('click', () => this.download('evidence-report.md', exportMarkdown(this.doc), 'text/markdown'));
    root.getElementById('export-json').addEventListener('click', () => this.download('evidence-report.json', exportJSON(this.doc), 'application/json'));
    root.getElementById('load-sample').addEventListener('click', () => {
      if (window.confirm('载入示例将覆盖当前画布，确定吗？')) {
        this.doc = buildSampleDocument();
        this.resetSelection();
        this.commit();
      }
    });
    root.getElementById('clear-all').addEventListener('click', () => {
      if (window.confirm('清空全部节点与连线？该操作不可撤销。')) {
        this.doc = createDocument();
        clearDocument();
        this.resetSelection();
        this.commit();
      }
    });

    this.graph.addEventListener('node-select', (event) => {
      this.selectedId = event.detail.nodeId;
      this.selectedEdgeId = null;
      this.syncChildren();
    });
    this.graph.addEventListener('edge-select', (event) => {
      this.selectedEdgeId = event.detail.edgeId;
      this.selectedId = null;
      this.syncChildren();
    });
    this.graph.addEventListener('canvas-select', () => this.resetSelection());
    this.graph.addEventListener('node-move', () => {});
    this.graph.addEventListener('drag-end', () => this.commit());
    this.graph.addEventListener('connect-target', (event) => this.finishConnecting(event.detail.target));
    this.graph.addEventListener('connect-cancel', () => { this.connecting = null; this.syncChildren(); });

    this.panel.addEventListener('node-select', (event) => {
      this.selectedId = event.detail.nodeId;
      this.selectedEdgeId = null;
      this.syncChildren();
    });
    this.panel.addEventListener('basis-rebase-all', (event) => this.rebaseAll(event.detail.nodeId));
    this.bindInspector();
  },

  resetSelection() {
    this.selectedId = null;
    this.selectedEdgeId = null;
    this.connecting = null;
    this.impact = [];
  },

  startConnecting(relation) {
    if (!this.selectedId) {
      window.alert('请先选中一个源节点，再选择支持或反驳连线。');
      return;
    }
    this.connecting = { source: this.selectedId, relation };
    this.syncChildren();
  },

  finishConnecting(target) {
    try {
      addEdge(this.doc, {
        source: this.connecting.source,
        target,
        relation: this.connecting.relation,
      });
      this.connecting = null;
      this.commit();
    } catch (error) {
      window.alert(error.message);
    }
  },

  download(filename, content, mime) {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  },

  bindInspector() {
    this.inspector.addEventListener('node-update', (event) => {
      updateNode(this.doc, event.detail.nodeId, event.detail.patch);
      this.commit();
    });
    this.inspector.addEventListener('node-delete', (event) => {
      removeNode(this.doc, event.detail.nodeId);
      this.resetSelection();
      this.commit();
    });
    this.inspector.addEventListener('edge-delete', (event) => {
      removeEdge(this.doc, event.detail.edgeId);
      this.selectedEdgeId = null;
      this.commit();
    });
    this.inspector.addEventListener('edge-label', (event) => {
      const edge = this.doc.edges.find((item) => item.id === event.detail.edgeId);
      if (edge) edge.label = event.detail.label;
      this.commit();
    });
    this.inspector.addEventListener('version-add', (event) => {
      addMaterialVersion(this.doc, event.detail.nodeId, {
        content: event.detail.content,
        note: event.detail.note,
      });
      this.commit();
    });
    this.inspector.addEventListener('version-activate', (event) => {
      const before = this.analysis.staleNodes.length;
      setActiveMaterialVersion(this.doc, event.detail.nodeId, event.detail.versionId);
      this.refresh({ persist: true });
      this.impact = findAffectedNodes(this.doc, event.detail.nodeId);
      if (this.impact.length === 0 && before === 0) {
        window.alert('该材料没有被任何断言/结论登记为依据，无下游影响。');
      }
      this.syncChildren();
    });
    this.inspector.addEventListener('basis-attach', (event) => {
      const material = this.doc.nodes.find((node) => node.id === event.detail.materialId);
      const version = activeMaterialVersion(material);
      if (!version) {
        window.alert('该材料还没有可用版本，请先新增材料版本。');
        return;
      }
      attachBasis(this.doc, event.detail.nodeId, event.detail.materialId, version.id);
      this.impact = this.impact.filter((item) => item.nodeId !== event.detail.nodeId);
      this.commit();
    });
    this.inspector.addEventListener('basis-rebase', (event) => this.rebaseAll(event.detail.nodeId, event.detail.materialId));
    this.inspector.addEventListener('basis-detach', (event) => {
      detachBasis(this.doc, event.detail.nodeId, event.detail.materialId);
      this.commit();
    });
  },

  rebaseAll(nodeId, onlyMaterialId) {
    const node = this.doc.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    const refs = (this.doc.basis || {})[nodeId] || [];
    for (const ref of refs) {
      if (onlyMaterialId && ref.materialId !== onlyMaterialId) continue;
      rebaseBasis(this.doc, nodeId, ref.materialId);
    }
    this.impact = this.impact.filter((item) => item.nodeId !== nodeId);
    this.commit();
  },
});
