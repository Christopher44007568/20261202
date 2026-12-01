// SVG constraint graph: node dragging, port-drag edge creation and
// highlighted conflict paths.
const NODE_W = 132;
const NODE_H = 56;
const EDGE_COLORS = {
  exclusive: '#dc2626',
  share: '#059669',
  mutex: '#7c3aed',
};
const EDGE_LABELS = { exclusive: '独占', share: '共享', mutex: '互斥' };

function centerOf(node) {
  return { x: node.x, y: node.y };
}

export class GraphView extends HTMLElement {
  static observedAttributes = ['connect-kind'];

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.state = null;
    this.analysis = null;
    this.selection = { type: null, id: null };
    this.connectKind = 'exclusive';
    this.drag = null;
  }

  connectedCallback() {
    this.render();
  }

  setData(state, analysis, selection) {
    this.state = state;
    this.analysis = analysis;
    this.selection = selection || { type: null, id: null };
    this.render();
  }

  highlightPath(path) {
    this.highlightedPath = path;
    this.render();
  }

  emit(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  highlightedSets() {
    const nodeIds = new Set();
    const edgeIds = new Set();
    const addPath = (path) => {
      if (!path) return;
      path.nodes.forEach((id) => nodeIds.add(id));
      path.edges.forEach((id) => edgeIds.add(id));
    };
    addPath(this.highlightedPath);
    if (this.selection.type === 'conflict') {
      const conflict = this.analysis?.conflicts.find((item) => item.id === this.selection.id);
      addPath(conflict?.path);
    }
    return { nodeIds, edgeIds };
  }

  render() {
    if (!this.state) return;
    const { nodeIds: hotNodes, edgeIds: hotEdges } = this.highlightedSets();
    const nodesById = new Map(this.state.nodes.map((node) => [node.id, node]));
    const conflictEdges = new Set(
      this.analysis.conflicts.flatMap((conflict) => conflict.path.edges),
    );

    const edgesSvg = this.state.edges.map((edge) => this.edgeMarkup(
      edge,
      nodesById,
      hotEdges.has(edge.id),
      conflictEdges.has(edge.id),
    )).join('');
    const nodesSvg = this.state.nodes.map((node) => this.nodeMarkup(node, hotNodes.has(node.id))).join('');
    const pending = this.drag?.type === 'connect'
      ? `<line class="pending-line" x1="${this.drag.start.x}" y1="${this.drag.start.y}"
         x2="${this.drag.current.x}" y2="${this.drag.current.y}"></line>`
      : '';

    this.shadowRoot.innerHTML = `
      <style>${this.styles()}</style>
      <svg id="canvas" viewBox="0 0 960 560" preserveAspectRatio="xMidYMid meet">
        <defs>
          <marker id="arrow" markerWidth="9" markerHeight="9" refX="8" refY="4"
            orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L9,4 L0,8 z" fill="#94a3b8"></path>
          </marker>
        </defs>
        <g id="edges">${edgesSvg}</g>
        ${pending}
        <g id="nodes">${nodesSvg}</g>
      </svg>
    `;
    this.bindSvg();
  }

  edgeMarkup(edge, nodesById, hot, inConflict) {
    const source = nodesById.get(edge.source);
    const target = nodesById.get(edge.target);
    if (!source || !target) return '';
    const a = centerOf(source);
    const b = centerOf(target);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const color = EDGE_COLORS[edge.kind];
    const classes = ['edge'];
    if (hot) classes.push('hot');
    if (inConflict && !hot) classes.push('conflict');
    return `
      <g class="${classes.join(' ')}" data-edge-id="${edge.id}">
        <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"
          stroke="${color}" data-edge-line="${edge.id}"></line>
        <g class="edge-label" data-edge-line="${edge.id}"
          transform="translate(${mx},${my})">
          <rect rx="5" width="40" height="18" x="-20" y="-9"
            fill="${color}"></rect>
          <text text-anchor="middle" dominant-baseline="central" y="0.5">
            ${EDGE_LABELS[edge.kind]}
          </text>
        </g>
      </g>`;
  }

  nodeMarkup(node, hot) {
    const selected = this.selection.type === 'node' && this.selection.id === node.id;
    const classes = ['node', node.kind, selected ? 'selected' : '', hot ? 'hot' : '']
      .filter(Boolean).join(' ');
    if (node.kind === 'resource') {
      return `
        <g class="${classes}" transform="translate(${node.x},${node.y})"
          data-node-id="${node.id}">
          <rect x="-${NODE_W / 2}" y="-${NODE_H / 2}" width="${NODE_W}"
            height="${NODE_H}" rx="10"></rect>
          <text class="node-id" text-anchor="middle" y="-6">${node.id}</text>
          <text class="node-name" text-anchor="middle" y="13">${this.esc(node.name)}</text>
          <circle class="port" data-port="${node.id}" r="7"
            cx="${NODE_W / 2}" cy="0"></circle>
        </g>`;
    }
    return `
      <g class="${classes}" transform="translate(${node.x},${node.y})"
        data-node-id="${node.id}">
        <rect x="-${NODE_W / 2}" y="-${NODE_H / 2}" width="${NODE_W}"
          height="${NODE_H}" rx="22"></rect>
        <text class="node-id" text-anchor="middle" y="-6">${node.id}</text>
        <text class="node-name" text-anchor="middle" y="13">${this.esc(node.name)}</text>
        <circle class="port" data-port="${node.id}" r="7"
          cx="${NODE_W / 2}" cy="0"></circle>
      </g>`;
  }

  bindSvg() {
    const svg = this.shadowRoot.getElementById('canvas');
    svg.addEventListener('click', (event) => {
      const edgeId = event.target.dataset?.edgeLine;
      if (edgeId) {
        this.emit('select', { type: 'edge', id: edgeId });
        return;
      }
      const nodeId = event.target.closest('[data-node-id]')?.dataset.nodeId;
      if (nodeId) {
        this.emit('select', { type: 'node', id: nodeId });
        return;
      }
      this.emit('select', { type: null, id: null });
    });

    svg.addEventListener('pointerdown', (event) => {
      const portId = event.target.dataset?.port;
      if (portId) {
        event.preventDefault();
        event.stopPropagation();
        const node = this.state.nodes.find((item) => item.id === portId);
        const point = this.toSvgPoint(svg, event);
        this.drag = {
          type: 'connect',
          sourceId: portId,
          start: { x: node.x, y: node.y },
          current: point,
        };
        svg.setPointerCapture?.(event.pointerId);
        return;
      }
      const nodeId = event.target.closest('[data-node-id]')?.dataset.nodeId;
      if (nodeId) {
        const node = this.state.nodes.find((item) => item.id === nodeId);
        const point = this.toSvgPoint(svg, event);
        this.drag = {
          type: 'move',
          nodeId,
          offsetX: point.x - node.x,
          offsetY: point.y - node.y,
        };
        svg.setPointerCapture?.(event.pointerId);
      }
    });

    svg.addEventListener('pointermove', (event) => {
      if (!this.drag) return;
      const point = this.toSvgPoint(svg, event);
      if (this.drag.type === 'move') {
        this.emit('node-move', {
          id: this.drag.nodeId,
          x: Math.round(point.x - this.drag.offsetX),
          y: Math.round(point.y - this.drag.offsetY),
        });
      } else {
        this.drag.current = point;
        this.render();
      }
    });

    const finish = (event) => {
      if (!this.drag) return;
      if (this.drag.type === 'connect') {
        let target = event.target.closest?.('[data-node-id]')?.dataset.nodeId;
        if (!target) {
          const point = this.toSvgPoint(svg, event);
          const hit = this.state.nodes.find((node) => {
            const dx = Math.abs(point.x - node.x);
            const dy = Math.abs(point.y - node.y);
            return dx <= NODE_W / 2 && dy <= NODE_H / 2;
          });
          target = hit?.id;
        }
        if (target && target !== this.drag.sourceId) {
          this.emit('edge-create', {
            source: this.drag.sourceId,
            target,
            kind: this.connectKind,
          });
        }
      }
      this.drag = null;
      this.render();
    };
    svg.addEventListener('pointerup', finish);
    svg.addEventListener('pointercancel', finish);
  }

  toSvgPoint(svg, event) {
    const rect = svg.getBoundingClientRect();
    const viewBox = svg.viewBox.baseVal;
    return {
      x: ((event.clientX - rect.left) / rect.width) * viewBox.width,
      y: ((event.clientY - rect.top) / rect.height) * viewBox.height,
    };
  }

  esc(value) {
    return String(value).replace(/[&<>]/g, (ch) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]
    ));
  }

  styles() {
    return `
      svg { background:
        linear-gradient(#eef2f8 1px, transparent 1px) 0 0 / 40px 40px,
        linear-gradient(90deg, #eef2f8 1px, transparent 1px) 0 0 / 40px 40px,
        #fbfcfe; }
      .edge line { stroke-width: 2.5; cursor: pointer; }
      .edge.conflict line { stroke-dasharray: 8 5; opacity: 0.75; }
      .edge.hot line { stroke-width: 4.5; filter: drop-shadow(0 0 4px rgba(220,38,38,0.6)); }
      .edge-label text { fill: #fff; font-size: 11px; pointer-events: none; }
      .edge-label rect { opacity: 0.92; }
      .pending-line { stroke: #475569; stroke-width: 2; stroke-dasharray: 5 4; }
      .node rect { stroke-width: 2; cursor: grab; }
      .node.task rect { fill: var(--task-fill, #e0eaff); stroke: var(--task-stroke, #2563eb); }
      .node.resource rect { fill: var(--resource-fill, #fef3c7);
        stroke: var(--resource-stroke, #b45309); }
      .node.selected rect { stroke-width: 3.5;
        filter: drop-shadow(0 0 5px rgba(37,99,235,0.55)); }
      .node.hot rect { stroke: var(--danger, #dc2626); stroke-width: 4; }
      .node-id { font-size: 12px; font-weight: 700; fill: #334155; pointer-events: none; }
      .node-name { font-size: 11px; fill: #475569; pointer-events: none; }
      .port { fill: #fff; stroke: #334155; stroke-width: 2; cursor: crosshair; }
      .port:hover { fill: #fca5a5; }
    `;
  }
}

customElements.define('rcg-graph-view', GraphView);
