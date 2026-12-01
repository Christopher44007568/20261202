import { LitElement, html, css } from 'lit';
import { panelStyles } from '../styles.js';

/**
 * 场站与限制条件管理：新增场站（自动在画布空闲位置摆放）、
 * 新增限制条件、删除未被引用的限制条件。
 */
export class StationEditorPanel extends LitElement {
  static styles = [
    panelStyles,
    css`
      .form-row {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 8px;
        margin-bottom: 8px;
      }
      .constraint-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 6px 9px;
        margin-bottom: 6px;
        background: #f8fafc;
      }
      .constraint-row .name {
        font-weight: 600;
      }
      .constraint-row .used {
        font-size: 11px;
        color: #64748b;
      }
      h3 {
        margin: 14px 0 6px;
        font-size: 13px;
      }
    `,
  ];

  static properties = {
    stations: { type: Array },
    constraints: { type: Array },
    edges: { type: Array },
    stationName: { state: true },
    constraintName: { state: true },
    constraintDesc: { state: true },
  };

  constructor() {
    super();
    this.stations = [];
    this.constraints = [];
    this.edges = [];
    this.stationName = '';
    this.constraintName = '';
    this.constraintDesc = '';
  }

  emit(detail) {
    this.dispatchEvent(
      new CustomEvent('station-editor', { detail, bubbles: true, composed: true }),
    );
  }

  addStation() {
    const name = this.stationName.trim();
    if (!name) {
      this.emit({ type: 'error', message: '场站名称不能为空' });
      return;
    }
    this.emit({ type: 'add-station', name });
    this.stationName = '';
  }

  addConstraint() {
    const name = this.constraintName.trim();
    if (!name) {
      this.emit({ type: 'error', message: '限制条件名称不能为空' });
      return;
    }
    this.emit({
      type: 'add-constraint',
      constraint: { name, desc: this.constraintDesc.trim() || '暂无说明' },
    });
    this.constraintName = '';
    this.constraintDesc = '';
  }

  constraintUsage(constraintId) {
    return this.edges.filter((edge) => edge.constraintId === constraintId).length;
  }

  render() {
    return html`
      <section class="panel">
        <h2>场站与限制条件管理</h2>

        <h3>新增场站（当前 ${this.stations.length} 个）</h3>
        <div class="form-row">
          <input
            type="text"
            placeholder="场站名称，如：场站 F"
            .value=${this.stationName}
            @input=${(event) => {
              this.stationName = event.target.value;
            }}
            @keydown=${(event) => event.key === 'Enter' && this.addStation()}
          />
          <button class="primary" @click=${this.addStation}>添加</button>
        </div>

        <h3>新增限制条件</h3>
        <div class="form-row">
          <input
            type="text"
            placeholder="条件名称，如：限速 40km/h"
            .value=${this.constraintName}
            @input=${(event) => {
              this.constraintName = event.target.value;
            }}
          />
          <button class="primary" @click=${this.addConstraint}>添加</button>
        </div>
        <input
          type="text"
          placeholder="条件说明（可选）"
          .value=${this.constraintDesc}
          @input=${(event) => {
            this.constraintDesc = event.target.value;
          }}
          style="margin-bottom: 10px"
        />

        <h3>已有条件（删除会解除相关边的引用）</h3>
        ${this.constraints.map(
          (constraint) => html`
            <div class="constraint-row">
              <div>
                <div class="name">${constraint.name}</div>
                <div class="used">${this.constraintUsage(constraint.id)} 条边引用</div>
              </div>
              <button
                class="danger"
                @click=${() =>
                  this.emit({ type: 'delete-constraint', constraintId: constraint.id })}
              >
                删除
              </button>
            </div>
          `,
        )}
      </section>
    `;
  }
}

customElements.define('station-editor-panel', StationEditorPanel);
