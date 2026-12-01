<script lang="ts">
  import { EDGE } from '../lib/trace';
  import { OUTCOME_LABELS } from '../lib/graph';
  import type { GraphNode, TraceResult } from '../lib/types';

  let {
    nodes,
    rootId,
    selectedNodeId,
    activeTrace,
    onselect,
    onmove,
    onsetroot
  }: {
    nodes: GraphNode[];
    rootId: string | null;
    selectedNodeId: string | null;
    activeTrace: TraceResult | null;
    onselect: (id: string | null) => void;
    onmove: (id: string, x: number, y: number) => void;
    onsetroot: (id: string) => void;
  } = $props();

  const NODE_W = 180;
  const NODE_H = 86;

  interface EdgeView {
    id: string;
    fromId: string;
    toId: string;
    label: string;
    dashed: boolean;
  }

  const edges = $derived.by<EdgeView[]>(() => {
    const result: EdgeView[] = [];
    for (const node of nodes) {
      if (node.type === 'condition') {
        for (const branch of node.branches) {
          if (branch.target) {
            result.push({
              id: EDGE.branch(node.id, branch.id),
              fromId: node.id,
              toId: branch.target,
              label: branch.label,
              dashed: false
            });
          }
        }
        if (node.fallback) {
          result.push({
            id: EDGE.fallback(node.id),
            fromId: node.id,
            toId: node.fallback,
            label: '默认',
            dashed: true
          });
        }
      } else if (node.type === 'role' && node.next) {
        result.push({
          id: EDGE.roleNext(node.id),
          fromId: node.id,
          toId: node.next,
          label: '审批后',
          dashed: false
        });
      }
    }
    return result;
  });

  const nodeById = $derived(new Map(nodes.map((node) => [node.id, node])));
  const highlightedEdges = $derived(new Set(activeTrace?.pathEdgeIds ?? []));
  const highlightedNodes = $derived(new Set(activeTrace?.pathNodeIds ?? []));

  function anchor(node: GraphNode): { x: number; y: number } {
    return { x: node.x + NODE_W / 2, y: node.y + NODE_H / 2 };
  }

  function edgePath(edge: EdgeView): string {
    const from = nodeById.get(edge.fromId);
    const to = nodeById.get(edge.toId);
    if (!from || !to) return '';
    const start = anchor(from);
    const end = anchor(to);
    const dx = Math.max(60, Math.abs(end.x - start.x) / 2);
    return `M ${start.x} ${start.y} C ${start.x + dx} ${start.y}, ${end.x - dx} ${end.y}, ${end.x} ${end.y}`;
  }

  function edgeLabelPos(edge: EdgeView): { x: number; y: number } {
    const from = nodeById.get(edge.fromId);
    const to = nodeById.get(edge.toId);
    if (!from || !to) return { x: 0, y: 0 };
    const start = anchor(from);
    const end = anchor(to);
    return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - 6 };
  }

  let dragging: { id: string; pointerId: number; offsetX: number; offsetY: number } | null = null;
  let svg: SVGSVGElement;

  function toSvgCoordinates(event: PointerEvent): { x: number; y: number } {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const ctm = svg.getScreenCTM();
    const transformed = ctm ? point.matrixTransform(ctm.inverse()) : { x: 0, y: 0 };
    return { x: transformed.x, y: transformed.y };
  }

  function startDrag(event: PointerEvent, node: GraphNode): void {
    event.stopPropagation();
    onselect(node.id);
    const point = toSvgCoordinates(event);
    dragging = {
      id: node.id,
      pointerId: event.pointerId,
      offsetX: point.x - node.x,
      offsetY: point.y - node.y
    };
    try {
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
    } catch {
      // 合成事件或指针已释放时捕获可能失败，忽略即可（移动事件仍按坐标处理）
    }
  }

  function onPointerMove(event: PointerEvent): void {
    if (!dragging || event.pointerId !== dragging.pointerId) return;
    const point = toSvgCoordinates(event);
    onmove(dragging.id, point.x - dragging.offsetX, point.y - dragging.offsetY);
  }

  function endDrag(event: PointerEvent): void {
    if (dragging && event.pointerId === dragging.pointerId) dragging = null;
  }

  function fillFor(node: GraphNode): string {
    if (node.type === 'condition') return '#eef4ff';
    if (node.type === 'role') return '#fff7e8';
    return '#ecfdf3';
  }

  function strokeFor(node: GraphNode): string {
    if (node.type === 'condition') return '#3b6fe0';
    if (node.type === 'role') return '#d98a1f';
    return '#1f9d57';
  }

  function badge(node: GraphNode): string {
    if (node.type === 'condition') return '条件';
    if (node.type === 'role') return '角色';
    return '结果';
  }

  function subtext(node: GraphNode): string {
    if (node.type === 'condition') return `${node.branches.length} 个分支`;
    if (node.type === 'role') return node.approver || '未分配审批角色';
    return OUTCOME_LABELS[node.kind];
  }
