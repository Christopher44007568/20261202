<script lang="ts">
  import type { DependencyEdge, DependencyNode } from '../lib/types';
  import { NODE_HEIGHT, NODE_WIDTH, ROOT_HEIGHT, ROOT_WIDTH } from '../lib/types';
  import { edgeMidpoint, edgePath, boundsForNodes } from '../lib/geometry';
  import { clamp, truncate } from '../lib/utils';

  interface Props {
    nodes: DependencyNode[];
    edges: DependencyEdge[];
    selectedId: string | null;
    highlightedIds: Set<string>;
    contextIds: Set<string>;
    collapsed: Set<string>;
    collapsedChildCount: Map<string, number>;
    childCounts: Map<string, number>;
    conflictNodeIds: Set<string>;
    cycleNodeIds: Set<string>;
    cycleEdgeIds: Set<string>;
    queryActive: boolean;
    onselect: (id: string | null) => void;
    onmove: (id: string, x: number, y: number) => void;
    ontoggle: (id: string) => void;
    onzoom?: (zoom: number) => void;
  }

  let {
    nodes,
    edges,
    selectedId,
    highlightedIds,
    contextIds,
    collapsed,
    collapsedChildCount,
    childCounts,
    conflictNodeIds,
    cycleNodeIds,
    cycleEdgeIds,
    queryActive,
    onselect,
    onmove,
    ontoggle,
    onzoom,
  }: Props = $props();

  type DragState =
    | {
        kind: 'pan';
        pointerId: number;
        startX: number;
        startY: number;
        panX: number;
        panY: number;
        moved: boolean;
      }
    | {
        kind: 'node';
        pointerId: number;
        id: string;
        startX: number;
        startY: number;
        nodeX: number;
        nodeY: number;
        moved: boolean;
      };

  let shell: HTMLDivElement;
  let svgElement: SVGSVGElement;
  let width = $state(0);
  let height = $state(0);
  let zoom = $state(1);
  let pan = $state({ x: 0, y: 0 });
  let drag: DragState | null = $state(null);
  let livePositions = $state<Record<string, { x: number; y: number }>>({});
  let hasFitted = false;
  let hoveredId = $state<string | null>(null);

  const MIN_ZOOM = 0.06;
  const MAX_ZOOM = 1.8;

  let renderedNodes = $derived(
    nodes.map((node) => {
      const live = livePositions[node.id];
      return live ? { ...node, x: live.x, y: live.y } : node;
    }),
  );

  let nodeMap = $derived(new Map(renderedNodes.map((node) => [node.id, node])));

  let renderedEdges = $derived.by(() => {
    const laneByPair = new Map<string, number>();
    return edges.flatMap((edge) => {
      const from = nodeMap.get(edge.from);
      const to = nodeMap.get(edge.to);
      if (!from || !to) return [];
      const pair = `${edge.from}|${edge.to}`;
      const lane = laneByPair.get(pair) ?? 0;
      laneByPair.set(pair, lane + 1);
      return [
        {
          ...edge,
          fromNode: from,
          toNode: to,
          path: edgePath(from, to, lane),
          midpoint: edgeMidpoint(from, to),
          selected: edge.from === selectedId || edge.to === selectedId,
        },
      ];
    });
  });

  let showLabels = $derived(zoom >= 0.72 && renderedNodes.length <= 180);

  let miniMap = $derived.by(() => {
    if (renderedNodes.length < 80) return null;
    const bounds = boundsForNodes(renderedNodes);
    const mapWidth = 164;
    const mapHeight = 104;
    const padding = 5;
    const scale = Math.min(
      (mapWidth - padding * 2) / Math.max(1, bounds.width),
      (mapHeight - padding * 2) / Math.max(1, bounds.height),
    );
    return {
      bounds,
      scale,
      width: Math.max(40, bounds.width * scale + padding * 2),
      height: Math.max(30, bounds.height * scale + padding * 2),
      padding,
      nodes: renderedNodes.map((node) => ({
        id: node.id,
        x: (node.x - bounds.x) * scale + padding,
        y: (node.y - bounds.y) * scale + padding,
        width: Math.max(2.2, (node.kind === 'root' ? ROOT_WIDTH : NODE_WIDTH) * scale),
        height: Math.max(1.6, (node.kind === 'root' ? ROOT_HEIGHT : NODE_HEIGHT) * scale),
        kind: node.kind,
      })),
    };
  });

  let miniViewport = $derived.by(() => {
    if (!miniMap) return null;
    return {
      x: (-pan.x / zoom - miniMap.bounds.x) * miniMap.scale + miniMap.padding,
      y: (-pan.y / zoom - miniMap.bounds.y) * miniMap.scale + miniMap.padding,
      width: (width / zoom) * miniMap.scale,
      height: (height / zoom) * miniMap.scale,
    };
  });

  $effect(() => {
    const count = nodes.length;
    const availableWidth = width;
    const availableHeight = height;
    if (!hasFitted && count > 0 && availableWidth > 0 && availableHeight > 0) {
      hasFitted = true;
      requestAnimationFrame(() => {
        if (count > 300 && selectedId) focusNode(selectedId, 0.7);
        else fitToView();
      });
    }
  });

  function screenPoint(event: PointerEvent | WheelEvent): { x: number; y: number } {
    const rect = svgElement.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function zoomAt(factor: number, centerX = width / 2, centerY = height / 2): void {
    const nextZoom = clamp(zoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (nextZoom === zoom) return;
    const worldX = (centerX - pan.x) / zoom;
    const worldY = (centerY - pan.y) / zoom;
    zoom = nextZoom;
    pan = {
      x: centerX - worldX * nextZoom,
      y: centerY - worldY * nextZoom,
    };
    onzoom?.(nextZoom);
  }

  export function zoomIn(): void {
    zoomAt(1.22);
  }

  export function zoomOut(): void {
    zoomAt(1 / 1.22);
  }

  export function fitToView(): void {
    if (!nodes.length || width <= 0 || height <= 0) return;
    const bounds = boundsForNodes(nodes);
    const padding = 54;
    const scale = clamp(
      Math.min(
        (width - padding * 2) / Math.max(bounds.width, 1),
        (height - padding * 2) / Math.max(bounds.height, 1),
      ),
      MIN_ZOOM,
      1.12,
    );
    zoom = scale;
    pan = {
      x: width / 2 - (bounds.x + bounds.width / 2) * scale,
      y: height / 2 - (bounds.y + bounds.height / 2) * scale,
    };
    onzoom?.(scale);
  }

  export function focusNode(id: string, targetZoom = 0.72): void {
    const node = nodes.find((item) => item.id === id);
    if (!node || width <= 0 || height <= 0) return;
    const nextZoom = clamp(targetZoom, MIN_ZOOM, MAX_ZOOM);
    zoom = nextZoom;
    pan = {
      x: width * 0.22 - (node.x + NODE_WIDTH / 2) * nextZoom,
      y: height / 2 - (node.y + NODE_HEIGHT / 2) * nextZoom,
    };
    onzoom?.(nextZoom);
  }

  export function getZoom(): number {
    return zoom;
  }

  function startPan(event: PointerEvent): void {
    if (event.button !== 0) return;
    const point = screenPoint(event);
    drag = {
      kind: 'pan',
      pointerId: event.pointerId,
      startX: point.x,
      startY: point.y,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
    svgElement.setPointerCapture(event.pointerId);
  }

  function startNodeDrag(event: PointerEvent, node: DependencyNode): void {
    if (event.button !== 0) return;
    event.stopPropagation();
    onselect(node.id);
    const point = screenPoint(event);
    drag = {
      kind: 'node',
      pointerId: event.pointerId,
      id: node.id,
      startX: point.x,
      startY: point.y,
      nodeX: node.x,
      nodeY: node.y,
      moved: false,
    };
    svgElement.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent): void {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = screenPoint(event);
    const dx = point.x - drag.startX;
    const dy = point.y - drag.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;

    if (drag.kind === 'pan') {
      pan = { x: drag.panX + dx, y: drag.panY + dy };
    } else {
      livePositions = {
        ...livePositions,
        [drag.id]: { x: drag.nodeX + dx / zoom, y: drag.nodeY + dy / zoom },
      };
    }
  }

  function handlePointerUp(event: PointerEvent): void {
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.kind === 'node') {
      const position = livePositions[drag.id];
      if (position && drag.moved) onmove(drag.id, position.x, position.y);
    } else if (!drag.moved) {
      onselect(null);
    }
    livePositions = {};
    drag = null;
    if (svgElement.hasPointerCapture(event.pointerId)) {
      svgElement.releasePointerCapture(event.pointerId);
    }
  }

  function handleWheel(event: WheelEvent): void {
    event.preventDefault();
    const point = screenPoint(event);
    const factor = Math.exp(-event.deltaY * 0.0014);
    zoomAt(factor, point.x, point.y);
  }

  function edgeClass(edge: (typeof renderedEdges)[number]): string {
    const classes = [`edge-${edge.kind}`];
    if (edge.selected) classes.push('edge-selected');
    if (cycleEdgeIds.has(edge.id)) classes.push('edge-cycle');
    if (queryActive && !(highlightedIds.has(edge.from) && highlightedIds.has(edge.to))) {
      classes.push('edge-muted');
    }
    return classes.join(' ');
  }

  function edgeMarker(edge: (typeof renderedEdges)[number]): string {
    if (cycleEdgeIds.has(edge.id)) return 'url(#arrow-cycle)';
    if (edge.selected) return 'url(#arrow-selected)';
    if (edge.kind === 'dev') return 'url(#arrow-dev)';
    if (edge.kind === 'peer') return 'url(#arrow-peer)';
    if (edge.kind === 'optional') return 'url(#arrow-optional)';
    return 'url(#arrow-runtime)';
  }

  function nodeBoxClass(node: DependencyNode): string {
    const classes = ['node-card', `node-${node.kind}`];
    if (selectedId === node.id) classes.push('is-selected');
    if (hoveredId === node.id) classes.push('is-hovered');
    if (conflictNodeIds.has(node.id)) classes.push('has-conflict');
    if (cycleNodeIds.has(node.id)) classes.push('has-cycle');
    if (highlightedIds.has(node.id)) classes.push('is-match');
    if (contextIds.has(node.id)) classes.push('is-context');
    return classes.join(' ');
  }

  function labelWidth(label: string): number {
    return clamp(label.length * 6.9 + 14, 42, 150);
  }

  function jumpFromMiniMap(event: MouseEvent): void {
    if (!miniMap) return;
    const target = event.currentTarget as SVGSVGElement;
    const rect = target.getBoundingClientRect();
    const worldX = miniMap.bounds.x + (event.clientX - rect.left - miniMap.padding) / miniMap.scale;
    const worldY = miniMap.bounds.y + (event.clientY - rect.top - miniMap.padding) / miniMap.scale;
    pan = {
      x: width / 2 - worldX * zoom,
      y: height / 2 - worldY * zoom,
    };
  }
</script>

<div
  class="canvas-shell"
  class:dragging={drag?.kind === 'pan'}
  class:dragging-node={drag?.kind === 'node'}
  bind:this={shell}
  bind:clientWidth={width}
  bind:clientHeight={height}
>
  <svg
    bind:this={svgElement}
    class="graph-svg"
    role="application"
    aria-label="软件包依赖关系图"
    onpointerdown={startPan}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerUp}
    onwheel={handleWheel}
  >
    <defs>
      <pattern id="dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="1.5" cy="1.5" r="1.15" fill="rgba(139, 158, 181, 0.18)" />
      </pattern>
      <marker id="arrow-runtime" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#586b80" />
      </marker>
      <marker id="arrow-dev" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#5d86b9" />
      </marker>
      <marker id="arrow-peer" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#c9a75c" />
      </marker>
      <marker id="arrow-optional" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#9a7bc8" />
      </marker>
      <marker id="arrow-cycle" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#ff7b8a" />
      </marker>
      <marker id="arrow-selected" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="#7ce7b4" />
      </marker>
      <linearGradient id="root-fill" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#132a24" />
        <stop offset="100%" stop-color="#121b23" />
      </linearGradient>
      <filter id="selected-glow" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    <rect width="100%" height="100%" fill="url(#dot-grid)" class="canvas-hit" />

    <g transform="translate({pan.x} {pan.y}) scale({zoom})">
      <g class="edges">
        {#each renderedEdges as edge (edge.id)}
          <path
            d={edge.path}
            class={edgeClass(edge)}
            marker-end={edgeMarker(edge)}
            data-edge-id={edge.id}
            data-edge-from={edge.from}
            data-edge-to={edge.to}
            vector-effect="non-scaling-stroke"
          />
        {/each}
      </g>

      {#if renderedNodes.length === 0}
        <g transform="translate(0 0)" class="empty-graph">
          <text x="0" y="0" text-anchor="middle">没有匹配的依赖节点</text>
        </g>
      {/if}

      <g class="nodes">
        {#each renderedNodes as node (node.id)}
          {@const root = node.kind === 'root'}
          {@const cardWidth = root ? ROOT_WIDTH : NODE_WIDTH}
          {@const cardHeight = root ? ROOT_HEIGHT : NODE_HEIGHT}
          {@const childCount = childCounts.get(node.id) ?? 0}
          {@const isCollapsed = collapsed.has(node.id)}
          <g
            class={nodeBoxClass(node)}
            transform="translate({node.x} {node.y})"
            data-node-id={node.id}
            role="button"
            tabindex="0"
            aria-label="{node.name} {node.version}"
            onpointerdown={(event) => startNodeDrag(event, node)}
            onpointerenter={() => (hoveredId = node.id)}
            onpointerleave={() => (hoveredId = null)}
            onkeydown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onselect(node.id);
              }
            }}
          >
            <rect
              class="node-bg"
              width={cardWidth}
              height={cardHeight}
              rx={root ? 17 : 15}
              fill={root ? 'url(#root-fill)' : undefined}
            />
            <rect class="kind-rail" x="0" y="13" width="3" height={cardHeight - 26} rx="2" />

            <g transform="translate(14 15)">
              <rect class="kind-tile" width="34" height="34" rx="10" />
              <g transform="translate(8 8) scale(0.75)" class="tile-icon">
                <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
                <path d="m4.4 7.6 7.6 4.3 7.6-4.3M12 12v9" />
              </g>
            </g>

            <text class="node-name" x="57" y="27">{truncate(node.name, root ? 24 : 22)}</text>
            <g transform="translate(57 37)">
              <rect class="version-pill" width={labelWidth(node.version)} height="17" rx="5" />
              <text class="version-text" x="7" y="12">{truncate(node.version, 18)}</text>
            </g>
            <text class="node-kind" x={cardWidth - 14} y="52" text-anchor="end">
              {root ? 'ROOT' : node.kind === 'runtime' ? 'RUNTIME' : node.kind.toUpperCase()}
            </text>

            {#if conflictNodeIds.has(node.id)}
              <g class="status-mark conflict-mark" transform="translate({cardWidth - 19} 14)">
                <path d="M0 3.5 5 12H-5L0 3.5Z" />
                <path d="M0 6.5v2.2M0 10.4h.01" />
              </g>
            {/if}
            {#if cycleNodeIds.has(node.id)}
              <g class="status-mark cycle-mark" transform="translate({cardWidth - 34} 14)">
                <circle cx="0" cy="4" r="6.5" />
                <path d="M-3 2.4A3.5 3.5 0 0 1 2 1M3 5.6A3.5 3.5 0 0 1-2 7" />
              </g>
            {/if}

            {#if childCount > 0}
              <g
                class="collapse-control"
                class:is-collapsed={isCollapsed}
                transform="translate({cardWidth - 22} {cardHeight - 15})"
                role="button"
                tabindex="-1"
                aria-label={isCollapsed ? `展开 ${node.name} 的子依赖` : `折叠 ${node.name} 的子依赖`}
                onpointerdown={(event) => event.stopPropagation()}
                onclick={(event) => {
                  event.stopPropagation();
                  ontoggle(node.id);
                }}
                onkeydown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    event.stopPropagation();
                    ontoggle(node.id);
                  }
                }}
              >
                <title>{isCollapsed ? '展开子依赖' : '折叠子依赖'}</title>
                <rect x="-11" y="-10" width="23" height="20" rx="7" />
                {#if isCollapsed}
                  <text class="collapse-count" x="0.5" y="3.5" text-anchor="middle">
                    +{collapsedChildCount.get(node.id) ?? childCount}
                  </text>
                {:else}
                  <path class="collapse-chevron" d="m-3.5 -2 3.5 4 3.5-4" />
                {/if}
              </g>
            {/if}
          </g>
        {/each}
      </g>

      {#if showLabels || selectedId}
        <g class="edge-labels">
          {#each renderedEdges as edge (edge.id)}
            {#if showLabels || edge.selected}
              <g
                class="edge-label"
                class:label-selected={edge.selected}
                transform="translate({edge.midpoint.x} {edge.midpoint.y})"
              >
                <rect
                  x={-labelWidth(edge.constraint) / 2}
                  y="-9"
                  width={labelWidth(edge.constraint)}
                  height="18"
                  rx="6"
                />
                <text x="0" y="3.5" text-anchor="middle">
                  {truncate(edge.constraint, 20)}
                </text>
              </g>
            {/if}
          {/each}
        </g>
      {/if}
    </g>
  </svg>

  {#if miniMap && miniViewport}
    <div class="minimap" style:width="{miniMap.width}px" style:height="{miniMap.height}px">
      <svg
        width={miniMap.width}
        height={miniMap.height}
        viewBox="0 0 {miniMap.width} {miniMap.height}"
        role="presentation"
        onclick={jumpFromMiniMap}
      >
        <rect width="100%" height="100%" rx="7" class="minimap-bg" />
        {#each miniMap.nodes as miniNode (miniNode.id)}
          <rect
            x={miniNode.x}
            y={miniNode.y}
            width={miniNode.width}
            height={miniNode.height}
            rx="1"
            class="minimap-node"
            class:root={miniNode.kind === 'root'}
            class:selected={selectedId === miniNode.id}
            class:conflict={conflictNodeIds.has(miniNode.id)}
          />
        {/each}
        <rect
          x={miniViewport.x}
          y={miniViewport.y}
          width={miniViewport.width}
          height={miniViewport.height}
          class="minimap-viewport"
        />
      </svg>
      <span>MINIMAP</span>
    </div>
  {/if}
</div>
