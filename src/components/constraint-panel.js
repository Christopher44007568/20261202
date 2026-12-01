import { LitElement, html, css } from 'lit';
import { panelStyles } from '../styles.js';

/**
 * 限制条件面板：列出全部限制条件，可勾选“排除”，
 * 携带被排除条件的边在分析与渲染时视为不可用。
 */
export class ConstraintPanel extends LitElement {
  static styles = [
    panelStyles,
    css`
      .constraint {
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 8px 10px;
        margin-bottom: 7px;
        background: #f8fafc;
      }
      .constraint.excluded {
        background: #fef2f2;
        border-color: #fecaca;
      }
      .head {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 600;
      }
      .desc {
        margin: 4px 0 0 26px;
        color: #64748b;
        line-height: 1.4;
      }
      .meta {
        margin-left: auto;
        font-size: 11px;
        color: #64748b;
        font-weight: 500;
      }
      input[type='checkbox'] {
        width: 16px;
        height: 16px;
        accent-color: #dc2626;
      }
    `,
  ];

  static properties = {
    constraints: { type: Array },
    edges: { type: Array },
    excludedConstraintIds: { type: Array },
  };

  constructor() {
    super();
    /** @type {Array} */
    this.constraints = [];
    /** @type {Array} */
    this.edges = [];
    /** @type {string[]} */
    this.excludedConstraintIds = [];
  }

  /**
   * @param {string} constraintId
   * @param {boolean} excluded
   */
  toggleConstraint(constraintId, excluded) {
    const next = new Set(this.excludedConstraintIds);
    if (excluded) next.add(constraintId);
    else next.delete(constraintId);
    this.dispatchEvent(
      new CustomEvent('constraints-change', {
        detail: { excludedConstraintIds: [...next] },
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    const excluded = new Set(this.excludedConstraintIds);
    return html`
      <section class="panel">
        <h2>
          限制条件
          <span class="count">（勾选排除后相关边立即失效）</span>
        </h2>
        ${this.constraints.map(
          (constraint) => html`
            <div
              class="constraint ${excluded.has(constraint.id) ? 'excluded' : ''}"
            >
              <div class="head">
                <input
                  type="checkbox"
                  id="constraint-${constraint.id}"
                  .checked=${excluded.has(constraint.id)}
                  @change=${(event) =>
                    this.toggleConstraint(constraint.id, event.target.checked)}
                />
                <label for="constraint-${constraint.id}">${constraint.name}</label>
                <span class="meta">
                  ${this.edges.filter((edge) => edge.constraintId === constraint.id).length} 条边
                </span>
              </div>
              <p class="desc">${constraint.desc}</p>
            </div>
          `,
        )}
      </section>
    `;
  }
}

customElements.define('constraint-panel', ConstraintPanel);
