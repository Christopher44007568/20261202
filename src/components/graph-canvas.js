import { LitElement, html, css, svg } from 'lit';
import { edgeGeometry, hasReverseEdge, NODE_RADIUS } from '../geometry.js';

/**
 * SVG 运输网络图：
 * - 节点为可拖拽场站，边为带箭头的有向曲线；
 * - 边标签显示容量/里程/限制条件，关闭边灰显虚线；
 * - 支持路径高亮、最小割标记、点击选中边与节点。
 */
export class GraphCanvas extends LitElement {
  static styles = css`
    :host {
      display: block;
      background: #ffffff;
      border: 1px solid #d9dee7;
      border-radius: 10px;
      overflow: hidden;
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      background:
        radial-gradient(circle, #e2e8f0 1px, transparent 1px);
      background-size: 24px 24px;
    }
    .edge-hit {
      stroke: transparent;
      stroke-width: 16px;
      fill: none;
      cursor: pointer;
    }
    .edge-line {
      fill: none;
      stroke: #64748b;
      stroke-width: 2.4px;
      transition: stroke 0.15s ease, stroke-width 0.15s ease;
    }
    .edge-line.closed {
      stroke: #cbd5e1;
      stroke-dasharray: 7 6;
    }
    .edge-line.blocked-constraint {
      stroke: #f59e0b;
      stroke-dasharray: 3 5;
    }
    .edge-line.selected {
      stroke: #2563eb;
      stroke-width: 4px;
    }
    .edge-line.on-path {
      stroke: #16a34a;
      stroke-width: 4.5px;
    }
    .edge-line.cut {
      stroke: #ea580c;
      stroke-width: 4px;
    }
    .edge-label {
      font-size: 11px;
      fill: #334155;
      text-anchor: middle;
      dominant-baseline: middle;
      pointer-events: none;
    }
    .edge-label rect {
      fill: rgba(255, 255, 255, 0.92);
      stroke: #e2e8f0;
      rx: 5px;
    }
    .edge-label.closed {
      fill: #94a3b8;
    }
    .edge-label.on-path rect {
      fill: #f0fdf4;
      stroke: #86efac;
    }
    .edge-label.cut rect {
      fill: #fff7ed;
      stroke: #fdba74;
    }
    .node-circle {
      fill: #ffffff;
      stroke: #2563eb;
      stroke-width: 2.5px;
      cursor: grab;
    }
    .node-circle.source {
      fill: #dbeafe;
      stroke: #1d4ed8;
    }
    .node-circle.target {
      fill: #ffedd5;
      stroke: #ea580c;
    }
    .node-circle.dragging {
      cursor: grabbing;
    }
    .node-name {
      font-size: 12px;
      font-weight: 700;
      fill: #0f172a;
      text-anchor: middle;
      pointer-events: none;
    }
    .node-id {
      font-size: 10px;
      fill: #64748b;
      text-anchor: middle;
      pointer-events: none;
    }
    .legend {
      font-size: 11px;
      fill: #475569;
    }
  `;

  static properties = {
    stations: { type: Array },
    edges: { type: Array },
    constraints: { type: Array },
    sourceId: { type: String },
    targetId: { type: String },
    excludedConstraintIds: { type: Array },
    selectedEdgeId: { type: String },
    highlightedPathEdgeIds: { type: Array },
    cutEdgeIds: { type: Array },
  };

  constructor() {
    super();
    this.stations = [];
    this.edges = [];
    this.constraints = [];
    this.sourceId = '';
    this.targetId = '';
    this.excludedConstraintIds = [];
    this.selectedEdgeId = null;
    this.highlightedPathEdgeIds = [];
    this.cutEdgeIds = [];
    /** @type {{id:string, offsetX:number, offsetY:number}|null} */
    this._drag = null;
  }

  stationMap() {
    return new Map(this.stations.map((station) => [station.id, station]));
  }

