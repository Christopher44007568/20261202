import { LitElement, html, svg } from 'lit';
import { property } from 'lit/decorators.js';
import type { PlanAnalysis, PlanStep, PlannerData, ScheduledStep } from '../model/types';
import { buildDisplayEdges } from '../model/scheduler';

const COLUMN_WIDTH = 154;
const NODE_WIDTH = 140;
const NODE_HEIGHT = 94;
const LEFT = 38;
const TOP = 110;
const BOTTOM = 455;
const SVG_HEIGHT = 500;

interface PositionedStep {
  record: ScheduledStep;
  x: number;
  y: number;
}

function compactTime(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h${rest.toString().padStart(2, '0')}`;
}

function resourceSummary(step: PlanStep, data: PlannerData): string {
  return step.resources
    .map((requirement) => data.resources.find((resource) => resource.id === requirement.resourceId)?.shortName)
    .filter((name): name is string => Boolean(name))
    .join(' · ');
}

export class PlannerCanvas extends LitElement {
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

  private onKeyDown(event: KeyboardEvent, stepId: string): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.selectStep(stepId);
    }
  }

  private layout(): { steps: PositionedStep[]; width: number; stages: number } {
    const stages = Math.max(1, ...this.analysis.batches.map((batch) => batch.index + 1));
    const positions: PositionedStep[] = [];
    const availableHeight = BOTTOM - TOP;

    for (const batch of this.analysis.batches) {
      const count = batch.steps.length;
      const gap = count > 2 ? 18 : 30;
      const groupHeight = count * NODE_HEIGHT + Math.max(0, count - 1) * gap;
      const firstY = TOP + (availableHeight - groupHeight) / 2;
      batch.steps.forEach((record, index) => {
        positions.push({
          record,
          x: LEFT + batch.index * COLUMN_WIDTH + (COLUMN_WIDTH - NODE_WIDTH) / 2,
          y: firstY + index * (NODE_HEIGHT + gap),
        });
      });
    }

    return {
      steps: positions,
      width: Math.max(760, LEFT + stages * COLUMN_WIDTH + 6),
      stages,
    };
  }

  private edgePath(from: PositionedStep, to: PositionedStep): string {
    const x1 = from.x + NODE_WIDTH;
    const y1 = from.y + NODE_HEIGHT / 2;
    const x2 = to.x;
    const y2 = to.y + NODE_HEIGHT / 2;
    if (x2 <= x1) {
      const lift = 48 + Math.abs(y2 - y1) * 0.08;
      return `M ${x1} ${y1} C ${x1 + 42} ${y1 - lift}, ${x2 - 42} ${y2 - lift}, ${x2} ${y2}`;
    }
    const bend = Math.max(34, (x2 - x1) * 0.45);
    return `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
  }

  render() {
    const layout = this.layout();
    const positionById = new Map(layout.steps.map((position) => [position.record.step.id, position]));
    const edges = buildDisplayEdges(this.data, this.analysis);
    const criticalSet = new Set(this.analysis.criticalPath);

    return html`
      <div class="canvas-scroll" @click=${() => this.selectStep('')}>
        <svg
          class="dependency-svg"
          viewBox="0 0 ${layout.width} ${SVG_HEIGHT}"
          width=${layout.width}
          height=${SVG_HEIGHT}
          aria-label="实验步骤依赖图"
          role="img"
        >
          <defs>
            <marker id="arrow-normal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#40565d" />
            </marker>
            <marker id="arrow-critical" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#ff786e" />
            </marker>
            <marker id="arrow-waived" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#a38345" />
            </marker>
            <linearGradient id="critical-wash" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#2c1e20" />
              <stop offset="1" stop-color="#1b2022" />
            </linearGradient>
          </defs>

          <text x="38" y="30" class="canvas-kicker">DEPENDENCY GRAPH</text>
          <text x="38" y="51" class="canvas-subtitle">并行批次按依赖层级展开，连线代表前置关系</text>
          <text x=${layout.width - 28} y="35" class="canvas-time-hint" text-anchor="end">
            计划完成 ${compactTime(this.analysis.projectDuration)}
          </text>

          ${this.analysis.batches.map((batch) => {
            const x = LEFT + batch.index * COLUMN_WIDTH + 6;
            return svg`
              <g class="batch-band">
                <rect x=${x} y=${TOP - 20} width=${COLUMN_WIDTH - 12} height=${BOTTOM - TOP + 40} rx="14" />
                <text x=${x + 14} y=${TOP + 1} class="batch-index">批次 ${String(batch.index + 1).padStart(2, '0')}</text>
                <text x=${x + COLUMN_WIDTH - 26} y=${TOP + 1} class="batch-time" text-anchor="end">
                  ${compactTime(batch.start)} → ${compactTime(batch.finish)}
                </text>
                <line x1=${LEFT + batch.index * COLUMN_WIDTH} y1=${TOP + 18} x2=${LEFT + batch.index * COLUMN_WIDTH} y2=${BOTTOM + 6} class="batch-divider" />
              </g>
            `;
          })}

          <g class="edges">
            ${edges.map((edge) => {
              const from = positionById.get(edge.from);
              const to = positionById.get(edge.to);
              if (!from || !to) return null;
              const path = this.edgePath(from, to);
              return svg`
                <path d=${path} class="edge-base ${edge.waived ? 'edge-waived' : ''}" marker-end=${edge.waived ? 'url(#arrow-waived)' : 'url(#arrow-normal)'} />
                ${edge.critical ? svg`<path d=${path} class="edge-critical" marker-end="url(#arrow-critical)" />` : null}
              `;
            })}
          </g>

          <g class="nodes">
            ${layout.steps.map((position) => this.renderStep(position, criticalSet.has(position.record.step.id)))}
          </g>
        </svg>
      </div>
    `;
  }

  private renderStep(position: PositionedStep, critical: boolean) {
    const { record, x, y } = position;
    const step = record.step;
    const cancelled = record.cancelled;
    const reschedulable = !cancelled && record.overlookedPrerequisites.length > 0;
    const selected = step.id === this.selectedId;
    const resources = resourceSummary(step, this.data);
    const waiting = record.wait > 0;

    return svg`
      <g
        class="step-node ${critical ? 'is-critical' : ''} ${cancelled ? 'is-cancelled' : ''} ${selected ? 'is-selected' : ''}"
        transform="translate(${x} ${y})"
        tabindex="0"
        role="button"
        aria-label="${step.code} ${step.name}，${step.duration} 分钟"
        @click=${(event: Event) => {
          event.stopPropagation();
          this.selectStep(step.id);
        }}
        @keydown=${(event: KeyboardEvent) => this.onKeyDown(event, step.id)}
      >
        <rect class="node-surface" width=${NODE_WIDTH} height=${NODE_HEIGHT} rx="12" />
        <rect class="node-accent" x="0" y="12" width="3" height=${NODE_HEIGHT - 24} rx="2" />
        <text x="15" y="24" class="node-code">${step.code}</text>
        ${critical
          ? svg`<g class="node-flag critical-flag"><rect x=${NODE_WIDTH - 48} y="11" width="36" height="17" rx="8" /><text x=${NODE_WIDTH - 30} y="23" text-anchor="middle">关键</text></g>`
          : cancelled
            ? svg`<g class="node-flag muted-flag"><rect x=${NODE_WIDTH - 52} y="11" width="40" height="17" rx="8" /><text x=${NODE_WIDTH - 32} y="23" text-anchor="middle">已取消</text></g>`
            : reschedulable
              ? svg`<g class="node-flag reschedule-flag"><rect x=${NODE_WIDTH - 55} y="11" width="43" height="17" rx="8" /><text x=${NODE_WIDTH - 33.5} y="23" text-anchor="middle">可重排</text></g>`
              : null}
        <text x="15" y="49" class="node-title">${step.name}</text>
        <text x="15" y="68" class="node-meta">${step.duration} min · ${resources}</text>
        <line x1="15" y1="76" x2=${NODE_WIDTH - 15} y2="76" class="node-rule" />
        <text x="15" y="87" class="node-time">
          ${compactTime(record.start)} — ${compactTime(record.finish)}
        </text>
        ${waiting
          ? svg`<text x=${NODE_WIDTH - 15} y="87" class="node-wait" text-anchor="end">等待 ${record.wait}m</text>`
          : svg`<text x=${NODE_WIDTH - 15} y="87" class="node-ready" text-anchor="end">${cancelled ? '保留节点' : '资源就绪'}</text>`}
      </g>
    `;
  }
}

customElements.define('planner-canvas', PlannerCanvas);