</script>

<svg
  bind:this={svg}
  class="canvas"
  onpointermove={onPointerMove}
  onpointerup={endDrag}
  onpointerdown={() => onselect(null)}
  role="img"
  aria-label="审批决策图画布"
>
  <defs>
    <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth">
      <path d="M0,0 L8,3 L0,6 Z" fill="#8a94a6" />
    </marker>
    <marker id="arrow-active" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth">
      <path d="M0,0 L8,3 L0,6 Z" fill="#e0455a" />
    </marker>
  </defs>

  {#each edges as edge (edge.id)}
    {@const active = highlightedEdges.has(edge.id)}
    <path
      class="edge"
      class:active={active}
      class:dashed={edge.dashed}
      d={edgePath(edge)}
      marker-end={active ? 'url(#arrow-active)' : 'url(#arrow)'}
    />
    {@const labelPos = edgeLabelPos(edge)}
    <g class="edge-label" class:active={active} transform={`translate(${labelPos.x}, ${labelPos.y})`}>
      <rect x={-edge.label.length * 7 - 6} y="-11" width={edge.label.length * 14 + 12} height="20" rx="10" />
      <text text-anchor="middle" dominant-baseline="middle">{edge.label}</text>
    </g>
  {/each}

  {#each nodes as node (node.id)}
    {@const selected = node.id === selectedNodeId}
    {@const onPath = highlightedNodes.has(node.id)}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <g
      class="node"
      class:selected
      class:on-path={onPath}
      transform={`translate(${node.x}, ${node.y})`}
      onpointerdown={(event) => startDrag(event, node)}
      onclick={(event) => {
        event.stopPropagation();
        onselect(node.id);
      }}
      ondblclick={() => onsetroot(node.id)}
      role="button"
      tabindex="0"
      aria-label={`${badge(node)}节点 ${node.title}`}
      onkeydown={(event) => event.key === 'Enter' && onsetroot(node.id)}
    >
      <rect
        width={NODE_W}
        height={NODE_H}
        rx="10"
        fill={fillFor(node)}
        stroke={selected ? '#e0455a' : strokeFor(node)}
        stroke-width={selected ? 2.5 : 1.5}
      />
      {#if node.id === rootId}
        <circle cx="12" cy="12" r="5" fill="#e0455a" />
        <text x="22" y="16" class="root-hint">入口</text>
      {/if}
      <text x="12" y="38" class="node-title">{node.title}</text>
      <text x="12" y="60" class="node-sub">{subtext(node)}</text>
      <text x={NODE_W - 12} y="16" text-anchor="end" class="node-badge" fill={strokeFor(node)}>
        {badge(node)}
      </text>
    </g>
  {/each}
</svg>

<style>
  .canvas {
    width: 100%;
    height: 100%;
    min-height: 420px;
    background:
      radial-gradient(circle, #d8dde6 1px, transparent 1px);
    background-size: 22px 22px;
    background-color: #fafbfd;
    touch-action: none;
  }
  .edge {
    fill: none;
    stroke: #8a94a6;
    stroke-width: 1.6;
  }
  .edge.dashed {
    stroke-dasharray: 6 5;
  }
  .edge.active {
    stroke: #e0455a;
    stroke-width: 2.6;
  }
  .edge-label rect {
    fill: #ffffff;
    stroke: #d3d8e0;
    stroke-width: 1;
  }
  .edge-label text {
    font-size: 11px;
    fill: #55607a;
  }
  .edge-label.active rect {
    fill: #fdecef;
    stroke: #e0455a;
  }
  .edge-label.active text {
    fill: #e0455a;
    font-weight: 600;
  }
  .node {
    cursor: grab;
  }
  .node:active {
    cursor: grabbing;
  }
  .node.on-path rect {
    filter: drop-shadow(0 0 6px rgba(224, 69, 90, 0.45));
  }
  .node-title {
    font-size: 14px;
    font-weight: 700;
    fill: #1f2733;
  }
  .node-sub {
    font-size: 12px;
    fill: #5b6577;
  }
  .node-badge {
    font-size: 11px;
    font-weight: 600;
  }
  .root-hint {
    font-size: 10px;
    fill: #e0455a;
    font-weight: 700;
  }
</style>