  /**
   * 将鼠标坐标换算到 SVG viewBox 坐标系。
   * @param {MouseEvent} event
   */
  toSvgPoint(event) {
    const svgElement = this.renderRoot.querySelector('svg');
    const rect = svgElement.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1040,
      y: ((event.clientY - rect.top) / rect.height) * 600,
    };
  }

  startDrag(event, station) {
    event.stopPropagation();
    const point = this.toSvgPoint(event);
    this._drag = {
      id: station.id,
      offsetX: point.x - station.pos.x,
      offsetY: point.y - station.pos.y,
    };
    try {
      event.target.setPointerCapture?.(event.pointerId);
    } catch {
      // jsdom 等测试环境可能不支持指针捕获，忽略即可。
    }
    this.requestUpdate();
  }

  onPointerMove(event) {
    if (!this._drag) return;
    const point = this.toSvgPoint(event);
    const x = Math.max(NODE_RADIUS, Math.min(1040 - NODE_RADIUS, point.x - this._drag.offsetX));
    const y = Math.max(NODE_RADIUS, Math.min(600 - NODE_RADIUS, point.y - this._drag.offsetY));
    this.dispatchEvent(
      new CustomEvent('node-move', {
        detail: { stationId: this._drag.id, pos: { x: Math.round(x), y: Math.round(y) } },
        bubbles: true,
        composed: true,
      }),
    );
  }

  endDrag() {
    if (this._drag) {
      this._drag = null;
      this.requestUpdate();
    }
  }

  selectEdge(edgeId) {
    this.dispatchEvent(
      new CustomEvent('edge-select', {
        detail: { edgeId: this.selectedEdgeId === edgeId ? null : edgeId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  constraintShortName(constraintId) {
    if (!constraintId) return '';
    return this.constraints.find((item) => item.id === constraintId)?.name ?? '';
  }

  renderEdge(edge, stationById) {
    const fromStation = stationById.get(edge.from);
    const toStation = stationById.get(edge.to);
    if (!fromStation || !toStation) return null;

    const reverse = hasReverseEdge(this.edges, edge)
      ? this.edges.find((item) => item.from === edge.to && item.to === edge.from)
      : null;
    const curved = reverse !== null;
    // 双向边按边 id 排序，id 较小者向左（-1）、较大者向右（+1）弯曲。
    const curveSign = curved ? (edge.id < reverse.id ? -1 : 1) : 1;
    const geometry = edgeGeometry(fromStation.pos, toStation.pos, curved, curveSign);

    const excluded =
      edge.constraintId && this.excludedConstraintIds.includes(edge.constraintId);
    const isOnPath = this.highlightedPathEdgeIds.includes(edge.id);
    const isCut = this.cutEdgeIds.includes(edge.id);
    const isSelected = this.selectedEdgeId === edge.id;

    const lineClasses = [
      'edge-line',
      edge.closed ? 'closed' : '',
      excluded && !edge.closed ? 'blocked-constraint' : '',
      isSelected ? 'selected' : '',
      isOnPath ? 'on-path' : '',
      isCut ? 'cut' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const labelClasses = [
      'edge-label',
      edge.closed || excluded ? 'closed' : '',
      isOnPath ? 'on-path' : '',
      isCut ? 'cut' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const label = `${edge.capacity}/${edge.distance}km${
      edge.constraintId ? ` · ${this.constraintShortName(edge.constraintId)}` : ''
    }`;
    const textWidth = [...label].reduce(
      (total, char) => total + (/[⺀-鿿]/.test(char) ? 12 : 6.6),
      0,
    );
    const labelWidth = Math.max(58, textWidth + 14);

    return svg`
      <g data-edge-id=${edge.id}>
        <path
          class=${lineClasses}
          d=${geometry.path}
          marker-end=${
            edge.closed || excluded
              ? 'url(#arrow-disabled)'
              : isCut
                ? 'url(#arrow-cut)'
                : isOnPath
                  ? 'url(#arrow-path)'
                  : 'url(#arrow-default)'
          }
        ></path>
        <path
          class="edge-hit"
          d=${geometry.path}
          @click=${() => this.selectEdge(edge.id)}
        ></path>
        <g class=${labelClasses} transform=${`translate(${geometry.labelX}, ${geometry.labelY})`}>
          <rect
            x=${-labelWidth / 2}
            y=${-11}
            width=${labelWidth}
            height=${22}
          ></rect>
          <text x="0" y="1">${label}${edge.closed ? '（已关闭）' : ''}</text>
        </g>
      </g>
    `;
  }

  renderNode(station) {
    const roleClass = [
      'node-circle',
      station.id === this.sourceId ? 'source' : '',
      station.id === this.targetId ? 'target' : '',
      this._drag?.id === station.id ? 'dragging' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return svg`
      <g
        transform=${`translate(${station.pos.x}, ${station.pos.y})`}
        @pointerdown=${(event) => this.startDrag(event, station)}
      >
        <circle class=${roleClass} r=${NODE_RADIUS}></circle>
        <text class="node-name" y="-2">${station.name}</text>
        <text class="node-id" y="13">${station.id.toUpperCase()}</text>
      </g>
    `;
  }

  render() {
    const stationById = this.stationMap();
    return svg`
      <svg
        viewBox="0 0 1040 600"
        role="img"
        aria-label="运输路径容量网络图"
        @pointermove=${this.onPointerMove}
        @pointerup=${this.endDrag}
        @pointerleave=${this.endDrag}
      >
        <defs>
          <marker id="arrow-default" viewBox="0 0 10 10" refX="9" refY="5"
            markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b"></path>
          </marker>
          <marker id="arrow-disabled" viewBox="0 0 10 10" refX="9" refY="5"
            markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#cbd5e1"></path>
          </marker>
          <marker id="arrow-path" viewBox="0 0 10 10" refX="9" refY="5"
            markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#16a34a"></path>
          </marker>
          <marker id="arrow-cut" viewBox="0 0 10 10" refX="9" refY="5"
            markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#ea580c"></path>
          </marker>
        </defs>

        <g class="edges">${this.edges.map((edge) => this.renderEdge(edge, stationById))}</g>
        <g class="nodes">${this.stations.map((station) => this.renderNode(station))}</g>

        <g transform="translate(16, 576)">
          <text class="legend">
            蓝色＝起点场站　橙色＝目的场站　绿色高亮＝选中路径
            橙色边＝最小割瓶颈　灰色虚线＝已关闭　黄色虚线＝限制条件被排除
          </text>
        </g>
      </svg>
    `;
  }
}

customElements.define('graph-canvas', GraphCanvas);
