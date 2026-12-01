const TOOLBAR_TEMPLATE = `
  <header class="mg-topbar">
    <div class="mg-brand">
      <span class="mg-brand-mark" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
          <circle cx="5" cy="6" r="3" fill="#c7d2fe" />
          <circle cx="5" cy="18" r="3" fill="#c7d2fe" />
          <circle cx="19" cy="12" r="3" fill="#fbbf24" />
          <path d="M7.6 7.2 16.4 11M7.6 16.8 16.4 13" stroke="#e0e7ff" stroke-width="1.8" stroke-linecap="round" />
        </svg>
      </span>
      <div>
        <h1>版本迁移状态图</h1>
        <p>节点 = 数据版本 · 边 = 升级 / 回滚脚本 · 路径规划 · 缺失脚本与精确断点 · 分叉与重复路径（纯本地 Web Components + SVG）</p>
      </div>
    </div>
    <div class="mg-topbar-actions">
      <button type="button" class="mg-btn mg-btn-ghost-dark" data-toolbar-action="add-version">＋<span class="mg-btn-label">新增版本</span></button>
      <button type="button" class="mg-btn mg-btn-ghost-dark" data-toolbar-action="add-script">＋<span class="mg-btn-label">新增脚本</span></button>
      <button type="button" class="mg-btn mg-btn-ghost-dark" data-toolbar-action="import">导入 JSON</button>
      <button type="button" class="mg-btn mg-btn-ghost-dark" data-toolbar-action="export">导出快照</button>
      <button type="button" class="mg-btn" data-toolbar-action="reset" data-reset-button>重置示例</button>
      <input type="file" accept="application/json,.json" data-import-file hidden />
    </div>
  </header>`;

export class AppToolbar extends HTMLElement {
  constructor() {
    super();
    this._model = null;
    this._resetArmed = false;
    this._resetTimer = null;
  }

  set model(model) {
    this._model = model;
  }

  connectedCallback() {
    this.innerHTML = TOOLBAR_TEMPLATE;
    this._fileInput = this.querySelector('[data-import-file]');
    this._resetButton = this.querySelector('[data-reset-button]');
    this.addEventListener('click', (event) => this._onClick(event));
    this._fileInput.addEventListener('change', (event) => this._onImportFile(event));
  }

  _openModal(modal, prefill = null) {
    this.dispatchEvent(new CustomEvent('mg:open-modal', { bubbles: true, composed: true, detail: { modal, prefill } }));
  }

  _onClick(event) {
    const button = event.target.closest('[data-toolbar-action]');
    if (!button || !this.contains(button)) return;
    const action = button.dataset.toolbarAction;
    if (action === 'add-version') this._openModal('version');
    if (action === 'add-script') this._openModal('script');
    if (action === 'import') this._fileInput.click();
    if (action === 'export') this._exportSnapshot();
    if (action === 'reset') this._onReset();
  }

  _onReset() {
    if (!this._resetArmed) {
      this._resetArmed = true;
      this._resetButton.textContent = '确认重置？';
      this._resetButton.classList.add('mg-btn-danger');
      clearTimeout(this._resetTimer);
      this._resetTimer = setTimeout(() => this._disarmReset(), 3000);
      return;
    }
    clearTimeout(this._resetTimer);
    this._disarmReset();
    this._model?.resetSample();
  }

  _disarmReset() {
    this._resetArmed = false;
    if (this._resetButton) {
      this._resetButton.textContent = '重置示例';
      this._resetButton.classList.remove('mg-btn-danger');
    }
  }

  async _onImportFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !this._model) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const result = this._model.loadSnapshot(data);
      if (!result.ok) this._model.toast(`导入失败：${result.error}`, 'danger');
    } catch (error) {
      this._model.toast(`导入失败：JSON 解析错误（${error.message}）`, 'danger');
    }
  }

  _exportSnapshot() {
    if (!this._model) return;
    const snapshot = this._model.exportSnapshot();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `migration-graph-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this._model.toast('快照 JSON 已导出（含版本、脚本与主线）', 'success');
  }
}

customElements.define('app-toolbar', AppToolbar);
