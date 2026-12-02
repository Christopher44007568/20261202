import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { ReviewController } from '../state/controller';
import { filterItems } from '../core/filters';
import type { WorkItem } from '../types';
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  formatSize,
  formatTime,
} from './format';
import { sharedStyles } from './styles';

@customElement('workspace-panel')
export class WorkspacePanel extends LitElement {
  @property({ attribute: false })
  controller!: ReviewController;

  protected willUpdate(): void {
    this.controller?.registerHost(this);
  }

  @state()
  private expandedId = '';

  @state()
  private missingBlobIds = new Set<string>();

  static styles = [
    sharedStyles,
    css`
      .item-title {
        font-weight: 600;
      }
      .meta {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin-top: 4px;
      }
      .ops {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .detail {
        background: #fafbfe;
        border: 1px dashed var(--border);
        border-radius: 8px;
        padding: 10px;
        margin-top: 8px;
      }
      .attachment {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border: 1px solid var(--border);
        border-radius: 7px;
        padding: 3px 8px;
        margin: 3px 4px 3px 0;
        background: #fff;
        font-size: 12px;
      }
      .empty {
        padding: 18px;
        text-align: center;
        color: var(--muted);
      }
      textarea {
        width: 100%;
        min-height: 60px;
      }
    `,
  ];

  private isMissing(attachmentId: string): boolean {
    return this.missingBlobIds.has(attachmentId);
  }

  private async checkBlobs(item: WorkItem): Promise<void> {
    const missing = new Set(this.missingBlobIds);
    for (const attachmentId of item.attachmentIds) {
      const has = await this.controller.hasBlob(attachmentId);
      if (has) missing.delete(attachmentId);
      else missing.add(attachmentId);
    }
    this.missingBlobIds = missing;
  }

  private toggle(item: WorkItem): void {
    this.expandedId = this.expandedId === item.id ? '' : item.id;
    if (this.expandedId) void this.checkBlobs(item);
  }

  private async onUpload(item: WorkItem, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      await this.controller.addAttachment(item.id, file);
      await this.checkBlobs(item);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '附件上传失败');
    } finally {
      input.value = '';
    }
  }

  private async open(attachmentId: string): Promise<void> {
    try {
      await this.controller.openAttachment(attachmentId);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '无法打开附件');
    }
  }

  private renderAttachments(item: WorkItem) {
    if (item.attachmentIds.length === 0) {
      return html`<div class="muted">暂无附件</div>`;
    }
    return item.attachmentIds.map((attachmentId) => {
      const record = this.controller.state.attachments.find(
        (att) => att.id === attachmentId,
      );
      const missing = this.isMissing(attachmentId) || !record;
      return html`
        <span class="attachment">
          <span>📎 ${record?.name ?? '（元数据缺失）'}</span>
          ${record ? html`<span class="muted">${formatSize(record.size)}</span>` : ''}
          ${missing
            ? html`<span class="badge danger" title="快照恢复后发现该附件内容缺失"
                >失效引用</span
              >`
            : html`<button class="ghost" @click=${() => this.open(attachmentId)}>
                打开
              </button>`}
        </span>
      `;
    });
  }

  private renderDetail(item: WorkItem) {
    if (this.expandedId !== item.id) return nothing;
    return html`
      <div class="detail stack">
        <label class="stack">
          <span class="muted">备注</span>
          <textarea
            .value=${item.notes}
            @change=${(event: Event) =>
              this.controller.updateItem(item.id, {
                notes: (event.target as HTMLTextAreaElement).value,
              })}
          ></textarea>
        </label>
        <div>
          <div class="muted" style="margin-bottom: 4px">附件（内容按哈希存储于本地）</div>
          ${this.renderAttachments(item)}
        </div>
        <div class="row">
          <label class="badge" style="cursor: pointer">
            上传附件
            <input
              type="file"
              style="display: none"
              @change=${(event: Event) => this.onUpload(item, event)}
            />
          </label>
        </div>
      </div>
    `;
  }

  render() {
    const items = filterItems(
      this.controller.state.items,
      this.controller.state.filters,
    );
    return html`
      <section class="panel">
        <div class="row" style="justify-content: space-between">
          <h2 style="margin: 0">
            工作区
            <span class="muted">
              显示 ${items.length} / ${this.controller.state.items.length} 项
            </span>
          </h2>
          <button
            class="primary"
            @click=${() =>
              this.controller.addItem({
                title: `新建审阅项 ${this.controller.state.items.length + 1}`,
                author: '',
                priority: 'medium',
              })}
          >
            新建工作项
          </button>
        </div>

        ${items.length === 0
          ? html`<div class="empty">当前筛选条件下没有工作项</div>`
          : items.map((item) => this.renderRow(item))}
      </section>
    `;
  }

  private renderRow(item: WorkItem) {
    return html`
      <div style="padding: 10px 0; border-bottom: 1px solid var(--border)">
        <div class="row" style="justify-content: space-between">
          <div>
            <button class="ghost" style="padding-left: 0" @click=${() => this.toggle(item)}>
              <span class="item-title"
                >${this.expandedId === item.id ? '▾' : '▸'} ${item.title}</span
              >
            </button>
            <div class="meta">
              <span class="badge">${STATUS_LABEL[item.status]}</span>
              <span class="badge ok">${PRIORITY_LABEL[item.priority]}优先级</span>
              ${item.tags.map((tag) => html`<span class="badge">#${tag}</span>`)}
              <span class="muted">${item.author} · ${formatTime(item.updatedAt)}</span>
            </div>
          </div>
          <div class="ops">
            <button
              class="primary"
              ?disabled=${item.status === 'approved'}
              @click=${() => this.controller.enqueue('approve', item.id)}
            >
              通过
            </button>
            <button
              class="danger"
              ?disabled=${item.status === 'rejected'}
              @click=${() => this.controller.enqueue('reject', item.id)}
            >
              拒绝
            </button>
            <button
              ?disabled=${item.status === 'changes-requested'}
              @click=${() => this.controller.enqueue('request-changes', item.id)}
            >
              要求修改
            </button>
            <button
              class="danger"
              @click=${() => {
                if (window.confirm(`确认将「${item.title}」加入删除待办？`)) {
                  this.controller.enqueue('delete-item', item.id);
                }
              }}
            >
              删除
            </button>
          </div>
        </div>
        ${this.renderDetail(item)}
      </div>
    `;
  }
}
