import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import {
  DIRECTION_LABELS,
  DIRECTIONS,
  type EditorState,
  type SequencePreview,
  type ToolConflict,
} from '../model/types';
import { sharedStyles } from './styles';

@customElement('side-panel')
export class SidePanel extends LitElement {
  static styles = [
    sharedStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: 12px;
        overflow-y: auto;
      }
      .row {
        display: flex;
        gap: 8px;
        align-items: center;
      }
      .row > * {
        flex: 1;
      }
      .conflict-item,
      .group-item,
      .step-card {
        border: 1px solid var(--line);
        border-radius: 8px;
        padding: 8px 10px;
        margin-bottom: 8px;
      }
      .conflict-item {
        border-color: var(--danger);
        background: var(--danger-soft);
      }
      .group-item {
        border-color: var(--group);
        background: var(--group-soft);
      }
      .step-no {
        font-weight: 700;
        color: var(--primary);
      }
      .entry {
        padding: 3px 0;
        border-bottom: 1px dashed var(--line);
      }
      .entry:last-child {
        border-bottom: none;
      }
      .muted {
        color: var(--muted);
      }
      .ok-text {
        color: var(--ok);
      }
      .warn-text {
        color: var(--warning);
      }
      .tag {
        display: inline-block;
        background: var(--primary-soft);
        color: var(--primary);
        border-radius: 5px;
        padding: 0 6px;
        margin-right: 4px;
        font-size: 11px;
      }
    `,
  ];

  @property({ attribute: false }) state!: EditorState;
  @property({ attribute: false }) selectedNodeIds: string[] = [];
  @property({ attribute: false }) selectedEdgeId: string | null = null;
  @property({ attribute: false }) preview!: SequencePreview;
  @property({ attribute: false }) conflicts: ToolConflict[] = [];

  private emit(name: string, detail: Record<string, unknown>): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private nodeLabel(id: string): string {
    return this.state.nodes.find((node) => node.id === id)?.label ?? id;
  }

  private renderNodeEditor(): unknown {
    const node = this.state.nodes.find((item) => item.id === this.selectedNodeIds[0]);
    if (!node) {
      return html`<p class="muted">未选择零件。单击画布中的零件查看编号、方向与工具。</p>`;
    }
    return html`
      <label>零件编号</label>
      <input
        .value=${node.label}
        @change=${(event: Event) =>
          this.emit('node-update', { nodeId: node.id, patch: { label: (event.target as HTMLInputElement).value } })}
      />
      <label>零件名称</label>
      <input
        .value=${node.name}
        @change=${(event: Event) =>
          this.emit('node-update', { nodeId: node.id, patch: { name: (event.target as HTMLInputElement).value } })}
      />
      <label>安装方向</label>
      <select
        .value=${node.direction}
        @change=${(event: Event) =>
          this.emit('node-update', { nodeId: node.id, patch: { direction: (event.target as HTMLSelectElement).value } })}
      >
        ${DIRECTIONS.map((direction) => html`<option value=${direction}>${DIRECTION_LABELS[direction]}</option>`)}
      </select>
      <label>所需工具（留空为徒手装配）</label>
      <input
        .value=${node.tool}
        placeholder="例如：扭力扳手"
        @change=${(event: Event) =>
          this.emit('node-update', { nodeId: node.id, patch: { tool: (event.target as HTMLInputElement).value } })}
      />
      <h3>位置 / 删除</h3>
      <div class="row">
        <button @click=${() => this.emit('node-delete', { nodeIds: [node.id] })} class="danger">删除零件</button>
      </div>
      ${node.groupId
        ? html`<p class="muted">所属子装配：${this.state.groups.find((group) => group.id === node.groupId)?.name}</p>`
        : ''}
    `;
  }

  private renderGroups(): unknown {
    if (this.state.groups.length === 0) {
      return html`<p class="muted">尚无子装配。按住 Shift 多选零件后点击“组合为子装配”。</p>`;
    }
    return this.state.groups.map((group) => {
      const members = this.state.nodes.filter((node) => node.groupId === group.id);
      return html`
        <div class="group-item">
          <strong>${group.name}</strong>
          <div class="muted">成员：${members.map((node) => node.label).join('、') || '（空）'}</div>
          <div class="row" style="margin-top:6px">
            <button @click=${() => this.emit('group-ungroup', { groupId: group.id })}>拆分子装配</button>
          </div>
        </div>`;
    });
  }

  private renderConflicts(): unknown {
    if (this.conflicts.length === 0) {
      return html`<p class="ok-text">未发现工具冲突。</p>`;
    }
    return this.conflicts.map(
      (conflict) => html`
        <div class="conflict-item">
          <strong>工具「${conflict.tool}」冲突</strong>
          <div>${this.nodeLabel(conflict.a)} 与 ${this.nodeLabel(conflict.b)} 无先后依赖，可能并行争抢</div>
          ${conflict.sameGroup
            ? html`<div class="warn-text">位于同一子装配：${conflict.groupName}</div>`
            : ''}
        </div>`,
    );
  }

  private renderPreview(): unknown {
    if (!this.preview.ok) {
      return html`
        <p style="color:var(--danger)">依赖关系存在环，无法生成顺序：
          ${this.preview.cycleNodeIds.map((id) => this.nodeLabel(id)).join('、')}
        </p>`;
    }
    if (this.preview.steps.length === 0) {
      return html`<p class="muted">画布为空。</p>`;
    }
    return html`
      <div>
        ${this.preview.steps.map(
          (step) => html`
            <div class="step-card">
              <span class="step-no">步骤 ${step.index}</span>
              <span class="muted">（可并行：${step.entries.length} 项）</span>
              ${step.entries.map(
                (entry) => html`
                  <div class="entry">
                    <span class="tag">${entry.label}</span>
                    ${entry.name || '未命名零件'} · ${DIRECTION_LABELS[entry.direction]} ·
                    工具：${entry.tool || '徒手'}
                    ${entry.groupName ? html`<span class="muted">［${entry.groupName}］</span>` : ''}
                  </div>`,
              )}
            </div>`,
        )}
      </div>
      <h3>扁平装配顺序（子装配连续成块）</h3>
      <ol>
        ${this.preview.order.map(
          (entry) => html`
            <li class="entry">
              <strong>${entry.label}</strong> ${entry.name} — ${entry.tool || '徒手'}
              ${entry.groupName ? html`<span class="muted">［${entry.groupName}］</span>` : ''}
            </li>`,
        )}
      </ol>`;
  }

  protected render(): unknown {
    return html`
      <section class="panel">
        <h2>零件属性</h2>
        ${this.renderNodeEditor()}
      </section>
      <section class="panel">
        <h2>子装配</h2>
        ${this.renderGroups()}
      </section>
      <section class="panel">
        <h2>工具冲突检查</h2>
        ${this.renderConflicts()}
      </section>
      <section class="panel">
        <h2>顺序预览</h2>
        ${this.renderPreview()}
      </section>
      <section class="panel">
        <h2>选中的依赖边</h2>
        ${this.selectedEdgeId
          ? html`<button class="danger" @click=${() => this.emit('edge-delete', { edgeId: this.selectedEdgeId })}>
              删除该依赖边
            </button>`
          : html`<p class="muted">点击一条连线可选中并删除。</p>`}
      </section>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'side-panel': SidePanel;
  }
}
