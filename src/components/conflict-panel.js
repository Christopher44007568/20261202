// Conflict list with exact graph paths; click an entry to highlight the path.
const TYPE_META = {
  resource: { label: '资源冲突', badge: 'conflict' },
  mutex: { label: '互斥冲突', badge: 'conflict' },
  'redundant-mutex': { label: '冗余互斥', badge: 'warning' },
};

export class ConflictPanel extends HTMLElement {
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

  emit(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  render() {
    const conflicts = this.analysis.conflicts;
    const severeCount = conflicts.filter((item) => item.severity === 'conflict').length;
    const orderText = this.analysis.schedule.order.join(' → ');
    const entries = conflicts.length
      ? conflicts.map((conflict) => this.entry(conflict)).join('')
      : '<p class="ok">未检测到时间窗冲突。</p>';

    this.shadowRoot.innerHTML = `
      <style>${this.styles()}</style>
      <div class="summary ${severeCount ? 'has-conflict' : ''}">
        <strong>${severeCount}</strong> 个冲突 · ${conflicts.length - severeCount} 个告警
        <span class="makespan">总工期 ${this.analysis.schedule.makespan}</span>
      </div>
      <div class="order" title="最早可执行顺序">最早可执行顺序：${orderText || '—'}</div>
      <ul class="conflict-list">${entries}</ul>
    `;

    this.shadowRoot.querySelectorAll('[data-conflict-id]').forEach((row) => {
      row.addEventListener('click', () => {
        const conflict = conflicts.find((item) => item.id === row.dataset.conflictId);
        this.emit('select', { type: 'conflict', id: conflict.id });
        this.emit('highlight-path', conflict.path);
      });
    });
  }

  entry(conflict) {
    const meta = TYPE_META[conflict.type];
    const pathText = conflict.path.nodes.join(' → ');
    const desired = this.analysis.desired;
    const windowA = desired.get(conflict.taskA);
    const windowB = desired.get(conflict.taskB);
    const selected = this.selection.type === 'conflict' && this.selection.id === conflict.id;
    let reason = '';
    if (conflict.type === 'resource') {
      reason = `任务在资源 ${conflict.resourceId} 上的期望时间窗重叠：`
        + `[${windowA.start},${windowA.end}) 与 [${windowB.start},${windowB.end})`;
    } else if (conflict.type === 'mutex') {
      reason = `互斥任务期望时间窗重叠：[${windowA.start},${windowA.end}) `
        + `与 [${windowB.start},${windowB.end})`;
    } else {
      reason = `两任务已通过资源路径互不可并行，互斥边 ${conflict.mutexEdgeId} 为冗余约束。`;
    }
    return `
      <li class="conflict ${meta.badge} ${selected ? 'selected' : ''}"
        data-conflict-id="${conflict.id}">
        <div class="head">
          <span class="badge ${meta.badge}">${meta.label}</span>
          <span class="pair">${conflict.taskA} ⚔ ${conflict.taskB}</span>
        </div>
        <p class="reason">${reason}</p>
        <p class="path">定位路径：${pathText}</p>
      </li>`;
  }

  styles() {
    return `
      :host { display: block; }
      .summary { padding: 8px 12px; font-size: 13px; background: #ecfdf5;
        color: #047857; display: flex; align-items: center; gap: 6px; }
      .summary.has-conflict { background: #fef2f2; color: #b91c1c; }
      .makespan { margin-left: auto; font-weight: 600; }
      .order { padding: 6px 12px; font-size: 12px; color: #334155;
        background: #f8fafc; border-bottom: 1px solid #e5e7eb; }
      .conflict-list { list-style: none; margin: 0; padding: 8px;
        display: flex; flex-direction: column; gap: 8px; }
      .conflict { border: 1px solid #e5e7eb; border-left-width: 4px;
        border-radius: 8px; padding: 8px 10px; cursor: pointer; background: #fff; }
      .conflict.conflict { border-left-color: #dc2626; }
      .conflict.warning { border-left-color: #d97706; }
      .conflict.selected { box-shadow: 0 0 0 2px rgba(37,99,235,0.35); }
      .head { display: flex; align-items: center; gap: 8px; }
      .badge { font-size: 11px; padding: 2px 7px; border-radius: 999px; color: #fff; }
      .badge.conflict { background: #dc2626; }
      .badge.warning { background: #d97706; }
      .pair { font-weight: 700; font-size: 13px; }
      .reason, .path { margin: 5px 0 0; font-size: 12px; color: #475569; line-height: 1.5; }
      .path { color: #1d4ed8; font-weight: 600; }
      .ok { padding: 14px; color: #047857; font-size: 13px; }
    `;
  }
}

customElements.define('rcg-conflict-panel', ConflictPanel);
