import { LitElement, css, html, nothing } from 'lit';
import { STATUS_LABELS } from '../evac/routing.js';

const STATUS_STYLE = {
  ok: 'ok',
  capacity_insufficient: 'warn',
  unreachable: 'danger',
  invalid: 'stale',
};

export class PlannerPanel extends LitElement {
  static properties = {
    graph: { type: Object },
    planner: { type: Object },
    stale: { type: Boolean },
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
    .status {
      border-radius: 8px;
      padding: 10px 12px;
      margin: 10px 0;
      font-size: 13px;
      line-height: 1.5;
    }
    .status.ok {
      background: rgba(53, 196, 138, 0.14);
      border: 1px solid var(--ok);
    }
    .status.warn {
      background: rgba(240, 169, 59, 0.14);
      border: 1px solid var(--warn);
    }
    .status.danger {
      background: rgba(239, 95, 107, 0.14);
      border: 1px solid var(--danger);
    }
    .status.stale {
      background: rgba(139, 147, 167, 0.14);
      border: 1px dashed var(--stale);
    }
    .route {
      font-size: 13px;
      line-height: 1.9;
    }
    .step {
      display: inline-block;
      background: var(--panel-2);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 2px 8px;
      margin: 2px 0;
    }
    .arrow {
      color: var(--muted);
      margin: 0 4px;
    }
    .stale-banner {
      font-size: 12px;
      color: var(--stale);
      border: 1px dashed var(--stale);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 10px;
    }
    .muted {
      color: var(--muted);
      font-size: 12px;
    }
  `;

  _emit(name, detail = {}) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  _labelFor(nodeId) {
    return this.graph.nodes.find((node) => node.id === nodeId)?.label || nodeId;
  }

  _renderResult() {
    const result = this.planner?.result;
    if (!result) {
      return html`<p class="muted">选择一个房间并点击“规划疏散路径”。</p>`;
    }
    const styleClass = this.stale ? 'stale' : STATUS_STYLE[result.status] || 'stale';
    const title = this.stale
      ? `结果已过期（原状态：${STATUS_LABELS[result.status]}）`
      : STATUS_LABELS[result.status];
    return html`
      ${this.stale
        ? html`<div class="stale-banner">
            图结构或路径方向/容量已修改，以下旧路径已失效，不会作为当前结果保留。
          </div>`
        : nothing}
      <div class="status ${styleClass}">
        <strong>${title}</strong>
        <div>${result.reason || ''}</div>
        <div class="muted" style="margin-top:4px">
          需求容量：${result.requiredCapacity} 人
          ${Number.isFinite(result.totalLength)
            ? ` · 路径长度：${Math.round(result.totalLength)}`
            : ''}
        </div>
      </div>
      ${result.nodeIds
        ? html`
            <div class="route">
              ${result.nodeIds.map(
                (nodeId, index) => html`
                  <span class="step">${this._labelFor(nodeId)}</span>
                  ${index < result.nodeIds.length - 1
                    ? html`<span class="arrow">${this._edgeArrow(result, index)}</span>`
                    : ''}
                `,
              )}
            </div>
            ${result.bottleneckEdgeIds?.length
              ? html`<p class="muted" style="color:var(--danger)">
                  红色路径为容量瓶颈：
                  ${result.bottleneckEdgeIds
                    .map((edgeId) => {
                      const edge = this.graph.edges.find((item) => item.id === edgeId);
                      return edge ? `容量 ${edge.capacity} 人` : edgeId;
                    })
                    .join('，')}
                </p>`
              : ''}
          `
        : html`<p class="muted">不存在可通行路径，画布上不会绘制任何疏散路线。</p>`}
    `;
  }

  _edgeArrow(result, index) {
    const edge = this.graph.edges.find((item) => item.id === result.edgeIds[index]);
    return edge?.directed ? '→' : '⇄';
  }

  render() {
    const rooms = this.graph.nodes.filter((node) => node.type === 'room');
    const current = this.planner?.sourceId || '';
    return html`
      <h3>疏散规划</h3>
      <label class="field" style="color:var(--muted);font-size:12px">
        <span style="margin-bottom:4px">起始房间</span>
        <select
          .value=${current}
          @change=${(event) => this._emit('plan-source', { sourceId: event.target.value })}
        >
          <option value="">请选择房间…</option>
          ${rooms.map(
            (node) =>
              html`<option value=${node.id}>${node.label}（${node.occupants} 人）</option>`,
          )}
        </select>
      </label>
      <div style="display:flex;gap:8px">
        <button
          class="primary"
          ?disabled=${!current}
          @click=${() => this._emit('plan-run')}
        >
          规划疏散路径
        </button>
        <button ?disabled=${!this.planner?.result} @click=${() => this._emit('plan-clear')}>
          清除结果
        </button>
      </div>
      ${this._renderResult()}
    `;
  }
}

customElements.define('planner-panel', PlannerPanel);
