import { LitElement, html } from 'lit';
import { property } from 'lit/decorators.js';
import type { PlanAnalysis, PlannerData } from '../model/types';
import { formatMinutes } from '../model/scheduler';

export class InsightStrip extends LitElement {
  @property({ attribute: false }) data!: PlannerData;
  @property({ attribute: false }) analysis!: PlanAnalysis;
  @property({ type: String }) selectedId = '';

  override createRenderRoot() {
    return this;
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

  render() {
    return html`
      <section class="insight-strip">
        <article class="insight-card batch-card">
          <header class="insight-heading">
            <div>
              <p class="eyebrow">PARALLEL BATCHES</p>
              <h2>并行批次</h2>
            </div>
            <span class="insight-count">${this.analysis.batches.length} 批</span>
          </header>
          <div class="batch-grid">
            ${this.analysis.batches.map((batch) => this.renderBatch(batch.index, batch))}
          </div>
        </article>

        <article class="insight-card conflict-card">
          <header class="insight-heading">
            <div>
              <p class="eyebrow">RESOURCE SIGNALS</p>
              <h2>资源冲突</h2>
            </div>
            <span class="insight-count ${this.analysis.conflicts.length ? 'is-warn' : 'is-ok'}">
              ${this.analysis.conflicts.length} 项
            </span>
          </header>
          ${this.analysis.conflicts.length === 0
            ? html`
                <div class="conflict-empty">
                  <span class="empty-check">✓</span>
                  <div>
                    <strong>当前资源容量充足</strong>
                    <p>没有步骤需要等待共享资源，计划可直接下发。</p>
                  </div>
                </div>
              `
            : html`
                <div class="conflict-list">
                  ${this.analysis.conflicts.slice(0, 4).map((conflict) => {
                    const step = this.data.steps.find((candidate) => candidate.id === conflict.stepId);
                    const resource = this.data.resources.find(
                      (candidate) => candidate.id === conflict.resourceId,
                    );
                    return html`
                      <button class="conflict-row" type="button" @click=${() => this.selectStep(conflict.stepId)}>
                        <span class="conflict-dot ${conflict.severity}"></span>
                        <span class="conflict-copy">
                          <strong>${resource?.shortName ?? conflict.resourceId}</strong>
                          <small>
                            ${step?.code ?? conflict.stepId} ${step?.name ?? ''} · 需求 ${conflict.demand}/${conflict.capacity}
                          </small>
                        </span>
                        <span class="conflict-wait">
                          ${conflict.severity === 'capacity' ? '超容' : `+${conflict.wait}m`}
                        </span>
                      </button>
                    `;
                  })}
                  ${this.analysis.conflicts.length > 4
                    ? html`<p class="conflict-more">另有 ${this.analysis.conflicts.length - 4} 项等待，已在画布中标记。</p>`
                    : null}
                </div>
              `}
        </article>
      </section>
    `;
  }

  private renderBatch(index: number, batch: PlanAnalysis['batches'][number]) {
    return html`
      <article class="batch-item">
        <div class="batch-item-head">
          <span>${String(index + 1).padStart(2, '0')}</span>
          <small>${formatMinutes(batch.start)} — ${formatMinutes(batch.finish)}</small>
        </div>
        <div class="batch-node-list">
          ${batch.steps.map((record) => {
            const isCritical = this.analysis.criticalPath.includes(record.step.id);
            return html`
              <button
                type="button"
                class="batch-node ${record.cancelled ? 'is-cancelled' : ''} ${isCritical ? 'is-critical' : ''} ${record.step.id === this.selectedId ? 'is-selected' : ''}"
                title="${record.step.name}"
                @click=${() => this.selectStep(record.step.id)}
              >
                <span>${record.step.name}</span>
                <small>${record.cancelled ? '已取消' : `${record.step.duration}m`}</small>
              </button>
            `;
          })}
        </div>
        <p class="batch-item-foot">${batch.activeCount} 个并行步骤${batch.cancelledCount > 0 ? ` · ${batch.cancelledCount} 个已取消` : ''}</p>
      </article>
    `;
  }
}

customElements.define('insight-strip', InsightStrip);
