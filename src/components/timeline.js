// SVG Gantt-style timeline: desired windows vs scheduled windows.
const PLOT_X = 96;
const PLOT_W = 788;
const TOP = 30;
const ROW_H = 30;

export class Timeline extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.state = null;
    this.analysis = null;
    this.selection = { type: null, id: null };
  }

  setData(state, analysis, selection) {
    this.state = state;
    this.analysis = analysis;
    this.selection = selection || { type: null, id: null };
    this.render();
  }

  render() {
    if (!this.state || !this.analysis) return;
    const tasks = this.state.nodes.filter((node) => node.kind === 'task');
    const ends = tasks.flatMap((task) => {
      const desired = this.analysis.desired.get(task.id);
      const scheduled = this.analysis.schedule.windows.get(task.id);
      return [desired?.end || 0, scheduled?.end || 0];
    });
    const maxTime = Math.max(1, ...ends) + 1;
    const scale = PLOT_W / maxTime;
    const height = TOP + tasks.length * ROW_H + 18;
    const conflictTasks = new Set(
      this.analysis.conflicts
        .filter((item) => item.severity === 'conflict')
        .flatMap((item) => [item.taskA, item.taskB]),
    );

    const ticks = Array.from({ length: Math.ceil(maxTime) }, (_, i) => i);
    const tickSvg = ticks.map((tick) => {
      const x = PLOT_X + tick * scale;
      return `
        <g>
          <line x1="${x}" y1="${TOP - 6}" x2="${x}" y2="${height - 14}"
            class="gridline"></line>
          <text x="${x}" y="${TOP - 10}" class="tick" text-anchor="middle">${tick}</text>
        </g>`;
    }).join('');

    const rows = tasks.map((task, index) => {
      const desired = this.analysis.desired.get(task.id);
      const scheduled = this.analysis.schedule.windows.get(task.id);
      const orderIndex = this.analysis.schedule.order.indexOf(task.id) + 1;
      const y = TOP + index * ROW_H + 5;
      const selected = this.selection.type === 'node' && this.selection.id === task.id;
      const desiredX = PLOT_X + desired.start * scale;
      const desiredW = Math.max(2, (desired.end - desired.start) * scale);
      const scheduledX = PLOT_X + scheduled.start * scale;
      const scheduledW = Math.max(2, (scheduled.end - scheduled.start) * scale);
      const delayed = scheduled.start > desired.start;
      return `
        <g class="row ${selected ? 'selected' : ''}" data-task-id="${task.id}">
          <rect x="8" y="${y - 3}" width="${PLOT_X - 14}" height="${ROW_H - 4}"
            class="row-label-bg"></rect>
          <text x="14" y="${y + 13}" class="row-label">${task.id} · ${this.esc(task.name)}</text>
          <rect x="${desiredX}" y="${y}" width="${desiredW}" height="18" rx="4"
            class="desired ${conflictTasks.has(task.id) ? 'in-conflict' : ''}"></rect>
          <rect x="${scheduledX}" y="${y + 3}" width="${scheduledW}" height="14" rx="4"
            class="scheduled ${delayed ? 'delayed' : ''}"></rect>
          <text x="${scheduledX + 6}" y="${y + 14}" class="order">${orderIndex}</text>
        </g>`;
    }).join('');

    this.shadowRoot.innerHTML = `
      <style>${this.styles()}</style>
      <svg viewBox="0 0 900 ${height}" preserveAspectRatio="none">
        ${tickSvg}
        <line x1="${PLOT_X}" y1="${TOP}" x2="${PLOT_X}" y2="${height - 14}"
          class="axis"></line>
        ${rows}
      </svg>
    `;
    this.shadowRoot.querySelectorAll('[data-task-id]').forEach((row) => {
      row.addEventListener('click', () => {
        this.dispatchEvent(new CustomEvent('select', {
          detail: { type: 'node', id: row.dataset.taskId },
          bubbles: true,
          composed: true,
        }));
      });
    });
  }

  esc(value) {
    return String(value).replace(/[&<>]/g, (ch) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]
    ));
  }

  styles() {
    return `
      svg { min-width: 100%; }
      .gridline { stroke: #e5e9f2; stroke-width: 1; }
      .axis { stroke: #94a3b8; stroke-width: 1.5; }
      .tick { font-size: 10px; fill: #64748b; }
      .row-label { font-size: 11px; fill: #334155; cursor: pointer; }
      .row-label-bg { fill: transparent; }
      .row.selected .row-label-bg { fill: #eef4ff; stroke: #bfdbfe; }
      .desired { fill: rgba(148,163,184,0.25); stroke: #64748b;
        stroke-dasharray: 4 3; stroke-width: 1.2; }
      .desired.in-conflict { fill: rgba(220,38,38,0.18); stroke: #dc2626; }
      .scheduled { fill: #2563eb; }
      .scheduled.delayed { fill: #0ea5e9; }
      .order { fill: #fff; font-size: 10px; font-weight: 700; pointer-events: none; }
    `;
  }
}

customElements.define('rcg-timeline', Timeline);
