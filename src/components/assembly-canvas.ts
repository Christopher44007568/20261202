import { LitElement, css, html, svg } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { DIRECTION_LABELS, type EditorState, type ToolConflict } from '../model/types';
import { sharedStyles } from './styles';

export const NODE_WIDTH = 168;
export const NODE_HEIGHT = 86;

interface Point {
  x: number;
  y: number;
}

interface GroupBox {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function nodeCenter(node: { x: number; y: number }): Point {
  return { x: node.x + NODE_WIDTH / 2, y: node.y + NODE_HEIGHT / 2 };
}

/** 依赖边从源节点右侧出发、进入目标节点左侧 */
function edgePath(from: Point, to: Point): string {
  const start = { x: from.x + NODE_WIDTH / 2, y: from.y };
  const end = { x: to.x - NODE_WIDTH / 2, y: to.y };
  const dx = Math.max(48, Math.abs(end.x - start.x) / 2);
  return `M ${start.x} ${start.y} C ${start.x + dx} ${start.y}, ${end.x - dx} ${end.y}, ${end.x} ${end.y}`;
}

@customElement('assembly-canvas')
export class AssemblyCanvas extends LitElement {
  static styles = [
    sharedStyles,
    css`
      :host {
        display: block;
        height: 100%;
        min-height: 420px;
      }
      svg {
        width: 100%;
        height: 100%;
        min-height: 420px;
        background:
          radial-gradient(circle, #d3dae8 1px, transparent 1px);
        background-size: 22px 22px;
        border-radius: 10px;
        border: 1px solid var(--line);
      }
      .node-rect {
        fill: #fff;
        stroke: var(--line);
        stroke-width: 1.5;
      }
      .node.selected .node-rect {
        stroke: var(--primary);
        stroke-width: 2.5;
        filter: drop-shadow(0 2px 6px rgba(47, 111, 237, 0.25));
      }
      .node.conflict .node-rect {
        stroke: var(--danger);
      }
      .node.connecting .node-rect {
        stroke: var(--ok);
        stroke-width: 2.5;
      }
      .node-label {
        font-weight: 700;
        font-size: 13px;
      }
      .node-meta {
        fill: var(--muted);
        font-size: 11px;
      }
      .edge-path {
        fill: none;
        stroke: #55617a;
        stroke-width: 2;
        marker-end: url(#arrow);
        cursor: pointer;
      }
      .edge-hit {
        fill: none;
        stroke: transparent;
        stroke-width: 14;
        cursor: pointer;
      }
      .edge.selected .edge-path {
        stroke: var(--primary);
        stroke-width: 3;
      }
      .port {
        fill: #fff;
        stroke: var(--primary);
        stroke-width: 1.5;
        cursor: crosshair;
      }
      .port:hover {
        fill: var(--primary);
      }
      .group-rect {
        fill: var(--group-soft);
        stroke: var(--group);
        stroke-width: 1.5;
        stroke-dasharray: 7 5;
      }
      .group-title {
        fill: var(--group);
        font-size: 12px;
        font-weight: 700;
      }
      .temp-edge {
        fill: none;
        stroke: var(--ok);
        stroke-width: 2;
        stroke-dasharray: 6 4;
      }
    `,
  ];

  @property({ attribute: false }) state!: EditorState;
  @property({ attribute: false }) selectedNodeIds: string[] = [];
  @property({ attribute: false }) selectedEdgeId: string | null = null;
  @property({ attribute: false }) conflicts: ToolConflict[] = [];
  @property({ attribute: false }) connectingFromId: string | null = null;

  private draggingId: string | null = null;
  private dragOffset: Point = { x: 0, y: 0 };
  private pointer: Point = { x: 0, y: 0 };

  private svgPoint(event: PointerEvent): Point {
    const svgEl = this.renderRoot.querySelector('svg') as SVGSVGElement;
    const matrix = svgEl.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const domPoint = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: domPoint.x, y: domPoint.y };
  }

