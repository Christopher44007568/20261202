import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { ReviewController } from '../state/controller';
import { formatTime } from './format';
import { sharedStyles } from './styles';

@customElement('snapshot-panel')
export class SnapshotPanel extends LitElement {
  @property({ attribute: false })
  controller!: ReviewController;

  protected willUpdate(): void {
    this.controller?.registerHost(this);
  }

  @state()
  private name = '';

  @state()
  private description = '';

  @state()
  private error = '';

  @state()
  private busyId = '';

  static styles = [
    sharedStyles,
    css`
      .snapshot {
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 10px;
        margin-top: 8px;
        background: #fafbfe;
      }
      .snapshot .top {
        display: flex;
        justify-content: space-between;
        gap: 8px;
      }
      .counts {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin: 6px 0;
      }
      label.stack {
        gap: 4px;
      }
      .error {
        color: var(--danger);
        font-size: 12px;
      }
      .current {
        outline: 2px solid var(--primary-soft);
      }
    `,
  ];

  private async create(): Promise<void> {
    this.error = '';
    try {
      await this.controller.takeSnapshot(this.name, this.description);
      this.name = '';
      this.description = '';
    } catch (err) {
      this.error = err instanceof Error ? err.message : '创建快照失败';
    }
  }

  private async restore(id: string, name: string): Promise<void> {
    if (
      !window.confirm(
        `恢复快照「${name}」将覆盖当前工作区、筛选和待办操作。\n\n` +
          '注意：已有的其他快照（包括之后创建的）都会完整保留。是否继续？',
      )
    ) {
      return;
    }
    this.busyId = id;
    try {
      const report = await this.controller.restore(id);
      const invalidCount = report.invalidAttachments.length;
      if (invalidCount > 0) {
        window.alert(
          `恢复完成，但发现 ${invalidCount} 个失效附件引用，请查看页面顶部的单独提示。`,
        );
      }
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '恢复失败');
    } finally {
      this.busyId = '';
    }
  }

  private async removeSnapshot(id: string, name: string): Promise<void> {
    if (!window.confirm(`删除快照「${name}」？该操作只删除此快照，不影响工作区。`)) {
      return;
    }
    try {
      await this.controller.deleteSnapshot(id);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '删除失败');
    }
  }

  render() {
    const snapshots = [...this.controller.snapshots].reverse();
    const currentId = this.controller.lastReport?.snapshotId;
    return html`
      <section class="panel">
        <h2>命名快照</h2>
        <div class="stack">
          <label class="stack">
            <span class="muted">快照名称（唯一）</span>
            <input
              .value=${this.name}
              placeholder="例如：评审会前基线"
              @input=${(event: Event) =>
                (this.name = (event.target as HTMLInputElement).value)}
            />
          </label>
          <label class="stack">
            <span class="muted">描述（可选）</span>
            <input
              .value=${this.description}
              placeholder="记录这个快照的用途"
              @input=${(event: Event) =>
                (this.description = (event.target as HTMLInputElement).value)}
            />
          </label>
          ${this.error ? html`<div class="error">${this.error}</div>` : ''}
          <button
            class="primary"
            ?disabled=${!this.name.trim()}
            @click=${() => this.create()}
          >
            保存当前状态为快照
          </button>
        </div>

        <div style="margin-top: 12px">
          ${snapshots.length === 0
            ? html`<div class="muted">还没有快照，先保存一个吧。</div>`
            : snapshots.map((snapshot) => {
                const isCurrent = snapshot.id === currentId;
                return html`
                  <div class="snapshot ${isCurrent ? 'current' : ''}">
                    <div class="top">
                      <div>
                        <strong>${snapshot.name}</strong>
                        ${isCurrent ? html`<span class="badge ok">当前恢复来源</span>` : ''}
                        <div class="muted">${formatTime(snapshot.createdAt)}</div>
                        ${snapshot.description
                          ? html`<div class="muted">${snapshot.description}</div>`
                          : ''}
                      </div>
                    </div>
                    <div class="counts">
                      <span class="badge">${snapshot.itemCount} 工作项</span>
                      <span class="badge warn">${snapshot.pendingOpCount} 待办</span>
                      <span class="badge ok">${snapshot.attachmentCount} 附件</span>
                    </div>
                    <div class="row">
                      <button
                        class="primary"
                        ?disabled=${this.busyId === snapshot.id}
                        @click=${() => this.restore(snapshot.id, snapshot.name)}
                      >
                        恢复此快照
                      </button>
                      <button
                        class="danger"
                        @click=${() => this.removeSnapshot(snapshot.id, snapshot.name)}
                      >
                        删除
                      </button>
                    </div>
                  </div>
                `;
              })}
        </div>
      </section>
    `;
  }
}
