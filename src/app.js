import './components/toolbar-bar.js';
import './components/graph-canvas.js';
import './components/planner-panel.js';
import './components/analysis-panel.js';
import './components/inspector-panel.js';
import { MigrationModel } from './model.js';
import * as engine from './engine.js';
import { missingScripts, findForks, findDuplicateGroups } from './engine.js';

const APP_TEMPLATE = `
  <div class="mg-app">
    <app-toolbar></app-toolbar>
    <main class="mg-workspace">
      <graph-canvas class="mg-canvas-host"></graph-canvas>
      <aside class="mg-side" aria-label="迁移规划侧栏">
        <nav class="mg-tabs" role="tablist" aria-label="功能面板">
          <button type="button" class="mg-tab is-active" role="tab" aria-selected="true" data-tab="planner">
            路径规划<span class="mg-tab-count" data-tab-count="planner">!</span>
          </button>
          <button type="button" class="mg-tab" role="tab" aria-selected="false" data-tab="analysis">
            问题分析<span class="mg-tab-count" data-tab-count="analysis">0</span>
          </button>
          <button type="button" class="mg-tab" role="tab" aria-selected="false" data-tab="inspector">属性检查</button>
        </nav>
        <div class="mg-tab-panel" data-panel="planner" role="tabpanel"><path-planner></path-planner></div>
        <div class="mg-tab-panel" data-panel="analysis" role="tabpanel" hidden><analysis-panel></analysis-panel></div>
        <div class="mg-tab-panel" data-panel="inspector" role="tabpanel" hidden><inspector-panel></inspector-panel></div>
      </aside>
    </main>
    <div class="mg-toast-stack" data-toast-stack aria-live="polite"></div>

    <div class="mg-modal-backdrop" data-modal-backdrop="version" hidden>
      <div class="mg-modal" role="dialog" aria-modal="true" aria-labelledby="version-modal-title">
        <div class="mg-modal-head">
          <h2 class="mg-modal-title" id="version-modal-title">新增数据版本</h2>
          <button type="button" class="mg-modal-close" data-modal-close aria-label="关闭对话框">✕</button>
        </div>
        <div class="mg-form-error" data-form-error="version" role="alert"></div>
        <form data-modal-form="version" novalidate>
          <div class="mg-field">
            <label for="version-label-input">版本号 / 标签 *</label>
            <input class="mg-input" id="version-label-input" data-field="version-label" type="text" placeholder="例如 v4.0.0" maxlength="40" />
          </div>
          <div class="mg-field">
            <label for="version-seq-input">顺序值 seq（可选）</label>
            <input class="mg-input" id="version-seq-input" data-field="version-seq" type="number" step="1" placeholder="留空则自动分配到主线末端" />
          </div>
          <div class="mg-field">
            <label for="version-note-input">版本说明</label>
            <textarea class="mg-input" id="version-note-input" data-field="version-note" rows="2" placeholder="该版本承载的迁移内容（可选）"></textarea>
          </div>
          <div class="mg-modal-footer">
            <button type="button" class="mg-btn" data-modal-close>取消</button>
            <button type="submit" class="mg-btn mg-btn-primary">创建版本</button>
          </div>
        </form>
      </div>
    </div>

    <div class="mg-modal-backdrop" data-modal-backdrop="script" hidden>
      <div class="mg-modal" role="dialog" aria-modal="true" aria-labelledby="script-modal-title">
        <div class="mg-modal-head">
          <h2 class="mg-modal-title" id="script-modal-title">新增迁移脚本（边）</h2>
          <button type="button" class="mg-modal-close" data-modal-close aria-label="关闭对话框">✕</button>
        </div>
        <div class="mg-form-error" data-form-error="script" role="alert"></div>
        <form data-modal-form="script" novalidate>
          <div class="mg-planner-route" style="grid-template-columns:1fr 1fr">
            <div class="mg-field" style="margin:0">
              <label for="script-from-input">源版本（脚本执行前）</label>
              <select class="mg-select" id="script-from-input" data-field="script-from"></select>
            </div>
            <div class="mg-field" style="margin:0">
              <label for="script-to-input">目标版本（脚本执行后）</label>
              <select class="mg-select" id="script-to-input" data-field="script-to"></select>
            </div>
          </div>
          <div class="mg-field">
            <label for="script-kind-input">脚本类型</label>
            <select class="mg-select" id="script-kind-input" data-field="script-kind">
              <option value="upgrade">升级脚本（低版本 → 高版本）</option>
              <option value="rollback">回滚脚本（高版本 → 低版本）</option>
            </select>
          </div>
          <div class="mg-field">
            <label for="script-name-input">脚本文件名 *</label>
            <input class="mg-input" id="script-name-input" data-field="script-name" type="text" placeholder="例如 005_migrate_v4.sql" maxlength="80" />
          </div>
          <div class="mg-field">
            <label for="script-note-input">脚本说明</label>
            <textarea class="mg-input" id="script-note-input" data-field="script-note" rows="2" placeholder="脚本做了什么（可选）"></textarea>
          </div>
          <div class="mg-modal-footer">
            <button type="button" class="mg-btn" data-modal-close>取消</button>
            <button type="submit" class="mg-btn mg-btn-primary">加入状态图</button>
          </div>
        </form>
      </div>
    </div>
  </div>`;

