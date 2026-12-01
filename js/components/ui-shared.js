(function (root) {
  'use strict';
  root.TDG = root.TDG || {};

  // Common styles injected into every component's shadow root.
  root.TDG.sharedCss = `
    :host { display: block; contain: layout style; }
    * { box-sizing: border-box; }
    button { font-family: inherit; }
    .tdg-btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      height: 30px; padding: 0 10px; border-radius: 8px;
      border: 1px solid #cbd5e1; background: #fff; color: #1e293b;
      font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap;
      transition: background .15s, border-color .15s, color .15s;
    }
    .tdg-btn:hover { background: #f6f8fc; border-color: #94a3b8; }
    .tdg-btn-primary { background: #6366f1; border-color: #6366f1; color: #fff; }
    .tdg-btn-primary:hover { background: #4f46e5; border-color: #4f46e5; }
    .tdg-btn-danger { color: #dc2626; border-color: #fecaca; }
    .tdg-btn-danger:hover { background: #fef2f2; }
    .tdg-btn-ghost { border-color: transparent; background: transparent; color: #64748b; }
    .tdg-btn-ghost:hover { background: #f1f5f9; color: #1e293b; }
    .tdg-btn[disabled] { opacity: .5; cursor: not-allowed; }
    .tdg-input {
      width: 100%; height: 32px; padding: 0 10px; border-radius: 8px;
      border: 1px solid #cbd5e1; background: #fff; color: #1e293b;
      font-size: 13px; font-family: inherit; outline: none;
    }
    .tdg-input:focus { border-color: #6366f1; box-shadow: 0 0 0 3px rgba(99,102,241,.15); }
    .tdg-badge {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 700;
      line-height: 1.7; white-space: nowrap;
    }
    .tdg-badge-color { background: #eef2ff; color: #4f46e5; }
    .tdg-badge-spacing { background: #e0f2fe; color: #0369a1; }
    .tdg-badge-font { background: #f3e8ff; color: #6d28d9; }
    .tdg-badge-alias { background: #fef3c7; color: #b45309; }
    .tdg-badge-danger { background: #fef2f2; color: #dc2626; }
    .tdg-badge-warn { background: #fffbeb; color: #b45309; }
    .tdg-badge-ok { background: #f0fdf4; color: #15803d; }
    .tdg-badge-muted { background: #f1f5f9; color: #64748b; }
    .tdg-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .tdg-scroll { overflow-y: auto; scrollbar-width: thin; }
    .tdg-scroll::-webkit-scrollbar { width: 8px; }
    .tdg-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 99px; }
    .tdg-empty { text-align: center; color: #94a3b8; padding: 36px 18px; font-size: 13px; }
    .tdg-empty svg { width: 44px; height: 44px; margin-bottom: 10px; opacity: .55; }
  `;

  TDG.categoryBadgeClass = function (category) {
    return { color: 'tdg-badge-color', spacing: 'tdg-badge-spacing', font: 'tdg-badge-font', alias: 'tdg-badge-alias' }[category] || 'tdg-badge-muted';
  };

  TDG.categoryLabel = function (category) {
    const cat = TDG.store && TDG.store.state.data.categories[category];
    return cat ? cat.label : category;
  };
})(typeof window !== 'undefined' ? window : globalThis);
