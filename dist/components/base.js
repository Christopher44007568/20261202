import { store } from '../store-instance.js';
export class ReactiveElement extends HTMLElement {
    unsubscribe = null;
    connectedCallback() {
        this.unsubscribe = store.subscribe(()=>this.render());
        this.render();
    }
    disconnectedCallback() {
        this.unsubscribe?.();
        this.unsubscribe = null;
    }
    on(selector, eventName, handler) {
        const root = this.querySelector(selector);
        if (!root || root.bound) return;
        root.bound = true;
        root.addEventListener(eventName, (event)=>{
            const target = event.target.closest('[data-action]');
            if (target && root.contains(target)) handler(target, event);
        });
    }
}
export function esc(value) {
    return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
export function formatTime(iso) {
    if (!iso) return '—';
    return iso.replace('T', ' ');
}
export function notify(message, tone = 'info') {
    window.dispatchEvent(new CustomEvent('app-notify', {
        detail: {
            message,
            tone
        }
    }));
}
