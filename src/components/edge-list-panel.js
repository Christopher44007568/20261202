import { LitElement, html, css } from 'lit';
import { panelStyles } from '../styles.js';

/**
 * 边列表面板：列出全部有向边，支持关闭/启用（即时刷新路径分析）、
 * 点击行在 SVG 图上选中对应边。
 */
export class EdgeListPanel extends LitElement {
  static styles = [
    panelStyles,
    css`
      .edge-row {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 6px;
        align-items: center;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 7px 9px;
        margin-bottom: 6px;
        background: #ffffff;
        cursor: pointer;
      }
      .edge-row:hover {
        border-color: #93c5fd;
      }
      .edge-row.selected {
        border-color: #2563eb;
        box-shadow: 0 0 0 1px #2563eb inset;
      }
      .edge-row.closed {
        background: #f1f5f9;
        opacity: 0.75;
      }
      .route {
        font-weight: 600;
      }
      .meta {
        font-size: 11px;
        color: #64748b;
        margin-top: 2px;
      }
      .toggle {
        padding: 4px 9px;
        font-size: 12px;
      }
      .toggle.on {
        background: #dcfce7;
        border-color: #86efac;
        color: #15803d;
      }
      .toggle.off {
        background: #fee2e2;
        border-color: #fca5a5;
        color: #b91c1c;
      }
      .constraint-tag {
        display: inline-block;
        margin-left: 6px;
        padding: 0 6px;
        border-radius: 999px;
        background: #fef3c7;
        color: #b45309;
        font-size: 10px;
        font-weight: 600;
      }
    `,
  ];

  static properties = {
    stations: { type: Array },
    edges: { type: Array },
    constraints: { type: Array },
    excludedConstraintIds: { type: Array },
    selectedEdgeId: { type: String },
    cutEdgeIds: { type: Array },
  };

  constructor() {
    super();
    this.stations = [];
    this.edges = [];
    this.constraints = [];
    this.excludedConstraintIds = [];
    this.selectedEdgeId = null;
    this.cutEdgeIds = [];
  }

  stationName(id) {
    return this.stations.find((station) => station.id === id)?.name ?? id;
  }

  constraintName(id) {
    return this.constraints.find((item) => item.id === id)?.name ?? id;
  }

  isEffectivelyClosed(edge) {
    return edge.closed || this.excludedConstraintIds.includes(edge.constraintId);
  }

  render() {
    const cutSet = new Set(this.cutEdgeIds);
    return html`
      <section class="panel">
        <h2>运输边 <span class="count">（${this.edges.length} 条，关闭后替代路径即时刷新）</span></h2>
        ${this.edges.map((edge) => {
          const effectivelyClosed = this.isEffectivelyClosed(edge);
          const excludedByConstraint =
            !edge.closed &&
            edge.constraintId &&
            this.excludedConstraintIds.includes(edge.constraintId);
          return html`
            <div
              class="edge-row ${this.selectedEdgeId === edge.id ? 'selected' : ''}
                ${effectivelyClosed ? 'closed' : ''}"
              @click=${() =>
                this.dispatchEvent(
                  new CustomEvent('edge-select', {
                    detail: { edgeId: edge.id },
                    bubbles: true,
                    composed: true,
                  }),
                )}
            >
              <div>
                <div class="route">
                  ${this.stationName(edge.from)} → ${this.stationName(edge.to)}
                  ${edge.constraintId
                    ? html`<span class="constraint-tag"
                        >${this.constraintName(edge.constraintId)}</span
                      >`
                    : ''}
                  ${cutSet.has(edge.id)
                    ? html`<span class="badge warn" style="margin-left: 6px">瓶颈</span>`
                    : ''}
                </div>
                <div class="meta">
                  容量 ${edge.capacity} · 里程 ${edge.distance}km
                  ${excludedByConstraint ? '· 因限制条件被排除而失效' : ''}
                </div>
              </div>
              <button
                class="toggle ${edge.closed ? 'off' : 'on'}"
                ?disabled=${excludedByConstraint}
                @click=${(event) => {
                  event.stopPropagation();
                  this.dispatchEvent(
                    new CustomEvent('edge-toggle', {
                      detail: { edgeId: edge.id, closed: !edge.closed },
                      bubbles: true,
                      composed: true,
                    }),
                  );
                }}
              >
                ${edge.closed ? '已关闭' : '运行中'}
              </button>
            </div>
          `;
        })}
      </section>
    `;
  }
}

customElements.define('edge-list-panel', EdgeListPanel);
