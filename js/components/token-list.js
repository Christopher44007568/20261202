(function (root) {
  'use strict';
  const TDG = root.TDG;
  const util = TDG.util;

  class TokenList extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
    }

    connectedCallback() {
      this._render();
      TDG.store.subscribe((e) => {
        if (e.kind === 'ui' && e.query !== undefined) return; // input handled below
        this._render();
      });
    }

    focusSearch() {
      const input = this.shadowRoot.querySelector('#search');
      if (input) input.focus();
    }

    _swatch(token, result) {
      if (token.category === 'color' && result && result.ok && util.isColorString(result.final)) {
        return `<span class="swatch color-swatch" style="background:${util.escapeHtml(result.final)}" title="${util.escapeHtml(result.final)}"></span>`;
      }
      if (token.category === 'spacing' && result && result.ok) {
        const px = parseFloat(result.final) || 0;
        const w = util.clamp(6 + Math.log2(Math.max(1, px)) * 7, 8, 30);
        return `<span class="swatch spacing-swatch"><span class="bar" style="width:${w}px"></span></span>`;
      }
      if (token.category === 'font') {
        return '<span class="swatch font-swatch">Aa</span>';
      }
      return '<span class="swatch alias-swatch"><svg viewBox="0 0 16 16" width="13" height="13"><path d="M8 2l6 6-6 6-6-6z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></span>';
    }

    _statusIcons(id, an) {
      const icons = [];
      if (an.cycleInfo.cyclicNodeIds.includes(id)) icons.push('<span class="st st-cycle" title="处于循环引用">⟳</span>');
      if (an.unused.includes(id)) icons.push('<span class="st st-unused" title="未被任何令牌或静态资源引用">○</span>');
      if (an.conflictTokenIds.has(id)) icons.push('<span class="st st-conflict" title="存在主题覆盖冲突">!</span>');
      return icons.join('');
    }

    _render() {
      const store = TDG.store;
      const state = store.state;
      const an = store.getAnalysis();
      const resMap = store.getResolutions();
      const categories = state.data.categories;

      // Preserve search focus + caret across the innerHTML rebuild.
      const oldInput = this.shadowRoot.querySelector('#search');
      const searchFocused = !!oldInput &&
        (this.shadowRoot.activeElement === oldInput || document.activeElement === oldInput);
      const caret = oldInput && typeof oldInput.selectionStart === 'number' ? oldInput.selectionStart : null;

      const counts = { all: state.data.tokens.length };
      for (const t of state.data.tokens) counts[t.category] = (counts[t.category] || 0) + 1;

      const q = state.query.trim().toLowerCase();
      const rows = state.data.tokens.filter((t) => {
        if (state.categoryFilter !== 'all' && t.category !== state.categoryFilter) return false;
        if (!q) return true;
        const r = resMap.get(t.id);
        const hay = [t.id, t.desc || '', t.category, r && r.final ? r.final : ''].join(' ').toLowerCase();
        return hay.includes(q);
      });

      const chips = ['all', 'color', 'spacing', 'font', 'alias'].map((c) => {
        const label = c === 'all' ? '全部' : categories[c].label;
        const active = state.categoryFilter === c ? 'is-active' : '';
        return `<button type="button" class="chip ${active}" data-cat="${c}">${label}<span class="chip-count">${counts[c] || 0}</span></button>`;
      }).join('');

      const listHtml = rows.length ? rows.map((t) => {
        const r = resMap.get(t.id);
        const valueText = r && r.ok ? r.final : (r && r.error ? (r.error.code === 'cycle' ? '循环引用' : '断链') : '—');
        const selected = state.selectedId === t.id ? 'is-selected' : '';
        return `
          <div class="token-row ${selected}" data-id="${util.escapeHtml(t.id)}" role="button" tabindex="0"
               title="${util.escapeHtml(t.id)}${t.desc ? ' · ' + util.escapeHtml(t.desc) : ''}（双击重命名）">
            ${this._swatch(t, r)}
            <div class="row-main">
              <div class="row-id">${util.escapeHtml(util.truncateMono(t.id, 30))}</div>
              <div class="row-val">${util.escapeHtml(util.truncateMono(valueText, 34))}</div>
            </div>
            <div class="row-status">${this._statusIcons(t.id, an)}</div>
          </div>`;
      }).join('') : `<div class="tdg-empty">没有匹配的令牌<br/><button class="tdg-btn tdg-btn-ghost" id="clearFilter">清除筛选</button></div>`;

      this.shadowRoot.innerHTML = `
        <style>
          ${TDG.sharedCss}
          :host { display: flex; flex-direction: column; height: 100%; min-height: 0; }
          .list-head { padding: 14px 14px 10px; border-bottom: 1px solid #e2e8f0; flex: none; }
          .search-wrap { position: relative; }
          .search-wrap svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: #94a3b8; pointer-events: none; }
          #search { padding-left: 32px; }
          .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
          .chip {
            display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px;
            border-radius: 999px; border: 1px solid #e2e8f0; background: #fff; color: #64748b;
            font-size: 12px; font-weight: 600; cursor: pointer; transition: all .14s;
          }
          .chip:hover { border-color: #cbd5e1; color: #1e293b; }
          .chip.is-active { background: #1e293b; border-color: #1e293b; color: #fff; }
          .chip-count { font-size: 10.5px; opacity: .75; font-family: ui-monospace, monospace; }
          .list-meta { padding: 8px 14px; font-size: 11.5px; color: #94a3b8; border-bottom: 1px solid #f1f5f9; flex: none; display:flex; justify-content: space-between; }
          .token-list { flex: 1; min-height: 0; overflow-y: auto; padding: 6px 8px 12px; }
          .token-row {
            display: flex; align-items: center; gap: 10px; padding: 8px 9px; border-radius: 10px;
            cursor: pointer; border: 1px solid transparent; transition: background .12s, border-color .12s;
          }
          .token-row:hover { background: #f6f8fc; }
          .token-row.is-selected { background: #eef2ff; border-color: #c7d2fe; }
          .swatch { flex: none; width: 30px; height: 30px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
          .color-swatch { border: 1px solid rgba(15,23,42,.14); box-shadow: inset 0 0 0 1px rgba(255,255,255,.25); }
          .spacing-swatch { background: #e0f2fe; }
          .spacing-swatch .bar { height: 6px; border-radius: 3px; background: #0284c7; }
          .font-swatch { background: #f3e8ff; color: #6d28d9; font-weight: 800; font-size: 13px; font-family: Georgia, serif; }
          .alias-swatch { background: #fef3c7; color: #b45309; }
          .row-main { min-width: 0; flex: 1; }
          .row-id { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 11.5px; font-weight: 700; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .row-val { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 10.5px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
          .row-status { flex: none; display: flex; gap: 3px; align-items: center; }
          .st { width: 16px; height: 16px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 800; }
          .st-cycle { background: #fee2e2; color: #dc2626; font-size: 12px; }
          .st-unused { background: #f1f5f9; color: #94a3b8; border: 1px dashed #cbd5e1; }
          .st-conflict { background: #fef3c7; color: #b45309; }
        </style>
        <div class="list-head">
          <div class="search-wrap">
            <svg width="14" height="14" viewBox="0 0 16 16"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 11l3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            <input id="search" class="tdg-input" type="search" placeholder="搜索 ID / 描述 / 解析值（/）" value="${util.escapeHtml(state.query)}" />
          </div>
          <div class="chips">${chips}</div>
        </div>
        <div class="list-meta"><span>共 ${rows.length} 个令牌</span><span>当前主题：${util.escapeHtml(store.state.data.themes.find((t) => t.id === state.themeId).label)}</span></div>
        <div class="token-list tdg-scroll" id="rows">${listHtml}</div>`;

      const input = this.shadowRoot.querySelector('#search');
      input.addEventListener('input', () => TDG.store.setQuery(input.value));
      this.shadowRoot.querySelectorAll('.chip').forEach((chip) => {
        chip.addEventListener('click', () => TDG.store.setCategoryFilter(chip.dataset.cat));
      });
      const clear = this.shadowRoot.querySelector('#clearFilter');
      if (clear) clear.addEventListener('click', () => { TDG.store.setQuery(''); TDG.store.setCategoryFilter('all'); });
      const rowsEl = this.shadowRoot.querySelector('#rows');
      rowsEl.addEventListener('click', (e) => {
        const row = e.target.closest('.token-row');
        if (row) TDG.store.select(row.dataset.id);
      });
      rowsEl.addEventListener('dblclick', (e) => {
        const row = e.target.closest('.token-row');
        if (row) document.dispatchEvent(new CustomEvent('tdg:rename', { detail: { id: row.dataset.id } }));
      });
      rowsEl.addEventListener('keydown', (e) => {
        const row = e.target.closest('.token-row');
        if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); TDG.store.select(row.dataset.id); }
      });
      // Keep focus while re-rendering after typing.
      if (document.activeElement === input || this.shadowRoot.activeElement === input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
      if (state.selectedId) {
        const sel = this.shadowRoot.querySelector('.token-row.is-selected');
        if (sel) sel.scrollIntoView({ block: 'nearest' });
      }
      if (searchFocused) {
        input.focus();
        if (caret != null) { try { input.setSelectionRange(caret, caret); } catch (err) { /* noop */ } }
      }
    }
  }

  customElements.define('token-list', TokenList);
})(typeof window !== 'undefined' ? window : globalThis);
