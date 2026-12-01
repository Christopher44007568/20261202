import { html, LitElement, nothing, type TemplateResult } from 'lit';
import {
  completedStepCount,
  countUnresolvedConflicts,
  elapsedLabel,
  eventLabel,
  PROTOCOL_STEPS,
  statusLabel,
} from './domain';
import { ExecutionStore, type StoreChange, type StoreNotice } from './store';
import type {
  ConflictResolution,
  NoteConflict,
  NoteRecord,
  SharedState,
  StepActionKind,
  StepDefinition,
  StepExecution,
} from './types';

const SELECTED_STEP_KEY = 'protocol-execution-selected-step';

interface ToastState {
  id: number;
  tone: StoreNotice['tone'];
  message: string;
}

function readSelectedStep(): string {
  try {
    return sessionStorage.getItem(SELECTED_STEP_KEY) ?? '';
  } catch {
    return '';
  }
}

export class ProtocolApp extends LitElement {
  private store = new ExecutionStore();
  private selectedStepId = readSelectedStep();
  private now = new Date();
  private deviationOpen = false;
  private deviationText = '';
  private toast: ToastState | null = null;
  private toastTimer = 0;
  private remotePulse = false;
  private remotePulseTimer = 0;
  private timer = 0;
  private previousState: SharedState = this.store.getState();
  private unsubscribeState: () => void = () => undefined;
  private unsubscribeNotices: () => void = () => undefined;

  createRenderRoot(): HTMLElement {
    return this;
  }

  connectedCallback(): void {
    super.connectedCallback();
    if (!this.store.getState().steps[this.selectedStepId]) {
      this.selectedStepId = this.pickInitialStep();
    }
    this.unsubscribeState = this.store.subscribe((change) =>
      this.handleStoreChange(change),
    );
    this.unsubscribeNotices = this.store.subscribeNotices((notice) =>
      this.showToast(notice.tone, notice.message),
    );
    this.timer = window.setInterval(() => {
      this.now = new Date();
      this.requestUpdate();
    }, 30_000);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsubscribeState();
    this.unsubscribeNotices();
    window.clearInterval(this.timer);
    window.clearTimeout(this.toastTimer);
    window.clearTimeout(this.remotePulseTimer);
  }

  private pickInitialStep(): string {
    const state = this.store.getState();
    const paused = PROTOCOL_STEPS.find(
      (step) => state.steps[step.id]?.status === 'paused',
    );
    const active = PROTOCOL_STEPS.find(
      (step) => state.steps[step.id]?.status === 'running',
    );
    return (paused ?? active ?? PROTOCOL_STEPS[0]).id;
  }

  private selectStep(stepId: string): void {
    this.selectedStepId = stepId;
    try {
      sessionStorage.setItem(SELECTED_STEP_KEY, stepId);
    } catch {
      // Selection still works for this page view.
    }
    this.requestUpdate();
  }

  private handleStoreChange(change: StoreChange): void {
    const oldState = this.previousState;
    this.previousState = change.state;
    if (change.origin === 'remote' || change.origin === 'storage') {
      this.remotePulse = true;
      window.clearTimeout(this.remotePulseTimer);
      this.remotePulseTimer = window.setTimeout(() => {
        this.remotePulse = false;
        this.requestUpdate();
      }, 900);

      for (const step of PROTOCOL_STEPS) {
        const before = oldState.steps[step.id]?.status;
        const after = change.state.steps[step.id]?.status;
        if (before !== after && after === 'completed') {
          this.showToast('success', `另一标签页已将「${step.title}」标记完成。`);
          break;
        }
      }
    }
    this.requestUpdate();
  }

  private showToast(tone: StoreNotice['tone'], message: string): void {
    window.clearTimeout(this.toastTimer);
    this.toast = { id: Date.now(), tone, message };
    this.requestUpdate();
    this.toastTimer = window.setTimeout(() => {
      this.toast = null;
      this.requestUpdate();
    }, 4200);
  }

  private async runStepAction(
    action: StepActionKind,
    note = '',
  ): Promise<void> {
    const result = await this.store.actionStep(this.selectedStepId, action, note);
    if (!result.ok) {
      this.showToast('error', result.error ?? '操作未完成。');
    }
    this.requestUpdate();
  }

  private async saveNote(): Promise<void> {
    const result = await this.store.saveDraft(this.selectedStepId);
    const tone =
      result.outcome === 'conflict'
        ? 'warning'
        : result.outcome === 'saved'
          ? 'success'
          : 'info';
    this.showToast(tone, result.message);
    this.requestUpdate();
  }

