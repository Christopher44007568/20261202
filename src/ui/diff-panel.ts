import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { ReviewController } from '../state/controller';
import type { SnapshotDiff } from '../types';
import { formatTime } from './format';
import { sharedStyles } from './styles';

@customElement('diff-panel')
export class DiffPanel extends LitElement {
  @property({ attribute: false })
  controller!: ReviewController;

  protected willUpdate(): void {
    this.controller?.registerHost(this);
  }

  @state()
  private aId = '';

  @state()
  private bId = '';

  @state()
  private diff: SnapshotDiff | null = null;

  @state()
  private error = '';

  static styles = [
    sharedStyles,
    css`
      .selects {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      .diff-section {
        margin-top: 10px;
        border-top: 1px solid var(--border);
        padding-top: 8px;
      }
      .change-table td:first-child {
        white-space: nowrap;
        width: 90px;
      }
      .arrow {
        color: var(--muted);
        padding: 0 6px;
      }
      .error {
        color: var(--danger);
        font-size: 12px;
      }
    `,
  ];

  private async run(): Promise<void> {
    this.error = '';
    if (!this.aId || !this.bId) {
      this.error = '请选择两个不同的快照';
      return;
    }
    try {
      this.diff = await this.controller.diff(this.aId, this.bId);
    } catch (err) {
      this.diff = null;
      this.error = err instanceof Error ? err.message : '比较失败';
    }
  }

  private select(value: string, side: 'a' | 'b') {
    if (side === 'a') this.aId = value;
    else this.bId = value;
    this.diff = null;
  }

  private renderValue(value: unknown) {
    if (Array.isArray(value)) return html`<code>${value.join('，') || '（空）'}</code>`;
    return html`<code>${String(value)}</code>`;
  }

  render() {
    const snapshots = this.controller.snapshots;
    const disabled = snapshots.length < 2;
    return html`
      <section class="panel">
        <h2>比较两个快照</h2>
        ${disabled
          ? html`<div class="muted">至少需要两个快照才能比较。</div>`
          : html`
              <div class="stack">
                <div class="selects">
                  <label class="stack">
                    <span class="muted">基准快照 A</span>
                    <select @change=${(e: Event) =>
                      this.select((e.target as HTMLSelectElement).value, 'a')}>
                      <option value="">请选择…</option>
                      ${snapshots.map(
                        (s) => html`
                          <option value=${s.id} ?selected=${s.id === this.aId}>
                            ${s.name}
                          </option>
                        `,
                      )}
                    </select>
                  </label>
                  <label class="stack">
                    <span class="muted">对比快照 B</span>
                    <select @change=${(e: Event) =>
                      this.select((e.target as HTMLSelectElement).value, 'b')}>
                      <option value="">请选择…</option>
                      ${snapshots.map(
                        (s) => html`
                          <option value=${s.id} ?selected=${s.id === this.bId}>
                            ${s.name}
                          </option>
                        `,
                      )}
                    </select>
                  </label>
                </div>
                ${this.error ? html`<div class="error">${this.error}</div>` : nothing}
                <button class="primary" @click=${() => this.run()}>
                  生成差异（A → B）
                </button>
              </div>
              ${this.diff ? this.renderDiff() : nothing}
            `}
      </section>
    `;
  }

  private renderDiff() {
    const diff = this.diff!;
    const totalChanges =
      diff.itemsAdded.length +
      diff.itemsRemoved.length +
      diff.itemsChanged.length +
      diff.filterChanges.length +
      diff.pendingAdded.length +
      diff.pendingRemoved.length +
      diff.attachmentsAdded.length +
      diff.attachmentsRemoved.length;
    return html`
      <div class="diff-section stack">
        <h3>
          ${diff.a.name} → ${diff.b.name}
          <span class="muted">
            （${formatTime(diff.a.createdAt)} →
            ${formatTime(diff.b.createdAt)}）
          </span>
        </h3>
        ${totalChanges === 0
          ? html`<div class="muted">两个快照内容完全一致。</div>`
          : nothing}
        ${this.renderItems(diff)}
        ${this.renderFilters(diff)}
        ${this.renderPending(diff)}
        ${this.renderAttachments(diff)}
      </div>
    `;
  }

  private renderItems(diff: SnapshotDiff) {
    if (
      diff.itemsAdded.length === 0 &&
      diff.itemsRemoved.length === 0 &&
      diff.itemsChanged.length === 0
    ) {
      return nothing;
    }
    return html`
      <div class="diff-section">
        <h3>工作项变化</h3>
        ${diff.itemsAdded.map(
          (item) =>
            html`<div class="muted"><span class="badge ok">新增</span> ${item.title}</div>`,
        )}
        ${diff.itemsRemoved.map(
          (item) =>
            html`<div class="muted">
              <span class="badge danger">删除</span> ${item.title}
            </div>`,
        )}
        <table class="change-table">
          ${diff.itemsChanged.map(
            (change) => html`
              <tr>
                <td colspan="3"><strong>${change.title}</strong></td>
              </tr>
              ${change.fields.map(
                (field) => html`
                  <tr>
                    <td>${field.label}</td>
                    <td>${this.renderValue(field.before)}</td>
                    <td>
                      <span class="arrow">→</span>${this.renderValue(field.after)}
                    </td>
                  </tr>
                `,
              )}
            `,
          )}
        </table>
      </div>
    `;
  }

  private renderFilters(diff: SnapshotDiff) {
    if (!diff.filtersChanged) return nothing;
    return html`
      <div class="diff-section">
        <h3>筛选条件变化</h3>
        <table class="change-table">
          ${diff.filterChanges.map(
            (field) => html`
              <tr>
                <td>${field.label}</td>
                <td>${this.renderValue(field.before)}</td>
                <td><span class="arrow">→</span>${this.renderValue(field.after)}</td>
              </tr>
            `,
          )}
        </table>
      </div>
    `;
  }

  private renderPending(diff: SnapshotDiff) {
    if (diff.pendingAdded.length === 0 && diff.pendingRemoved.length === 0) {
      return nothing;
    }
    return html`
      <div class="diff-section">
        <h3>未完成操作变化</h3>
        ${diff.pendingAdded.map(
          (op) =>
            html`<div class="muted"><span class="badge ok">新增待办</span> ${op.note}</div>`,
        )}
        ${diff.pendingRemoved.map(
          (op) =>
            html`<div class="muted">
              <span class="badge danger">消失/已应用</span> ${op.note}
            </div>`,
        )}
      </div>
    `;
  }

  private renderAttachments(diff: SnapshotDiff) {
    if (diff.attachmentsAdded.length === 0 && diff.attachmentsRemoved.length === 0) {
      return nothing;
    }
    return html`
      <div class="diff-section">
        <h3>附件元数据变化</h3>
        ${diff.attachmentsAdded.map(
          (att) =>
            html`<div class="muted"><span class="badge ok">新增</span> ${att.name}</div>`,
        )}
        ${diff.attachmentsRemoved.map(
          (att) =>
            html`<div class="muted">
              <span class="badge danger">移除</span> ${att.name}
            </div>`,
        )}
      </div>
    `;
  }
}
