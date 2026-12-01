// Root component: wires the store, SVG views, toolbar and local datasets.
import { Store } from '../store.js';
import { analyze } from '../model.js';
import './graph-view.js';
import './timeline.js';
import './inspector.js';
import './conflict-panel.js';

export class RcgApp extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.store = new Store(globalThis.localStorage);
    this.selection = { type: null, id: null };
    this.connectKind = 'exclusive';
  }

  connectedCallback() {
    this.renderShell();
    this.unsubscribe = this.store.subscribe(() => this.refresh());
    this.bindShellEvents();
    this.refresh();
  }

  disconnectedCallback() {
    this.unsubscribe?.();
  }

  currentAnalysis() {
    return analyze(this.store.getState());
  }

  refresh() {
    const state = this.store.getState();
    const analysis = analyze(state);
    this.graphView?.setData(state, analysis, this.selection);
    this.timeline?.setData(state, analysis, this.selection);
    // Skip rebuilding the inspector while its own form is being edited,
    // otherwise every keystroke would steal input focus.
    if (!this.inspectorEditing) {
      this.inspector?.setData(state, this.selection);
    }
    this.conflictPanel?.setData(state, analysis, this.selection);
    this.refreshDatasetList();
  }

  renderShell() {
    this.shadowRoot.innerHTML = `
      <style>${this.styles()}</style>
      <div class="app-shell">
        <header class="toolbar">
          <h1>资源预留约束图</h1>
          <button data-action="add-task">+ 任务</button>
          <button data-action="add-resource">+ 资源</button>
          <label class="kind-picker">拉线约束
            <select id="connect-kind">
              <option value="exclusive">独占</option>
              <option value="share">共享</option>
              <option value="mutex">互斥</option>
            </select>
          </label>
          <span class="spacer"></span>
          <input id="dataset-name" placeholder="测试数据名称" value="场景A">
          <button data-action="save-dataset">保存测试数据</button>
          <select id="dataset-select"><option value="">已存数据…</option></select>
          <button data-action="load-dataset">载入</button>
          <button data-action="delete-dataset" class="danger">删除</button>
          <button data-action="export-json">导出 JSON</button>
          <button data-action="import-json">导入 JSON</button>
          <button data-action="reset" class="danger">重置示例</button>
        </header>
        <div id="toast" class="toast" hidden></div>
        <main class="main-grid">
          <section class="panel graph-panel">
            <h2>约束图（拖动圆点到目标节点建立约束）</h2>
            <div class="panel-body">
              <rcg-graph-view id="graph"></rcg-graph-view>
            </div>
            <div class="legend">
              <span class="legend-item"><i class="legend-swatch" style="background:#dc2626"></i>独占</span>
              <span class="legend-item"><i class="legend-swatch" style="background:#059669"></i>共享</span>
              <span class="legend-item"><i class="legend-swatch" style="background:#7c3aed"></i>互斥</span>
              <span class="legend-item"><i class="legend-swatch" style="background:#dc2626;opacity:.5"></i>冲突路径高亮</span>
            </div>
          </section>
          <section class="panel side-panel">
            <h2>检查器</h2>
            <div class="panel-body">
              <rcg-inspector id="inspector"></rcg-inspector>
            </div>
          </section>
          <section class="panel timeline-panel">
            <h2>最早可执行顺序与窗口（虚线=期望窗口，实心=排程后窗口）</h2>
            <div class="panel-body" style="display:flex;flex-direction:column">
              <rcg-conflict-panel id="conflicts"></rcg-conflict-panel>
              <div style="flex:1;min-height:120px">
                <rcg-timeline id="timeline"></rcg-timeline>
              </div>
            </div>
          </section>
        </main>
      </div>
    `;
    this.graphView = this.shadowRoot.getElementById('graph');
    this.timeline = this.shadowRoot.getElementById('timeline');
    this.inspector = this.shadowRoot.getElementById('inspector');
    this.conflictPanel = this.shadowRoot.getElementById('conflicts');
    this.graphView.connectKind = this.connectKind;
  }

  bindShellEvents() {
    this.shadowRoot.getElementById('connect-kind').addEventListener('change', (event) => {
      this.connectKind = event.target.value;
      this.graphView.connectKind = this.connectKind;
    });

    this.shadowRoot.querySelectorAll('[data-action]').forEach((button) => {
      button.addEventListener('click', () => this.handleAction(button.dataset.action));
    });

    const root = this.shadowRoot;
    root.addEventListener('select', (event) => {
      this.selection = event.detail;
      this.refresh();
    });
    root.addEventListener('highlight-path', (event) => {
      this.graphView.highlightPath(event.detail);
    });
    root.addEventListener('node-move', (event) => {
      const { id, x, y } = event.detail;
      this.store.moveNode(id, x, y);
    });
    root.addEventListener('node-update', (event) => {
      this.inspectorEditing = true;
      this.store.updateNode(event.detail.id, event.detail.patch);
      clearTimeout(this.inspectorTimer);
      this.inspectorTimer = setTimeout(() => {
        this.inspectorEditing = false;
      }, 400);
    });
    root.addEventListener('edge-update', (event) => {
      try {
        this.store.updateEdge(event.detail.id, event.detail.patch);
        this.refresh();
      } catch (error) {
        this.toast(error.message);
        this.refresh();
      }
    });
    root.addEventListener('edge-create', (event) => {
      try {
        const edge = this.store.addEdge(
          event.detail.source,
          event.detail.target,
          event.detail.kind,
        );
        this.selection = { type: 'edge', id: edge.id };
        this.refresh();
        this.toast(`已创建${{ exclusive: '独占', share: '共享', mutex: '互斥' }[edge.kind]}约束 ${edge.id}`);
      } catch (error) {
        this.toast(error.message);
      }
    });
    root.addEventListener('delete-node', (event) => {
      this.store.removeNode(event.detail.id);
      this.selection = { type: null, id: null };
      this.refresh();
    });
    root.addEventListener('delete-edge', (event) => {
      this.store.removeEdge(event.detail.id);
      this.selection = { type: null, id: null };
      this.refresh();
    });
  }

  handleAction(action) {
    switch (action) {
      case 'add-task':
        this.selection = { type: 'node', id: this.store.addNode('task').id };
        this.refresh();
        break;
      case 'add-resource':
        this.selection = { type: 'node', id: this.store.addNode('resource').id };
        this.refresh();
        break;
      case 'reset':
        this.store.resetToSeed();
        this.selection = { type: null, id: null };
        this.graphView.highlightedPath = null;
        this.refresh();
        break;
      case 'save-dataset': {
        const input = this.shadowRoot.getElementById('dataset-name');
        const name = input.value.trim();
        if (!name) return this.toast('请输入测试数据名称');
        this.store.saveTestDataset(name);
        this.refreshDatasetList();
        this.toast(`测试数据 “${name}” 已保存到本地`);
        break;
      }
      case 'load-dataset': {
        const select = this.shadowRoot.getElementById('dataset-select');
        if (!select.value) return this.toast('请先选择一份已保存数据');
        try {
          this.store.loadTestDataset(select.value);
          this.selection = { type: null, id: null };
          this.refresh();
          this.toast(`已载入测试数据 “${select.value}”`);
        } catch (error) {
          this.toast(error.message);
        }
        break;
      }
      case 'delete-dataset': {
        const select = this.shadowRoot.getElementById('dataset-select');
        if (!select.value) return this.toast('请先选择一份已保存数据');
        this.store.deleteTestDataset(select.value);
        this.refreshDatasetList();
        this.toast(`已删除测试数据 “${select.value}”`);
        break;
      }
      case 'export-json': {
        const blob = new Blob([this.store.exportState()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'constraint-graph.json';
        anchor.click();
        URL.revokeObjectURL(url);
        break;
      }
      case 'import-json': {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'application/json';
        input.addEventListener('change', () => {
          const file = input.files?.[0];
          if (!file) return;
          file.text().then((text) => {
            try {
              this.store.importState(text);
              this.selection = { type: null, id: null };
              this.refresh();
              this.toast('导入成功');
            } catch (error) {
              this.toast(error.message);
            }
          });
        });
        input.click();
        break;
      }
      default:
        break;
    }
  }

  refreshDatasetList() {
    const select = this.shadowRoot.getElementById('dataset-select');
    if (!select) return;
    const current = select.value;
    const names = Object.keys(this.store.listTestDatasets());
    select.innerHTML = '<option value="">已存数据…</option>'
      + names.map((name) =>
        `<option value="${name}" ${name === current ? 'selected' : ''}>${name}</option>`).join('');
  }

  toast(message) {
    const element = this.shadowRoot.getElementById('toast');
    element.textContent = message;
    element.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      element.hidden = true;
    }, 2600);
  }

  styles() {
    return `
      .app-shell { display: flex; flex-direction: column; height: 100vh; }
      .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
        padding: 10px 16px; background: #fff; border-bottom: 1px solid #d8deea; }
      .toolbar h1 { font-size: 17px; margin: 0 8px 0 0; }
      .kind-picker { display: flex; align-items: center; gap: 6px;
        font-size: 12px; color: #475569; }
      .spacer { flex: 1; }
      button { padding: 6px 12px; border: 1px solid #d8deea; border-radius: 6px;
        background: #fff; cursor: pointer; font-size: 13px; }
      button:hover { border-color: #2563eb; color: #2563eb; }
      button.danger { color: #dc2626; border-color: #f3b6b6; }
      input, select { padding: 6px 8px; border: 1px solid #d8deea;
        border-radius: 6px; font-size: 13px; }
      #dataset-name { width: 110px; }
      .main-grid { flex: 1; display: grid;
        grid-template-columns: minmax(420px, 1fr) 320px;
        grid-template-rows: minmax(260px, 1fr) 260px;
        gap: 10px; padding: 10px; min-height: 0; }
      .panel { background: #fff; border: 1px solid #d8deea; border-radius: 10px;
        box-shadow: 0 1px 3px rgba(15,23,42,.12); min-height: 0;
        overflow: hidden; display: flex; flex-direction: column; }
      .panel > h2 { font-size: 13px; margin: 0; padding: 8px 12px;
        border-bottom: 1px solid #d8deea; background: #f8fafc; white-space: nowrap; }
      .panel-body { flex: 1; min-height: 0; overflow: auto; }
      .graph-panel { grid-row: 1; grid-column: 1; }
      .side-panel { grid-row: 1; grid-column: 2; }
      .timeline-panel { grid-column: 1 / 3; grid-row: 2; }
      .legend { display: flex; flex-wrap: wrap; gap: 12px; padding: 6px 12px;
        font-size: 12px; color: #6b7280; border-top: 1px solid #d8deea; background: #fafbfd; }
      .legend-item { display: inline-flex; align-items: center; gap: 4px; }
      .legend-swatch { width: 22px; height: 3px; border-radius: 2px; display: inline-block; }
      .toast { position: fixed; top: 56px; left: 50%; transform: translateX(-50%);
        background: #1f2937; color: #fff; padding: 8px 16px; border-radius: 8px;
        font-size: 13px; z-index: 10; box-shadow: 0 4px 14px rgba(0,0,0,.25); }
    `;
  }
}

customElements.define('rcg-app', RcgApp);
