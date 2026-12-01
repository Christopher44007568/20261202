(function (root) {
  'use strict';
  const TDG = root.TDG;
  const util = TDG.util;

  class RenameDialog extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._open = false;
      this._oldId = null;
    }

    connectedCallback() {
      this.shadowRoot.innerHTML = `
        <style>
          ${TDG.sharedCss}
          :host { position: fixed; inset: 0; z-index: 120; display: none; }
          :host([open]) { display: block; }
          .backdrop { position: absolute; inset: 0; background: rgba(15,23,42,.45); backdrop-filter: blur(2px); animation: fade .18s; }
          .dialog {
            position: relative; margin: 9vh auto 0; width: min(520px, calc(100vw - 32px));
            background: #fff; border-radius: 16px; box-shadow: 0 24px 64px rgba(15,23,42,.35);
            padding: 22px 24px 20px; animation: pop .2s ease-out; max-height: 82vh; overflow-y: auto;
          }
          @keyframes fade { from { opacity: 0; } }
          @keyframes pop { from { opacity: 0; transform: translateY(12px) scale(.98); } }
          h2 { margin: 0 0 4px; font-size: 17px; }
          .sub { margin: 0 0 16px; color: #64748b; font-size: 12.5px; }
          label { display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px; }
          .id-input { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 14px; height: 38px; }
          .error { color: #dc2626; font-size: 12.5px; margin-top: 7px; min-height: 18px; font-weight: 600; }
          .impact { margin-top: 14px; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; }
          .impact-row { display: flex; align-items: center; justify-content: space-between; padding: 9px 13px; font-size: 12.5px; border-bottom: 1px solid #f1f5f9; }
          .impact-row:last-child { border-bottom: 0; }
          .impact-row .k { color: #475569; display: flex; align-items: center; gap: 8px; }
          .impact-row .v { font-weight: 700; font-family: ui-monospace, monospace; color: #4f46e5; }
          .hint { margin: 12px 0 0; font-size: 12px; color: #94a3b8; line-height: 1.6; }
          .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
          .close-x { position: absolute; top: 14px; right: 14px; border: 0; background: transparent; color: #94a3b8; cursor: pointer; padding: 4px; border-radius: 6px; }
          .close-x:hover { background: #f1f5f9; color: #1e293b; }
        </style>
        <div class="backdrop" data-close></div>
        <div class="dialog" role="dialog" aria-modal="true" aria-label="重命名令牌">
          <button class="close-x" data-close aria-label="关闭">
            <svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          </button>
          <h2>重命名令牌</h2>
          <p class="sub">所有结构化引用、复合模板、主题覆盖键与静态 CSS 变量引用将同步更新。</p>
          <label for="newId">新的令牌 ID（点分路径）</label>
          <input id="newId" class="tdg-input id-input" type="text" spellcheck="false" autocomplete="off" />
          <div class="error" id="err"></div>
          <div class="impact" id="impact"></div>
          <p class="hint">命名规则：以字母或数字开头，段内可含字母、数字与连字符，段间用点号分隔；例如 <span class="tdg-mono">color.blue.600</span>。若存在无法自动匹配的引用，将进入「问题清单 → 待修复引用」。</p>
          <div class="actions">
            <button class="tdg-btn" data-close>取消</button>
            <button class="tdg-btn tdg-btn-primary" id="confirm">确认重命名</button>
          </div>
        </div>`;

      this._input = this.shadowRoot.querySelector('#newId');
      this._err = this.shadowRoot.querySelector('#err');
      this._impact = this.shadowRoot.querySelector('#impact');
      this.shadowRoot.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => this.close()));
      this.shadowRoot.querySelector('#confirm').addEventListener('click', () => this._confirm());
      this._input.addEventListener('keydown', (e) => { if (e.key === 'Enter') this._confirm(); });
      this._input.addEventListener('input', () => { this._err.textContent = ''; this._renderImpact(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this._open) this.close(); });
      document.addEventListener('tdg:rename', (e) => this.open(e.detail && e.detail.id));
    }

    open(id) {
      const token = TDG.store.state.data.tokens.find((t) => t.id === id);
      if (!token) { TDG.toast('未找到令牌：' + id, 'error'); return; }
      this._oldId = id;
      this._open = true;
      this.setAttribute('open', '');
      this._input.value = id;
      this._err.textContent = '';
      this._renderImpact();
      setTimeout(() => { this._input.focus(); this._input.select(); }, 30);
    }

    close() {
      this._open = false;
      this.removeAttribute('open');
    }

    _impactCounts() {
      const an = TDG.store.getAnalysis();
      const occs = an.graph.occurrences.filter((o) => o.to === this._oldId);
      const byScope = {};
      for (const o of occs) byScope[o.scope] = (byScope[o.scope] || 0) + 1;
      const usageCount = (TDG.store.state.data.usages || []).filter((u) => u.token === this._oldId).length;
      const overrideKeyCount = TDG.store.state.data.themes
        .filter((t) => t.overrides && Object.prototype.hasOwnProperty.call(t.overrides, this._oldId)).length;
      return { occs: occs.length, byScope, usageCount, overrideKeyCount };
    }

    _renderImpact() {
      const c = this._impactCounts();
      const scopeLabel = (s) => s === 'base' ? '基础定义' : (TDG.store.state.data.themes.find((t) => t.id === s) || {}).label || s;
      const scopeRows = Object.entries(c.byScope).map(([s, n]) =>
        `<div class="impact-row"><span class="k">引用位置 · ${util.escapeHtml(scopeLabel(s))}</span><span class="v">${n} 处</span></div>`).join('');
      this._impact.innerHTML = `
        <div class="impact-row"><span class="k">指向该令牌的引用总数</span><span class="v">${c.occs} 处</span></div>
        ${scopeRows}
        <div class="impact-row"><span class="k">主题覆盖键（同步迁移）</span><span class="v">${c.overrideKeyCount} 个主题</span></div>
        <div class="impact-row"><span class="k">静态资源使用记录 / CSS 变量</span><span class="v">${c.usageCount} 条</span></div>`;
    }

    _confirm() {
      const next = this._input.value;
      try {
        const report = TDG.store.renameToken(this._oldId, next);
        const synced = report.total + report.usages;
        const remaining = TDG.store.getAnalysis().brokenRefs.length;
        TDG.toast(`已重命名为「${report.newId}」，同步 ${synced} 处引用${remaining ? `；待修复清单仍有 ${remaining} 个断链` : '，无遗留引用'}`, 'success');
        this.close();
      } catch (err) {
        this._err.textContent = err.message;
      }
    }
  }

  customElements.define('rename-dialog', RenameDialog);
})(typeof window !== 'undefined' ? window : globalThis);
