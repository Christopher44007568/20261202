(function (root) {
  'use strict';
  const TDG = root.TDG;

  class AppToast extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._items = [];
    }

    connectedCallback() {
      this.shadowRoot.innerHTML = `
        <style>
          :host { position: fixed; right: 18px; bottom: 18px; z-index: 200; display: flex; flex-direction: column; gap: 8px; pointer-events: none; }
          .toast {
            pointer-events: auto; min-width: 240px; max-width: 380px;
            display: flex; align-items: flex-start; gap: 9px;
            background: #1e293b; color: #f8fafc; border-radius: 10px;
            padding: 11px 14px; font-size: 13px; line-height: 1.45;
            box-shadow: 0 12px 32px rgba(15,23,42,.32);
            animation: toast-in .22s ease-out;
            border-left: 3px solid #818cf8;
          }
          .toast.success { border-left-color: #34d399; }
          .toast.error { border-left-color: #f87171; }
          .toast.warn { border-left-color: #fbbf24; }
          .toast .icon { flex: none; margin-top: 1px; }
          .toast.leaving { animation: toast-out .25s ease-in forwards; }
          @keyframes toast-in { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
          @keyframes toast-out { to { opacity: 0; transform: translateY(6px); } }
        </style>
        <div class="stack" part="stack"></div>`;
      this._stack = this.shadowRoot.querySelector('.stack');
    }

    push(message, type) {
      if (!this._stack) return;
      const el = document.createElement('div');
      el.className = 'toast ' + (type || 'info');
      const icon = type === 'success'
        ? '<svg class="icon" width="16" height="16" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : type === 'error'
          ? '<svg class="icon" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="none" stroke="#f87171" stroke-width="1.6"/><path d="M8 4.5v4M8 11h.01" stroke="#f87171" stroke-width="1.8" stroke-linecap="round"/></svg>'
          : '<svg class="icon" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="none" stroke="#818cf8" stroke-width="1.6"/><path d="M8 7.5v4M8 4.8h.01" stroke="#818cf8" stroke-width="1.8" stroke-linecap="round"/></svg>';
      el.innerHTML = icon + '<span></span>';
      el.querySelector('span').textContent = message;
      this._stack.appendChild(el);
      const timer = setTimeout(() => {
        el.classList.add('leaving');
        setTimeout(() => el.remove(), 260);
      }, 3200);
      el.addEventListener('click', () => { clearTimeout(timer); el.classList.add('leaving'); setTimeout(() => el.remove(), 260); });
      return el;
    }
  }

  customElements.define('app-toast', AppToast);

  TDG.toast = function (message, type) {
    const host = document.querySelector('app-toast');
    if (host && host.push) host.push(message, type);
    else console.log('[toast]', type || 'info', message);
  };
})(typeof window !== 'undefined' ? window : globalThis);
