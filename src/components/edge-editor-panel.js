import { LitElement, html, css } from 'lit';
import { panelStyles } from '../styles.js';

/**
 * 边编辑器：新增有向边（选择起点/终点、容量、里程、限制条件），
 * 并对选中边提供容量/里程修改与删除。所有变更经根组件持久化。
 */
export class EdgeEditorPanel extends LitElement {
  static styles = [
    panelStyles,
    css`
      .form-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      .full {
        grid-column: 1 / -1;
      }
      .actions {
        display: flex;
        gap: 8px;
        margin-top: 10px;
      }
      .selected-box {
        background: #f8fafc;
        border: 1px dashed #cbd5e1;
        border-radius: 8px;
        padding: 9px 10px;
        margin-top: 10px;
      }
    `,
  ];

  static properties = {
    stations: { type: Array },
    constraints: { type: Array },
    edges: { type: Array },
    selectedEdgeId: { type: String },
    draft: { state: true },
  };

  constructor() {
    super();
    this.stations = [];
    this.constraints = [];
    this.edges = [];
    this.selectedEdgeId = null;
    this.draft = {
      from: '',
      to: '',
      capacity: 10,
      distance: 30,
      constraintId: '',
    };
  }

  willUpdate(changed) {
    if (changed.has('stations') && !this.draft.from && this.stations.length > 0) {
      this.draft = {
        ...this.draft,
        from: this.stations[0].id,
        to: this.stations[1]?.id ?? this.stations[0].id,
      };
    }
  }

  selectedEdge() {
    return this.edges.find((edge) => edge.id === this.selectedEdgeId) ?? null;
  }

  /**
   * @param {string} field
   * @param {string} value
   */
  updateDraft(field, value) {
    this.draft = { ...this.draft, [field]: value };
  }

  emit(detail) {
    this.dispatchEvent(
      new CustomEvent('edge-editor', { detail, bubbles: true, composed: true }),
    );
  }

  submitNew() {
    const capacity = Number(this.draft.capacity);
    const distance = Number(this.draft.distance);
    if (!this.draft.from || !this.draft.to || this.draft.from === this.draft.to) {
      this.emit({ type: 'error', message: '请选择两个不同的场站' });
      return;
    }
    if (!Number.isFinite(capacity) || capacity <= 0) {
      this.emit({ type: 'error', message: '容量必须为正数' });
      return;
    }
    if (!Number.isFinite(distance) || distance <= 0) {
      this.emit({ type: 'error', message: '里程必须为正数' });
      return;
    }
    this.emit({
      type: 'add',
      edge: {
        from: this.draft.from,
        to: this.draft.to,
        capacity,
        distance,
        constraintId: this.draft.constraintId || null,
      },
    });
  }

  renderSelectedEditor() {
    const edge = this.selectedEdge();
    if (!edge) {
      return html`
        <div class="selected-box muted">
          在画布或边列表中点击一条边，可在此修改容量/里程或删除。
        </div>
      `;
    }
    return html`
      <div class="selected-box">
        <strong>选中边：</strong>${edge.id}
        <div class="form-grid" style="margin-top: 8px">
          <div>
            <label>容量</label>
            <input
              type="number"
              min="1"
              .value=${String(edge.capacity)}
              @change=${(event) =>
                this.emit({
                  type: 'update',
                  edgeId: edge.id,
                  patch: { capacity: Number(event.target.value) },
                })}
            />
          </div>
          <div>
            <label>里程 (km)</label>
            <input
              type="number"
              min="1"
              .value=${String(edge.distance)}
              @change=${(event) =>
                this.emit({
                  type: 'update',
                  edgeId: edge.id,
                  patch: { distance: Number(event.target.value) },
                })}
            />
          </div>
          <div class="full">
            <label>限制条件</label>
            <select
              .value=${edge.constraintId ?? ''}
              @change=${(event) =>
                this.emit({
                  type: 'update',
                  edgeId: edge.id,
                  patch: { constraintId: event.target.value || null },
                })}
            >
              <option value="">无限制</option>
              ${this.constraints.map(
                (constraint) => html`
                  <option value=${constraint.id} ?selected=${constraint.id === edge.constraintId}>
                    ${constraint.name}
                  </option>
                `,
              )}
            </select>
          </div>
        </div>
        <div class="actions">
          <button class="danger" @click=${() => this.emit({ type: 'delete', edgeId: edge.id })}>
            删除该边
          </button>
        </div>
      </div>
    `;
  }

  render() {
    return html`
      <section class="panel">
        <h2>新增运输边</h2>
        <div class="form-grid">
          <div>
            <label>起点场站</label>
            <select
              .value=${this.draft.from}
              @change=${(event) => this.updateDraft('from', event.target.value)}
            >
              ${this.stations.map(
                (station) => html`
                  <option value=${station.id} ?selected=${station.id === this.draft.from}>
                    ${station.name}
                  </option>
                `,
              )}
            </select>
          </div>
          <div>
            <label>终点场站</label>
            <select
              .value=${this.draft.to}
              @change=${(event) => this.updateDraft('to', event.target.value)}
            >
              ${this.stations.map(
                (station) => html`
                  <option value=${station.id} ?selected=${station.id === this.draft.to}>
                    ${station.name}
                  </option>
                `,
              )}
            </select>
          </div>
          <div>
            <label>容量</label>
            <input
              type="number"
              min="1"
              .value=${String(this.draft.capacity)}
              @change=${(event) => this.updateDraft('capacity', event.target.value)}
            />
          </div>
          <div>
            <label>里程 (km)</label>
            <input
              type="number"
              min="1"
              .value=${String(this.draft.distance)}
              @change=${(event) => this.updateDraft('distance', event.target.value)}
            />
          </div>
          <div class="full">
            <label>限制条件</label>
            <select
              .value=${this.draft.constraintId}
              @change=${(event) => this.updateDraft('constraintId', event.target.value)}
            >
              <option value="">无限制</option>
              ${this.constraints.map(
                (constraint) => html`
                  <option
                    value=${constraint.id}
                    ?selected=${constraint.id === this.draft.constraintId}
                  >
                    ${constraint.name}
                  </option>
                `,
              )}
            </select>
          </div>
        </div>
        <div class="actions">
          <button class="primary" @click=${this.submitNew}>添加有向边</button>
        </div>
        ${this.renderSelectedEditor()}
      </section>
    `;
  }
}

customElements.define('edge-editor-panel', EdgeEditorPanel);
