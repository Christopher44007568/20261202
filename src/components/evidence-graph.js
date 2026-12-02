// SVG 证据关系图谱：渲染四类节点与支持/反驳连线，支持拖拽、平移、缩放。

const NODE_META = {
  material: { label: '原始材料', color: '#2563eb' },
  process: { label: '处理步骤', color: '#7c3aed' },
  assertion: { label: '断言', color: '#0891b2' },
  conclusion: { label: '结论', color: '#d97706' },
};

const STATUS_META = {
  supported: { label: '支持', fill: '#16a34a' },
  refuted: { label: '反驳', fill: '#dc2626' },
  contested: { label: '争议', fill: '#d97706' },
  stale: { label: '过期', fill: '#9333ea' },
  unconnected: { label: '无路径', fill: '#64748b' },
};

const WIDTH = 200;
const HEIGHT = 72;

export class EvidenceGraph extends HTMLElement {
  static observedAttributes = ['connecting'];

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.doc = { nodes: [], edges: [] };
    this.statuses = {};
    this.selectedId = null;
    this.selectedEdgeId = null;
    this.connecting = null; // { source, relation }
    this.view = { x: 0, y: 0, scale: 1 };
    this.drag = null;
  }

  connectedCallback() {
    this.render();
    this.bindEvents();
  }

  disconnectedCallback() {
    if (this.escapeHandler) window.removeEventListener('keydown', this.escapeHandler);
  }

  setData({ doc, statuses, selectedId, selectedEdgeId, connecting }) {
    this.doc = doc;
    this.statuses = statuses || {};
    this.selectedId = selectedId || null;
    this.selectedEdgeId = selectedEdgeId || null;
    this.connecting = connecting || null;
    this.render();
  }

  resetView() {
    this.view = { x: 0, y: 0, scale: 1 };
    this.render();
  }

  render() {
    const style = `
      :host { display:block; position:relative; width:100%; height:100%; overflow:hidden; background:#f8fafc; }
      svg { width:100%; height:100%; display:block; cursor:grab; }
      .node rect.body { fill:#fff; stroke-width:2; cursor:move; }
      .node text { pointer-events:none; font-family:system-ui, sans-serif; }
      .node .title { font-size:13px; font-weight:600; fill:#0f172a; }
      .node .type { font-size:11px; fill:#64748b; }
      .node.selected rect.body { stroke-width:3; filter:drop-shadow(0 4px 10px rgba(15,23,42,.25)); }
      .edge { fill:none; stroke-width:2; cursor:pointer; }
      .edge.supports { stroke:#16a34a; }
      .edge.refutes { stroke:#dc2626; stroke-dasharray:7 5; }
      .edge.selected { stroke-width:4; }
      .edge-label rect { fill:#fff; stroke-width:1; }
      .edge-label text { font-size:11px; font-family:system-ui; pointer-events:none; }
      .badge rect { fill:#64748b; }
      .badge text { fill:#fff; font-size:10px; font-weight:700; pointer-events:none; font-family:system-ui; }
      .hint { position:absolute; left:12px; bottom:12px; background:rgba(15,23,42,.85); color:#fff;
        padding:6px 10px; border-radius:6px; font:12px system-ui; display:none; }
      .hint.show { display:block; }
    `;
    this.shadowRoot.innerHTML = `
      <style>${style}</style>
      <svg id="canvas">
        <defs>
          <marker id="arrow-supports" viewBox="0 0 10 10" refX="9" refY="5"
            markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="#16a34a" />
          </marker>
          <marker id="arrow-refutes" viewBox="0 0 10 10" refX="9" refY="5"
            markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="#dc2626" />
          </marker>
        </defs>
        <g id="viewport" transform="translate(${this.view.x},${this.view.y}) scale(${this.view.scale})">
          <g id="edges"></g>
          <g id="nodes"></g>
        </g>
      </svg>
      <div class="hint ${this.connecting ? 'show' : ''}" id="hint">
        点击目标节点完成${this.connecting ? (this.connecting.relation === 'refutes' ? '反驳' : '支持') : ''}连线，按 Esc 取消
      </div>`;
    this.drawEdges();
    this.drawNodes();
  }
}

window.customElements.define('evidence-graph', EvidenceGraph);

