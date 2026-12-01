import { missingScripts, findForks, findDuplicateGroups, KIND_LABEL } from '../engine.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const FORK_ICON =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#d97706" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="5" r="2.4" fill="#fde68a"/><circle cx="6" cy="19" r="2.4" fill="#fde68a"/><circle cx="18" cy="12" r="2.4" fill="#fbbf24"/><path d="M8.2 6.2 15.8 11M8.2 17.8 15.8 13"/></svg>';
const MERGE_ICON =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="5" r="2.4" fill="#c7d2fe"/><circle cx="6" cy="19" r="2.4" fill="#c7d2fe"/><circle cx="18" cy="12" r="2.4" fill="#a5b4fc"/><path d="M8.2 6.2 15.8 11M8.2 17.8 15.8 13"/></svg>';

export class AnalysisPanel extends HTMLElement {
  constructor() {
    super();
    this._model = null;
  }

  set model(model) {
    this._model = model;
    model.subscribe(() => this.render());
    this.render();
  }

  connectedCallback() {
    this.addEventListener('click', (event) => this._onClick(event));
    this.render();
  }

  _onClick(event) {
    if (!this._model) return;
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl || !this.contains(actionEl)) return;
    const action = actionEl.dataset.action;

    if (action === 'analysis-repair') {
      this.dispatchEvent(
        new CustomEvent('mg:open-modal', {
          bubbles: true,
          composed: true,
          detail: { modal: 'script', prefill: { from: actionEl.dataset.from, to: actionEl.dataset.to, kind: 'upgrade' } }
        })
      );
      return;
    }
    if (action === 'locate-fork' || action === 'locate-merge') {
      const edgeIds = (actionEl.dataset.edgeIds || '').split(',').filter(Boolean);
      const nodeIds = (actionEl.dataset.nodeIds || '').split(',').filter(Boolean);
      this._model.highlightGroup({ edgeIds, nodeIds, title: actionEl.dataset.title || '分支定位' });
      return;
    }
    if (action === 'open-dup') {
      const { start, target } = actionEl.dataset;
      this._model.setPlanner({ startId: start, targetId: target });
      const plan = this._model.getPlan();
      if (plan.paths[0]) this._model.choosePath(plan.paths[0]);
      this.dispatchEvent(new CustomEvent('mg:navigate', { bubbles: true, composed: true, detail: { tab: 'planner' } }));
    }
  }

  render() {
    if (!this._model) return;
    const model = this._model;
    const { versions, scripts, mainLine } = model.state;
    const missing = missingScripts(versions, scripts, mainLine);
    const { forks, merges } = findForks(versions, scripts);
    const groups = findDuplicateGroups(versions, scripts);

    this.innerHTML = `
      ${this._renderMissing(missing)}
      ${this._renderForks(forks, merges)}
      ${this._renderDuplicates(groups)}`;
  }

  _renderMissing(missing) {
    const linkRows = missing.links
      .map(
        (link) => `
        <div class="mg-issue-row" data-missing-link="${escapeHtml(link.id)}">
          <span class="mg-issue-icon danger">✕</span>
          <div class="mg-issue-body">
            <div class="mg-issue-title">缺少${KIND_LABEL[link.expectedKind]}：${escapeHtml(link.fromLabel)} → ${escapeHtml(link.toLabel)}</div>
            <div class="mg-issue-desc">发布主线第 ${link.index + 1} 段相邻版本之间没有任何有向脚本，迁移链在此断开（精确断点）。</div>
            <div class="mg-issue-actions">
              <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" data-action="analysis-repair" data-from="${escapeHtml(link.from)}" data-to="${escapeHtml(link.to)}">补建脚本</button>
            </div>
          </div>
        </div>`
      )
      .join('');
    const orphanRows = missing.orphans
      .map(
        (version) => `
        <div class="mg-issue-row" data-orphan-version="${escapeHtml(version.id)}">
          <span class="mg-issue-icon warn">○</span>
          <div class="mg-issue-body">
            <div class="mg-issue-title">孤立版本：${escapeHtml(version.label)}</div>
            <div class="mg-issue-desc">该版本没有任何关联脚本，无法从其他版本到达或回滚。</div>
          </div>
        </div>`
      )
      .join('');
    const body = linkRows + orphanRows;
    return `
    <div class="mg-card" data-section="missing">
      <div class="mg-card-head">
        <h2 class="mg-card-title">缺失脚本</h2>
        <span class="mg-spacer"></span>
        <span class="mg-badge ${missing.links.length ? 'mg-badge-danger' : 'mg-badge-success'}" data-missing-count>${missing.links.length + missing.orphans.length}</span>
      </div>
      ${body || '<div class="mg-empty">✓ 主线相邻版本均有脚本衔接，且没有孤立版本。</div>'}
    </div>`;
  }

  _renderForks(forks, merges) {
    const forkCards = forks
      .map((fork) => {
        const edgeIds = fork.branches.map((b) => b.edgeId).join(',');
        const nodeIds = [fork.nodeId, ...fork.branches.map((b) => b.toId)].join(',');
        const branches = fork.branches
          .map(
            (branch) => `
            <div class="mg-fork-branch">
              <span class="mg-badge ${branch.kind === 'rollback' ? 'mg-badge-rollback' : 'mg-badge-upgrade'}">${branch.kind === 'rollback' ? '回滚' : '升级'}</span>
              <span class="mg-fork-name" title="${escapeHtml(branch.name)}">${escapeHtml(branch.name)}</span>
              <span class="mg-fork-target">→ ${escapeHtml(branch.toLabel)}</span>
            </div>`
          )
          .join('');
        return `
        <div class="mg-card" style="margin-bottom:8px;padding:10px" data-fork-node="${escapeHtml(fork.nodeId)}">
          <div class="mg-card-head" style="margin-bottom:6px">
            <h3 class="mg-card-title" style="display:flex;align-items:center;gap:6px">${FORK_ICON}<span>分叉点：${escapeHtml(fork.nodeLabel)}</span></h3>
            <span class="mg-spacer"></span>
            <button type="button" class="mg-btn mg-btn-sm" data-action="locate-fork" data-node-id="${escapeHtml(fork.nodeId)}" data-edge-ids="${escapeHtml(edgeIds)}" data-node-ids="${escapeHtml(nodeIds)}" data-title="版本分叉：${escapeHtml(fork.nodeLabel)}">在图上定位</button>
          </div>
          ${branches}
        </div>`;
      })
      .join('');
    const mergeCards = merges
      .map((merge) => {
        const edgeIds = merge.inputs.map((i) => i.edgeId).join(',');
        const nodeIds = [merge.nodeId, ...merge.inputs.map((i) => i.fromId)].join(',');
        return `
        <div class="mg-issue-row" data-merge-node="${escapeHtml(merge.nodeId)}">
          <span class="mg-issue-icon primary">${MERGE_ICON}</span>
          <div class="mg-issue-body">
            <div class="mg-issue-title">汇合点：${escapeHtml(merge.nodeLabel)}（${merge.inputs.length} 条升级脚本汇入）</div>
            <div class="mg-issue-desc">${merge.inputs.map((i) => `${escapeHtml(i.fromLabel)} → ${escapeHtml(i.name)}`).join('；')}</div>
            <div class="mg-issue-actions">
              <button type="button" class="mg-btn mg-btn-sm" data-action="locate-merge" data-edge-ids="${escapeHtml(edgeIds)}" data-node-ids="${escapeHtml(nodeIds)}" data-title="汇合点：${escapeHtml(merge.nodeLabel)}">在图上定位</button>
            </div>
          </div>
        </div>`;
      })
      .join('');
    return `
    <div class="mg-card" data-section="forks">
      <div class="mg-card-head">
        <h2 class="mg-card-title">版本分叉</h2>
        <span class="mg-spacer"></span>
        <span class="mg-badge ${forks.length ? 'mg-badge-warn' : 'mg-badge-success'}" data-fork-count>${forks.length}</span>
      </div>
      ${forkCards || '<div class="mg-empty">未检测到同一版本分出多条升级脚本的分叉点。</div>'}
      ${merges.length ? `<div style="margin-top:10px"><div class="mg-muted mg-small" style="margin-bottom:4px;font-weight:700">汇合点（分支合并）</div>${mergeCards}</div>` : ''}
    </div>`;
  }

  _renderDuplicates(groups) {
    const cards = groups
      .map(
        (group) => `
        <button type="button" class="mg-dup-group" data-action="open-dup" data-start="${escapeHtml(group.startId)}" data-target="${escapeHtml(group.targetId)}" data-dup-group="${escapeHtml(group.id)}">
          <div class="mg-dup-head">
            <span class="mg-dup-route">${escapeHtml(group.startLabel)} → ${escapeHtml(group.targetLabel)}</span>
            <span class="mg-badge ${group.direction === 'rollback' ? 'mg-badge-rollback' : 'mg-badge-upgrade'}">${group.direction === 'rollback' ? '回滚' : '升级'}</span>
            <span class="mg-spacer"></span>
            <span class="mg-badge mg-badge-warn" data-dup-count>${group.pathCount} 条路径</span>
          </div>
          ${group.paths
            .map((path, index) => `<div class="mg-dup-path"><strong>路径 ${index + 1}（${path.length} 步）：</strong>${escapeHtml(path.names.join(' → '))}</div>`)
            .join('')}
          ${group.truncated ? '<div class="mg-muted mg-small" style="margin-top:6px">路径较多，已截断展示。</div>' : ''}
          <div class="mg-issue-actions" style="margin-top:8px"><span class="mg-btn mg-btn-primary mg-btn-sm">在规划器中查看并高亮 →</span></div>
        </button>`
      )
      .join('');
    return `
    <div class="mg-card" data-section="duplicates">
      <div class="mg-card-head">
        <h2 class="mg-card-title">重复路径</h2>
        <span class="mg-spacer"></span>
        <span class="mg-badge ${groups.length ? 'mg-badge-warn' : 'mg-badge-success'}" data-duplicate-group-count>${groups.length}</span>
      </div>
      ${cards || '<div class="mg-empty">未发现同一对版本之间存在多条可选路径。</div>'}
    </div>`;
  }
}

customElements.define('analysis-panel', AnalysisPanel);
