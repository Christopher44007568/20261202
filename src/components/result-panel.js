import { LitElement, html, css } from 'lit';
import { panelStyles } from '../styles.js';

/**
 * 分析结果面板：
 * - 可达：展示全部简单路径（里程、容量瓶颈）、最大流与最小割；
 * - 不可达：展示阻断原因（已关闭边 / 被排除限制条件）。
 */
export class ResultPanel extends LitElement {
  static styles = [
    panelStyles,
    css`
      .summary {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        margin-bottom: 10px;
      }
      .stat {
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        border-radius: 8px;
        padding: 8px 10px;
      }
      .stat .value {
        font-size: 20px;
        font-weight: 700;
        color: #1d4ed8;
      }
      .stat .label {
        font-size: 11px;
        color: #475569;
      }
      .path {
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 8px 10px;
        margin-bottom: 7px;
        cursor: pointer;
        background: #ffffff;
      }
      .path:hover {
        border-color: #93c5fd;
      }
      .path.active {
        border-color: #2563eb;
        background: #eff6ff;
        box-shadow: 0 0 0 1px #2563eb inset;
      }
      .path-title {
        display: flex;
        justify-content: space-between;
        font-weight: 600;
      }
      .chain {
        margin-top: 5px;
        color: #334155;
        line-height: 1.5;
        word-break: break-all;
      }
      .chain .bottleneck-edge {
        color: #b91c1c;
        font-weight: 700;
      }
      .cut-list {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 6px;
      }
      .cut-chip {
        background: #fff7ed;
        border: 1px solid #fdba74;
        color: #c2410c;
        border-radius: 999px;
        padding: 2px 9px;
        font-size: 12px;
      }
      .blocked {
        background: #fef2f2;
        border: 1px solid #fecaca;
        border-radius: 8px;
        padding: 9px 11px;
        margin-bottom: 7px;
      }
      .note {
        font-size: 11px;
        color: #64748b;
        margin-top: 8px;
        line-height: 1.5;
      }
    `,
  ];

  static properties = {
    stations: { type: Array },
    edges: { type: Array },
    constraints: { type: Array },
    sourceId: { type: String },
    targetId: { type: String },
    paths: { type: Array },
    flowResult: { type: Object },
    blocked: { type: Array },
    selectedPathKey: { type: String },
  };

  constructor() {
    super();
    this.stations = [];
    this.edges = [];
    this.constraints = [];
    this.sourceId = '';
    this.targetId = '';
    this.paths = [];
    this.flowResult = null;
    this.blocked = [];
    this.selectedPathKey = null;
  }

  stationName(id) {
    return this.stations.find((station) => station.id === id)?.name ?? id;
  }

  edgeLabel(edgeId) {
    const edge = this.edges.find((item) => item.id === edgeId);
    if (!edge) return edgeId;
    return `${this.stationName(edge.from)} → ${this.stationName(edge.to)}`;
  }

  constraintName(id) {
    return this.constraints.find((item) => item.id === id)?.name ?? id;
  }

  selectPath(pathKey) {
    this.dispatchEvent(
      new CustomEvent('path-select', {
        detail: { pathKey: this.selectedPathKey === pathKey ? null : pathKey },
        bubbles: true,
        composed: true,
      }),
    );
  }

  renderUnreachable() {
    return html`
      <section class="panel">
        <h2>可达结果 <span class="badge bad">不可达</span></h2>
        <p class="muted">
          ${this.stationName(this.sourceId)} 与 ${this.stationName(this.targetId)}
          之间当前不存在可用路径。
        </p>
        ${this.blocked.length === 0
          ? html`<p class="note">网络中没有任何被阻断的边，可能是两个场站本就不连通。</p>`
          : html`
              <div>
                <strong>阻断中的边：</strong>
                ${this.blocked.map(
                  (edge) => html`
                    <div class="blocked">
                      <div>
                        <strong>${this.edgeLabel(edge.id)}</strong>
                        （容量 ${edge.capacity} / ${edge.distance}km）
                      </div>
                      <div class="muted">
                        ${edge.closed
                          ? '该边已被手动关闭'
                          : `限制条件「${this.constraintName(edge.constraintId)}」已被排除`}
                      </div>
                    </div>
                  `,
                )}
              </div>
            `}
      </section>
    `;
  }

  renderReachable() {
    const flow = this.flowResult;
    return html`
      <section class="panel">
        <h2>
          可达结果
          <span class="badge ok">${this.paths.length} 条简单路径</span>
        </h2>
        <div class="summary">
          <div class="stat">
            <div class="value">${flow.maxFlow}</div>
            <div class="label">最大可用容量（最大流，单位/时段）</div>
          </div>
          <div class="stat">
            <div class="value">${flow.cutCapacity}</div>
            <div class="label">容量瓶颈（最小割合计）</div>
          </div>
        </div>
        <div>
          <strong>最小割边（整体瓶颈）：</strong>
          <div class="cut-list">
            ${flow.cutEdgeIds.map(
              (edgeId) => html`
                <span class="cut-chip"
                  >${this.edgeLabel(edgeId)} ·
                  ${this.edges.find((edge) => edge.id === edgeId)?.capacity}</span
                >
              `,
            )}
          </div>
          <p class="note">
            最大流按残留容量为每条边只分配一次流量，环路上的边不会被重复计入；
            若简单累加各路径瓶颈会高估总容量。
          </p>
        </div>
      </section>

      <section class="panel">
        <h2>可达路径明细 <span class="count">（点击在图上高亮）</span></h2>
        ${this.paths.map((path, index) => {
          const pathKey = path.edgeIds.join('|');
          return html`
            <div
              class="path ${this.selectedPathKey === pathKey ? 'active' : ''}"
              @click=${() => this.selectPath(pathKey)}
            >
              <div class="path-title">
                <span>路径 ${index + 1} · ${path.edgeIds.length} 条边</span>
                <span>
                  ${path.distance}km · 瓶颈
                  <span style="color: #b91c1c">${path.bottleneck}</span>
                </span>
              </div>
              <div class="chain">
                ${path.edgeIds.map((edgeId, edgeIndex) => {
                  const edge = this.edges.find((item) => item.id === edgeId);
                  const isBottleneck = edgeId === path.bottleneckEdgeId;
                  return html`
                    ${edgeIndex === 0 ? this.stationName(edge.from) : ''}
                    <span class=${isBottleneck ? 'bottleneck-edge' : ''}>
                      → ${this.stationName(edge.to)}
                    </span>
                  `;
                })}
              </div>
            </div>
          `;
        })}
      </section>
    `;
  }

  render() {
    if (!this.sourceId || !this.targetId || this.sourceId === this.targetId) {
      return html`
        <section class="panel">
          <h2>可达结果</h2>
          <p class="muted">请选择两个不同的场站查询可达路径与容量瓶颈。</p>
        </section>
      `;
    }
    return this.flowResult?.reachable ? this.renderReachable() : this.renderUnreachable();
  }
}

customElements.define('result-panel', ResultPanel);
