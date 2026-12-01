import { LitElement, css, html, nothing } from 'lit';
import { NODE_TYPE_LABELS } from '../evac/model.js';
import { arrowPoints, edgeEndpoints, NODE_RADIUS } from './geometry.js';

export class GraphCanvas extends LitElement {
  static properties = {
    graph: { type: Object },
    selectedNodeId: { type: String },
    selectedEdgeId: { type: String },
    planner: { type: Object },
    connectSourceId: { type: String },
    stale: { type: Boolean },
  };

  static styles = css`
    :host {
      display: block;
      position: relative;
      overflow: hidden;
      background: #0c111c;
      border: 1px solid var(--border);
      border-radius: 12px;
      height: 100%;
      min-height: 480px;
    }
    svg {
      width: 100%;
      height: 100%;
      display: block;
      cursor: grab;
      touch-action: none;
    }
    svg.panning {
      cursor: grabbing;
    }
    .node {
      cursor: pointer;
    }
    .node-shape {
      stroke: #cdd8ee;
      stroke-width: 2;
      transition: stroke-width 0.12s;
    }
    .node.selected .node-shape {
      stroke: var(--accent);
      stroke-width: 4;
    }
    .node.connect-source .node-shape {
      stroke: var(--warn);
      stroke-width: 4;
      stroke-dasharray: 6 4;
    }
    .node-label {
      fill: var(--text);
      font-size: 12px;
      text-anchor: middle;
      pointer-events: none;
      font-weight: 600;
    }
    .node-sub {
      fill: var(--muted);
      font-size: 10px;
      text-anchor: middle;
      pointer-events: none;
    }
    .edge-line {
      stroke: #6b7a99;
      stroke-width: 2.5;
      cursor: pointer;
    }
    .edge-line.selected {
      stroke: var(--accent);
      stroke-width: 4;
    }
    .edge-hit {
      stroke: transparent;
      stroke-width: 16;
      cursor: pointer;
    }
    .edge-arrow {
      fill: #6b7a99;
      pointer-events: none;
    }
    .edge-label-bg {
      fill: var(--panel-2);
      stroke: var(--border);
      rx: 6;
    }
    .edge-label {
      fill: var(--text);
      font-size: 11px;
      text-anchor: middle;
      pointer-events: none;
    }
    .path-ok {
      stroke: var(--ok);
    }
    .path-warn {
      stroke: var(--warn);
    }
    .path-stale {
      stroke: var(--stale);
      stroke-dasharray: 8 6;
    }
    .bottleneck {
      stroke: var(--danger);
    }
    .hint {
      position: absolute;
      left: 12px;
      bottom: 12px;
      background: rgba(24, 32, 49, 0.92);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 12px;
      color: var(--muted);
      max-width: 70%;
    }
  `;

  constructor() {
    super();
    this.graph = { nodes: [], edges: [] };
    this.planner = null;
    this.selectedNodeId = null;
    this.selectedEdgeId = null;
    this.connectSourceId = null;
    this.stale = false;
    this._view = { x: 0, y: 0, scale: 1 };
    this._drag = null;
  }

  get _svg() {
    return this.renderRoot.querySelector('svg');
  }

