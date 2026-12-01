import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { AssemblyStore, type StoreSnapshot } from '../state/store';
import type { Direction, PartNode } from '../model/types';
import { sharedStyles } from './styles';
import './assembly-canvas';
import './side-panel';

@customElement('assembly-editor')
export class AssemblyEditor extends LitElement {
  static styles = [
    sharedStyles,
    css`
      :host {
        display: grid;
        grid-template-rows: auto 1fr;
        height: 100vh;
        box-sizing: border-box;
        padding: 14px;
        gap: 12px;
        background: var(--bg);
      }
      header {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      h1 {
        font-size: 16px;
        margin: 0 12px 0 0;
      }
      .layout {
        display: grid;
        grid-template-columns: 1fr 360px;
        gap: 12px;
        min-height: 0;
      }
      .canvas-wrap {
        min-height: 0;
      }
      .hint {
        color: var(--muted);
        font-size: 12px;
      }
      .toast {
        position: fixed;
        left: 50%;
        bottom: 26px;
        transform: translateX(-50%);
        background: var(--danger);
        color: #fff;
        padding: 8px 16px;
        border-radius: 8px;
        z-index: 10;
      }
      .status {
        margin-left: auto;
        display: flex;
        gap: 12px;
        font-size: 12px;
        color: var(--muted);
      }
    `,
  ];

  @state() private snapshot: StoreSnapshot | null = null;
  @state() private toast = '';
  private readonly store = new AssemblyStore();
  private unsubscribe: (() => void) | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  connectedCallback(): void {
    super.connectedCallback();
    this.unsubscribe = this.store.subscribe((snapshot) => {
      this.snapshot = snapshot;
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsubscribe?.();
  }

  private showToast(message: string): void {
    this.toast = message;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = '';
    }, 2600);
  }

  private onAddNode(): void {
    this.store.addNode();
  }

  private onGroup(): void {
    const fallbackIndex = (this.snapshot?.state.groups.length ?? 0) + 1;
    const name = window.prompt('子装配名称：', `子装配 ${fallbackIndex}`);
    if (name === null) return;
    const result = this.store.groupSelected(name);
    if (!result.ok) this.showToast(result.reason ?? '分组失败');
  }

  protected render(): unknown {
    if (!this.snapshot) return html``;
    const { state, selectedNodeIds, selectedEdgeId, preview, conflicts, connectingFromId } = this.snapshot;

    return html`
      <header>
        <h1>装配顺序图编辑器</h1>
        <button class="primary" @click=${this.onAddNode}>新增零件</button>
        <button ?disabled=${selectedNodeIds.length === 0} @click=${this.onGroup}>
          组合为子装配（${selectedNodeIds.length}）
        </button>
        <button
          class="danger"
          ?disabled=${selectedNodeIds.length === 0}
          @click=${() => this.store.deleteNodes(selectedNodeIds)}
        >
          删除选中零件
        </button>
        <button @click=${() => this.store.resetSample()}>载入示例</button>
        <button @click=${() => this.store.clearAll()}>清空画布</button>
        <span class="hint">
          拖动零件调整位置；拖动右侧圆点到另一零件建立“必须先完成”连线；Shift+单击多选。
          ${connectingFromId ? '连线模式中：点击目标零件圆点完成连接' : ''}
        </span>
        <div class="status">
          <span>零件 ${state.nodes.length}</span>
          <span>依赖 ${state.edges.length}</span>
          <span>子装配 ${state.groups.length}</span>
          <span style=${conflicts.length ? 'color:var(--danger)' : 'color:var(--ok)'}>
            冲突 ${conflicts.length}
          </span>
        </div>
      </header>

      <div class="layout">
        <div class="canvas-wrap">
          <assembly-canvas
            .state=${state}
            .selectedNodeIds=${selectedNodeIds}
            .selectedEdgeId=${selectedEdgeId}
            .conflicts=${conflicts}
            .connectingFromId=${connectingFromId}
            @node-select=${(event: CustomEvent) =>
              this.store.toggleNodeSelection(event.detail.nodeId, event.detail.additive)}
            @node-move=${(event: CustomEvent) =>
              this.store.moveNode(event.detail.nodeId, event.detail.x, event.detail.y)}
            @edge-select=${(event: CustomEvent) =>
              this.store.setSelection([], event.detail.edgeId)}
            @edge-delete=${(event: CustomEvent) => this.store.deleteEdge(event.detail.edgeId)}
            @connect-start=${(event: CustomEvent) => this.store.startConnecting(event.detail.nodeId)}
            @connect-cancel=${() => this.store.cancelConnecting()}
            @edge-connect=${(event: CustomEvent) => {
              const result = this.store.addEdge(event.detail.from, event.detail.to);
              if (!result.ok) this.showToast(result.reason ?? '无法建立连线');
            }}
            @canvas-clear=${() => this.store.setSelection([], null)}
          ></assembly-canvas>
        </div>

        <side-panel
          .state=${state}
          .selectedNodeIds=${selectedNodeIds}
          .selectedEdgeId=${selectedEdgeId}
          .preview=${preview}
          .conflicts=${conflicts}
          @node-update=${(event: CustomEvent<{ nodeId: string; patch: Partial<PartNode> }>) =>
            this.store.updateNode(event.detail.nodeId, event.detail.patch as Partial<PartNode> & { direction?: Direction })}
          @node-delete=${(event: CustomEvent) => this.store.deleteNodes(event.detail.nodeIds)}
          @group-ungroup=${(event: CustomEvent) => this.store.ungroup(event.detail.groupId)}
          @edge-delete=${(event: CustomEvent) => this.store.deleteEdge(event.detail.edgeId)}
        ></side-panel>
      </div>

      ${this.toast ? html`<div class="toast">${this.toast}</div>` : ''}
    `;
  }
}
