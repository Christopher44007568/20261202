(function (root) {
  'use strict';
  const TDG = root.TDG;
  const util = TDG.util;

  class TokenDetail extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
    }

    connectedCallback() {
      this._render();
      TDG.store.subscribe(() => this._render());
      this.shadowRoot.addEventListener('click', (e) => this._onClick(e));
    }

    _onClick(e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      if (action === 'select-token') TDG.store.select(id);
      else if (action === 'rename') document.dispatchEvent(new CustomEvent('tdg:rename', { detail: { id } }));
      else if (action === 'center') document.dispatchEvent(new CustomEvent('tdg:center', { detail: { id } }));
      else if (action === 'copy') this._copy(btn.dataset.text || '');
      else if (action === 'goto-issues') TDG.store.highlightIssue(btn.dataset.key || '');
      else if (action === 'goto-conflict') TDG.store.highlightIssue('conflict-' + id);
    }

    async _copy(text) {
      try { await navigator.clipboard.writeText(text); TDG.toast('已复制：' + util.truncateMono(text, 40), 'success'); }
      catch (err) { TDG.toast('复制失败', 'error'); }
    }

    _render() {
      const store = TDG.store;
      const id = store.state.selectedId;
      if (!id) {
        this.shadowRoot.innerHTML = `<style>${STYLES}</style>
          <div class="tdg-empty" style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; height:100%">
            <svg viewBox="0 0 64 64"><circle cx="20" cy="32" r="9" fill="#c7d2fe"/><circle cx="46" cy="18" r="7" fill="#bbf7d0"/><circle cx="46" cy="46" r="7" fill="#fde68a"/><path d="M27 28l13-7M27 36l13 7" stroke="#94a3b8" stroke-width="2.4"/></svg>
            <div style="font-size:14px; font-weight:700; color:#475569; margin-top:6px">选择一个令牌查看解析</div>
            <div style="margin-top:4px; max-width:240px">点击 SVG 图中的节点或左侧列表，可查看引用链路、主题解析值与相关问题。双击列表项可重命名。</div>
          </div>`;
        return;
      }
      const token = store.state.data.tokens.find((t) => t.id === id);
      if (!token) {
        this.shadowRoot.innerHTML = `<style>${STYLES}</style><div class="tdg-empty">令牌不存在或已被重命名</div>`;
        return;
      }
      const an = store.getAnalysis();
      const res = store.getResolutions().get(id);
      const theme = store.state.data.themes.find((t) => t.id === store.state.themeId);
      const overridden = Object.prototype.hasOwnProperty.call(theme.overrides || {}, id);
      this.shadowRoot.innerHTML = `<style>${STYLES}</style>
        <div class="detail-scroll tdg-scroll">
          <div class="d-head">
            <div class="d-badges">
              <span class="tdg-badge ${TDG.categoryBadgeClass(token.category)}">${TDG.categoryLabel(token.category)}</span>
              <span class="tdg-badge tdg-badge-muted">${util.escapeHtml(theme.label)}主题${overridden ? ' · 覆盖' : ' · 基础值'}</span>
            </div>
            <div class="d-id-row">
              <h2 class="d-id" title="${util.escapeHtml(id)}">${util.escapeHtml(id)}</h2>
            </div>
            ${token.desc ? `<p class="d-desc">${util.escapeHtml(token.desc)}</p>` : ''}
            <div class="d-actions">
              <button class="tdg-btn tdg-btn-primary" data-action="rename" data-id="${util.escapeHtml(id)}">
                <svg width="13" height="13" viewBox="0 0 16 16"><path d="M11.5 2.5l2 2L5 13l-3 1 1-3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
                重命名
              </button>
              <button class="tdg-btn" data-action="center" data-id="${util.escapeHtml(id)}">图中居中</button>
              <button class="tdg-btn tdg-btn-ghost" data-action="copy" data-text="${util.escapeHtml(id)}">复制 ID</button>
            </div>
          </div>
          ${this._alerts(id, token, an, res)}
          ${this._hero(token, res)}
          ${this._chain(id, res, an)}
          ${this._relations(id, an)}
          ${this._usages(id)}
        </div>`;
    }

    _hero(token, res) {
      if (!res || !res.ok) {
        const code = res && res.error ? res.error.code : 'unknown';
        let msg = '该令牌在当前主题下无法解析';
        if (code === 'cycle') msg = '检测到循环引用，解析在此中断';
        if (code === 'missing-token') msg = '引用的目标令牌不存在：' + (res.error.refId || '');
        return `<div class="hero hero-error">
          <svg width="22" height="22" viewBox="0 0 16 16" style="flex:none"><circle cx="8" cy="8" r="6.5" fill="none" stroke="#dc2626" stroke-width="1.6"/><path d="M8 4.5v4M8 11h.01" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round"/></svg>
          <div><div class="hero-title">解析失败</div><div class="hero-sub">${util.escapeHtml(msg)}</div></div>
        </div>`;
      }
      const value = res.final;
      let visual = '';
      if (token.category === 'color' && util.isColorString(value)) {
        visual = `<div class="hero-swatch" style="background:${util.escapeHtml(value)}"></div>`;
      } else if (token.category === 'spacing') {
        const px = parseFloat(value) || 0;
        const pct = util.clamp((Math.log2(Math.max(1, px)) / Math.log2(64)) * 100, 6, 100);
        visual = `<div class="hero-ruler"><div class="ruler-track"><div class="ruler-fill" style="width:${pct}%"></div></div><span class="ruler-label">${util.escapeHtml(value)}</span></div>`;
      } else if (token.category === 'font') {
        let style = '';
        const id = token.id;
        if (id.startsWith('font.family')) style = `font-family:${value};`;
        else if (id.startsWith('font.size')) style = `font-size:${value};`;
        else if (id.startsWith('font.weight')) style = `font-weight:${value};`;
        else if (id.startsWith('font.line')) style = `line-height:${value};`;
        else style = `font:${value};`;
        visual = `<div class="hero-font" style="${util.escapeHtml(style)}">设计令牌 Ag 123</div>`;
      } else {
        visual = `<div class="hero-alias">${util.isColorString(value) ? `<span class="mini-swatch" style="background:${util.escapeHtml(value)}"></span>` : ''}<span class="alias-arrow">⇒</span></div>`;
      }
      return `<div class="hero">
        ${visual}
        <div class="hero-value-wrap">
          <div class="hero-label">最终解析值 · ${util.escapeHtml(TDG.store.state.data.themes.find((t) => t.id === TDG.store.state.themeId).label)}</div>
          <div class="hero-value tdg-mono" title="${util.escapeHtml(value)}">${util.escapeHtml(value)}</div>
        </div>
        <button class="tdg-btn tdg-btn-ghost copy-value" data-action="copy" data-text="${util.escapeHtml(value)}" title="复制解析值">
          <svg width="14" height="14" viewBox="0 0 16 16"><rect x="5" y="5" width="9" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 11V3a1 1 0 0 1 1-1h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </button>
      </div>`;
    }
    _alerts(id, token, an, res) {
      let html = '';
      if (an.cycleInfo.cyclicNodeIds.includes(id)) {
        const cycle = an.cycleInfo.cycles.find((c) => c.nodes.includes(id));
        const members = cycle ? cycle.nodes : [id];
        html += `<div class="alert alert-cycle">
          <svg width="18" height="18" viewBox="0 0 16 16" style="flex:none;margin-top:1px"><path d="M13 8a5 5 0 1 1-1.46-3.54M13 2v3h-3" fill="none" stroke="#dc2626" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <div class="a-body"><div class="a-title">该令牌处于循环引用中</div>
          <div>环路：${members.map((m) => `<span class="id-chip" data-action="select-token" data-id="${util.escapeHtml(m)}" style="font-family:ui-monospace,monospace;font-size:10.5px;background:#fee2e2;color:#b91c1c;padding:1px 6px;border-radius:5px;cursor:pointer">${util.escapeHtml(m)}</span>`).join(' → ')}</div></div>
        </div>`;
      }
      const brokenHere = an.brokenRefs.filter((b) => b.from === id);
      for (const b of brokenHere) {
        html += `<div class="alert alert-broken">
          <svg width="18" height="18" viewBox="0 0 16 16" style="flex:none;margin-top:1px"><circle cx="8" cy="8" r="6.5" fill="none" stroke="#dc2626" stroke-width="1.6"/><path d="M8 4.5v4M8 11h.01" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round"/></svg>
          <div class="a-body"><div class="a-title">存在悬空引用：${util.escapeHtml(b.to)}</div>
          <div>位置：${b.scope === 'base' ? '基础定义' : (TDG.store.state.data.themes.find((t) => t.id === b.scope) || {}).label + ' 主题覆盖'}</div>
          <button class="tdg-btn tdg-btn-danger" style="height:26px;font-size:12px" data-action="goto-issues" data-key="${util.escapeHtml(b.key)}">前往待修复清单</button></div>
        </div>`;
      }
      if (an.conflictTokenIds.has(id)) {
        const group = an.conflicts.find((c) => c.tokenId === id);
        const msgs = group ? group.items.slice(0, 3).map((i) => `<div>• ${util.escapeHtml(i.message)}</div>`).join('') : '';
        html += `<div class="alert alert-conflict">
          <svg width="18" height="18" viewBox="0 0 16 16" style="flex:none;margin-top:1px"><path d="M8 2l6.5 11.5h-13z" fill="none" stroke="#d97706" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6.5v3M8 11h.01" stroke="#d97706" stroke-width="1.7" stroke-linecap="round"/></svg>
          <div class="a-body"><div class="a-title">存在跨主题覆盖冲突</div>${msgs}
          <button class="tdg-btn" style="height:26px;font-size:12px" data-action="goto-conflict" data-id="${util.escapeHtml(id)}">查看冲突详情</button></div>
        </div>`;
      }
      if (an.unused.includes(id)) {
        html += `<div class="alert alert-unused">
          <svg width="18" height="18" viewBox="0 0 16 16" style="flex:none;margin-top:1px"><circle cx="8" cy="8" r="6.5" fill="none" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="3 2"/></svg>
          <div class="a-body"><div class="a-title">未使用令牌</div><div>没有任何令牌引用它，也没有静态资源使用记录；可考虑重命名复用或清理。</div></div>
        </div>`;
      }
      return html;
    }

    _chain(id, res, an) {
      const resMap = TDG.store.getResolutions();
      const chainIds = [];
      for (const cid of (res && res.chain) || []) if (!chainIds.includes(cid)) chainIds.push(cid);
      if (res && !res.ok && res.error && res.error.refId && !chainIds.includes(res.error.refId)) {
        chainIds.push(res.error.refId);
      }
      if (!chainIds.length) chainIds.push(id);
      const steps = chainIds.map((cid) => {
        const r = resMap.get(cid);
        const missing = !TDG.store.state.data.tokens.some((t) => t.id === cid);
        const isErr = missing || (r && !r.ok);
        const val = missing ? '目标令牌不存在' : (r && r.ok ? util.truncateMono(r.final, 46) : (r && r.error ? (r.error.code === 'cycle' ? '循环引用' : '无法解析') : '—'));
        return `<div class="chain-step">
          <span class="chain-dot ${isErr ? 'err' : ''}"></span>
          <div class="chain-body">
            <div class="chain-id" data-action="select-token" data-id="${util.escapeHtml(cid)}">${util.escapeHtml(cid)}</div>
            <div class="chain-val">${util.escapeHtml(val)}</div>
          </div>
        </div>`;
      }).join('');
      return `<div class="sec-title">解析链路</div><div class="chain">${steps}</div>`;
    }

    _scopeTags(edge) {
      const themeLabel = (s) => s === 'base' ? '基础' : ((TDG.store.state.data.themes.find((t) => t.id === s) || {}).label || s);
      return edge.scopes.map((s) => `<span class="scope-tag ${s.scope === 'base' ? 'base' : ''}">${util.escapeHtml(themeLabel(s.scope))}</span>`).join('');
    }

    _relations(id, an) {
      const resMap = TDG.store.getResolutions();
      const outgoing = an.graph.edges.filter((e) => e.from === id).sort((a, b) => a.to < b.to ? -1 : 1);
      const incoming = an.graph.edges.filter((e) => e.to === id).sort((a, b) => a.from < b.from ? -1 : 1);
      const outRows = outgoing.length ? outgoing.map((e) => {
        const ghost = an.graph.nodes.get(e.to) && an.graph.nodes.get(e.to).missing;
        const r = resMap.get(e.to);
        const val = ghost ? '缺失目标' : (r && r.ok ? util.truncateMono(r.final, 22) : '解析失败');
        return `<div class="rel-row" data-action="select-token" data-id="${util.escapeHtml(e.to)}">
          ${this._scopeTags(e)}
          <span class="rel-id" style="${ghost ? 'color:#dc2626' : ''}">${util.escapeHtml(e.to)}</span>
          <span class="rel-val">${util.escapeHtml(val)}</span>
        </div>`;
      }).join('') : '<div class="rel-empty">该令牌不引用其他令牌（叶子字面量）。</div>';
      const inRows = incoming.length ? incoming.map((e) => `
        <div class="rel-row" data-action="select-token" data-id="${util.escapeHtml(e.from)}">
          ${this._scopeTags(e)}
          <span class="rel-id">${util.escapeHtml(e.from)}</span>
          <span class="rel-val">引用本令牌</span>
        </div>`).join('') : '<div class="rel-empty">没有其他令牌引用它。</div>';
      return `<div class="sec-title">引用关系 · 出边 ${outgoing.length} / 入边 ${incoming.length}</div>
        <div class="rel-list" style="margin-bottom:6px">${outRows}</div>
        <div class="rel-list">${inRows}</div>`;
    }

    _usages(id) {
      const usages = (TDG.store.state.data.usages || []).filter((u) => u.token === id);
      if (!usages.length) return '';
      const items = usages.map((u) => `
        <div class="usage-item">
          <div><span class="usage-file">${util.escapeHtml(u.file)}</span><span class="usage-sel">${util.escapeHtml(u.selector)} · ${util.escapeHtml(u.property)}</span></div>
          <div class="usage-snip">${util.escapeHtml(u.snippet)}</div>
        </div>`).join('');
      return `<div class="sec-title">静态资源使用处 · ${usages.length}</div>${items}`;
    }
  }

  const STYLES = `
    ${TDG.sharedCss}
    :host { display: flex; flex-direction: column; min-height: 0; flex: 1; }
    .detail-scroll { flex: 1; min-height: 0; padding: 14px 16px 22px; }
    .d-head { margin-bottom: 12px; }
    .d-badges { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
    .d-id { margin: 0; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 15px; font-weight: 800; word-break: break-all; line-height: 1.4; color: #0f172a; }
    .d-desc { margin: 6px 0 0; font-size: 12.5px; color: #64748b; line-height: 1.6; }
    .d-actions { display: flex; gap: 7px; margin-top: 11px; flex-wrap: wrap; }
    .alert { display: flex; gap: 9px; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; font-size: 12.5px; line-height: 1.55; }
    .alert-cycle { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; }
    .alert-conflict { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; }
    .alert-unused { background: #f8fafc; border: 1px dashed #cbd5e1; color: #64748b; }
    .alert-broken { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; }
    .alert .a-body { flex: 1; min-width: 0; }
    .alert .a-title { font-weight: 800; margin-bottom: 2px; }
    .alert button { margin-top: 6px; }
    .hero { display: flex; align-items: center; gap: 13px; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; background: linear-gradient(180deg,#fbfcfe,#f6f8fc); margin-bottom: 14px; }
    .hero-value-wrap { flex: 1; min-width: 0; }
    .hero-label { font-size: 11px; font-weight: 700; color: #94a3b8; letter-spacing: .04em; margin-bottom: 3px; }
    .hero-value { font-size: 14px; font-weight: 700; color: #1e293b; word-break: break-all; }
    .hero-swatch { width: 52px; height: 52px; border-radius: 12px; border: 1px solid rgba(15,23,42,.15); box-shadow: inset 0 0 0 1px rgba(255,255,255,.3), 0 2px 6px rgba(15,23,42,.12); flex: none; }
    .hero-ruler { flex: none; width: 96px; }
    .ruler-track { height: 10px; border-radius: 5px; background: #e0f2fe; overflow: hidden; border: 1px solid #bae6fd; }
    .ruler-fill { height: 100%; background: linear-gradient(90deg,#0ea5e9,#0369a1); border-radius: 5px; }
    .ruler-label { display: block; font-family: ui-monospace, monospace; font-size: 10.5px; color: #0369a1; margin-top: 3px; font-weight: 700; }
    .hero-font { flex: none; max-width: 150px; font-size: 20px; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-left: 3px solid #7c3aed; padding-left: 10px; }
    .hero-alias { flex: none; display: flex; align-items: center; gap: 6px; color: #d97706; }
    .mini-swatch { width: 26px; height: 26px; border-radius: 7px; border: 1px solid rgba(15,23,42,.15); display: inline-block; }
    .alias-arrow { font-size: 22px; font-weight: 800; }
    .hero-error { display: flex; gap: 10px; align-items: flex-start; background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 13px 14px; margin-bottom: 14px; color: #991b1b; }
    .hero-title { font-weight: 800; font-size: 13.5px; }
    .hero-sub { font-size: 12.5px; margin-top: 2px; word-break: break-all; }
    .sec-title { font-size: 12.5px; font-weight: 800; color: #334155; text-transform: uppercase; letter-spacing: .06em; margin: 16px 0 8px; }
    .chain { display: flex; flex-direction: column; gap: 0; }
    .chain-step { display: flex; align-items: flex-start; gap: 9px; position: relative; padding-bottom: 12px; }
    .chain-step:not(:last-child)::before { content: ''; position: absolute; left: 7px; top: 18px; bottom: 0; width: 2px; background: #e2e8f0; }
    .chain-dot { width: 16px; height: 16px; border-radius: 50%; background: #6366f1; border: 3px solid #e0e7ff; flex: none; margin-top: 2px; z-index: 1; }
    .chain-dot.err { background: #dc2626; border-color: #fecaca; }
    .chain-body { min-width: 0; flex: 1; }
    .chain-id { font-family: ui-monospace, monospace; font-size: 11.5px; font-weight: 700; color: #4338ca; cursor: pointer; word-break: break-all; }
    .chain-id:hover { text-decoration: underline; }
    .chain-val { font-family: ui-monospace, monospace; font-size: 11px; color: #64748b; word-break: break-all; margin-top: 1px; }
    .rel-list { display: flex; flex-direction: column; gap: 5px; }
    .rel-row { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border: 1px solid #eef2f7; border-radius: 9px; background: #fbfcfe; cursor: pointer; }
    .rel-row:hover { background: #eef2ff; border-color: #c7d2fe; }
    .rel-id { font-family: ui-monospace, monospace; font-size: 11.5px; font-weight: 700; color: #1e293b; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rel-val { font-family: ui-monospace, monospace; font-size: 10.5px; color: #64748b; max-width: 130px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .scope-tag { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 5px; background: #f1f5f9; color: #64748b; flex: none; }
    .scope-tag.base { background: #e0e7ff; color: #4338ca; }
    .rel-empty { font-size: 12px; color: #94a3b8; padding: 4px 2px; }
    .usage-item { border: 1px solid #e2e8f0; border-radius: 9px; padding: 9px 11px; margin-bottom: 7px; }
    .usage-file { font-size: 11.5px; font-weight: 700; color: #334155; font-family: ui-monospace, monospace; }
    .usage-sel { font-size: 11px; color: #94a3b8; margin-left: 6px; }
    .usage-snip { margin-top: 5px; background: #0f172a; color: #a5b4fc; border-radius: 7px; padding: 6px 9px; font-family: ui-monospace, monospace; font-size: 10.5px; overflow-x: auto; white-space: nowrap; }
  `;

  customElements.define('token-detail', TokenDetail);
})(typeof window !== 'undefined' ? window : globalThis);
