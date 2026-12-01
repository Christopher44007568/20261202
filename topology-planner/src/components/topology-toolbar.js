export class TopologyToolbar extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
                font-family: sans-serif; }
        button, label.button { padding: 7px 14px; border: 1px solid #2563eb;
                border-radius: 6px; background: #2563eb; color: #fff;
                font-size: 13px; cursor: pointer; }
        button.secondary { background: #fff; color: #2563eb; }
        input[type="file"] { display: none; }
        #status { font-size: 12px; color: #475569; margin-left: 8px; }
        #status.ok { color: #16a34a; font-weight: 600; }
        #status.fail { color: #dc2626; font-weight: 600; }
      </style>
      <button id="export">导出 JSON 快照</button>
      <label class="button" for="import-file">导入快照</label>
      <input id="import-file" type="file" accept="application/json,.json" />
      <button id="reload" class="secondary">重新载入样例</button>
      <span id="status"></span>
    `;

    this.shadowRoot.getElementById('export')
      .addEventListener('click', () => this.dispatchEvent(new CustomEvent('export-requested')));
    this.shadowRoot.getElementById('reload')
      .addEventListener('click', () => this.dispatchEvent(new CustomEvent('reload-requested')));
    this.shadowRoot.getElementById('import-file')
      .addEventListener('change', this._onFileSelected.bind(this));
  }

  setStatus(message, kind = '') {
    const status = this.shadowRoot.getElementById('status');
    status.textContent = message;
    status.className = kind;
  }

  async _onFileSelected(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      this.dispatchEvent(new CustomEvent('import-requested', {
        detail: { text, fileName: file.name }
      }));
    } catch (error) {
      this.setStatus(`读取文件失败：${error.message}`, 'fail');
    } finally {
      event.target.value = '';
    }
  }
}