  private groupBoxes(): GroupBox[] {
    return this.state.groups.map((group) => {
      const members = this.state.nodes.filter((node) => node.groupId === group.id);
      const minX = Math.min(...members.map((node) => node.x)) - 18;
      const minY = Math.min(...members.map((node) => node.y)) - 30;
      const maxX = Math.max(...members.map((node) => node.x + NODE_WIDTH)) + 18;
      const maxY = Math.max(...members.map((node) => node.y + NODE_HEIGHT)) + 18;
      return { id: group.id, name: group.name, x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    });
  }

  private conflictNodeIds(): Set<string> {
    const ids = new Set<string>();
    for (const conflict of this.conflicts) {
      ids.add(conflict.a);
      ids.add(conflict.b);
    }
    return ids;
  }

  private onNodePointerDown(event: PointerEvent, nodeId: string): void {
    event.stopPropagation();
    const node = this.state.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    const point = this.svgPoint(event);
    this.draggingId = nodeId;
    this.dragOffset = { x: point.x - node.x, y: point.y - node.y };
    (event.target as Element).setPointerCapture?.(event.pointerId);
    this.dispatchEvent(
      new CustomEvent('node-select', { detail: { nodeId, additive: event.shiftKey }, bubbles: true, composed: true }),
    );
  }

  private onPointerMove(event: PointerEvent): void {
    const point = this.svgPoint(event);
    this.pointer = point;
    if (!this.draggingId) {
      if (this.connectingFromId) this.requestUpdate();
      return;
    }
    this.dispatchEvent(
      new CustomEvent('node-move', {
        detail: { nodeId: this.draggingId, x: point.x - this.dragOffset.x, y: point.y - this.dragOffset.y },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private onPointerUp(): void {
    this.draggingId = null;
  }

  private onBackgroundPointerDown(event: PointerEvent): void {
    if ((event.target as Element).tagName === 'svg') {
      this.dispatchEvent(
        new CustomEvent(this.connectingFromId ? 'connect-cancel' : 'canvas-clear', {
          bubbles: true,
          composed: true,
        }),
      );
    }
  }

  private onPortClick(event: PointerEvent, nodeId: string): void {
    event.stopPropagation();
    if (this.connectingFromId && this.connectingFromId !== nodeId) {
      this.dispatchEvent(
        new CustomEvent('edge-connect', { detail: { from: this.connectingFromId, to: nodeId }, bubbles: true, composed: true }),
      );
    } else {
      this.dispatchEvent(new CustomEvent('connect-start', { detail: { nodeId }, bubbles: true, composed: true }));
    }
  }

  private renderEdge(edgeId: string, fromId: string, toId: string): unknown {
    const fromNode = this.state.nodes.find((node) => node.id === fromId);
    const toNode = this.state.nodes.find((node) => node.id === toId);
    if (!fromNode || !toNode) return svg``;
    const selected = this.selectedEdgeId === edgeId;
    const path = edgePath(nodeCenter(fromNode), nodeCenter(toNode));
    return svg`
      <g class=${selected ? 'edge selected' : 'edge'}>
        <path class="edge-hit" d=${path} @click=${(event: MouseEvent) => {
          event.stopPropagation();
          this.dispatchEvent(new CustomEvent('edge-select', { detail: { edgeId }, bubbles: true, composed: true }));
        }}></path>
        <path class="edge-path" d=${path} marker-end=${selected ? 'url(#arrow-selected)' : 'url(#arrow)'}></path>
      </g>`;
  }

  protected render(): unknown {
    const conflictIds = this.conflictNodeIds();
    const boxes = this.groupBoxes();
    const connectingNode = this.connectingFromId
      ? this.state.nodes.find((node) => node.id === this.connectingFromId)
      : null;

    return html`
      <svg
        viewBox="0 0 1200 720"
        @pointermove=${this.onPointerMove}
        @pointerup=${this.onPointerUp}
        @pointerdown=${this.onBackgroundPointerDown}
      >
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#55617a"></path>
          </marker>
          <marker id="arrow-selected" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#2f6fed"></path>
          </marker>
        </defs>

        ${boxes.map((box) => svg`
          <g>
            <rect class="group-rect" x=${box.x} y=${box.y} width=${box.width} height=${box.height} rx="12"></rect>
            <text class="group-title" x=${box.x + 10} y=${box.y + 18}>${box.name}</text>
          </g>`)}

        ${this.state.edges.map((edge) => this.renderEdge(edge.id, edge.from, edge.to))}

        ${connectingNode
          ? svg`<path class="temp-edge" d=${edgePath(nodeCenter(connectingNode), this.pointer)}></path>`
          : ''}

        ${this.state.nodes.map((node) => {
          const selected = this.selectedNodeIds.includes(node.id);
          const hasConflict = conflictIds.has(node.id);
          const isConnecting = this.connectingFromId === node.id;
          const classes = [
            'node',
            selected ? 'selected' : '',
            hasConflict ? 'conflict' : '',
            isConnecting ? 'connecting' : '',
          ].filter(Boolean).join(' ');
          return svg`
            <g
              class=${classes}
              transform=${`translate(${node.x}, ${node.y})`}
              @pointerdown=${(event: PointerEvent) => this.onNodePointerDown(event, node.id)}
            >
              <rect class="node-rect" width=${NODE_WIDTH} height=${NODE_HEIGHT} rx="10"></rect>
              <text class="node-label" x="12" y="24">${node.label}${node.name ? ` · ${node.name}` : ''}</text>
              <text class="node-meta" x="12" y="46">方向：${DIRECTION_LABELS[node.direction]}</text>
              <text class="node-meta" x="12" y="66">工具：${node.tool || '徒手'}</text>
              <circle
                class="port"
                cx=${NODE_WIDTH}
                cy=${NODE_HEIGHT / 2}
                r="6"
                @pointerdown=${(event: PointerEvent) => {
                  event.stopPropagation();
                  this.onPortClick(event, node.id);
                }}
              ></circle>
            </g>`;
        })}
      </svg>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'assembly-canvas': AssemblyCanvas;
  }
}
