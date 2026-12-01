import { ruleLabel } from '../diagnostics.js';

export class DiagnosticList extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._model = null;
  }

  connectedCallback() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; font-family: sans-serif; }
        h3 { margin: 0 0 10px; font-size: 15px; color: #1e293b; }
        .summary { font-size: 12px; color: #475569; margin-bottom: 10px; }
        .item { display: flex; gap: 8px; align-items: flex-start;
                padding: 8px; border: 1px solid #e2e8f0; border-radius: 6px;
                margin-bottom: 6px; font-size: 12px; cursor: pointer;
                background: #fff; }
        .item:hover { background: #f8fafc; }
        .dot { width: 10px; height: 10px; border-radius: 50%;
               margin-top: 4px; flex: 0 0 auto; }
        .dot.error { background: #dc2626; }
        .dot.warning { background: #d97706; }
        .meta { color: #64748b; font-size: 11px; margin-top: 2px; }
        .empty { color: #16a34a; font-size: 13px; }
      </style>
      <h3>诊断结果</h3>
      <div class="summary" id="summary"></div>
      <div id="items"></div>
    `;
  }

  setModel(model) {
    this._model = model;
    model.addEventListener('topology-changed', () => this.render());
    this.render();
  }

  render() {
    const diagnostics = this._model.diagnostics;
    const errors = diagnostics.filter((item) => item.severity === 'error').length;
    const warnings = diagnostics.length - errors;
    this.shadowRoot.getElementById('summary').textContent =
      `共 ${diagnostics.length} 条：错误 ${errors}，警告 ${warnings}`;

    const container = this.shadowRoot.getElementById('items');
    if (diagnostics.length === 0) {
      container.innerHTML = '<p class="empty">未发现规划问题。</p>';
      return;
    }

    container.replaceChildren();
    for (const diagnostic of diagnostics) {
      const item = document.createElement('div');
      item.className = 'item';
      item.innerHTML = `
        <span class="dot ${diagnostic.severity}"></span>
        <div>
          <div><strong>${ruleLabel(diagnostic.rule)}</strong>：${diagnostic.message}</div>
          <div class="meta">目标：${diagnostic.target}</div>
        </div>`;
      item.addEventListener('click', () => this._focus(diagnostic));
      container.append(item);
    }
  }

  _focus(diagnostic) {
    if (diagnostic.nodeId) {
      this.dispatchEvent(new CustomEvent('focus-node', {
        detail: { nodeId: diagnostic.nodeId },
        bubbles: true
      }));
      return;
    }
    const nodeIds = diagnostic.nodeIds
      ?? this._model.getLink(diagnostic.linkId)?.endpoints.map((endpoint) => endpoint.node);
    if (nodeIds?.length) {
      this.dispatchEvent(new CustomEvent('focus-node', {
        detail: { nodeId: nodeIds[0] },
        bubbles: true
      }));
    }
  }
}
