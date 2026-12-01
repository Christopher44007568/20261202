(function (root) {
  'use strict';
  const TDG = root.TDG;

  const ICONS = {
    sun: '<svg viewBox="0 0 16 16" width="15" height="15"><circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 1.5v1.8M8 12.7v1.8M1.5 8h1.8M12.7 8h1.8M3.1 3.1l1.3 1.3M11.6 11.6l1.3 1.3M12.9 3.1l-1.3 1.3M4.4 11.6l-1.3 1.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    moon: '<svg viewBox="0 0 16 16" width="15" height="15"><path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    contrast: '<svg viewBox="0 0 16 16" width="15" height="15"><circle cx="8" cy="8" r="6.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 1.6a6.4 6.4 0 0 1 0 12.8z" fill="currentColor"/></svg>'
  };

  class ThemeSwitcher extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
    }

    connectedCallback() {
      this._render();
      TDG.store.subscribe((e) => { if (e.kind === 'theme' || e.kind === 'data' || e.kind === 'reset') this._render(); });
    }

    _render() {
      const themes = TDG.store.state.data.themes;
      const current = TDG.store.state.themeId;
      const buttons = themes.map((t) => `
        <button type="button" class="theme-btn ${t.id === current ? 'is-active' : ''}" data-theme="${TDG.util.escapeHtml(t.id)}"
          role="radio" aria-checked="${t.id === current}" title="切换到${TDG.util.escapeHtml(t.label)}主题（仅更新解析值与冲突状态）">
          <span class="ico">${ICONS[t.icon] || ICONS.contrast}</span>
          <span>${TDG.util.escapeHtml(t.label)}</span>
        </button>`).join('');
      this.shadowRoot.innerHTML = `
        <style>
          ${TDG.sharedCss}
          :host { display: inline-flex; }
          .switcher {
            display: inline-flex; gap: 2px; padding: 3px;
            background: #f1f5f9; border: 1px solid var(--border, #e2e8f0);
            border-radius: 10px;
          }
          .theme-btn {
            display: inline-flex; align-items: center; gap: 6px;
            height: 28px; padding: 0 11px; border: 0; border-radius: 7px;
            background: transparent; color: #64748b; font-size: 12.5px; font-weight: 600;
            cursor: pointer; transition: all .15s;
          }
          .theme-btn .ico { display: inline-flex; }
          .theme-btn:hover { color: #1e293b; }
          .theme-btn.is-active {
            background: #fff; color: #4f46e5;
            box-shadow: 0 1px 3px rgba(15,23,42,.14);
          }
          @media (max-width: 720px) { .theme-btn span:last-child { display: none; } .theme-btn { padding: 0 8px; } }
        </style>
        <div class="switcher" role="radiogroup" aria-label="令牌主题">${buttons}</div>`;
      this.shadowRoot.querySelectorAll('.theme-btn').forEach((btn) => {
        btn.addEventListener('click', () => TDG.store.setTheme(btn.dataset.theme));
      });
    }
  }

  customElements.define('theme-switcher', ThemeSwitcher);
})(typeof window !== 'undefined' ? window : globalThis);
