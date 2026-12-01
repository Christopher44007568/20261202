import { LitElement, html, css } from 'lit';
import { panelStyles } from '../styles.js';

/**
 * 查询面板：选择起点/目的场站，触发分析与重置。
 * 分析结果本身在 result-panel 中展示，本组件只负责选择与事件派发。
 */
export class QueryPanel extends LitElement {
  static styles = [
    panelStyles,
    css`
      .grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      .swap {
        margin-top: 18px;
      }
      .actions {
        display: flex;
        gap: 8px;
        margin-top: 10px;
      }
    `,
  ];

  static properties = {
    stations: { type: Array },
    sourceId: { type: String },
    targetId: { type: String },
  };

  constructor() {
    super();
    /** @type {Array} */
    this.stations = [];
    this.sourceId = '';
    this.targetId = '';
  }

  /**
   * @param {{ sourceId?: string, targetId?: string }} detail
   */
  emitQueryChange(detail) {
    this.dispatchEvent(
      new CustomEvent('query-change', { detail, bubbles: true, composed: true }),
    );
  }

  render() {
    return html`
      <section class="panel">
        <h2>路径查询</h2>
        <div class="grid">
          <div>
            <label for="source-select">起点场站</label>
            <select
              id="source-select"
              .value=${this.sourceId}
              @change=${(event) => this.emitQueryChange({ sourceId: event.target.value })}
            >
              ${this.stations.map(
                (station) => html`
                  <option value=${station.id} ?selected=${station.id === this.sourceId}>
                    ${station.name}
                  </option>
                `,
              )}
            </select>
          </div>
          <div>
            <label for="target-select">目的场站</label>
            <select
              id="target-select"
              .value=${this.targetId}
              @change=${(event) => this.emitQueryChange({ targetId: event.target.value })}
            >
              ${this.stations.map(
                (station) => html`
                  <option value=${station.id} ?selected=${station.id === this.targetId}>
                    ${station.name}
                  </option>
                `,
              )}
            </select>
          </div>
        </div>
        <div class="actions">
          <button
            class="swap"
            title="交换起点与目的场站"
            @click=${() =>
              this.emitQueryChange({ sourceId: this.targetId, targetId: this.sourceId })}
          >
            ⇄ 交换起终点
          </button>
          <button
            class="danger"
            @click=${() => this.dispatchEvent(new CustomEvent('reset-data', { bubbles: true, composed: true }))}
          >
            恢复示例数据
          </button>
        </div>
      </section>
    `;
  }
}

customElements.define('query-panel', QueryPanel);
