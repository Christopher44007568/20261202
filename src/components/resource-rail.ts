import { LitElement, html } from 'lit';
import { property } from 'lit/decorators.js';
import type { PlanAnalysis, Resource } from '../model/types';

export class ResourceRail extends LitElement {
  @property({ attribute: false }) resources: Resource[] = [];
  @property({ attribute: false }) analysis!: PlanAnalysis;

  override createRenderRoot() {
    return this;
  }

  private changeCapacity(resource: Resource, next: number): void {
    const capacity = Math.max(0, Math.min(9, Math.round(next)));
    if (capacity === resource.capacity) return;
    this.dispatchEvent(
      new CustomEvent('capacity-change', {
        detail: { resourceId: resource.id, capacity },
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    return html`
      <aside class="rail-panel resources-panel">
        <header class="rail-heading">
          <div>
            <p class="eyebrow">RESOURCE POOL</p>
            <h2>资源配置</h2>
          </div>
          <span class="rail-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
              <path d="M5 7.5h14M5 12h14M5 16.5h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              <circle cx="9" cy="7.5" r="2.2" fill="currentColor" />
              <circle cx="15" cy="12" r="2.2" fill="currentColor" />
              <circle cx="10" cy="16.5" r="2.2" fill="currentColor" />
            </svg>
          </span>
        </header>
        <p class="rail-note">调整可用数量后，排程、资源冲突与关键路径会同步重算。</p>

        <div class="resource-list">
          ${this.resources.map((resource) => this.renderResource(resource))}
        </div>

        <div class="rail-callout">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
            <circle cx="10" cy="10" r="7.5" stroke="currentColor" stroke-width="1.3" />
            <path d="M10 9v4.4M10 6.3v.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
          <p>取消步骤不会级联删除。后继节点会保留，并自动进入可选重排状态。</p>
        </div>
      </aside>
    `;
  }

  private renderResource(resource: Resource) {
    const peak = this.analysis.resourcePeaks.get(resource.id) ?? 0;
    const queueCount = this.analysis.conflicts.filter(
      (conflict) => conflict.resourceId === resource.id,
    ).length;
    const over = peak > resource.capacity;
    const utilization = resource.capacity === 0 ? (peak > 0 ? 100 : 0) : Math.min(100, (peak / resource.capacity) * 100);

    return html`
      <article class="resource-card ${queueCount > 0 ? 'has-contention' : ''}">
        <div class="resource-main">
          <span class="resource-swatch" style="--swatch:${resource.color}"></span>
          <div class="resource-copy">
            <h3>${resource.name}</h3>
            <p>峰值 ${peak} / ${resource.capacity} ${resource.unit}${queueCount > 0 ? ` · ${queueCount} 项排队` : ''}</p>
          </div>
          <div class="capacity-stepper" aria-label="${resource.name}可用数量">
            <button
              type="button"
              aria-label="减少 ${resource.name}"
              ?disabled=${resource.capacity <= 0}
              @click=${() => this.changeCapacity(resource, resource.capacity - 1)}
            >−</button>
            <span>${resource.capacity}</span>
            <button
              type="button"
              aria-label="增加 ${resource.name}"
              ?disabled=${resource.capacity >= 9}
              @click=${() => this.changeCapacity(resource, resource.capacity + 1)}
            >+</button>
          </div>
        </div>
        <div class="resource-meter" aria-hidden="true">
          <span
            class="${over ? 'is-over' : ''}"
            style="width:${utilization}%; background:${resource.color}"
          ></span>
          <i style="left:calc(100% - 1px)"></i>
        </div>
      </article>
    `;
  }
}

customElements.define('resource-rail', ResourceRail);
