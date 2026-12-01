import { KIND_LABEL } from '../engine.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class PathPlanner extends HTMLElement {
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
    this.addEventListener('change', (event) => this._onChange(event));
    this.addEventListener('keydown', (event) => this._onKeyDown(event));
    this.render();
  }

  _onChange(event) {
    const field = event.target.dataset?.field;
    if (!field || !this._model) return;
    if (field === 'start') this._model.setPlanner({ startId: event.target.value });
    if (field === 'target') this._model.setPlanner({ targetId: event.target.value });
  }

  _onKeyDown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const card = event.target.closest?.('[data-action="choose-path"]');
    if (card) {
      event.preventDefault();
      card.click();
    }
  }

  _onClick(event) {
    if (!this._model) return;
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl || !this.contains(actionEl)) return;
    const action = actionEl.dataset.action;

    if (action === 'planner-swap') {
      const { startId, targetId } = this._model.state.planner;
      this._model.setPlanner({ startId: targetId, targetId: startId });
      return;
    }
    if (action === 'scenario') {
      const scenarios = {
        break: { startId: 'v1', targetId: 'v30' },
        fork: { startId: 'v12', targetId: 'v21' },
        rollback: { startId: 'v21', targetId: 'v1' }
      };
      const next = scenarios[actionEl.dataset.scenario];
      if (next) this._model.setPlanner(next);
      return;
    }
    if (action === 'choose-path') {
      const plan = this._model.getPlan();
      const path = plan.paths.find((item) => item.key === actionEl.dataset.key);
      if (path) this._model.choosePath(path);
      return;
    }
    if (action === 'save-plan') {
      this._model.saveCurrentPlan();
      return;
    }
    if (action === 'undo-banner') {
      this._model.undoDeleteScript();
      return;
    }
    if (action === 'dismiss-banner') {
      this._model.dismissBanner();
      return;
    }
    if (action === 'repair-missing') {
      const bp = this._model.getPlan().diag?.breakpoint;
      if (bp) this.dispatchEvent(new CustomEvent('mg:open-modal', { bubbles: true, composed: true, detail: { modal: 'script', prefill: bp } }));
      return;
    }
    if (action === 'goto-analysis') {
      this.dispatchEvent(new CustomEvent('mg:navigate', { bubbles: true, composed: true, detail: { tab: 'analysis' } }));
      return;
    }
    if (action === 'restore-saved') {
      this._model.restoreSavedPlan(actionEl.dataset.planId);
      this.dispatchEvent(new CustomEvent('mg:navigate', { bubbles: true, composed: true, detail: { tab: 'planner' } }));
      return;
    }
    if (action === 'remove-saved') {
      this._model.removeSavedPlan(actionEl.dataset.planId);
      return;
    }
  }

  render() {
    if (!this._model) return;
    const model = this._model;
    const state = model.state;
    const planner = state.planner;
    const plan = model.getPlan();
    const options = state.versions
      .map((version) => `<option value="${escapeHtml(version.id)}" ${version.id === planner.startId ? 'selected' : ''}>${escapeHtml(version.label)}</option>`)
      .join('');
    const targetOptions = state.versions
      .map((version) => `<option value="${escapeHtml(version.id)}" ${version.id === planner.targetId ? 'selected' : ''}>${escapeHtml(version.label)}</option>`)
      .join('');

    this.innerHTML = `
      <div class="mg-card">
        <div class="mg-card-head">
          <h2 class="mg-card-title">迁移路径规划</h2>
          <span class="mg-spacer"></span>
          <span class="mg-badge ${plan.direction === 'rollback' ? 'mg-badge-rollback' : 'mg-badge-upgrade'}" data-plan-direction>
            ${plan.direction === 'rollback' ? '↩ 回滚方向' : plan.direction === 'upgrade' ? '↑ 升级方向' : '方向未定'}
          </span>
        </div>
        <div class="mg-planner-route">
          <div class="mg-field" style="margin:0">
            <label for="planner-start-select">当前版本（起点）</label>
            <select id="planner-start-select" class="mg-select" data-field="start" aria-label="起点版本">${options}</select>
          </div>
          <button type="button" class="mg-swap-btn" data-action="planner-swap" aria-label="交换起点与目标版本" title="交换起点与目标">⇄</button>
          <div class="mg-field" style="margin:0">
            <label for="planner-target-select">目标版本</label>
            <select id="planner-target-select" class="mg-select" data-field="target" aria-label="目标版本">${targetOptions}</select>
          </div>
        </div>
        <div class="mg-scenario-row">
          <button type="button" class="mg-chip" data-action="scenario" data-scenario="break">不可达断点</button>
          <button type="button" class="mg-chip" data-action="scenario" data-scenario="fork">分叉双路径</button>
          <button type="button" class="mg-chip" data-action="scenario" data-scenario="rollback">回滚路线</button>
        </div>
        ${this._renderBanner(planner.banner)}
        <div data-result-region>${this._renderResult(plan)}</div>
      </div>
      ${this._renderSaved(planner.saved)}`;
  }

  _renderBanner(banner) {
    if (!banner) return '';
    return `
      <div class="mg-banner mg-banner-danger" data-invalidation-banner role="alert">
        <div class="mg-banner-title">⚠ ${escapeHtml(banner.title)}</div>
        <div>${escapeHtml(banner.text)}</div>
        <div class="mg-banner-actions">
          <button type="button" class="mg-btn mg-btn-danger mg-btn-sm" data-action="undo-banner">撤销删除脚本</button>
          <button type="button" class="mg-btn mg-btn-sm" data-action="dismiss-banner">知道了</button>
        </div>
      </div>`;
  }

  _renderResult(plan) {
    if (plan.diag?.invalidPair) {
      return '<div class="mg-empty">起点或目标版本不存在，请重新选择。</div>';
    }
    if (plan.paths.length > 0) return this._renderPaths(plan);
    return this._renderBreakpoint(plan);
  }

  _renderPaths(plan) {
    const chosenKey = this._model.state.planner.chosenKey;
    const cards = plan.paths
      .map((path, index) => {
        const selected = path.key === chosenKey ? 'is-selected' : '';
        const steps = this._renderSteps(path);
        return `
        <div class="mg-path-card ${selected}" role="button" tabindex="0" data-action="choose-path" data-key="${escapeHtml(path.key)}" data-path-card="${index + 1}" aria-pressed="${path.key === chosenKey}">
          <div class="mg-path-head">
            <span class="mg-path-index">${index + 1}</span>
            <span class="mg-path-meta">${path.length} 步脚本 · ↑${path.upgradeCount} 升级 · ↩${path.rollbackCount} 回滚</span>
            <button type="button" class="mg-btn mg-btn-sm mg-btn-primary mg-path-save" data-action="save-plan" data-key="${escapeHtml(path.key)}">保存计划</button>
          </div>
          <div class="mg-steps">${steps}</div>
        </div>`;
      })
      .join('');
    const truncNote = plan.truncated ? '<span class="mg-badge mg-badge-warn">路径较多，仅展示前 32 条</span>' : '';
    return `
      <div class="mg-result-summary" data-path-summary>
        <span class="mg-badge mg-badge-success">✓ 可达</span>
        <span>找到 <strong data-path-count>${plan.paths.length}</strong> 条迁移路径</span>
        ${truncNote}
      </div>
      ${cards}
      <p class="mg-muted mg-small" style="margin:4px 2px 0">点击路径卡片在 SVG 中高亮完整脚本链；“保存计划”可在删除脚本后追踪失效状态。</p>`;
  }

  _renderSteps(path) {
    const model = this._model;
    let html = `<span class="mg-step-node">${escapeHtml(model.labelOf(path.nodeIds[0]))}</span>`;
    path.edges.forEach((edge, index) => {
      const nextNode = path.nodeIds[index + 1];
      html += `<span class="mg-step-arrow" aria-hidden="true">→</span>`;
      html += `<span class="mg-step-script ${edge.kind}" title="${escapeHtml(edge.name)}（${KIND_LABEL[edge.kind]}）">${escapeHtml(edge.name)}</span>`;
      html += `<span class="mg-step-node">${escapeHtml(model.labelOf(nextNode))}</span>`;
    });
    return html;
  }

  _renderBreakpoint(plan) {
    const bp = plan.diag?.breakpoint;
    if (!bp) {
      return '<div class="mg-empty">当前没有可用路径，且未在发布主线链上定位到明确断点。可在“问题分析”中查看缺失脚本。</div>';
    }
    const chainHtml = plan.diag.chain
      .map((id, index) => {
        const label = this._model.labelOf(id);
        let cls = 'mg-bp-node';
        if (bp.from === id) cls += ' is-broken-from';
        if (bp.to === id) cls += ' is-broken-to';
        const link = index < plan.diag.chain.length - 1
          ? `<span class="mg-bp-link" aria-hidden="true">${plan.diag.missing.some((m) => m.from === id) ? '✕' : '→'}</span>`
          : '';
        return `<span class="${cls}" data-bp-node="${escapeHtml(id)}">${escapeHtml(label)}</span>${link}`;
      })
      .join('');
    const reverseNote = bp.reverseEdges?.length
      ? ` 注意：两版本之间存在反向脚本「${escapeHtml(bp.reverseEdges[0].name)}」，方向与本次规划相反。`
      : '';
    const otherMissing = plan.diag.missing.length - 1;
    return `
      <div class="mg-breakpoint" data-breakpoint-panel>
        <h3 class="mg-breakpoint-title">⚠ 目标不可达 · 精确断点</h3>
        <div class="mg-breakpoint-chain" data-breakpoint-chain>${chainHtml}</div>
        <p class="mg-breakpoint-text" data-breakpoint-text>
          断点位于 <strong>${escapeHtml(bp.fromLabel)}</strong> → <strong>${escapeHtml(bp.toLabel)}</strong>：
          缺少一段${bp.expectedKind === 'rollback' ? '回滚' : '升级'}脚本（${escapeHtml(bp.fromLabel)} 之后无法继续向 ${escapeHtml(bp.toLabel)} 推进）。
          从当前起点出发的迁移链在此中断。${reverseNote}
          ${otherMissing > 0 ? ` 沿预期链还发现 ${otherMissing} 处缺失段，见“问题分析”。` : ''}
        </p>
        <div class="mg-breakpoint-actions">
          <button type="button" class="mg-btn mg-btn-primary mg-btn-sm" data-action="repair-missing" data-repair-from="${escapeHtml(bp.from)}" data-repair-to="${escapeHtml(bp.to)}">补建这段脚本</button>
          <button type="button" class="mg-btn mg-btn-sm" data-action="goto-analysis">查看缺失脚本分析</button>
        </div>
      </div>`;
  }

  _renderSaved(saved) {
    if (!saved.length) return '';
    const cards = saved
      .map((plan) => {
        const invalid = plan.status === 'invalid';
        const reason = invalid
          ? `<div class="mg-invalid-reason" data-saved-invalid-reason>⚠ 依赖脚本已删除：${plan.missingEdgeIds
              .map((id) => escapeHtml(plan.missingNames?.[id] || this._model.getScript(id)?.name || id))
              .join('、')}（路径已立即失效）</div>`
          : `<div class="mg-muted mg-small">${plan.edgeIds.length} 条脚本 · ${escapeHtml(this._model.labelOf(plan.startId))} → ${escapeHtml(this._model.labelOf(plan.targetId))}</div>`;
        return `
        <div class="mg-saved-card ${invalid ? 'is-invalid' : ''}" data-saved-plan="${escapeHtml(plan.id)}" data-plan-status="${plan.status}">
          <div class="mg-saved-head">
            <span class="mg-saved-name" title="${escapeHtml(plan.name)}">${escapeHtml(plan.name)}</span>
            <span class="mg-badge ${invalid ? 'mg-badge-danger' : 'mg-badge-success'}">${invalid ? '已失效' : '有效'}</span>
            <span class="mg-saved-actions">
              <button type="button" class="mg-btn mg-btn-sm" data-action="restore-saved" data-plan-id="${escapeHtml(plan.id)}">${invalid ? '重新规划' : '高亮'}</button>
              <button type="button" class="mg-btn mg-btn-sm" data-action="remove-saved" data-plan-id="${escapeHtml(plan.id)}" aria-label="删除已保存计划">移除</button>
            </span>
          </div>
          ${reason}
        </div>`;
      })
      .join('');
    return `<div class="mg-card">
      <div class="mg-card-head">
        <h2 class="mg-card-title">已保存计划</h2>
        <span class="mg-spacer"></span>
        <span class="mg-badge" data-saved-count>${saved.length}</span>
      </div>
      ${cards}
    </div>`;
  }
}

customElements.define('path-planner', PathPlanner);
