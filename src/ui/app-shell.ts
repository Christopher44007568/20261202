import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { ReviewController } from '../state/controller';
import {
  IdbBlobStore,
  IdbSnapshotStore,
  IdbStateStore,
} from '../storage/adapters';
import { sharedStyles } from './styles';

@customElement('app-shell')
export class AppShell extends LitElement {
  static styles = [
    sharedStyles,
    css`
      :host {
        display: block;
        min-height: 100vh;
        background: var(--bg);
        padding: 18px clamp(12px, 3vw, 36px) 48px;
      }

      header.app-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 14px;
        gap: 12px;
        flex-wrap: wrap;
      }

      header.app-header h1 {
        font-size: 20px;
        margin: 0;
      }

      .layout {
        display: grid;
        grid-template-columns: minmax(0, 1.5fr) minmax(320px, 1fr);
        gap: 14px;
        align-items: start;
      }

      .left,
      .right {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
      }

      @media (max-width: 980px) {
        .layout {
          grid-template-columns: 1fr;
        }
      }

      .error-banner {
        background: var(--danger-soft);
        color: var(--danger);
        border: 1px solid #e6b3ad;
        border-radius: 8px;
        padding: 8px 12px;
        margin-bottom: 12px;
      }
    `,
  ];

  @state()
  private ready = false;

  @state()
  private error = '';

  private controller = new ReviewController(this, {
    stateStore: new IdbStateStore(),
    snapshotStore: new IdbSnapshotStore(),
    blobStore: new IdbBlobStore(),
  });

  async connectedCallback(): Promise<void> {
    super.connectedCallback();
    try {
      await this.controller.init();
      this.ready = true;
    } catch (err) {
      this.error =
        err instanceof Error ? err.message : '初始化本地存储失败，请检查浏览器设置';
    }
  }

  private renderLoading() {
    return html`<div class="panel muted">正在打开本地 IndexedDB 存储…</div>`;
  }

  render() {
    if (!this.ready) {
      return html`
        ${this.error
          ? html`<div class="error-banner">${this.error}</div>`
          : this.renderLoading()}
      `;
    }

    return html`
      <header class="app-header">
        <div>
          <h1>离线审阅快照管理器</h1>
          <div class="muted">
            全部数据仅保存在本机浏览器 IndexedDB，无任何网络请求
          </div>
        </div>
        <div class="row">
          <span class="badge ok">本地运行</span>
          <span class="badge">${this.controller.snapshots.length} 个快照</span>
        </div>
      </header>

      ${this.controller.lastReport
        ? html`<restore-report
            .report=${this.controller.lastReport}
            @dismiss=${() => this.controller.dismissReport()}
          ></restore-report>`
        : nothing}

      <div class="layout">
        <div class="left">
          <filter-panel .controller=${this.controller}></filter-panel>
          <workspace-panel .controller=${this.controller}></workspace-panel>
        </div>
        <div class="right">
          <pending-panel .controller=${this.controller}></pending-panel>
          <snapshot-panel .controller=${this.controller}></snapshot-panel>
          <diff-panel .controller=${this.controller}></diff-panel>
        </div>
      </div>
    `;
  }
}
