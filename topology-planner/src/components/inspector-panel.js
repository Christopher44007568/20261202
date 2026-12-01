import { ruleLabel } from '../diagnostics.js';

const TYPE_LABEL = {
  router: '路由器',
  switch: '交换机',
  host: '主机'
};

export class InspectorPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._model = null;
    this._nodeId = null;
  }

  connectedCallback() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; font-family: sans-serif; color: #1e293b; }
        .empty { color: #64748b; font-size: 13px; padding: 12px 0; }
        h3 { margin: 0 0 10px; font-size: 15px; }
        .row { margin-bottom: 10px; font-size: 13px; }
        label { display: block; color: #475569; margin-bottom: 4px; }
        select { width: 100%; padding: 6px; border: 1px solid #cbd5e1;
                 border-radius: 6px; font-size: 13px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { border: 1px solid #e2e8f0; padding: 4px 6px; text-align: left; }
        th { background: #f1f5f9; }
        .diag { border-left: 4px solid #cbd5e1; padding: 8px 10px;
                margin-bottom: 8px; background: #f8fafc; border-radius: 4px;
                font-size: 12px; }
        .diag.error { border-left-color: #dc2626; background: #fef2f2; }
        .diag.warning { border-left-color: #d97706; background: #fffbeb; }
        .diag strong { display: block; margin-bottom: 2px; }
      </style>
      <div id="root"><p class="empty">点击画布中的节点查看属性与诊断。</p></div>
    `;
  }

  setModel(model) {
    this._model = model;
    model.addEventListener('topology-changed', () => this.showNode(this._nodeId));
  }

  showNode(nodeId) {
    this._nodeId = nodeId;
    if (!this._model || !nodeId) return;
    const node = this._model.getNode(nodeId);
    const root = this.shadowRoot.getElementById('root');
    if (!node) {
      root.innerHTML = '<p class="empty">节点不存在。</p>';
      return;
    }

    const options = this._model.zones
      .map((zone) => `<option value="${zone.id}" ${zone.id === node.zone ? 'selected' : ''}>${zone.name}</option>`)
      .join('');
    const rows = node.ports.map((port) => `
      <tr>
        <td>${port.name}${port.role === 'wan' ? ' (WAN)' : ''}</td>
        <td>${port.capacity} Mbps</td>
      </tr>`).join('');
    const diagnostics = this._model.getNodeDiagnostics(nodeId);
    const diagHtml = diagnostics.length === 0
      ? '<p class="empty">该节点无诊断问题。</p>'
      : diagnostics.map((item) => `
        <div class="diag ${item.severity}">
          <strong>[${item.severity === 'error' ? '错误' : '警告'}] ${ruleLabel(item.rule)}</strong>
          ${item.message}
        </div>`).join('');

    root.innerHTML = `
      <h3>${node.name}</h3>
      <div class="row"><label>类型</label>${TYPE_LABEL[node.type] ?? node.type}</div>
      <div class="row">
        <label for="zone-select">所属安全分区（移动后自动重算诊断）</label>
        <select id="zone-select">${options}</select>
      </div>
      <div class="row">
        <label>端口与带宽容量</label>
        <table><thead><tr><th>端口</th><th>容量</th></tr></thead><tbody>${rows}</tbody></table>
      </div>
      <div class="row">
        <label>相关诊断（${diagnostics.length}）</label>
        ${diagHtml}
      </div>
    `;

    this.shadowRoot.getElementById('zone-select')
      .addEventListener('change', (event) => {
        this._model.moveNodeToZone(nodeId, event.target.value);
      });
  }
}
