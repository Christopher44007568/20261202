import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { ReviewController } from '../state/controller';
import { operationSummary } from '../core/pending-ops';
import { formatTime } from './format';
import { sharedStyles } from './styles';

@customElement('pending-panel')
export class PendingPanel extends LitElement {
  @property({ attribute: false })
  controller!: ReviewController;

  protected willUpdate(): void {
    this.controller?.registerHost(this);
  }

  static styles = [
    sharedStyles,
    css`
      .op {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 7px 0;
        border-bottom: 1px dashed var(--border);
      }
      .op:last-child {
        border-bottom: none;
      }
      .empty {
        color: var(--muted);
        font-size: 13px;
      }
    `,
  ];

  render() {
    const ops = this.controller.state.pendingOps;
    return html`
      <section class="panel">
        <div class="row" style="justify-content: space-between">
          <h2 style="margin: 0">
            未完成操作
            <span class="badge ${ops.length ? 'warn' : 'ok'}">${ops.length}</span>
          </h2>
          <div class="row">
            <button
              class="primary"
              ?disabled=${ops.length === 0}
              @click=${() => {
                if (window.confirm('应用全部未完成操作？此操作会直接修改工作区。')) {
                  this.controller.applyOps();
                }
              }}
            >
              全部应用
            </button>
            <button
              ?disabled=${ops.length === 0}
              @click=${() => {
                if (window.confirm('清空全部未完成操作？')) this.controller.clearOps();
              }}
            >
              清空
            </button>
          </div>
        </div>
        <p class="muted" style="margin: 8px 0">
          操作仅排队、不立即生效；创建快照时会一并保存，恢复快照时原样带回。
        </p>
        ${ops.length === 0
          ? html`<div class="empty">暂无待处理操作</div>`
          : ops.map(
              (op) => html`
                <div class="op">
                  <div>
                    <div>${operationSummary(op)}</div>
                    <div class="muted">${formatTime(op.createdAt)}</div>
                  </div>
                  <button
                    class="ghost danger"
                    @click=${() => this.controller.cancelOp(op.id)}
                  >
                    撤销
                  </button>
                </div>
              `,
            )}
      </section>
    `;
  }
}
