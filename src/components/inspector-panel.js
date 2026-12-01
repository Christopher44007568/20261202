import { findForks, KIND_LABEL } from '../engine.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class InspectorPanel extends HTMLElement {
  constructor() {
    super();
    this._model = null;
    this._armedVersionId = null;
    this._armTimer = null;
  }

  set model(model) {
    this._model = model;
    model.subscribe(() => this.render());
    this.render();
  }

  connectedCallback() {
    this.addEventListener('click', (event) => this._onClick(event));
    this.addEventListener('keydown', (event) => {
      if ((event.key === 'Enter' || event.key === ' ') && event.target.closest?.('[data-action="select-entity"]')) {
        event.preventDefault();
        event.target.click();
      }
    });
    this.render();
  }

  _onClick(event) {
    if (!this._model) return;
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl || !this.contains(actionEl)) return;
    const action = actionEl.dataset.action;

    if (action === 'select-entity') {
      this._model.select({ kind: actionEl.dataset.kind, id: actionEl.dataset.id });
      return;
    }
    if (action === 'delete-script') {
      this._model.deleteScript(actionEl.dataset.edgeId);
      return;
    }
    if (action === 'delete-version') {
      const id = actionEl.dataset.versionId;
      if (this._armedVersionId === id) {
        clearTimeout(this._armTimer);
        this._armedVersionId = null;
        this._model.deleteVersion(id);
      } else {
        this._armedVersionId = id;
        this.render();
        clearTimeout(this._armTimer);
        this._armTimer = setTimeout(() => {
          this._armedVersionId = null;
          this.render();
        }, 3000);
      }
      return;
    }
    if (action === 'set-start' || action === 'set-target') {
      const patch = action === 'set-start' ? { startId: actionEl.dataset.versionId } : { targetId: actionEl.dataset.versionId };
      this._model.setPlanner(patch);
      this.dispatchEvent(new CustomEvent('mg:navigate', { bubbles: true, composed: true, detail: { tab: 'planner' } }));
    }
  }

  render() {
    if (!this._model) return;
    const model = this._model;
    const { versions, scripts, selected } = model.state;
    const forkCount = findForks(versions, scripts).forks.length;
    const stats = `
      <div class="mg-stat-grid">
        <div class="mg-stat"><div class="mg-stat-value" data-stat-versions>${versions.length}</div><div class="mg-stat-label">数据版本</div></div>
        <div class="mg-stat"><div class="mg-stat-value" data-stat-scripts>${scripts.length}</div><div class="mg-stat-label">迁移脚本</div></div>
        <div class="mg-stat"><div class="mg-stat-value" data-stat-forks>${forkCount}</div><div class="mg-stat-label">版本分叉</div></div>
      </div>`;

    let body;
    if (selected?.kind === 'node') body = this._renderNodeDetail(selected.id);
    else if (selected?.kind === 'edge') body = this._renderEdgeDetail(selected.id);
    else body = this._renderOverview();

    this.innerHTML = `${stats}${body}`;
  }

  _renderNodeDetail(id) {
    const model = this._model;
    const version = model.getVersion(id);
    if (!version) return this._renderOverview();
    const outgoing = model.state.scripts.filter((e) => e.from === id);
    const incoming = model.state.scripts.filter((e) => e.to === id);
    const armed = this._armedVersionId === id;
    return `
    <div class="mg-card" data-inspector-node="${escapeHtml(id)}">
      <h2 class="mg-detail-title">${escapeHtml(version.label)}</h2>
      <div class="mg-detail-id">id: ${escapeHtml(version.id)} · seq ${escapeHtml(String(version.seq ?? '—'))}</div>
      <dl class="mg-detail-grid">
        <dt>说明</dt><dd>${escapeHtml(version.note || '—')}</dd>
        <dt>出边脚本</dt><dd>${outgoing.length} 条${outgoing.map((e) => `<br>· ${escapeHtml(e.name)}（${KIND_LABEL[e.kind]} → ${escapeHtml(model.labelOf(e.to))}）`).join('')}</dd>
        <dt>入边脚本</dt><dd>${incoming.length} 条${incoming.map((e) => `<br>· ${escapeHtml(e.name)}（${escapeHtml(model.labelOf(e.from))} → ${KIND_LABEL[e.kind]}）`).join('')}</dd>
      </dl>
      <div class="mg-detail-actions">
        <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" data-action="set-start" data-version-id="${escapeHtml(id)}">设为规划起点</button>
        <button type="button" class="mg-btn mg-btn-sm" data-action="set-target" data-version-id="${escapeHtml(id)}">设为规划目标</button>
        <button type="button" class="mg-btn ${armed ? 'mg-btn-danger' : ''} mg-btn-sm" data-action="delete-version" data-version-id="${escapeHtml(id)}">
          ${armed ? '再次点击确认删除版本' : '删除版本（级联脚本）'}
        </button>
      </div>
    </div>
    ${this._renderScriptList(true)}
    ${this._renderVersionList(true)}`;
  }

  _renderEdgeDetail(id) {
    const model = this._model;
    const edge = model.getScript(id);
    if (!edge) return this._renderOverview();
    const plan = model.getPlan();
    const depending = plan.paths.filter((path) => path.edgeIds.includes(id));
    const savedDepending = model.state.planner.saved.filter((p) => p.edgeIds.includes(id));
    return `
    <div class="mg-card" data-inspector-edge="${escapeHtml(id)}">
      <h2 class="mg-detail-title">${escapeHtml(edge.name)}</h2>
      <div class="mg-detail-id">script id: ${escapeHtml(edge.id)}</div>
      <dl class="mg-detail-grid">
        <dt>类型</dt><dd><span class="mg-badge ${edge.kind === 'rollback' ? 'mg-badge-rollback' : 'mg-badge-upgrade'}">${KIND_LABEL[edge.kind]}</span></dd>
        <dt>方向</dt><dd>${escapeHtml(model.labelOf(edge.from))} → ${escapeHtml(model.labelOf(edge.to))}</dd>
        <dt>说明</dt><dd>${escapeHtml(edge.note || '—')}</dd>
        <dt>当前规划依赖</dt><dd><strong data-edge-dependent-paths>${depending.length}</strong> 条路径${savedDepending.length ? `；已保存计划 ${savedDepending.length} 条` : ''}</dd>
      </dl>
      <div class="mg-detail-actions">
        <button type="button" class="mg-btn mg-btn-danger mg-btn-sm" data-action="delete-script" data-edge-id="${escapeHtml(id)}" data-delete-script="${escapeHtml(id)}">删除脚本（相关路径立即失效）</button>
      </div>
      <p class="mg-muted mg-small" style="margin:8px 0 0">删除后，所有包含该边的规划路径与已保存计划会立即重算并标记失效；可在规划面板撤销最近一次删除。</p>
    </div>
    ${this._renderScriptList(true)}
    ${this._renderVersionList(false)}`;
  }

  _renderOverview() {
    return `
    <div class="mg-card">
      <div class="mg-empty" style="margin-bottom:10px">点击 SVG 中的版本节点或脚本连线，或从下方列表选择，查看详情与删除操作。</div>
      ${this._renderScriptList(false)}
    </div>
    <div class="mg-card">
      <div class="mg-card-head"><h2 class="mg-card-title">全部版本</h2><span class="mg-spacer"></span><span class="mg-badge">${this._model.state.versions.length}</span></div>
      ${this._renderVersionList(false)}
    </div>`;
  }

  _renderScriptList(contextual) {
    const model = this._model;
    const selectedId = model.state.selected?.kind === 'edge' ? model.state.selected.id : null;
    const rows = model.state.scripts
      .map(
        (edge) => `
        <div class="mg-entity-row ${selectedId === edge.id ? 'is-selected' : ''}" role="button" tabindex="0" data-action="select-entity" data-kind="edge" data-id="${escapeHtml(edge.id)}" data-script-row="${escapeHtml(edge.id)}">
          <span class="mg-badge ${edge.kind === 'rollback' ? 'mg-badge-rollback' : 'mg-badge-upgrade'}">${edge.kind === 'rollback' ? '回滚' : '升级'}</span>
          <span class="mg-entity-main">
            <span class="mg-entity-name">${escapeHtml(edge.name)}</span>
            <span class="mg-entity-sub">${escapeHtml(model.labelOf(edge.from))} → ${escapeHtml(model.labelOf(edge.to))}</span>
          </span>
          <button type="button" class="mg-btn mg-btn-link is-danger mg-btn-sm" data-action="delete-script" data-edge-id="${escapeHtml(edge.id)}" aria-label="删除脚本 ${escapeHtml(edge.name)}" title="删除脚本">删除</button>
        </div>`
      )
      .join('');
    return `
    <div class="mg-card" style="${contextual ? '' : 'margin-bottom:0;border:none;padding:0'}">
      <div class="mg-card-head"><h2 class="mg-card-title">全部脚本</h2><span class="mg-spacer"></span><span class="mg-badge" data-script-count>${model.state.scripts.length}</span></div>
      <div class="mg-entity-list" data-script-list>${rows}</div>
    </div>`;
  }

  _renderVersionList(contextual) {
    const model = this._model;
    const selectedId = model.state.selected?.kind === 'node' ? model.state.selected.id : null;
    const rows = model.state.versions
      .map(
        (version) => `
        <div class="mg-entity-row ${selectedId === version.id ? 'is-selected' : ''}" role="button" tabindex="0" data-action="select-entity" data-kind="node" data-id="${escapeHtml(version.id)}" data-version-row="${escapeHtml(version.id)}">
          <span class="mg-entity-main">
            <span class="mg-entity-name">${escapeHtml(version.label)}</span>
            <span class="mg-entity-sub">${escapeHtml(version.id)} · seq ${escapeHtml(String(version.seq ?? '—'))}</span>
          </span>
        </div>`
      )
      .join('');
    return `
    <div class="mg-card" style="${contextual ? '' : 'margin-bottom:0;border:none;padding:0'}">
      <div class="mg-card-head"><h2 class="mg-card-title">版本列表</h2><span class="mg-spacer"></span><span class="mg-badge">${model.state.versions.length}</span></div>
      <div class="mg-entity-list" data-version-list>${rows}</div>
    </div>`;
  }
}

customElements.define('inspector-panel', InspectorPanel);
