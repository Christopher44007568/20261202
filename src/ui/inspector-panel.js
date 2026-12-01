import { LitElement, css, html, nothing } from 'lit';
import { NODE_TYPES, NODE_TYPE_LABELS } from '../evac/model.js';

export class InspectorPanel extends LitElement {
  static properties = {
    graph: { type: Object },
    selectedNodeId: { type: String },
    selectedEdgeId: { type: String },
  };

  static styles = css`
    :host {
      display: block;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px;
    }
    h3 {
      margin: 0 0 12px;
      font-size: 14px;
    }
    .row {
      display: flex;
      gap: 8px;
    }
    .row > * {
      flex: 1;
    }
    .switch {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
      font-size: 13px;
    }
    .switch input {
      width: auto;
    }
    .meta {
      font-size: 12px;
      color: var(--muted);
      line-height: 1.6;
    }
    .empty {
      color: var(--muted);
      font-size: 13px;
    }
  `;

  _emit(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  _renderNode(node) {
    return html`
      <h3>节点属性 · ${NODE_TYPE_LABELS[node.type]}</h3>
      <label class="field">
        <span>名称</span>
        <input
          .value=${node.label}
          @change=${(event) =>
            this._emit('node-update', { nodeId: node.id, patch: { label: event.target.value } })}
        />
      </label>
      <div class="row">
        <label class="field">
          <span>类型</span>
          <select
            .value=${node.type}
            @change=${(event) =>
              this._emit('node-update', { nodeId: node.id, patch: { type: event.target.value } })}
          >
            ${NODE_TYPES.map(
              (type) => html`<option value=${type}>${NODE_TYPE_LABELS[type]}</option>`,
            )}
          </select>
        </label>
        <label class="field">
          <span>占用人数</span>
          <input
            type="number"
            min="0"
            .value=${String(node.occupants)}
            ?disabled=${node.type !== 'room'}
            @change=${(event) =>
              this._emit('node-update', {
                nodeId: node.id,
                patch: { occupants: Math.max(0, Number(event.target.value) || 0) },
              })}
          />
        </label>
      </div>
      <div class="meta">坐标：(${Math.round(node.x)}, ${Math.round(node.y)})</div>
      <div class="row" style="margin-top:12px">
        <button class="danger" @click=${() => this._emit('node-delete', { nodeId: node.id })}>
          删除节点
        </button>
      </div>
    `;
  }

  _renderEdge(edge) {
    const from = this.graph.nodes.find((node) => node.id === edge.from);
    const to = this.graph.nodes.find((node) => node.id === edge.to);
    return html`
      <h3>路径属性</h3>
      <div class="meta" style="margin-bottom:10px">
        ${from?.label || edge.from} ${edge.directed ? '→' : '⇄'} ${to?.label || edge.to}
      </div>
      <label class="field">
        <span>通行容量（人）</span>
        <input
          type="number"
          min="0"
          .value=${String(edge.capacity)}
          @change=${(event) =>
            this._emit('edge-update', {
              edgeId: edge.id,
              patch: { capacity: Math.max(0, Number(event.target.value) || 0) },
            })}
        />
      </label>
      <label class="switch">
        <input
          type="checkbox"
          .checked=${edge.directed}
          @change=${(event) =>
            this._emit('edge-update', {
              edgeId: edge.id,
              patch: { directed: event.target.checked },
            })}
        />
        <span>单向限制（仅允许 ${from?.label || edge.from} → ${to?.label || edge.to}）</span>
      </label>
      <div class="row">
        <button @click=${() => this._emit('edge-flip', { edgeId: edge.id })}>翻转方向</button>
        <button class="danger" @click=${() => this._emit('edge-delete', { edgeId: edge.id })}>
          删除路径
        </button>
      </div>
    `;
  }

  render() {
    const node = this.graph.nodes.find((item) => item.id === this.selectedNodeId);
    const edge = this.graph.edges.find((item) => item.id === this.selectedEdgeId);
    if (node) return this._renderNode(node);
    if (edge) return this._renderEdge(edge);
    return html`<div class="empty">未选中对象。点击画布中的节点或路径进行编辑。</div>
      ${nothing}`;
  }
}

customElements.define('inspector-panel', InspectorPanel);