  _toSvgPoint(event) {
    const rect = this._svg.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - this._view.x) / this._view.scale,
      y: (event.clientY - rect.top - this._view.y) / this._view.scale,
    };
  }

  _emit(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  _onBackgroundPointerDown(event) {
    if (event.target.closest('.node') || event.target.closest('.edge-hit')) return;
    this._drag = {
      kind: 'pan',
      startX: event.clientX,
      startY: event.clientY,
      viewX: this._view.x,
      viewY: this._view.y,
    };
    this._svg.classList.add('panning');
    this._svg.setPointerCapture(event.pointerId);
  }

  _onNodePointerDown(event, node) {
    event.stopPropagation();
    this._svg.setPointerCapture(event.pointerId);
    this._drag = {
      kind: 'node',
      nodeId: node.id,
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      originX: node.x,
      originY: node.y,
    };
  }

  _onPointerMove(event) {
    if (!this._drag) return;
    if (this._drag.kind === 'pan') {
      this._view = {
        ...this._view,
        x: this._drag.viewX + (event.clientX - this._drag.startX),
        y: this._drag.viewY + (event.clientY - this._drag.startY),
      };
      this.requestUpdate();
      return;
    }
    const dx = (event.clientX - this._drag.startX) / this._view.scale;
    const dy = (event.clientY - this._drag.startY) / this._view.scale;
    if (Math.abs(event.clientX - this._drag.startX) > 3) this._drag.moved = true;
    this._emit('node-move', {
      nodeId: this._drag.nodeId,
      x: this._drag.originX + dx,
      y: this._drag.originY + dy,
      committed: false,
    });
  }

  _onPointerUp(event) {
    if (!this._drag) return;
    if (this._drag.kind === 'node') {
      if (this._drag.moved) {
        this._emit('node-move', { nodeId: this._drag.nodeId, committed: true });
      } else {
        this._emit('node-select', { nodeId: this._drag.nodeId });
      }
    } else if (this._drag.kind === 'pan') {
      const moved =
        Math.abs(event.clientX - this._drag.startX) > 4 ||
        Math.abs(event.clientY - this._drag.startY) > 4;
      if (!moved) this._emit('background-select', {});
    }
    this._drag = null;
    this._svg?.classList.remove('panning');
  }

  _onWheel(event) {
    event.preventDefault();
    const rect = this._svg.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    const scale = Math.min(2.5, Math.max(0.4, this._view.scale * factor));
    const ratio = scale / this._view.scale;
    this._view = {
      scale,
      x: mouseX - (mouseX - this._view.x) * ratio,
      y: mouseY - (mouseY - this._view.y) * ratio,
    };
    this.requestUpdate();
  }

  resetView() {
    this._view = { x: 0, y: 0, scale: 1 };
    this.requestUpdate();
  }

  _pathEdgeSet() {
    const result = this.planner?.result;
    if (!result || !result.edgeIds) return new Set();
    return new Set(result.edgeIds);
  }

  _pathNodeSet() {
    const result = this.planner?.result;
    if (!result || !result.nodeIds) return new Set();
    return new Set(result.nodeIds);
  }

  _edgeClass(edge) {
    const pathEdges = this._pathEdgeSet();
    if (!pathEdges.has(edge.id)) return '';
    const result = this.planner.result;
    const bottleneck = new Set(result.bottleneckEdgeIds || []);
    if (this.stale) return 'path-stale';
    if (bottleneck.has(edge.id)) return 'bottleneck';
    if (result.status === 'ok') return 'path-ok';
    if (result.status === 'capacity_insufficient') return 'path-warn';
    return 'path-stale';
  }

  _renderEdge(edge) {
    const from = this.graph.nodes.find((node) => node.id === edge.from);
    const to = this.graph.nodes.find((node) => node.id === edge.to);
    if (!from || !to) return nothing;
    const ep = edgeEndpoints(from, to);
    const selected = this.selectedEdgeId === edge.id;
    const pathClass = this._edgeClass(edge);
    return html`
      <g data-edge-id=${edge.id}>
        <line
          class="edge-hit"
          x1=${ep.x1}
          y1=${ep.y1}
          x2=${ep.x2}
          y2=${ep.y2}
          @click=${(event) => {
            event.stopPropagation();
            this._emit('edge-select', { edgeId: edge.id });
          }}
        ></line>
        <line
          class="edge-line ${selected ? 'selected' : ''} ${pathClass}"
          x1=${ep.x1}
          y1=${ep.y1}
          x2=${ep.x2}
          y2=${ep.y2}
        ></line>
        ${edge.directed
          ? html`<polygon class="edge-arrow ${pathClass}" points=${arrowPoints(from, to)}></polygon>`
          : nothing}
        <rect
          class="edge-label-bg"
          x=${ep.midX - 34}
          y=${ep.midY - 11}
          width="68"
          height="20"
          rx="6"
        ></rect>
        <text class="edge-label" x=${ep.midX} y=${ep.midY + 3}>
          ${edge.directed ? '→ ' : '⇄ '}容${edge.capacity}
        </text>
      </g>
    `;
  }

  _nodeColor(node) {
    if (this._pathNodeSet().has(node.id) && !this.stale) {
      const status = this.planner?.result?.status;
      if (status === 'ok') return 'var(--ok)';
      if (status === 'capacity_insufficient') return 'var(--warn)';
    }
    return {
      room: '#35548c',
      corridor: '#4a5d3a',
      stair: '#6b4a8c',
      exit: '#8c4a3a',
    }[node.type];
  }

  _renderNodeShape(node) {
    const fill = this._nodeColor(node);
    if (node.type === 'exit') {
      return html`<circle class="node-shape" cx=${node.x} cy=${node.y} r=${NODE_RADIUS} fill=${fill}></circle>`;
    }
    if (node.type === 'stair') {
      const r = NODE_RADIUS;
      const points = `${node.x},${node.y - r} ${node.x + r},${node.y} ${node.x},${
        node.y + r
      } ${node.x - r},${node.y}`;
      return html`<polygon class="node-shape" points=${points} fill=${fill}></polygon>`;
    }
    return html`
      <rect
        class="node-shape"
        x=${node.x - NODE_RADIUS}
        y=${node.y - NODE_RADIUS}
        width=${NODE_RADIUS * 2}
        height=${NODE_RADIUS * 2}
        rx="8"
        fill=${fill}
      ></rect>
    `;
  }

  _renderNode(node) {
    const selected = this.selectedNodeId === node.id;
    const connectSource = this.connectSourceId === node.id;
    return html`
      <g
        class="node ${selected ? 'selected' : ''} ${connectSource ? 'connect-source' : ''}"
        transform="translate(0,0)"
        @pointerdown=${(event) => this._onNodePointerDown(event, node)}
      >
        ${this._renderNodeShape(node)}
        <text class="node-label" x=${node.x} y=${node.y + (node.type === 'exit' ? 2 : 1)}>
          ${node.label}
        </text>
        <text class="node-sub" x=${node.x} y=${node.y + 15}>
          ${NODE_TYPE_LABELS[node.type]}${node.type === 'room' ? ` · ${node.occupants}人` : ''}
        </text>
      </g>
    `;
  }

  render() {
    const transform = `translate(${this._view.x} ${this._view.y}) scale(${this._view.scale})`;
    return html`
      <svg
        @pointerdown=${this._onBackgroundPointerDown}
        @pointermove=${this._onPointerMove}
        @pointerup=${this._onPointerUp}
        @wheel=${this._onWheel}
      >
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1a2336" stroke-width="1"></path>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)"></rect>
        <g transform=${transform}>
          ${this.graph.edges.map((edge) => this._renderEdge(edge))}
          ${this.graph.nodes.map((node) => this._renderNode(node))}
        </g>
      </svg>
      <div class="hint">
        滚轮缩放 · 空白处拖拽平移 · 节点可拖动 · 点击节点/路径查看属性
        ${this.connectSourceId
          ? html` · <b style="color:var(--warn)">连线模式：再点一个节点完成连接，点空白取消</b>`
          : ''}
      </div>
    `;
  }
}

customElements.define('graph-canvas', GraphCanvas);
