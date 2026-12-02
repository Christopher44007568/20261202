// 影响与结论面板：展示版本变更影响、争议结论与每条结论的全部来源路径。

import { NODE_STATUS, STATUS_LABEL, getNode, getMaterial, getMaterialVersion } from '../engine.js';

const STATUS_COLOR = {
  supported: '#16a34a',
  refuted: '#dc2626',
  contested: '#d97706',
  stale: '#9333ea',
  unconnected: '#64748b',
};

export class EvidencePanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.doc = { nodes: [], edges: [] };
    this.analysis = { statuses: {}, staleNodes: [], cycles: [], truncated: false };
    this.impact = [];
  }

  setData({ doc, analysis, impact }) {
    this.doc = doc;
    this.analysis = analysis;
    this.impact = impact || [];
    this.render();
  }

  emit(name, detail = {}) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  render() {
    const conclusions = this.doc.nodes.filter((node) => node.type === 'conclusion');
    this.shadowRoot.innerHTML = `
      <style>${this.styles()}</style>
      <div class="panel">
        ${this.renderImpact()}
        ${this.analysis.cycles.length ? this.renderCycles() : ''}
        ${this.analysis.truncated ? '<div class="alert">路径数量达到上限，结果已截断</div>' : ''}
        <h3>结论状态（${conclusions.length}）</h3>
        ${conclusions.map((node) => this.renderConclusion(node)).join('') || '<p class="muted">尚无结论节点</p>'}
      </div>`;
    for (const button of this.shadowRoot.querySelectorAll('[data-locate]')) {
      button.addEventListener('click', () => this.emit('node-select', { nodeId: button.dataset.locate }));
    }
    for (const button of this.shadowRoot.querySelectorAll('[data-rebase]')) {
      button.addEventListener('click', () => this.emit('basis-rebase-all', { nodeId: button.dataset.rebase }));
    }
  }

  renderImpact() {
    if (this.impact.length === 0) {
      return `<div class="ok">当前没有未处理的材料版本变更影响。</div>`;
    }
    const rows = this.impact.map((item) => `
      <div class="impact-row">
        <div><button class="link" data-locate="${item.nodeId}">${item.title}</button>
          <span class="muted">v${item.fromVersionIndex ?? '?'} → v${item.toVersionIndex ?? '?'}</span></div>
        <button class="secondary" data-rebase="${item.nodeId}">全部复核</button>
      </div>`).join('');
    return `<div class="alert">
      <strong>材料版本已修改，${this.impact.length} 个断言/结论的依据需要复核：</strong>${rows}
    </div>`;
  }

  renderCycles() {
    const text = this.analysis.cycles
      .map((cycle) => cycle.map((id) => getNode(this.doc, id)?.title || id).join(' → '))
      .join('<br/>');
    return `<div class="alert"><strong>检测到环路：</strong><br/>${text}</div>`;
  }

  renderConclusion(node) {
    const entry = this.analysis.statuses[node.id] || { currentPaths: [], stalePaths: [], status: 'unconnected' };
    const contested = entry.status === NODE_STATUS.CONTESTED;
    const allPaths = [...entry.currentPaths, ...entry.stalePaths];
    const pathRows = allPaths.map((path) => {
      const material = getMaterial(this.doc, path.root.materialId);
      const version = material && getMaterialVersion(material, path.root.versionId);
      const chain = path.nodeIds.map((id) => getNode(this.doc, id)?.title || id).join(' → ');
      const relationText = path.edges
        .map((edgeId) => this.doc.edges.find((edge) => edge.id === edgeId))
        .filter(Boolean)
        .map((edge) => (edge.relation === 'refutes' ? '反驳' : '支持')).join(' / ');
      return `<li class="path ${path.relation}${path.stale ? ' stale' : ''}">
        <span class="pill">${path.relation === 'refutes' ? '反驳' : '支持'}</span>
        ${path.stale ? '<span class="pill stale-pill">过期</span>' : ''}
        <div>${chain}</div>
        <div class="muted">材料版本 v${version ? version.index : '?'} · 连线关系：${relationText || '无'}</div>
      </li>`;
    }).join('');
    return `
      <article class="conclusion ${entry.status}">
        <header>
          <button class="link" data-locate="${node.id}">${node.title}</button>
          <span class="status" style="background:${STATUS_COLOR[entry.status]}">${STATUS_LABEL[entry.status]}</span>
        </header>
        ${contested ? '<p class="contested-note">同时存在支持与反驳路径，系统不会将其显示为单一状态</p>' : ''}
        <p class="muted">支持 ${entry.currentPaths.filter((p) => p.relation === 'supports').length} 条 ·
          反驳 ${entry.currentPaths.filter((p) => p.relation === 'refutes').length} 条 ·
          过期 ${entry.stalePaths.length} 条 · 共 ${allPaths.length} 条来源路径</p>
        <ul class="paths">${pathRows || '<li class="muted">无来源路径</li>'}</ul>
      </article>`;
  }

  styles() {
    return `
      :host { display:block; height:100%; overflow:auto; font:13px system-ui, sans-serif; color:#0f172a; }
      .panel { padding:14px; display:flex; flex-direction:column; gap:12px; }
      h3 { margin:0; }
      .muted { color:#64748b; font-size:12px; }
      .ok { background:#dcfce7; color:#166534; border-radius:8px; padding:9px 10px; }
      .alert { background:#fef3c7; color:#92400e; border-radius:8px; padding:9px 10px; display:flex; flex-direction:column; gap:8px; }
      .impact-row { display:flex; justify-content:space-between; align-items:center; gap:8px; }
      .conclusion { border:1px solid #e2e8f0; border-radius:10px; padding:10px; display:flex; flex-direction:column; gap:6px; }
      .conclusion.contested { border-color:#d97706; background:#fffbeb; }
      .conclusion.stale { border-color:#9333ea; }
      header { display:flex; justify-content:space-between; align-items:center; gap:8px; }
      .status { color:#fff; border-radius:999px; padding:3px 9px; font-size:11px; white-space:nowrap; }
      .contested-note { margin:0; color:#92400e; font-weight:600; font-size:12px; }
      .paths { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:6px; }
      .path { border-left:3px solid #16a34a; background:#f8fafc; border-radius:0 6px 6px 0; padding:6px 8px; font-size:12px; }
      .path.refutes { border-left-color:#dc2626; }
      .path.stale { opacity:.85; }
      .pill { display:inline-block; border-radius:999px; padding:1px 7px; font-size:10px; color:#fff; background:#16a34a; margin-right:4px; }
      .path.refutes .pill { background:#dc2626; }
      .stale-pill { background:#9333ea; }
      button.link { border:0; background:transparent; padding:0; color:#2563eb; font-weight:600; cursor:pointer; font:inherit; }
      button.secondary { border:1px solid #cbd5e1; background:#fff; border-radius:6px; padding:4px 8px; cursor:pointer; font-size:12px; }
    `;
  }
}

window.customElements.define('evidence-panel', EvidencePanel);
