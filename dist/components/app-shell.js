import { store } from '../store-instance.js';
import { createEmptyDatabase } from '../core/store.js';
import './regions-panel.js';
import './lines-panel.js';
import './facilities-panel.js';
import './investigations-panel.js';
import './summary-dashboard.js';
const TABS = [
    {
        id: 'summary',
        label: '汇总与冲突'
    },
    {
        id: 'regions',
        label: '区域'
    },
    {
        id: 'lines',
        label: '线路'
    },
    {
        id: 'facilities',
        label: '设施'
    },
    {
        id: 'investigations',
        label: '调查'
    }
];
export class AppShell extends HTMLElement {
    activeTab = 'summary';
    toastTimer;
    connectedCallback() {
        this.render();
        this.addEventListener('click', (event)=>{
            const target = event.target.closest('[data-action]');
            if (!target || !this.contains(target)) return;
            switch(target.dataset.action){
                case 'tab':
                    this.activeTab = target.dataset.tab;
                    this.render();
                    break;
                case 'export':
                    this.exportData();
                    break;
                case 'import':
                    this.querySelector('#import-file')?.click();
                    break;
                case 'reset':
                    if (window.confirm('确认清空全部本地数据？此操作不可恢复，建议先导出备份。')) {
                        store.replaceDatabase(createEmptyDatabase());
                    }
                    break;
            }
        });
        this.addEventListener('change', (event)=>{
            const input = event.target;
            if (input.id === 'import-file') {
                this.importData(input.files?.[0]);
                input.value = '';
            }
        });
        window.addEventListener('app-notify', (event)=>{
            const { message, tone } = event.detail;
            const toast = this.querySelector('#toast');
            if (!toast) return;
            toast.textContent = message;
            toast.className = `toast show toast-${tone}`;
            window.clearTimeout(this.toastTimer);
            this.toastTimer = window.setTimeout(()=>{
                toast.className = 'toast';
            }, 4200);
        });
    }
    exportData() {
        const blob = new Blob([
            JSON.stringify(store.state, null, 2)
        ], {
            type: 'application/json'
        });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `outage-workspace-${new Date().toISOString().slice(0, 10)}.json`;
        anchor.click();
        URL.revokeObjectURL(url);
    }
    importData(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ()=>{
            try {
                const parsed = JSON.parse(String(reader.result));
                if (!Array.isArray(parsed.regions) || !Array.isArray(parsed.lines)) {
                    throw new Error('缺少 regions / lines 数组');
                }
                store.replaceDatabase({
                    version: 1,
                    regions: parsed.regions,
                    lines: parsed.lines,
                    facilities: parsed.facilities ?? [],
                    investigations: parsed.investigations ?? []
                });
                window.dispatchEvent(new CustomEvent('app-notify', {
                    detail: {
                        message: '本地备份已导入并完成汇总',
                        tone: 'info'
                    }
                }));
            } catch (error) {
                window.dispatchEvent(new CustomEvent('app-notify', {
                    detail: {
                        message: `导入失败：${error.message}`,
                        tone: 'error'
                    }
                }));
            }
        };
        reader.readAsText(file);
    }
    panelTemplate() {
        switch(this.activeTab){
            case 'regions':
                return '<regions-panel></regions-panel>';
            case 'lines':
                return '<lines-panel></lines-panel>';
            case 'facilities':
                return '<facilities-panel></facilities-panel>';
            case 'investigations':
                return '<investigations-panel></investigations-panel>';
            default:
                return '<summary-dashboard></summary-dashboard>';
        }
    }
    render() {
        this.innerHTML = `
      <header class="app-header">
        <div>
          <h1>农村供电中断调查工作区</h1>
          <p class="subtitle">离线录入 · 本地持久化 · 区域汇总 · 冲突追踪</p>
        </div>
        <div class="toolbar">
          <button class="btn" data-action="export">导出备份</button>
          <button class="btn" data-action="import">导入备份</button>
          <button class="btn ghost danger" data-action="reset">清空数据</button>
          <input id="import-file" type="file" accept="application/json" hidden />
        </div>
      </header>
      <nav class="tabs">
        ${TABS.map((tab)=>`
          <button class="tab ${tab.id === this.activeTab ? 'active' : ''}"
            data-action="tab" data-tab="${tab.id}">${tab.label}</button>`).join('')}
      </nav>
      <main class="content">${this.panelTemplate()}</main>
      <div id="toast" class="toast" role="status" aria-live="polite"></div>`;
    }
}
customElements.define('app-shell', AppShell);