export class MigrationApp extends HTMLElement {
  constructor() {
    super();
    this.model = null;
    this._activeTab = 'planner';
    this._pendingRepair = false;
    this._toastTimers = new Set();
  }

  connectedCallback() {
    if (this._mounted) return;
    this._mounted = true;
    this.innerHTML = APP_TEMPLATE;
    this.model = new MigrationModel();

    this._cacheRefs();
    this._wireEvents();
    this._assignModels();
    this._updateBadges();

    window.migrationLab = { app: this, model: this.model, engine };
    window.dispatchEvent(new CustomEvent('migration-ready', { detail: window.migrationLab }));
  }

  _cacheRefs() {
    this._tabs = [...this.querySelectorAll('.mg-tab')];
    this._panels = {
      planner: this.querySelector('[data-panel="planner"]'),
      analysis: this.querySelector('[data-panel="analysis"]'),
      inspector: this.querySelector('[data-panel="inspector"]')
    };
    this._toastStack = this.querySelector('[data-toast-stack]');
    this._backdrops = {
      version: this.querySelector('[data-modal-backdrop="version"]'),
      script: this.querySelector('[data-modal-backdrop="script"]')
    };
  }

  _assignModels() {
    this.querySelector('app-toolbar').model = this.model;
    this.querySelector('graph-canvas').model = this.model;
    this.querySelector('path-planner').model = this.model;
    this.querySelector('analysis-panel').model = this.model;
    this.querySelector('inspector-panel').model = this.model;

    this.model.subscribe(() => this._updateBadges());
    this.model.onToast((payload) => this._showToast(payload));
    this.model.onSelection((selection) => {
      if (selection) this.switchTab('inspector');
    });
    this.model.onDeleteScript(() => {
      this.switchTab('planner');
    });
  }

  _wireEvents() {
    this.addEventListener('click', (event) => {
      const tabButton = event.target.closest?.('.mg-tab[data-tab]');
      if (tabButton && this.contains(tabButton)) {
        this.switchTab(tabButton.dataset.tab);
        return;
      }
      if (event.target.closest?.('[data-modal-close]')) {
        this._closeModal();
        return;
      }
      const backdrop = event.target.closest?.('[data-modal-backdrop]');
      if (backdrop && event.target === backdrop) this._closeModal();
    });

    this.addEventListener('submit', (event) => {
      const form = event.target.closest?.('form[data-modal-form]');
      if (!form || !this.contains(form)) return;
      event.preventDefault();
      this._handleModalSubmit(form.dataset.modalForm, form);
    });

    this.addEventListener('change', (event) => {
      const field = event.target.dataset?.field;
      if (field === 'script-from' || field === 'script-to') this._syncScriptKind();
    });

    this.addEventListener('mg:open-modal', (event) => {
      this._openModal(event.detail.modal, event.detail.prefill || null);
    });
    this.addEventListener('mg:navigate', (event) => {
      if (event.detail?.tab) this.switchTab(event.detail.tab);
    });

    document.addEventListener('keydown', (event) => this._onKeydown(event));
  }

