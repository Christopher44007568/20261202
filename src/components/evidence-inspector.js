// 属性检查器：编辑节点、管理材料版本、登记/复核依据、删除连线。

import { NODE_META } from './evidence-graph.js';
import {
  STATUS_LABEL,
  activeMaterialVersion,
  getMaterialVersion,
  getBasis,
} from '../engine.js';

export class EvidenceInspector extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.doc = { nodes: [], edges: [], basis: {} };
    this.analysis = { statuses: {} };
    this.selectedId = null;
    this.selectedEdgeId = null;
  }

  setData({ doc, analysis, selectedId, selectedEdgeId }) {
    this.doc = doc;
    this.analysis = analysis;
    this.selectedId = selectedId;
    this.selectedEdgeId = selectedEdgeId;
    this.render();
  }

  emit(name, detail = {}) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  render() {
    const edge = this.doc.edges.find((item) => item.id === this.selectedEdgeId);
    if (edge) return this.renderEdge(edge);
    const node = this.doc.nodes.find((item) => item.id === this.selectedId);
    if (!node) return this.renderEmpty();
    const status = this.analysis.statuses[node.id];
    this.shadowRoot.innerHTML = `
      <style>${this.styles()}</style>
      <div class="panel">
        <header>
          <span class="type-tag" style="--tag-color:${NODE_META[node.type].color}">${NODE_META[node.type].label}</span>
          <button class="ghost" data-action="delete-node">删除节点</button>
        </header>
        <label>标题<input data-field="title" value="${escapeAttr(node.title)}" /></label>
        <label>说明<textarea data-field="detail" rows="3">${escapeAttr(node.detail || '')}</textarea></label>
        ${status && node.type !== 'material' ? `
          <div class="status-box status-${status.status}">
            当前状态：${STATUS_LABEL[status.status]}
            ${status.staleBasis ? '<div class="warn">登记的材料版本已变化，请复核</div>' : ''}
          </div>` : ''}
        ${node.type === 'material' ? this.materialSections(node) : this.basisSections(node)}
      </div>`;
    this.bindCommon(node);
  }

  styles() {
    return `
      :host { display:block; height:100%; overflow:auto; font:13px system-ui, sans-serif; color:#0f172a; }
      .panel { padding:14px; display:flex; flex-direction:column; gap:12px; }
      header { display:flex; justify-content:space-between; align-items:center; }
      .type-tag { color:#fff; background:var(--tag-color); border-radius:6px; padding:3px 8px; font-size:12px; font-weight:600; }
      label { display:flex; flex-direction:column; gap:4px; font-weight:600; }
      input, textarea, select { border:1px solid #cbd5e1; border-radius:6px; padding:7px 9px; font:inherit; font-weight:400; }
      button { border:0; border-radius:6px; padding:7px 10px; font:inherit; cursor:pointer; background:#0f172a; color:#fff; }
      button.ghost { background:transparent; color:#dc2626; border:1px solid #fecaca; }
      button.secondary { background:#e2e8f0; color:#0f172a; }
      .status-box { border-radius:8px; padding:9px 10px; font-weight:600; }
      .status-supported { background:#dcfce7; color:#166534; }
      .status-refuted { background:#fee2e2; color:#991b1b; }
      .status-contested { background:#fef3c7; color:#92400e; }
      .status-stale { background:#f3e8ff; color:#6b21a8; }
      .status-unconnected { background:#f1f5f9; color:#475569; }
      .warn { font-weight:400; margin-top:4px; font-size:12px; }
      section.block { border:1px solid #e2e8f0; border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:8px; }
      section.block h4 { margin:0; font-size:13px; }
      .version { border:1px solid #e2e8f0; border-radius:6px; padding:8px; display:flex; flex-direction:column; gap:4px; }
      .version.active { border-color:#2563eb; background:#eff6ff; }
      .version pre { margin:0; white-space:pre-wrap; font:12px/1.5 ui-monospace, monospace; background:#f8fafc; padding:6px; border-radius:4px; }
      .row { display:flex; gap:6px; align-items:center; }
      .muted { color:#64748b; font-size:12px; }
      .empty { padding:24px 16px; color:#64748b; text-align:center; }
      .ref-row { display:flex; justify-content:space-between; gap:6px; align-items:center; font-size:12px; }
    `;
  }

  renderEmpty() {
    this.shadowRoot.innerHTML = `<style>${this.styles()}</style>
      <div class="empty">选择一个节点查看与编辑属性；<br/>拖动节点可调整布局，滚轮缩放，空白处拖动平移。</div>`;
  }

  renderEdge(edge) {
    const source = this.doc.nodes.find((n) => n.id === edge.source);
    const target = this.doc.nodes.find((n) => n.id === edge.target);
    this.shadowRoot.innerHTML = `
      <style>${this.styles()}</style>
      <div class="panel">
        <header><span class="type-tag" style="--tag-color:${edge.relation === 'refutes' ? '#dc2626' : '#16a34a'}">
          ${edge.relation === 'refutes' ? '反驳连线' : '支持连线'}</span>
          <button class="ghost" data-action="delete-edge">删除连线</button>
        </header>
        <p class="muted">${source ? source.title : edge.source} → ${target ? target.title : edge.target}</p>
        <label>备注（可选）<input data-edge-label value="${escapeAttr(edge.label || '')}" /></label>
      </div>`;
    this.shadowRoot.querySelector('[data-action="delete-edge"]')
      .addEventListener('click', () => this.emit('edge-delete', { edgeId: edge.id }));
    this.shadowRoot.querySelector('[data-edge-label]')
      .addEventListener('change', (event) => this.emit('edge-label', {
        edgeId: edge.id, label: event.target.value,
      }));
  }

  materialSections(node) {
    const active = activeMaterialVersion(node);
    const versions = node.versions.map((version) => `
      <div class="version ${version.id === node.activeVersionId ? 'active' : ''}">
        <div class="row"><strong>v${version.index}</strong>
          <span class="muted">${new Date(version.createdAt).toLocaleString('zh-CN')}</span></div>
        <pre>${escapeAttr(version.content || '（空内容）')}</pre>
        ${version.note ? `<div class="muted">备注：${escapeAttr(version.note)}</div>` : ''}
        ${version.id === node.activeVersionId
          ? '<span class="muted">● 当前激活版本</span>'
          : `<button class="secondary" data-action="activate" data-version="${version.id}">激活此版本</button>`}
      </div>`).join('');
    return `
      <section class="block">
        <h4>材料版本（当前 v${active ? active.index : '无'}）</h4>
        ${versions || '<p class="muted">尚无版本，请先新增</p>'}
      </section>
      <section class="block">
        <h4>新增版本（不自动激活，需手动切换以触发影响分析）</h4>
        <textarea id="new-version-content" rows="3" placeholder="粘贴该材料的新版本内容"></textarea>
        <input id="new-version-note" placeholder="版本备注（可选）" />
        <button data-action="add-version">新增材料版本</button>
      </section>`;
  }

  basisSections(node) {
    const refs = getBasis(this.doc, node.id);
    const materials = this.doc.nodes.filter((item) => item.type === 'material');
    const refRows = refs.map((ref) => {
      const material = materials.find((item) => item.id === ref.materialId);
      const version = material && getMaterialVersion(material, ref.versionId);
      const outdated = material && material.activeVersionId !== ref.versionId;
      const active = material && activeMaterialVersion(material);
      return `<div class="ref-row">
        <span>${material ? material.title : ref.materialId} · v${version ? version.index : '?'}
          ${outdated ? '<strong style="color:#9333ea">（已过期，当前 v' + (active ? active.index : '?') + '）</strong>' : ''}</span>
        <span class="row">
          ${outdated ? `<button class="secondary" data-action="rebase" data-material="${ref.materialId}">复核更新</button>` : ''}
          <button class="ghost" data-action="detach" data-material="${ref.materialId}">移除</button>
        </span>
      </div>`;
    }).join('');
    const options = materials.map((material) => {
      const version = activeMaterialVersion(material);
      return `<option value="${material.id}">${material.title}（v${version ? version.index : '无'}）</option>`;
    }).join('');
    return `
      <section class="block">
        <h4>登记材料依据（锁定到具体版本）</h4>
        <div class="row">
          <select id="basis-material">${options}</select>
          <button data-action="attach-basis">登记依据</button>
        </div>
        ${refRows || '<p class="muted">尚未登记任何材料版本依据</p>'}
      </section>`;
  }

  bindCommon(node) {
    for (const field of this.shadowRoot.querySelectorAll('[data-field]')) {
      field.addEventListener('change', (event) => this.emit('node-update', {
        nodeId: node.id, patch: { [event.target.dataset.field]: event.target.value },
      }));
    }
    const deleteButton = this.shadowRoot.querySelector('[data-action="delete-node"]');
    if (deleteButton) deleteButton.addEventListener('click', () => this.emit('node-delete', { nodeId: node.id }));
    const addVersion = this.shadowRoot.querySelector('[data-action="add-version"]');
    if (addVersion) addVersion.addEventListener('click', () => this.emit('version-add', {
      nodeId: node.id,
      content: this.shadowRoot.getElementById('new-version-content').value,
      note: this.shadowRoot.getElementById('new-version-note').value,
    }));
    for (const button of this.shadowRoot.querySelectorAll('[data-action="activate"]')) {
      button.addEventListener('click', () => this.emit('version-activate', {
        nodeId: node.id, versionId: button.dataset.version,
      }));
    }
    const attach = this.shadowRoot.querySelector('[data-action="attach-basis"]');
    if (attach) attach.addEventListener('click', () => this.emit('basis-attach', {
      nodeId: node.id,
      materialId: this.shadowRoot.getElementById('basis-material').value,
    }));
    for (const button of this.shadowRoot.querySelectorAll('[data-action="rebase"]')) {
      button.addEventListener('click', () => this.emit('basis-rebase', {
        nodeId: node.id, materialId: button.dataset.material,
      }));
    }
    for (const button of this.shadowRoot.querySelectorAll('[data-action="detach"]')) {
      button.addEventListener('click', () => this.emit('basis-detach', {
        nodeId: node.id, materialId: button.dataset.material,
      }));
    }
  }
}

function escapeAttr(value) {
  return String(value).replace(/[&<>"]/g, (char) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]
  ));
}

window.customElements.define('evidence-inspector', EvidenceInspector);
