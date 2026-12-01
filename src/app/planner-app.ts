import { LitElement, html } from 'lit';
import { state } from 'lit/decorators.js';
import '../components/planner-canvas';
import '../components/resource-rail';
import '../components/step-inspector';
import '../components/insight-strip';
import { analyzePlan, formatMinutes } from '../model/scheduler';
import { cloneSampleData } from '../model/sample-data';
import type { PlanStep, PlannerData } from '../model/types';

interface StepUpdateDetail {
  stepId: string;
  patch: Partial<PlanStep>;
}

interface StepStatusDetail {
  stepId: string;
  status: PlanStep['status'];
}

interface CapacityChangeDetail {
  resourceId: string;
  capacity: number;
}

function createsCycle(data: PlannerData, stepId: string, prerequisites: string[]): boolean {
  const byId = new Map(data.steps.map((step) => [step.id, step]));
  const visited = new Set<string>();
  const queue = [...prerequisites];
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || visited.has(id)) continue;
    if (id === stepId) return true;
    visited.add(id);
    const step = byId.get(id);
    if (step) queue.push(...step.prerequisites);
  }
  return false;
}

export class PlannerApp extends LitElement {
  @state() private data: PlannerData = cloneSampleData();
  @state() private selectedId = 'A';
  @state() private notice = '资源数量已同步至排程引擎';

  private get analysis() {
    return analyzePlan(this.data);
  }

  override createRenderRoot() {
    return this;
  }

  private onStepSelect(event: CustomEvent<{ stepId: string }>): void {
    this.selectedId = event.detail.stepId;
  }

  private onCapacityChange(event: CustomEvent<CapacityChangeDetail>): void {
    const { resourceId, capacity } = event.detail;
    this.data = {
      ...this.data,
      resources: this.data.resources.map((resource) =>
        resource.id === resourceId ? { ...resource, capacity } : resource,
      ),
    };
    this.notice = `已按 ${capacity} 个可用单位重新计算关键路径`;
  }

  private onStepUpdate(event: CustomEvent<StepUpdateDetail>): void {
    const { stepId, patch } = event.detail;
    if (patch.prerequisites && createsCycle(this.data, stepId, patch.prerequisites)) {
      this.notice = '该前置关系会形成循环依赖，已保留原排程';
      return;
    }
    this.data = {
      ...this.data,
      steps: this.data.steps.map((step) =>
        step.id === stepId ? { ...step, ...patch } : step,
      ),
    };
    this.notice = '步骤变更已重新排程';
  }

  private onStepStatus(event: CustomEvent<StepStatusDetail>): void {
    const { stepId, status } = event.detail;
    this.data = {
      ...this.data,
      steps: this.data.steps.map((step) => (step.id === stepId ? { ...step, status } : step)),
    };
    const step = this.data.steps.find((candidate) => candidate.id === stepId);
    this.notice =
      status === 'cancelled'
        ? `${step?.name ?? stepId} 已取消；全部后继节点保留为可重排`
        : `${step?.name ?? stepId} 已恢复并加入资源排程`;
  }

  private resetPlan(): void {
    this.data = cloneSampleData();
    this.selectedId = 'A';
    this.notice = '已恢复实验示例计划';
  }

  private addStep(): void {
    let suffix = 1;
    while (this.data.steps.some((step) => step.id === `N${suffix}`)) suffix += 1;
    const maxCode = this.data.steps.reduce((max, step) => {
      const parsed = Number.parseInt(step.code.replace(/[^0-9]/g, ''), 10);
      return Number.isFinite(parsed) ? Math.max(max, parsed) : max;
    }, 0);
    const firstResource = this.data.resources.find((resource) => resource.capacity > 0);
    const step: PlanStep = {
      id: `N${suffix}`,
      code: `S-${String(maxCode + 1).padStart(2, '0')}`,
      name: '新实验步骤',
      description: '待补充步骤说明。',
      duration: 15,
      resources: firstResource ? [{ resourceId: firstResource.id, amount: 1 }] : [],
      prerequisites: [],
      status: 'planned',
    };
    this.data = { ...this.data, steps: [...this.data.steps, step] };
    this.selectedId = step.id;
    this.notice = '已添加独立步骤，请设置前置关系与资源';
  }

  private renderPathCodes() {
    const analysis = this.analysis;
    if (analysis.criticalPath.length === 0) {
      return html`<span class="path-empty">暂无可排程步骤</span>`;
    }
    return analysis.criticalPath.map((id, index) => {
      const step = this.data.steps.find((candidate) => candidate.id === id);
      return html`
        ${index > 0 ? html`<span class="path-arrow">→</span>` : null}
        <button
          type="button"
          class="path-code"
          title="${step?.name ?? id}"
          @click=${() => (this.selectedId = id)}
        >${step?.code ?? id}</button>
      `;
    });
  }

