import { LitElement, html } from 'lit';
import { property } from 'lit/decorators.js';
import type { PlanAnalysis, PlanStep, PlannerData, ResourceRequirement } from '../model/types';
import { formatMinutes, getDescendantIds } from '../model/scheduler';

export class StepInspector extends LitElement {
  @property({ attribute: false }) data!: PlannerData;
  @property({ attribute: false }) analysis!: PlanAnalysis;
  @property({ type: String }) selectedId = '';

  override createRenderRoot() {
    return this;
  }

  private emitUpdate(stepId: string, patch: Partial<PlanStep>): void {
    this.dispatchEvent(
      new CustomEvent('step-update', {
        detail: { stepId, patch },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private selectStep(stepId: string): void {
    this.dispatchEvent(
      new CustomEvent('step-select', {
        detail: { stepId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitStatus(status: PlanStep['status']): void {
    this.dispatchEvent(
      new CustomEvent('step-status', {
        detail: { stepId: this.selectedId, status },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private togglePrerequisite(step: PlanStep, prerequisiteId: string): void {
    const prerequisites = step.prerequisites.includes(prerequisiteId)
      ? step.prerequisites.filter((id) => id !== prerequisiteId)
      : [...step.prerequisites, prerequisiteId];
    this.emitUpdate(step.id, { prerequisites });
  }

  private toggleResource(step: PlanStep, resourceId: string): void {
    const existing = step.resources.find((requirement) => requirement.resourceId === resourceId);
    const resources = existing
      ? step.resources.filter((requirement) => requirement.resourceId !== resourceId)
      : [...step.resources, { resourceId, amount: 1 }];
    this.emitUpdate(step.id, { resources });
  }

  private changeResourceAmount(step: PlanStep, requirement: ResourceRequirement, delta: number): void {
    const amount = Math.max(1, Math.min(9, requirement.amount + delta));
    const resources = step.resources.map((candidate) =>
      candidate.resourceId === requirement.resourceId ? { ...candidate, amount } : candidate,
    );
    this.emitUpdate(step.id, { resources });
  }

  private changeDuration(step: PlanStep, rawValue: string): void {
    const parsed = Number.parseInt(rawValue, 10);
    const duration = Number.isFinite(parsed) ? Math.max(1, Math.min(600, parsed)) : step.duration;
    this.emitUpdate(step.id, { duration });
  }

  render() {
    const step = this.data.steps.find((candidate) => candidate.id === this.selectedId);
    if (!step) return this.renderEmpty();
    const record = this.analysis.byId.get(step.id);
    const descendants = getDescendantIds(this.data, step.id);
    const directSuccessors = this.data.steps.filter((candidate) =>
      candidate.prerequisites.includes(step.id),
    );
    const stage = record?.stage ?? 0;
    const critical = this.analysis.criticalPath.includes(step.id);

    return html`
      <aside class="rail-panel inspector-panel">
        <header class="rail-heading inspector-heading">
          <div>
            <p class="eyebrow">STEP INSPECTOR</p>
            <h2>步骤属性</h2>
          </div>
          <span class="step-code-badge">${step.code}</span>
        </header>

        <div class="inspector-tags">
          <span class="tag ${step.status === 'cancelled' ? 'tag-cancelled' : 'tag-live'}">
            ${step.status === 'cancelled' ? '已取消' : '计划中'}
          </span>
          <span class="tag">批次 ${String(stage + 1).padStart(2, '0')}</span>
          ${critical ? html`<span class="tag tag-critical">关键路径</span>` : null}
        </div>

        <label class="field-label" for="step-name">步骤名称</label>
        <input
          id="step-name"
          class="text-field"
          .value=${step.name}
          @input=${(event: Event) => {
            const input = event.target as HTMLInputElement;
            this.emitUpdate(step.id, { name: input.value });
          }}
        />

        <div class="split-fields">
          <label>
            <span class="field-label">持续时间</span>
            <span class="number-field">
              <input
                type="number"
                min="1"
                max="600"
                .value=${String(step.duration)}
                @change=${(event: Event) => {
                  const input = event.target as HTMLInputElement;
                  this.changeDuration(step, input.value);
                }}
              />
              <small>min</small>
            </span>
          </label>
          <div class="timing-readout">
            <span class="field-label">排程窗口</span>
            <strong>${record ? `${record.start} — ${record.finish}` : 0}</strong>
            <small>${formatMinutes(record?.start ?? 0)} 开始</small>
          </div>
        </div>

        <section class="inspector-section">
          <div class="section-title">
            <h3>前置步骤</h3>
            <small>点击切换依赖</small>
          </div>
          <div class="dependency-options">
            ${this.data.steps
              .filter((candidate) => candidate.id !== step.id)
              .map((candidate) => {
                const checked = step.prerequisites.includes(candidate.id);
                const isCancelled = candidate.status === 'cancelled';
                return html`
                  <button
                    type="button"
                    class="dependency-chip ${checked ? 'is-checked' : ''} ${isCancelled ? 'is-cancelled' : ''}"
                    @click=${() => this.togglePrerequisite(step, candidate.id)}
                  >
                    <span class="chip-check">${checked ? '✓' : '+'}</span>
                    ${candidate.code}
                  </button>
                `;
              })}
          </div>
        </section>

        <section class="inspector-section">
          <div class="section-title">
            <h3>所需资源</h3>
            <small>数量 / 可用容量</small>
          </div>
          <div class="resource-requirements">
            ${this.data.resources.map((resource) => {
              const requirement = step.resources.find(
                (candidate) => candidate.resourceId === resource.id,
              );
              return html`
                <div class="requirement-row ${requirement ? 'is-active' : ''}">
                  <button
                    type="button"
                    class="requirement-toggle"
                    aria-label="${requirement ? '移除' : '添加'}${resource.name}"
                    @click=${() => this.toggleResource(step, resource.id)}
                  >${requirement ? '✓' : '+'}</button>
                  <span class="resource-swatch small" style="--swatch:${resource.color}"></span>
                  <span class="requirement-name">${resource.name}</span>
                  ${requirement
                    ? html`
                        <span class="amount-stepper">
                          <button type="button" @click=${() => this.changeResourceAmount(step, requirement, -1)}>−</button>
                          <span>${requirement.amount}</span>
                          <button type="button" @click=${() => this.changeResourceAmount(step, requirement, 1)}>+</button>
                        </span>
                      `
                    : html`<span class="requirement-idle">未分配</span>`}
                  <span class="requirement-cap">${resource.capacity}${resource.unit}</span>
                </div>
              `;
            })}
          </div>
        </section>

        ${step.status === 'cancelled'
          ? html`
              <div class="cancel-notice">
                <div class="cancel-notice-head">
                  <span>节点已保留</span>
                  <button type="button" @click=${() => this.emitStatus('planned')}>恢复步骤</button>
                </div>
                <p>后继节点未被删除，可在下方选择任意节点继续调整前置关系并重新排程。</p>
              </div>
            `
          : html`
              <button type="button" class="cancel-button" @click=${() => this.emitStatus('cancelled')}>
                取消此步骤
              </button>
            `}

        ${directSuccessors.length > 0
          ? html`
              <section class="successor-section">
                <div class="section-title">
                  <h3>后继步骤 · 保留 ${descendants.length} 项</h3>
                  <small>${step.status === 'cancelled' ? '可选重排' : '依赖链'}</small>
                </div>
                <div class="successor-list">
                  ${directSuccessors.map((successor) => {
                    const affected = descendants.includes(successor.id);
                    return html`
                      <button type="button" class="successor-row" @click=${() => this.selectStep(successor.id)}>
                        <span class="successor-code">${successor.code}</span>
                        <span>${successor.name}</span>
                        <em>${step.status === 'cancelled' || affected ? '可重排' : '后继'}</em>
                      </button>
                    `;
                  })}
                </div>
              </section>
            `
          : null}

        ${record?.overlookedPrerequisites.length
          ? html`
              <p class="dependency-waived">
                ✓ 已忽略 ${record.overlookedPrerequisites.length} 个已取消的前置步骤，节点保持可选排程。
              </p>
            `
          : null}
      </aside>
    `;
  }

  private renderEmpty() {
    return html`
      <aside class="rail-panel inspector-panel inspector-empty">
        <p class="eyebrow">STEP INSPECTOR</p>
        <h2>选择一个步骤</h2>
        <p>点击依赖图中的任意节点，查看持续时间、资源与前置步骤。</p>
        <div class="empty-diagram" aria-hidden="true">
          <span></span><i></i><span></span>
        </div>
      </aside>
    `;
  }
}

customElements.define('step-inspector', StepInspector);
