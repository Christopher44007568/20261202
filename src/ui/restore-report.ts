import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { RestoreReport } from '../types';
import { formatTime, shortId } from './format';
import { sharedStyles } from './styles';

@customElement('restore-report')
export class RestoreReportPanel extends LitElement {
  @property({ attribute: false })
  report!: RestoreReport;

  static styles = [
    sharedStyles,
    css`
      .report {
        border-radius: 10px;
        border: 1px solid var(--ok);
        background: var(--ok-soft);
        padding: 12px 16px;
        margin-bottom: 14px;
      }
      .report.has-invalid {
        border-color: var(--warning);
        background: var(--warning-soft);
      }
      .head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }
      .invalid-box {
        margin-top: 10px;
        border: 1px solid #e3b365;
        background: #fff;
        border-radius: 8px;
        padding: 10px;
      }
      .invalid-row {
        padding: 6px 0;
        border-bottom: 1px dashed var(--border);
        font-size: 13px;
      }
      .invalid-row:last-child {
        border-bottom: none;
      }
      .summary {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 6px;
      }
    `,
  ];

  private reasonText(reason: string): string {
    return reason === 'blob-missing'
      ? '附件内容已从本地存储丢失'
      : '附件元数据记录缺失';
  }

  render() {
    const report = this.report;
    const invalid = report.invalidAttachments;
    return html`
      <section class="report ${invalid.length ? 'has-invalid' : ''}">
        <div class="head">
          <div>
            <strong>
              已恢复快照「${report.snapshotName}」
              <code>${shortId(report.snapshotId)}</code>
            </strong>
            <div class="muted">恢复时间：${formatTime(report.restoredAt)}</div>
          </div>
          <button @click=${() => this.dispatchEvent(new CustomEvent('dismiss'))}>
            知道了
          </button>
        </div>
        <div class="summary">
          <span class="badge">${report.replacedItemCount} 个工作项已还原</span>
          <span class="badge warn">${report.pendingOpCount} 个未完成操作已带回</span>
          <span class="badge ok">
            ${report.laterSnapshotsPreserved} 个后续快照已保留
          </span>
        </div>

        ${invalid.length > 0
          ? html`
              <div class="invalid-box">
                <strong>⚠️ 失效附件引用（${invalid.length}）— 需单独处理</strong>
                <p class="muted" style="margin: 4px 0">
                  这些引用仍保留在工作项中，但附件内容无法在本地找到；其他数据不受影响。
                </p>
                ${invalid.map(
                  (item) => html`
                    <div class="invalid-row">
                      <span class="badge danger">
                        ${item.reason === 'blob-missing' ? '内容缺失' : '记录缺失'}
                      </span>
                      <strong>${item.name}</strong>
                      <code>${shortId(item.attachmentId)}</code>
                      <div class="muted">
                        ${this.reasonText(item.reason)}
                        ${item.referencedBy.length
                          ? `；引用位置：${item.referencedBy.join('、')}`
                          : '；未被工作项引用'}
                      </div>
                    </div>
                  `,
                )}
              </div>
            `
          : html`<p class="muted" style="margin: 8px 0 0">
              快照中的全部附件引用均有效。
            </p>`}
      </section>
    `;
  }
}
