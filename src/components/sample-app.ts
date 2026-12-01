import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { SyncCoordinator } from '../sync.js';
import type { FieldEditDetail, ResolveDetail } from './record-editor.js';
import './record-editor.js';

@customElement('sample-app')
export class SampleApp extends LitElement {
  @state() private coord = new SyncCoordinator();
  @state() private activeSessionId = '';
  @state() private ready = false;
  @state() private notice = '';

  static styles = css`
    :host { display: block; max-width: 1100px; margin: 0 auto; padding: 16px; font-family: system-ui, sans-serif; color: #1f2328; }
    h1 { font-size: 20px; }
    .bar { display: flex; gap: 8px; align-items: center; margin: 12px 0; flex-wrap: wrap; }
    button { cursor: pointer; border: 1px solid #d0d7de; background: #f6f8fa; border-radius: 6px; padding: 6px 14px; font: inherit; }
    button.primary { background: #1f883d; border-color: #1f883d; color: #fff; }
    select, input { padding: 6px; border: 1px solid #d0d7de; border-radius: 6px; font: inherit; }
    .notice { background: #ddf4ff; border: 1px solid #54aeff; border-radius: 6px; padding: 8px 12px; margin: 8px 0; white-space: pre-wrap; }
    .notice.error { background: #ffebe9; border-color: #ff8182; }
    .meta { font-size: 12px; color: #57606a; }
    .empty { color: #57606a; padding: 24px; text-align: center; border: 1px dashed #d0d7de; border-radius: 8px; }
  `;

  async connectedCallback(): Promise<void> {
    super.connectedCallback();
    this.coord.onChange = () => this.requestUpdate();
    await this.coord.init();
    const first = [...this.coord.sessions.values()].find((s) => s.status === 'draft');
    if (first) this.activeSessionId = first.id;
    this.ready = true;
    if (this.coord.drafts.size > 0) {
      this.notice = `已从本地恢复 ${this.coord.drafts.size} 条未提交草稿（崩溃恢复）`;
    }
  }

  private newSession(): void {
    const s = this.coord.createSession(`采集批次 ${new Date().toLocaleString()}`);
    this.activeSessionId = s.id;
  }

  private async commit(): Promise<void> {
    try {
      await this.coord.commitSession(this.activeSessionId);
      this.notice = '整批提交成功';
      const next = [...this.coord.sessions.values()].find((s) => s.status === 'draft');
      this.activeSessionId = next?.id ?? '';
    } catch (err) {
      this.notice = String(err instanceof Error ? err.message : err);
    }
    this.requestUpdate();
  }

  private onFieldEdit(e: CustomEvent<FieldEditDetail>): void {
    this.coord.setField(e.detail.recordId, e.detail.field, e.detail.value);
  }

  private onResolve(e: CustomEvent<ResolveDetail>): void {
    this.coord.resolve(e.detail.recordId, e.detail.conflict, e.detail.chosen);
  }

  private onDelete(e: CustomEvent<{ recordId: string }>): void {
    this.coord.deleteRecord(e.detail.recordId);
  }

  render(): TemplateResult {
    if (!this.ready) return html`<p>正在从本地存储恢复数据…</p>`;
    const sessions = [...this.coord.sessions.values()].sort((a, b) => b.createdAt - a.createdAt);
    const rows = this.activeSessionId ? this.coord.rowsOf(this.activeSessionId) : [];
    const active = this.coord.sessions.get(this.activeSessionId);
    return html`
      <h1>离线样本采集日志</h1>
      <div class="meta">
        标签页 ID：${this.coord.tabId.slice(0, 8)} ｜ 数据仅保存在本机 IndexedDB，多标签页自动同步
      </div>
      ${this.notice
        ? html`<div class="notice ${this.notice.includes('失败') ? 'error' : ''}">${this.notice}</div>`
        : nothing}
      <div class="bar">
        <select
          .value=${this.activeSessionId}
          @change=${(e: Event) => (this.activeSessionId = (e.target as HTMLSelectElement).value)}
        >
          <option value="">（选择批次）</option>
          ${sessions.map(
            (s) => html`<option value=${s.id}>${s.title}${s.status === 'committed' ? '（已提交）' : ''}</option>`,
          )}
        </select>
        <button @click=${this.newSession}>新建批次</button>
        ${active && active.status === 'draft'
          ? html`
              <button @click=${() => this.coord.addRecord(this.activeSessionId)}>添加记录</button>
              <button class="primary" @click=${this.commit}>整批提交</button>
            `
          : nothing}
      </div>
      ${rows.length === 0
        ? html`<div class="empty">暂无记录，点击「添加记录」开始采集</div>`
        : rows.map(
            (row) => html`
              <record-editor
                .row=${row}
                @field-edit=${this.onFieldEdit}
                @conflict-resolve=${this.onResolve}
                @record-delete=${this.onDelete}
              ></record-editor>
            `,
          )}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'sample-app': SampleApp;
  }
}
