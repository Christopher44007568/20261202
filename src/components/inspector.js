// Property inspector for the selected node or edge.
const EDGE_LABELS = { exclusive: '独占', share: '共享', mutex: 'mutex' };

export class Inspector extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.state = null;
    this.selection = { type: null, id: null };
  }

  setData(state, selection) {
    this.state = state;
    this.selection = selection || { type: null, id: null };
    this.render();
  }

  emit(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  render() {
    let body = '<p class="hint">点击图中的任务、资源或连线进行编辑；从节点右侧圆点拖出可创建约束。</p>';
    if (this.selection.type === 'node') {
      const node = this.state.nodes.find((item) => item.id === this.selection.id);
      body = node ? this.nodeForm(node) : body;
    } else if (this.selection.type === 'edge') {
      const edge = this.state.edges.find((item) => item.id === this.selection.id);
      body = edge ? this.edgeForm(edge) : body;
    }
    this.shadowRoot.innerHTML = `<style>${this.styles()}</style>${body}`;
    this.bind();
  }

  nodeForm(node) {
    if (node.kind === 'resource') {
      return `
        <form id="node-form">
          <h3>${node.id} · 资源</h3>
          <label>名称
            <input name="name" value="${this.esc(node.name)}">
          </label>
          <div class="actions">
            <button type="button" class="danger" data-action="delete-node" data-id="${node.id}">
              删除资源
            </button>
          </div>
        </form>`;
    }
    return `
      <form id="node-form">
        <h3>${node.id} · 任务</h3>
        <label>名称
          <input name="name" value="${this.esc(node.name)}">
        </label>
        <label>释放时间 (release)
          <input name="release" type="number" min="0" step="1" value="${node.release}">
        </label>
        <label>持续时间 (duration)
          <input name="duration" type="number" min="0" step="1" value="${node.duration}">
        </label>
        <label>排程优先级（数字小先执行）
          <input name="priority" type="number" step="1" value="${node.priority}">
        </label>
        <div class="actions">
          <button type="button" class="danger" data-action="delete-node" data-id="${node.id}">
            删除任务
          </button>
        </div>
      </form>`;
  }

  edgeForm(edge) {
    const options = Object.entries(EDGE_LABELS)
      .map(([value, label]) =>
        `<option value="${value}" ${edge.kind === value ? 'selected' : ''}>${label}</option>`)
      .join('');
    return `
      <form id="edge-form">
        <h3>约束 ${edge.id}</h3>
        <p class="hint">${edge.source} ↔ ${edge.target}</p>
        <label>约束类型
          <select name="kind">${options}</select>
        </label>
        <div class="actions">
          <button type="button" class="danger" data-action="delete-edge" data-id="${edge.id}">
            删除约束
          </button>
        </div>
      </form>`;
  }

  bind() {
    const nodeForm = this.shadowRoot.getElementById('node-form');
    if (nodeForm) {
      nodeForm.addEventListener('input', () => {
        const formData = new FormData(nodeForm);
        const patch = { name: formData.get('name') };
        if (nodeForm.elements.release) {
          patch.release = Number(formData.get('release'));
          patch.duration = Number(formData.get('duration'));
          patch.priority = Number(formData.get('priority'));
        }
        this.emit('node-update', { id: this.selection.id, patch });
      });
    }
    const edgeForm = this.shadowRoot.getElementById('edge-form');
    if (edgeForm) {
      edgeForm.addEventListener('change', () => {
        this.emit('edge-update', {
          id: this.selection.id,
          patch: { kind: new FormData(edgeForm).get('kind') },
        });
      });
    }
    this.shadowRoot.querySelectorAll('[data-action]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.action;
        this.emit(action, { id: button.dataset.id });
      });
    });
  }

  esc(value) {
    return String(value).replace(/[&<>"]/g, (ch) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]
    ));
  }

  styles() {
    return `
      :host { display: block; padding: 12px; }
      h3 { margin: 0 0 10px; font-size: 14px; }
      form { display: flex; flex-direction: column; gap: 10px; }
      label { display: flex; flex-direction: column; gap: 4px;
        font-size: 12px; color: #475569; }
      input, select { padding: 6px 8px; border: 1px solid #d8deea;
        border-radius: 6px; font-size: 13px; }
      input:focus, select:focus { outline: 2px solid #bfdbfe; border-color: #2563eb; }
      .actions { display: flex; gap: 8px; margin-top: 6px; }
      button { padding: 6px 10px; border-radius: 6px; border: 1px solid #d8deea;
        background: #fff; cursor: pointer; }
      button.danger { color: #dc2626; border-color: #f3b6b6; }
      .hint { font-size: 12px; color: #6b7280; line-height: 1.6; }
    `;
  }
}

customElements.define('rcg-inspector', Inspector);