  private async resolveConflict(
    conflictId: string,
    resolution: ConflictResolution,
  ): Promise<void> {
    const result = await this.store.resolveNoteConflict(conflictId, resolution);
    this.showToast(result.ok ? 'success' : 'error', result.message);
    this.requestUpdate();
  }

  private updateDraft(event: InputEvent): void {
    const value = (event.currentTarget as HTMLTextAreaElement).value;
    this.store.setDraft(this.selectedStepId, value);
  }

  private openDeviation(): void {
    this.deviationOpen = true;
    this.deviationText = '';
    this.requestUpdate();
  }

  private closeDeviation(): void {
    this.deviationOpen = false;
    this.requestUpdate();
  }

  private async submitDeviation(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const result = await this.store.actionStep(
      this.selectedStepId,
      'deviation',
      this.deviationText,
    );
    if (result.ok) {
      this.deviationOpen = false;
      this.deviationText = '';
      this.showToast('success', '偏离说明已写入执行日志。');
    } else {
      this.showToast('error', result.error ?? '请填写偏离说明。');
    }
    this.requestUpdate();
  }

  private formatTime(iso: string): string {
    return new Intl.DateTimeFormat('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  }

  render(): TemplateResult {
    const state = this.store.getState();
    const definitions = PROTOCOL_STEPS;
    const selected =
      definitions.find((step) => step.id === this.selectedStepId) ??
      definitions[0];
    const completed = completedStepCount(state);
    const conflicts = countUnresolvedConflicts(state);
    const progress = Math.round((completed / definitions.length) * 100);
    const selectedExecution = state.steps[selected.id];
    const selectedConflict = state.conflicts.find(
      (conflict) => conflict.stepId === selected.id,
    );

    return html`
      <div class="app-shell">
        ${this.renderTopbar(state, conflicts)}
        ${this.renderHero(state, completed, progress, conflicts)}
        <div class="workspace">
          <aside class="steps-panel" aria-label="实验步骤列表">
            <div class="panel-heading">
              <div>
                <span class="eyebrow">EXECUTION LOG</span>
                <h2>执行步骤</h2>
              </div>
              <span class="step-count">${completed} / ${definitions.length}</span>
            </div>
            <div class="step-list">
              ${definitions.map((definition) =>
                this.renderStepCard(
                  definition,
                  state.steps[definition.id],
                  state.conflicts.some(
                    (conflict) => conflict.stepId === definition.id,
                  ),
                ),
              )}
            </div>
          </aside>
          <section class="detail-panel" aria-label="步骤详情">
            ${this.renderDetail(
              selected,
              selectedExecution,
              state.notes[selected.id],
              selectedConflict,
            )}
          </section>
        </div>
        ${this.renderCollaborationGuide()}
        ${this.renderDeviationModal(selected)}
        ${this.renderToast()}
      </div>
    `;
  }

  private renderTopbar(state: SharedState, conflicts: number): TemplateResult {
    return html`
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">
            <span></span><span></span><span></span>
          </span>
          <div>
            <strong>实验执行台</strong>
            <span>PROTOCOL RUN</span>
          </div>
        </div>
        <div class="topbar-meta">
          <span class="run-code">${state.protocol.code}</span>
          <span class="sync-pill ${this.remotePulse ? 'is-pulsing' : ''}">
            <i></i>
            双标签即时同步
          </span>
          <span class="tab-chip">本页 ${this.store.tabLabel}</span>
        </div>
        <div class="topbar-actions">
          ${conflicts > 0
            ? html`<span class="conflict-count">${conflicts} 个冲突</span>`
            : nothing}
          <button
            class="button button-secondary button-small"
            @click=${() => this.store.openSecondTab()}
          >
            <span aria-hidden="true">↗</span>
            打开第二标签页
          </button>
        </div>
      </header>
    `;
  }

  private renderHero(
    state: SharedState,
    completed: number,
    progress: number,
    conflicts: number,
  ): TemplateResult {
    const active = PROTOCOL_STEPS.find(
      (step) => state.steps[step.id]?.status === 'running',
    );
    return html`
      <section class="run-hero">
        <div class="hero-copy">
          <div class="hero-kicker">
            <span class="live-dot"></span>
            ${active ? `进行中 · ${active.code}` : '等待下一步操作'}
          </div>
          <h1>${state.protocol.title}</h1>
          <p class="hero-objective">${state.protocol.objective}</p>
          <div class="hero-meta">
            <span><b>负责人</b>${state.protocol.owner}</span>
            <span><b>台位</b>${state.protocol.location}</span>
            <span><b>已运行</b>${elapsedLabel(state.protocol.startedAt, this.now)}</span>
            <span><b>计划时长</b>${state.protocol.plannedMinutes} 分钟</span>
          </div>
        </div>
        <div class="hero-progress">
          <div
            class="progress-ring"
            style="--progress: ${progress}%"
            aria-label="总体进度 ${progress}%"
          >
            <div class="progress-core">
              <strong>${progress}%</strong>
              <span>总体进度</span>
            </div>
          </div>
          <div class="progress-caption">
            <span>已完成 ${completed} / ${PROTOCOL_STEPS.length} 步</span>
            ${conflicts > 0
              ? html`<span class="conflict-caption">${conflicts} 项待处理冲突</span>`
              : html`<span class="clean-caption">记录同步正常</span>`}
          </div>
        </div>
      </section>
    `;
  }

  private renderStepCard(
    definition: StepDefinition,
    execution: StepExecution,
    hasConflict: boolean,
  ): TemplateResult {
    return html`
      <button
        class="step-card status-${execution.status} ${this.selectedStepId ===
        definition.id
          ? 'is-selected'
          : ''}"
        @click=${() => this.selectStep(definition.id)}
        aria-current=${this.selectedStepId === definition.id ? 'step' : nothing}
      >
        <span class="step-index">${definition.index.toString().padStart(2, '0')}</span>
        <span class="step-card-copy">
          <span class="step-topline">
            <span class="step-code">${definition.code}</span>
            <span class="status-dot"></span>
            <span class="status-text">${statusLabel(execution.status)}</span>
            ${hasConflict
              ? html`<span class="card-conflict">冲突</span>`
              : nothing}
          </span>
          <strong>${definition.title}</strong>
          <span class="step-subline">
            ${execution.events.length} 条记录
            · ${definition.plannedMinutes} 分钟
          </span>
        </span>
        <span class="step-chevron" aria-hidden="true">›</span>
      </button>
    `;
  }

  private renderCollaborationGuide(): TemplateResult {
    return html`
      <section class="collaboration-guide" aria-label="双标签页演练说明">
        <div class="guide-title">
          <span class="guide-mark" aria-hidden="true">2×</span>
          <div>
            <span class="eyebrow">LOCAL COLLABORATION TEST</span>
            <h3>双标签冲突演练</h3>
          </div>
        </div>
        <ol>
          <li><b>01</b><span>点击右上角「打开第二标签页」。</span></li>
          <li><b>02</b><span>在两个标签页选择同一步骤，分别修改备注。</span></li>
          <li><b>03</b><span>任一方先保存；另一方会立即进入冲突界面，刷新也不会消失。</span></li>
        </ol>
        <span class="guide-note">
          无远程服务 · 仅使用 BroadcastChannel 与浏览器本地存储
        </span>
      </section>
    `;
  }

  private renderDetail(
    definition: StepDefinition,
    execution: StepExecution,
    note: NoteRecord | undefined,
    conflict: NoteConflict | undefined,
  ): TemplateResult {
    const draft = this.store.getDraft(definition.id);
    const dirty = Boolean(draft && draft.text !== draft.baseText);

    return html`
      <div class="detail-heading">
        <div class="detail-number">${definition.index.toString().padStart(2, '0')}</div>
        <div class="detail-copy">
          <div class="detail-kicker">
            <span class="step-code">${definition.code}</span>
            <span class="status-pill status-${execution.status}">
              ${statusLabel(execution.status)}
            </span>
            <span class="planned-time">计划 ${definition.plannedMinutes} 分钟</span>
          </div>
          <h2>${definition.title}</h2>
          <p>${definition.description}</p>
        </div>
      </div>

      ${this.renderActionBar(execution)}

      <div class="criteria-strip">
        <span class="criteria-label">完成标准</span>
        <span>${definition.completionCriteria}</span>
      </div>

      ${conflict
        ? this.renderConflict(conflict)
        : this.renderNoteEditor(definition, note, dirty)}

      ${this.renderEventLog(execution)}
    `;
  }

  private renderActionBar(execution: StepExecution): TemplateResult {
    const status = execution.status;
    return html`
      <div class="action-bar">
        <div class="action-buttons">
          ${status === 'pending'
            ? html`
                <button
                  class="button button-primary"
                  @click=${() => void this.runStepAction('start')}
                >
                  <span class="button-icon">▶</span>
                  开始步骤
                </button>
              `
            : nothing}
          ${status === 'running'
            ? html`
                <button
                  class="button button-secondary"
                  @click=${() => void this.runStepAction('pause')}
                >
                  <span class="button-icon">Ⅱ</span>
                  暂停
                </button>
                <button
                  class="button button-primary"
                  @click=${() => void this.runStepAction('complete')}
                >
                  <span class="button-icon">✓</span>
                  标记完成
                </button>
              `
            : nothing}
          ${status === 'paused'
            ? html`
                <button
                  class="button button-primary"
                  @click=${() => void this.runStepAction('start')}
                >
                  <span class="button-icon">▶</span>
                  继续步骤
                </button>
                <button
                  class="button button-secondary"
                  @click=${() => void this.runStepAction('complete')}
                >
                  <span class="button-icon">✓</span>
                  标记完成
                </button>
              `
            : nothing}
          ${status === 'completed'
            ? html`
                <span class="completed-seal">
                  <span>✓</span>
                  本步骤已完成
                </span>
              `
            : nothing}
          <button class="button button-ghost" @click=${this.openDeviation}>
            <span class="button-icon warning-icon">!</span>
            记录偏离
          </button>
        </div>
        <span class="action-sync-note">
          操作仅写入本机共享记录，其他标签页即时可见
        </span>
      </div>
    `;
  }

  private renderConflict(conflict: NoteConflict): TemplateResult {
    return html`
      <section class="conflict-panel" aria-labelledby="conflict-title">
        <div class="conflict-heading">
          <span class="conflict-mark" aria-hidden="true">!</span>
          <div>
            <span class="eyebrow">WRITE PAUSED</span>
            <h3 id="conflict-title">备注冲突，自动写入已暂停</h3>
            <p>
              同一备注在两个标签页产生了不同版本。系统保留了双方内容，没有让后写入者静默覆盖。
            </p>
          </div>
        </div>
        <div class="conflict-versions">
          <article class="version-card version-draft">
            <div class="version-topline">
              <span class="version-label">未保存草稿</span>
              <span class="revision-chip">r${conflict.draft.revision}</span>
            </div>
            <p class="version-text">
              ${conflict.draft.text.trim() || '（空备注）'}
            </p>
            <span class="version-meta">
              ${conflict.draft.updatedBy} · ${this.formatTime(conflict.draft.updatedAt)}
            </span>
          </article>
          <article class="version-card version-saved">
            <div class="version-topline">
              <span class="version-label">另一标签页已保存</span>
              <span class="revision-chip">r${conflict.saved.revision}</span>
            </div>
            <p class="version-text">
              ${conflict.saved.text.trim() || '（空备注）'}
            </p>
            <span class="version-meta">
              ${conflict.saved.updatedBy} · ${this.formatTime(conflict.saved.updatedAt)}
            </span>
          </article>
        </div>
        <div class="conflict-actions">
          <button
            class="button button-primary"
            @click=${() => void this.resolveConflict(conflict.id, 'draft')}
          >
            采用草稿版本
          </button>
          <button
            class="button button-secondary"
            @click=${() => void this.resolveConflict(conflict.id, 'saved')}
          >
            采用已保存版本
          </button>
          <button
            class="button button-ghost"
            @click=${() => void this.resolveConflict(conflict.id, 'merge')}
          >
            合并两者
          </button>
        </div>
        <p class="conflict-persistence">
          <span aria-hidden="true">◈</span>
          冲突已写入共享记录，刷新页面后会继续保留，直到你明确选择处理方式。
        </p>
      </section>
    `;
  }

  private renderNoteEditor(
    definition: StepDefinition,
    note: NoteRecord | undefined,
    dirty: boolean,
  ): TemplateResult {
    if (!note) {
      return html`<section class="note-card note-missing">未找到该步骤的备注记录。</section>`;
    }
    const draft = this.store.getDraft(definition.id);
    const value = draft?.text ?? note.text;

    return html`
      <section class="note-card" aria-labelledby="note-title">
        <div class="card-heading">
          <div>
            <span class="eyebrow">LOCAL NOTE / SHARED REVISION</span>
            <h3 id="note-title">步骤备注</h3>
          </div>
          <div class="note-state ${dirty ? 'is-dirty' : 'is-clean'}">
            <span></span>
            ${dirty ? '草稿仅保存在本标签页' : '已与共享记录同步'}
          </div>
        </div>
        <div class="note-editor">
          <textarea
            class="note-textarea"
            rows="4"
            aria-label="步骤备注"
            placeholder="记录操作细节、环境读数或需要后续跟进的信息…"
            .value=${value}
            @input=${this.updateDraft}
          ></textarea>
          <div class="note-footer">
            <span class="note-meta">
              共享版本 <b>r${note.revision}</b>
              · ${note.updatedBy}
              · ${this.formatTime(note.updatedAt)}
            </span>
            <div class="note-actions">
              ${dirty
                ? html`
                    <button
                      class="text-button"
                      @click=${() => this.store.discardDraft(definition.id)}
                    >
                      撤销草稿
                    </button>
                  `
                : nothing}
              <button
                class="button button-primary button-small"
                ?disabled=${!dirty}
                @click=${() => void this.saveNote()}
              >
                保存到共享记录
              </button>
            </div>
          </div>
        </div>
        <p class="note-helper">
          <span aria-hidden="true">ⓘ</span>
          共享修订通过本机广播即时更新；其他标签页更新时，本页草稿不会被自动覆盖。
        </p>
      </section>
    `;
  }

  private renderEventLog(execution: StepExecution): TemplateResult {
    const events = [...execution.events].sort((a, b) =>
      b.at.localeCompare(a.at),
    );
    const symbols: Record<string, string> = {
      started: '▶',
      paused: 'Ⅱ',
      resumed: '↻',
      completed: '✓',
      deviation: '!',
    };

    return html`
      <section class="log-card" aria-labelledby="log-title">
        <div class="card-heading">
          <div>
            <span class="eyebrow">STEP TIMELINE</span>
            <h3 id="log-title">执行日志</h3>
          </div>
          <span class="log-count">${events.length} 条</span>
        </div>
        ${events.length === 0
          ? html`<div class="empty-log">尚未产生记录。开始步骤后会在此显示时间线。</div>`
          : html`
              <div class="event-list">
                ${events.map(
                  (event) => html`
                    <article class="event-row event-${event.kind}">
                      <span class="event-line" aria-hidden="true"></span>
                      <span class="event-icon" aria-hidden="true">
                        ${symbols[event.kind]}
                      </span>
                      <div class="event-body">
                        <div class="event-topline">
                          <strong>${eventLabel(event.kind)}</strong>
                          <span>${this.formatTime(event.at)}</span>
                          <span class="event-actor">${event.actor}</span>
                        </div>
                        ${event.note
                          ? html`<p class="event-note">${event.note}</p>`
                          : nothing}
                      </div>
                    </article>
                  `,
                )}
              </div>
            `}
      </section>
    `;
  }

  private renderDeviationModal(step: StepDefinition): TemplateResult | typeof nothing {
    if (!this.deviationOpen) return nothing;

    return html`
      <div
        class="modal-backdrop"
        role="presentation"
        @click=${(event: MouseEvent) => {
          if (event.target === event.currentTarget) this.closeDeviation();
        }}
      >
        <form
          class="deviation-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deviation-title"
          @submit=${(event: SubmitEvent) => void this.submitDeviation(event)}
        >
          <div class="modal-heading">
            <span class="modal-mark">!</span>
            <div>
              <span class="eyebrow">DEVIATION NOTE</span>
              <h3 id="deviation-title">记录偏离说明</h3>
            </div>
            <button
              class="icon-button"
              type="button"
              aria-label="关闭"
              @click=${this.closeDeviation}
            >
              ×
            </button>
          </div>
          <p class="modal-context">
            ${step.code} · ${step.title}
          </p>
          <label class="field-label" for="deviation-note">偏离说明</label>
          <textarea
            id="deviation-note"
            class="deviation-textarea"
            rows="5"
            autofocus
            placeholder="说明与方案的差异、原因及已采取的补救措施…"
            .value=${this.deviationText}
            @input=${(event: InputEvent) => {
              this.deviationText = (event.currentTarget as HTMLTextAreaElement).value;
            }}
          ></textarea>
          <div class="modal-footnote">
            该说明将追加到执行日志，不改变步骤当前状态。
          </div>
          <div class="modal-actions">
            <button
              class="button button-secondary"
              type="button"
              @click=${this.closeDeviation}
            >
              取消
            </button>
            <button
              class="button button-primary"
              type="submit"
              ?disabled=${!this.deviationText.trim()}
            >
              写入日志
            </button>
          </div>
        </form>
      </div>
    `;
  }

  private renderToast(): TemplateResult | typeof nothing {
    return this.toast
      ? html`
          <div class="toast toast-${this.toast.tone}" role="status">
            <span class="toast-icon"></span>
            <span>${this.toast.message}</span>
          </div>
        `
      : nothing;
  }
}
