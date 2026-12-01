(function (root) {
  'use strict';
  const TDG = root.TDG;
  const util = TDG.util;

  class IssuePanel extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
    }

    connectedCallback() {
      this._render();
      this._focusKey = null;
      TDG.store.subscribe((e) => {
        if (e && e.kind === 'focus-issue') this._focusKey = e.key;
        this._render();
      });
      this.shadowRoot.addEventListener('click', (e) => this._onClick(e));
      this.shadowRoot.addEventListener('change', (e) => this._onChange(e));
    }

    highlight(key) {
      TDG.store.highlightIssue(key);
    }

    _suggestions(refId, sourceId) {
      const tokens = TDG.store.state.data.tokens;
      const lastSeg = refId.split('.').pop();
      const prefix = refId.split('.').slice(0, -1).join('.');
      let domain = 'unknown';
      try { domain = TDG.resolver.baseDomain(TDG.store.state.data, sourceId); } catch (err) { domain = 'unknown'; }
      const scored = tokens.map((t) => {
        let score = 0;
        if (t.id === refId) score -= 100;
        if (t.id.endsWith('.' + lastSeg)) score += 10;
        if (prefix && t.id.startsWith(prefix)) score += 6;
        if (t.id.toLowerCase().includes(lastSeg.toLowerCase())) score += 2;
        const source = tokens.find((x) => x.id === sourceId);
        if (source && t.category === source.category) score += 3;
        if (domain === 'color' && t.category === 'color') score += 8;
        if (domain === 'spacing' && t.category === 'spacing') score += 8;
        if (domain === 'font' && t.category === 'font') score += 8;
        return { t, score };
      }).sort((a, b) => b.score - a.score);
      return scored.slice(0, 8);
    }

    _onClick(e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'select-token') {
        TDG.store.select(btn.dataset.id);
        TDG.store.setRightTab('detail');
      } else if (action === 'center-token') {
        TDG.store.select(btn.dataset.id);
        document.dispatchEvent(new CustomEvent('tdg:center', { detail: { id: btn.dataset.id } }));
      } else if (action === 'relink') {
        const key = btn.dataset.key;
        const occ = TDG.store.getAnalysis().brokenRefs.find((o) => o.key === key);
        const select = this.shadowRoot.querySelector('select[data-fix-for="' + key + '"]');
        const target = select ? select.value : null;
        try {
          TDG.store.fixBrokenRef(occ, 'relink', target);
          TDG.toast('引用已重新指向「' + target + '」', 'success');
        } catch (err) { TDG.toast(err.message, 'error'); }
      } else if (action === 'remove-placeholder') {
        const key = btn.dataset.key;
        const occ = TDG.store.getAnalysis().brokenRefs.find((o) => o.key === key);
        try {
          TDG.store.fixBrokenRef(occ, 'remove');
          TDG.toast('已移除悬空占位引用', 'success');
        } catch (err) { TDG.toast(err.message, 'error'); }
      } else if (action === 'dismiss') {
        TDG.store.dismissBroken(btn.dataset.key);
      } else if (action === 'scroll-section') {
        const el = this.shadowRoot.querySelector('#sec-' + btn.dataset.section);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    _onChange(e) {
      if (e.target.matches('select[data-fix-for]')) {
        // no-op; apply button reads current value
      }
    }

    _render() {
      const store = TDG.store;
      const an = store.getAnalysis();
      const dismissed = store.state.dismissedBroken;
      const brokenVisible = an.brokenRefs.filter((b) => !dismissed.has(b.key));
      const total = an.cycleInfo.cycles.length + an.unused.length + an.conflicts.length + brokenVisible.length;
      if (!this.shadowRoot.querySelector('style')) {
        this.shadowRoot.innerHTML = `<style>${STYLES}</style><div class="panel-scroll tdg-scroll" id="scroll">${this._summary(an, brokenVisible.length, total)}${this._cycles(an)}${this._unused(an)}${this._conflicts(an)}${this._broken(brokenVisible)}</div>`;
      } else {
        const scroll = this.shadowRoot.querySelector('#scroll');
        scroll.innerHTML = `${this._summary(an, brokenVisible.length, total)}${this._cycles(an)}${this._unused(an)}${this._conflicts(an)}${this._broken(brokenVisible)}`;
      }
      this._highlight();
    }

    _highlight() {
      const key = this._focusKey;
      if (!key) return;
      this._focusKey = null;
      const el = Array.from(this.shadowRoot.querySelectorAll('[data-key]'))
        .find((node) => node.dataset.key === key);
      if (el) {
        el.classList.add('flash');
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => el.classList.remove('flash'), 2400);
      }
    }

    _summary(an, brokenVisible, total) {
      const cards = [
        { cls: 'c-cycle', sec: 'cycles', num: an.cycleInfo.cycles.length, label: '循环引用' },
        { cls: 'c-unused', sec: 'unused', num: an.unused.length, label: '未使用令牌' },
        { cls: 'c-conflict', sec: 'conflicts', num: an.conflicts.length, label: '覆盖冲突' },
        { cls: 'c-broken', sec: 'broken', num: brokenVisible, label: '待修复断链' }
      ];
      const html = cards.map((c) => `
        <div class="sum-card ${c.cls} ${c.num === 0 ? 'is-zero' : ''}" data-action="scroll-section" data-section="${c.sec}" title="跳转到${c.label}">
          <div class="sum-num">${c.num}</div><div class="sum-label">${c.label}</div>
        </div>`).join('');
      const good = total === 0 ? `
        <div class="all-good">
          <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" fill="#f0fdf4" stroke="#86efac" stroke-width="2"/><path d="M14 25l7 7 14-15" fill="none" stroke="#16a34a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <div class="t">所有检查均通过</div><div class="s">未发现循环、未使用、冲突或断链</div>
        </div>` : '';
      return `<div class="summary-grid">${html}</div>${good}`;
    }

    _cycles(an) {
      if (!an.cycleInfo.cycles.length) return '';
      const cards = an.cycleInfo.cycles.map((cycle, i) => `
        <div class="card-item" data-key="cycle-${i}">
          <div class="item-title">循环 #${i + 1} · 长度 ${cycle.length}</div>
          <div class="item-msg">依赖沿下列令牌首尾相接，链上所有令牌在对应主题下均无法得到最终值：</div>
          <div class="chip-row">${cycle.nodes.map((id, idx) => `
            <span class="id-chip cycle" data-action="select-token" data-id="${util.escapeHtml(id)}">${util.escapeHtml(id)} →</span>
            ${idx === cycle.nodes.length - 1 ? '<span class="id-chip missing">↺ 回到起点</span>' : ''}
          `).join('')}</div>
          <div style="margin-top:8px"><button class="mini-btn" data-action="center-token" data-id="${util.escapeHtml(cycle.nodes[0])}">在图中定位</button></div>
        </div>`).join('');
      return `<section class="section" id="sec-cycles">
        <div class="sec-head"><span class="sec-title">⟳ 循环引用</span><span class="sec-count">${an.cycleInfo.cycles.length} 组 / ${an.cycleInfo.cyclicNodeIds.length} 节点</span></div>
        <p class="sec-desc">环路上的边在 SVG 图中以红色高亮，节点带红色描边。</p>${cards}</section>`;
    }

    _unused(an) {
      if (!an.unused.length) return '';
      const rows = an.unused.map((id) => {
        const token = TDG.store.state.data.tokens.find((t) => t.id === id);
        const cat = token ? token.category : 'alias';
        return `<div class="row-item" data-action="select-token" data-id="${util.escapeHtml(id)}">
          <span class="tdg-badge ${TDG.categoryBadgeClass(cat)}">${TDG.categoryLabel(cat)}</span>
          <span class="id">${util.escapeHtml(id)}</span>
          <button class="mini-btn" data-action="center-token" data-id="${util.escapeHtml(id)}">定位</button>
        </div>`;
      }).join('');
      return `<section class="section" id="sec-unused">
        <div class="sec-head"><span class="sec-title">○ 未使用令牌</span><span class="sec-count">${an.unused.length}</span></div>
        <p class="sec-desc">没有任何令牌引用它们，也没有静态资源使用记录；图中以虚线描边标记。</p>${rows}</section>`;
    }

    _kindPill(kind) {
      const cls = { color: 'kind-color', spacing: 'kind-spacing', length: 'kind-spacing', number: 'kind-number', weight: 'kind-number', font: 'kind-font', text: 'kind-font', error: 'kind-error' }[kind] || 'kind-number';
      const label = kind === 'length' ? 'length' : kind;
      return `<span class="kind-pill ${cls}">${util.escapeHtml(label)}</span>`;
    }

    _conflicts(an) {
      if (!an.conflicts.length) return '';
      const themeLabel = (id) => (TDG.store.state.data.themes.find((t) => t.id === id) || {}).label || id;
      const cards = an.conflicts.map((c) => {
        const token = TDG.store.state.data.tokens.find((t) => t.id === c.tokenId);
        const themeLines = TDG.store.state.data.themes.map((th) => {
          const snap = c.themeSnapshot[th.id];
          if (!snap) return '';
          const val = snap.ok ? util.truncateMono(snap.final, 26) : (snap.error === 'cycle' ? '循环无法解析' : '断链无法解析');
          return `<div class="theme-line">
            <span class="theme-tag">${util.escapeHtml(th.label)}</span>
            ${this._kindPill(snap.kind)}
            <span class="val-text" title="${util.escapeHtml(snap.final || '')}">${util.escapeHtml(val)}</span>
          </div>`;
        }).join('');
        const msgs = c.items.map((i) => `<div class="item-msg">• ${util.escapeHtml(i.message)}</div>`).join('');
        return `<div class="card-item" data-key="conflict-${c.tokenId}">
          <div class="item-title">${util.escapeHtml(c.tokenId)}
            <span class="tdg-badge ${TDG.categoryBadgeClass(token ? token.category : 'alias')}" style="margin-left:8px">${token ? TDG.categoryLabel(token.category) : '?'}</span>
          </div>
          ${themeLines}${msgs}
          <div style="margin-top:8px; display:flex; gap:6px">
            <button class="mini-btn" data-action="select-token" data-id="${util.escapeHtml(c.tokenId)}">查看详情</button>
            <button class="mini-btn" data-action="center-token" data-id="${util.escapeHtml(c.tokenId)}">在图中定位</button>
          </div>
        </div>`;
      }).join('');
      return `<section class="section" id="sec-conflicts">
        <div class="sec-head"><span class="sec-title">⚠ 跨主题覆盖冲突</span><span class="sec-count">${an.conflicts.length} 个令牌</span></div>
        <p class="sec-desc">覆盖值断链、类型域不兼容，或同一令牌在不同主题下落入不同值类型域。切换主题可在详情中查看同步更新的解析值。</p>${cards}</section>`;
    }

    _broken(broken) {
      if (!broken.length) {
        return `<section class="section" id="sec-broken">
          <div class="sec-head"><span class="sec-title">🔧 待修复引用</span><span class="sec-count">0</span></div>
          <div class="card-item" style="color:#16a34a; font-size:12.5px; font-weight:600">没有悬空引用，重命名产生的引用也已全部同步。</div>
        </section>`;
      }
      const cards = broken.map((occ) => {
        const suggestions = this._suggestions(occ.to, occ.from);
        const options = suggestions.map((s, i) =>
          `<option value="${util.escapeHtml(s.t.id)}" ${i === 0 ? 'selected' : ''}>${i < 3 ? '★ ' : ''}${util.escapeHtml(s.t.id)}（${TDG.categoryLabel(s.t.category)}）</option>`).join('');
        const scopeLabel = occ.scope === 'base' ? '基础定义' : ((TDG.store.state.data.themes.find((t) => t.id === occ.scope) || {}).label || occ.scope + ' 主题');
        return `<div class="card-item" data-key="${util.escapeHtml(occ.key)}">
          <div class="item-title">
            <span data-action="select-token" data-id="${util.escapeHtml(occ.from)}" style="cursor:pointer">${util.escapeHtml(occ.from)}</span>
            <span class="broken-arrow"> → </span>
            <span style="color:#dc2626">${util.escapeHtml(occ.to)}</span>
          </div>
          <div class="item-msg">位置：${util.escapeHtml(scopeLabel)} · ${occ.structured ? '结构化引用 {ref}' : '复合模板内联引用 ' + util.escapeHtml(occ.raw)}</div>
          <div class="fix-row">
            <select data-fix-for="${util.escapeHtml(occ.key)}" aria-label="选择替代令牌">${options}</select>
            <div class="fix-actions">
              <button class="tdg-btn tdg-btn-primary" style="height:30px" data-action="relink" data-key="${util.escapeHtml(occ.key)}">重新指向</button>
              ${occ.structured ? '' : `<button class="tdg-btn" style="height:30px" data-action="remove-placeholder" data-key="${util.escapeHtml(occ.key)}">移除占位</button>`}
              <button class="tdg-btn tdg-btn-ghost" style="height:30px" data-action="dismiss" data-key="${util.escapeHtml(occ.key)}" title="本次会话忽略">忽略</button>
            </div>
          </div>
        </div>`;
      }).join('');
      return `<section class="section" id="sec-broken">
        <div class="sec-head"><span class="sec-title">🔧 待修复引用</span><span class="sec-count">${broken.length}</span></div>
        <p class="sec-desc">引用目标不存在（重命名不会产生此类问题；此处为数据中预置的断链）。选择候选令牌后重新指向，或移除内联占位。</p>${cards}</section>`;
    }
  }

  const STYLES = `
    ${TDG.sharedCss}
    :host { display: flex; flex-direction: column; min-height: 0; flex: 1; }
    .panel-scroll { flex: 1; min-height: 0; padding: 12px 14px 18px; }
    .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .sum-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 6px; text-align: center; cursor: pointer; background: #fff; transition: border-color .15s, transform .05s; }
    .sum-card:hover { border-color: #94a3b8; }
    .sum-card:active { transform: scale(.97); }
    .sum-num { font-size: 20px; font-weight: 800; line-height: 1.1; font-family: ui-monospace, monospace; }
    .sum-label { font-size: 11px; color: #64748b; margin-top: 3px; font-weight: 600; }
    .sum-card.c-cycle .sum-num { color: #dc2626; }
    .sum-card.c-unused .sum-num { color: #64748b; }
    .sum-card.c-conflict .sum-num { color: #d97706; }
    .sum-card.c-broken .sum-num { color: #dc2626; }
    .sum-card.is-zero .sum-num { color: #16a34a !important; }
    .section { margin-bottom: 18px; scroll-margin-top: 8px; }
    .sec-head { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; }
    .sec-title { font-size: 13.5px; font-weight: 800; color: #1e293b; display: flex; align-items: center; gap: 7px; }
    .sec-count { font-size: 11px; font-weight: 700; background: #f1f5f9; color: #475569; border-radius: 999px; padding: 0 8px; line-height: 1.8; }
    .sec-desc { font-size: 11.5px; color: #94a3b8; margin: -4px 0 8px; }
    .card-item { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin-bottom: 8px; background: #fff; }
    .card-item.flash { animation: flash 1.2s ease 2; border-color: #6366f1; box-shadow: 0 0 0 3px rgba(99,102,241,.18); }
    @keyframes flash { 0%,100% { box-shadow: 0 0 0 0 rgba(99,102,241,0); } 50% { box-shadow: 0 0 0 4px rgba(99,102,241,.22); } }
    .item-title { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; font-weight: 700; color: #1e293b; word-break: break-all; }
    .item-msg { font-size: 12px; color: #475569; margin-top: 4px; line-height: 1.55; }
    .chip-row { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
    .id-chip { font-family: ui-monospace, monospace; font-size: 11px; padding: 2px 8px; border-radius: 6px; background: #f1f5f9; color: #334155; cursor: pointer; border: 1px solid transparent; }
    .id-chip:hover { background: #e0e7ff; color: #4338ca; }
    .id-chip.cycle { background: #fee2e2; color: #b91c1c; }
    .id-chip.missing { background: #fef2f2; color: #dc2626; border: 1px dashed #fca5a5; }
    .row-item { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 9px; cursor: pointer; border: 1px solid transparent; }
    .row-item:hover { background: #f6f8fc; border-color: #e2e8f0; }
    .row-item .id { font-family: ui-monospace, monospace; font-size: 12px; font-weight: 600; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mini-btn { border: 1px solid #e2e8f0; background: #fff; border-radius: 7px; font-size: 11.5px; font-weight: 700; color: #4f46e5; padding: 3px 9px; cursor: pointer; flex: none; }
    .mini-btn:hover { background: #eef2ff; border-color: #c7d2fe; }
    .theme-line { display: flex; align-items: center; gap: 8px; margin-top: 7px; font-size: 11.5px; flex-wrap: wrap; }
    .theme-tag { font-weight: 800; color: #334155; min-width: 52px; }
    .kind-pill { font-size: 10.5px; font-weight: 800; padding: 1px 7px; border-radius: 999px; font-family: ui-monospace, monospace; }
    .kind-color { background: #eef2ff; color: #4f46e5; }
    .kind-spacing { background: #e0f2fe; color: #0369a1; }
    .kind-number { background: #f1f5f9; color: #475569; }
    .kind-font { background: #f3e8ff; color: #6d28d9; }
    .kind-error { background: #fef2f2; color: #dc2626; }
    .val-text { font-family: ui-monospace, monospace; color: #64748b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 220px; }
    .fix-row { display: flex; gap: 7px; align-items: center; margin-top: 9px; flex-wrap: wrap; }
    .fix-row select { flex: 1; min-width: 150px; height: 30px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12px; font-family: ui-monospace, monospace; background: #fff; padding: 0 6px; }
    .fix-actions { display: flex; gap: 6px; }
    .broken-arrow { color: #dc2626; font-weight: 800; }
    .all-good { text-align: center; padding: 30px 10px; color: #16a34a; }
    .all-good svg { width: 46px; height: 46px; }
    .all-good .t { font-size: 14px; font-weight: 800; margin-top: 8px; }
    .all-good .s { font-size: 12px; color: #64748b; margin-top: 3px; }
  `;

  customElements.define('issue-panel', IssuePanel);
})(typeof window !== 'undefined' ? window : globalThis);