Object.assign(EvidenceGraph.prototype, {
  bindEvents() {
    const svg = this.shadowRoot.getElementById('canvas');
    svg.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    svg.addEventListener('pointermove', (event) => this.onPointerMove(event));
    svg.addEventListener('pointerup', (event) => this.onPointerUp(event));
    svg.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
    this.escapeHandler = (event) => {
      if (event.key === 'Escape' && this.connecting) this.emit('connect-cancel');
    };
    window.addEventListener('keydown', this.escapeHandler);
  },

  toWorldPoint(event) {
    const rect = this.shadowRoot.getElementById('canvas').getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - this.view.x) / this.view.scale,
      y: (event.clientY - rect.top - this.view.y) / this.view.scale,
    };
  },

  onPointerDown(event) {
    const nodeElement = event.target.closest('.node');
    const edgeId = event.target.dataset.edgeId;
    if (edgeId) {
      this.emit('edge-select', { edgeId });
      return;
    }
    if (nodeElement) {
      const nodeId = nodeElement.dataset.nodeId;
      if (this.connecting && nodeId !== this.connecting.source) {
        this.emit('connect-target', { target: nodeId });
        return;
      }
      const node = this.doc.nodes.find((item) => item.id === nodeId);
      const point = this.toWorldPoint(event);
      this.drag = { nodeId, offsetX: point.x - node.x, offsetY: point.y - node.y, moved: false };
      this.emit('node-select', { nodeId });
      return;
    }
    this.drag = { pan: true, startX: event.clientX, startY: event.clientY, view: { ...this.view } };
    this.emit('canvas-select');
  },

  onPointerMove(event) {
    if (!this.drag) return;
    if (this.drag.pan) {
      this.view.x = this.drag.view.x + (event.clientX - this.drag.startX);
      this.view.y = this.drag.view.y + (event.clientY - this.drag.startY);
      this.shadowRoot.getElementById('viewport')
        .setAttribute('transform', `translate(${this.view.x},${this.view.y}) scale(${this.view.scale})`);
      return;
    }
    const point = this.toWorldPoint(event);
    this.drag.moved = true;
    const node = this.doc.nodes.find((item) => item.id === this.drag.nodeId);
    node.x = point.x - this.drag.offsetX;
    node.y = point.y - this.drag.offsetY;
    const group = this.shadowRoot.querySelector(`.node[data-node-id="${this.drag.nodeId}"]`);
    if (group) group.setAttribute('transform', `translate(${node.x},${node.y})`);
    this.emit('node-move', {
      nodeId: this.drag.nodeId, x: node.x, y: node.y,
    });
  },

  onPointerUp() {
    if (this.drag && this.drag.moved) this.emit('drag-end');
    this.drag = null;
  },

  onWheel(event) {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.1 : 0.9;
    const next = Math.min(2.5, Math.max(0.3, this.view.scale * factor));
    const rect = this.shadowRoot.getElementById('canvas').getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;
    this.view.x = mouseX - ((mouseX - this.view.x) / this.view.scale) * next;
    this.view.y = mouseY - ((mouseY - this.view.y) / this.view.scale) * next;
    this.view.scale = next;
    this.shadowRoot.getElementById('viewport')
      .setAttribute('transform', `translate(${this.view.x},${this.view.y}) scale(${next})`);
  },

  emit(name, detail = {}) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  },

  nodeCenter(node) {
    return { x: node.x + WIDTH / 2, y: node.y + HEIGHT / 2 };
  },

  drawEdges() {
    const group = this.shadowRoot.getElementById('edges');
    for (const edge of this.doc.edges) {
      const source = this.doc.nodes.find((n) => n.id === edge.source);
      const target = this.doc.nodes.find((n) => n.id === edge.target);
      if (!source || !target) continue;
      const start = this.nodeCenter(source);
      const end = this.nodeCenter(target);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const midX = (start.x + end.x) / 2;
      const midY = (start.y + end.y) / 2 - 24;
      path.setAttribute('d', `M${start.x},${start.y} Q${midX},${midY} ${end.x},${end.y}`);
      path.setAttribute('class', `edge ${edge.relation}${this.selectedEdgeId === edge.id ? ' selected' : ''}`);
      path.setAttribute('marker-end', `url(#arrow-${edge.relation})`);
      path.dataset.edgeId = edge.id;
      group.appendChild(path);

      const labelGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      labelGroup.setAttribute('class', 'edge-label');
      labelGroup.setAttribute('transform', `translate(${midX - 22},${midY - 12})`);
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('width', 44);
      rect.setAttribute('height', 18);
      rect.setAttribute('rx', 9);
      rect.setAttribute('stroke', edge.relation === 'refutes' ? '#dc2626' : '#16a34a');
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', 22);
      text.setAttribute('y', 13);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('fill', edge.relation === 'refutes' ? '#dc2626' : '#16a34a');
      text.textContent = edge.relation === 'refutes' ? '反驳' : '支持';
      labelGroup.append(rect, text);
      labelGroup.dataset.edgeId = edge.id;
      group.appendChild(labelGroup);
    }
  },

  drawNodes() {
    const group = this.shadowRoot.getElementById('nodes');
    for (const node of this.doc.nodes) {
      const meta = NODE_META[node.type];
      const status = this.statuses[node.id];
      const element = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      element.setAttribute('class', `node${this.selectedId === node.id ? ' selected' : ''}`);
      element.setAttribute('transform', `translate(${node.x},${node.y})`);
      element.dataset.nodeId = node.id;

      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('class', 'body');
      rect.setAttribute('width', WIDTH);
      rect.setAttribute('height', HEIGHT);
      rect.setAttribute('rx', 10);
      rect.setAttribute('stroke', meta.color);
      element.appendChild(rect);

      const typeText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      typeText.setAttribute('class', 'type');
      typeText.setAttribute('x', 12);
      typeText.setAttribute('y', 20);
      typeText.textContent = meta.label + (node.type === 'material' ? this.versionSuffix(node) : '');
      element.appendChild(typeText);

      const title = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      title.setAttribute('class', 'title');
      title.setAttribute('x', 12);
      title.setAttribute('y', 46);
      const label = node.title.length > 15 ? `${node.title.slice(0, 14)}…` : node.title;
      title.textContent = label;
      element.appendChild(title);

      if (status && node.type !== 'material') this.appendBadge(element, status.status);
      group.appendChild(element);
    }
  },

  versionSuffix(node) {
    const active = node.versions && node.versions.find((v) => v.id === node.activeVersionId);
    return active ? ` · v${active.index}` : ' · 无版本';
  },

  appendBadge(element, statusKey) {
    const meta = STATUS_META[statusKey];
    if (!meta) return;
    const badge = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    badge.setAttribute('class', 'badge');
    badge.setAttribute('transform', `translate(${WIDTH - 52},-11)`);
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('width', 46);
    rect.setAttribute('height', 20);
    rect.setAttribute('rx', 10);
    rect.setAttribute('fill', meta.fill);
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', 23);
    text.setAttribute('y', 14);
    text.setAttribute('text-anchor', 'middle');
    text.textContent = meta.label;
    badge.append(rect, text);
    element.appendChild(badge);
  },
});

export { NODE_META, STATUS_META, WIDTH, HEIGHT };