  _onKeydown(event) {
    const modalOpen = Object.values(this._backdrops).some((el) => !el.hidden);
    if (event.key === 'Escape' && modalOpen) {
      this._closeModal();
      return;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && !modalOpen) {
      const active = document.activeElement;
      const tag = active?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || active?.isContentEditable) return;
      const selected = this.model.state.selected;
      if (selected?.kind === 'edge') {
        event.preventDefault();
        this.model.deleteScript(selected.id);
      }
    }
  }

  switchTab(tab) {
    if (!this._panels[tab]) return;
    this._activeTab = tab;
    for (const button of this._tabs) {
      const active = button.dataset.tab === tab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    }
    for (const [name, panel] of Object.entries(this._panels)) {
      panel.hidden = name !== tab;
    }
  }

  _updateBadges() {
    if (!this.model) return;
    const { versions, scripts, mainLine } = this.model.state;
    const missing = missingScripts(versions, scripts, mainLine);
    const { forks } = findForks(versions, scripts);
    const groups = findDuplicateGroups(versions, scripts);
    const issueTotal = missing.links.length + missing.orphans.length + forks.length + groups.length;
    const analysisBadge = this.querySelector('[data-tab-count="analysis"]');
    if (analysisBadge) analysisBadge.textContent = String(issueTotal);
    const plan = this.model.getPlan();
    const plannerBadge = this.querySelector('[data-tab-count="planner"]');
    const plannerTab = this.querySelector('.mg-tab[data-tab="planner"]');
    if (plannerBadge) {
      plannerBadge.textContent = plan.diag.reachable ? String(plan.paths.length) : '!';
    }
    plannerTab?.classList.toggle('has-issue', !plan.diag.reachable);
  }

  _openModal(name, prefill = null) {
    const backdrop = this._backdrops[name];
    if (!backdrop) return;
    this._closeModal({ silent: true });
    const errorBox = backdrop.querySelector(`[data-form-error="${name}"]`);
    errorBox?.classList.remove('is-visible');
    if (errorBox) errorBox.textContent = '';

    if (name === 'version') {
      backdrop.querySelector('[data-field="version-label"]').value = '';
      backdrop.querySelector('[data-field="version-seq"]').value = '';
      backdrop.querySelector('[data-field="version-note"]').value = '';
    }
    if (name === 'script') {
      const fromSelect = backdrop.querySelector('[data-field="script-from"]');
      const toSelect = backdrop.querySelector('[data-field="script-to"]');
      const options = this.model.state.versions
        .map((v) => `<option value="${v.id}">${v.label}（${v.id}）</option>`)
        .join('');
      fromSelect.innerHTML = options;
      toSelect.innerHTML = options;
      const planner = this.model.state.planner;
      fromSelect.value = prefill?.from || planner.startId || this.model.state.versions[0]?.id || '';
      toSelect.value = prefill?.to || planner.targetId || this.model.state.versions[this.model.state.versions.length - 1]?.id || '';
      backdrop.querySelector('[data-field="script-name"]').value = prefill?.name || '';
      backdrop.querySelector('[data-field="script-note"]').value = '';
      this._syncScriptKind(prefill?.kind);
      if (prefill?.from && prefill?.to && !prefill.name) {
        backdrop.querySelector('[data-field="script-name"]').placeholder = `例如 migrate_${prefill.from}_to_${prefill.to}.sql`;
      }
    }
    this._pendingRepair = Boolean(prefill?.from && prefill?.to);
    backdrop.hidden = false;
    requestAnimationFrame(() => {
      const first = backdrop.querySelector('input, select, textarea');
      first?.focus();
    });
  }

  _syncScriptKind(forcedKind) {
    const backdrop = this._backdrops.script;
    if (!backdrop || backdrop.hidden) return;
    const fromId = backdrop.querySelector('[data-field="script-from"]').value;
    const toId = backdrop.querySelector('[data-field="script-to"]').value;
    const kindSelect = backdrop.querySelector('[data-field="script-kind"]');
    if (forcedKind) {
      kindSelect.value = forcedKind;
      return;
    }
    const from = this.model.getVersion(fromId);
    const to = this.model.getVersion(toId);
    if (from && to) kindSelect.value = Number(to.seq) >= Number(from.seq) ? 'upgrade' : 'rollback';
  }

  _closeModal(options = {}) {
    for (const backdrop of Object.values(this._backdrops || {})) backdrop.hidden = true;
    if (!options.silent) this._pendingRepair = false;
  }

  _showFormError(name, message) {
    const box = this._backdrops[name]?.querySelector(`[data-form-error="${name}"]`);
    if (!box) return;
    box.textContent = message;
    box.classList.add('is-visible');
  }

  _handleModalSubmit(name, form) {
    if (name === 'version') {
      const payload = {
        label: form.querySelector('[data-field="version-label"]').value,
        seq: form.querySelector('[data-field="version-seq"]').value,
        note: form.querySelector('[data-field="version-note"]').value
      };
      const result = this.model.addVersion(payload);
      if (!result.ok) {
        this._showFormError('version', result.error);
        return;
      }
      this._closeModal();
      return;
    }
    if (name === 'script') {
      const payload = {
        from: form.querySelector('[data-field="script-from"]').value,
        to: form.querySelector('[data-field="script-to"]').value,
        kind: form.querySelector('[data-field="script-kind"]').value,
        name: form.querySelector('[data-field="script-name"]').value,
        note: form.querySelector('[data-field="script-note"]').value
      };
      const wasRepair = this._pendingRepair;
      const result = this.model.addScript(payload);
      if (!result.ok) {
        this._showFormError('script', result.error);
        return;
      }
      this._closeModal();
      this._pendingRepair = false;
      const plan = this.model.getPlan();
      if (wasRepair && plan.paths.length > 0) {
        this.model.choosePath(plan.paths[0]);
        this.switchTab('planner');
      } else {
        this.model.select({ kind: 'edge', id: result.script.id });
      }
    }
  }

  _showToast(payload) {
    const { text, tone = 'info', action = null } = payload;
    const toast = document.createElement('div');
    toast.className = `mg-toast${tone === 'danger' ? ' is-danger' : tone === 'success' ? ' is-success' : ''}`;
    const textEl = document.createElement('span');
    textEl.className = 'mg-toast-text';
    textEl.textContent = text;
    toast.appendChild(textEl);
    if (action?.label) {
      const actionButton = document.createElement('button');
      actionButton.type = 'button';
      actionButton.className = 'mg-toast-action';
      actionButton.textContent = action.label;
      actionButton.addEventListener('click', () => {
        if (action.action === 'undo-delete') this.model.undoDeleteScript();
        toast.remove();
      });
      toast.appendChild(actionButton);
    }
    this._toastStack.appendChild(toast);
    const timer = setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity .2s ease';
      setTimeout(() => toast.remove(), 220);
      this._toastTimers.delete(timer);
    }, action ? 6000 : 4200);
    this._toastTimers.add(timer);
  }
}

customElements.define('migration-app', MigrationApp);