  render() {
    const analysis = this.analysis;
    const activeCount = this.data.steps.filter((step) => step.status === 'planned').length;
    const cancelledCount = this.data.steps.length - activeCount;

    return html`
      <div class="app-shell">
        <header class="app-header">
          <div class="brand-block">
            <div class="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 34 34" width="34" height="34" fill="none">
                <path d="M9 7h16M12 7v8l-5 9.2A2.2 2.2 0 0 0 9 27h16a2.2 2.2 0 0 0 1.9-3.3L22 15V7" stroke="currentColor" stroke-width="1.4" />
                <path d="M13 20h8M15 23.5h4" stroke="currentColor" stroke-width="1.2" opacity=".7" />
                <circle cx="23.5" cy="17" r="2" fill="#ff786e" />
              </svg>
            </div>
            <div>
              <p class="eyebrow">PROTOCOL ORCHESTRATOR / 2026</p>
              <h1>实验步骤依赖规划器</h1>
              <p class="header-subtitle">依赖、资源与关键路径的一体化排程视图</p>
            </div>
          </div>

          <div class="header-metrics" aria-label="计划摘要">
            <div class="metric">
              <span>计划完成</span>
              <strong>${formatMinutes(analysis.projectDuration)}</strong>
              <small>${analysis.projectDuration} min</small>
            </div>
            <div class="metric">
              <span>并行批次</span>
              <strong>${analysis.batches.length}</strong>
              <small>拓扑层级</small>
            </div>
            <div class="metric ${analysis.conflicts.length > 0 ? 'metric-warn' : 'metric-ok'}">
              <span>资源冲突</span>
              <strong>${analysis.conflicts.length}</strong>
              <small>${analysis.conflicts.length > 0 ? '存在排队等待' : '容量充足'}</small>
            </div>
            <div class="metric">
              <span>节点状态</span>
              <strong>${activeCount}<em>/${this.data.steps.length}</em></strong>
              <small>${cancelledCount > 0 ? `${cancelledCount} 个已取消保留` : '全部参与排程'}</small>
            </div>
          </div>

          <div class="header-actions">
            <button type="button" class="icon-button" title="恢复示例" @click=${this.resetPlan}>
              <svg viewBox="0 0 20 20" width="17" height="17" fill="none">
                <path d="M4.2 7.5A6.5 6.5 0 1 1 3.6 12M3.6 4.2v3.6h3.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
              </svg>
            </button>
            <button type="button" class="primary-button" @click=${this.addStep}>
              <span>+</span> 添加步骤
            </button>
          </div>
        </header>

        <main class="workspace">
          <resource-rail
            .resources=${this.data.resources}
            .analysis=${analysis}
            @capacity-change=${this.onCapacityChange}
          ></resource-rail>

          <section class="center-workspace">
            <section class="canvas-panel">
              <div class="canvas-toolbar">
                <div class="view-switch">
                  <span class="view-dot"></span>
                  依赖视图
                </div>
                <div class="critical-path-line">
                  <span class="path-label">关键路径</span>
                  ${this.renderPathCodes()}
                  <span class="path-time">${analysis.projectDuration}m</span>
                </div>
                <div class="canvas-legend" aria-label="图例">
                  <span><i class="legend-critical"></i>关键</span>
                  <span><i class="legend-wait"></i>等待</span>
                  <span><i class="legend-cancel"></i>取消</span>
                </div>
              </div>
              <planner-canvas
                .data=${this.data}
                .analysis=${analysis}
                selectedId=${this.selectedId}
                @step-select=${this.onStepSelect}
              ></planner-canvas>
              <footer class="canvas-footer">
                <span class="live-dot"></span>
                ${this.notice}
                <span class="footer-rule"></span>
                <span>SVG LIVE GRAPH</span>
              </footer>
            </section>

            <insight-strip
              .data=${this.data}
              .analysis=${analysis}
              selectedId=${this.selectedId}
              @step-select=${this.onStepSelect}
            ></insight-strip>
          </section>

          <step-inspector
            .data=${this.data}
            .analysis=${analysis}
            selectedId=${this.selectedId}
            @step-update=${this.onStepUpdate}
            @step-status=${this.onStepStatus}
            @step-select=${this.onStepSelect}
          ></step-inspector>
        </main>
      </div>
    `;
  }
}

customElements.define('lab-planner', PlannerApp);
