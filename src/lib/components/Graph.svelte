<script>
  import { createEventDispatcher, onMount } from 'svelte';
  import Icon from './Icon.svelte';

  export let network;
  export let selectedIds = [];
  export let activeClusterId = null;
  export let matchedIds = null;

  const dispatch = createEventDispatcher();
  const palette = ['#d96f43', '#36786c', '#c29a34', '#5878a4', '#9b6c9f', '#728649', '#b75f76', '#4b8c98'];

  let host;
  let svgElement;
  let width = 820;
  let height = 620;
  let positions = [];
  let positionMap = new Map();
  let edgeGeometry = [];
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let dragging = null;
  let moved = false;
  let showLabels = true;
  let labelsTouched = false;
  let hoveredId = null;
  let previousSignature = '';

  $: signature = network.nodes.map((node) => node.id).join('|');
  $: {
    if (signature !== previousSignature && width && height) {
      previousSignature = signature;
      scale = 1;
      tx = 0;
      ty = 0;
    }
  }
  $: {
    positions = computePositions(network, width, height);
    positionMap = new Map(positions.map((position) => [position.id, position]));
    edgeGeometry = computeEdges(network, positionMap);
  }
  $: selectedSet = new Set(selectedIds);

  onMount(() => {
    const observer = new ResizeObserver(([entry]) => {
      width = Math.max(320, entry.contentRect.width);
      height = Math.max(420, entry.contentRect.height);
      if (!labelsTouched) showLabels = entry.contentRect.width >= 600;
    });
    observer.observe(host);
    return () => observer.disconnect();
  });

  function hashString(value) {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) / 4294967295;
  }

  function simulateCluster(nodeIds, edges, radiusLimit = 280) {
    if (nodeIds.length === 1) return new Map();
    const count = nodeIds.length;
    const local = nodeIds.map((id, index) => {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      const jitter = hashString(id);
      const radius = 54 + Math.sqrt(count) * 27 + jitter * 18;
      return {
        id,
        x: Math.cos(angle) * radius + (jitter - 0.5) * 22,
        y: Math.sin(angle) * radius * 0.82 + (hashString(id + 'y') - 0.5) * 22,
        vx: 0,
        vy: 0
      };
    });
    const indexMap = new Map(local.map((node, index) => [node.id, index]));
    const localEdges = edges
      .map((edge) => [indexMap.get(edge.from), indexMap.get(edge.to)])
      .filter(([from, to]) => from != null && to != null);
    const maxRadius = Math.min(
      Math.max(100, 66 + Math.sqrt(count) * 60),
      Math.max(92, radiusLimit)
    );

    for (let iteration = 0; iteration < 190; iteration += 1) {
      for (let left = 0; left < local.length; left += 1) {
        for (let right = left + 1; right < local.length; right += 1) {
          const a = local[left];
          const b = local[right];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let distanceSquared = dx * dx + dy * dy;
          if (distanceSquared < 0.01) {
            dx = 0.1;
            dy = 0.1;
            distanceSquared = 0.02;
          }
          const distance = Math.sqrt(distanceSquared);
          const force = Math.min(3.4, 6400 / Math.max(180, distanceSquared));
          const fx = (dx / distance) * force;
          const fy = (dy / distance) * force;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }

      for (const [fromIndex, toIndex] of localEdges) {
        const a = local[fromIndex];
        const b = local[toIndex];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        const force = (distance - 120) * 0.009;
        const fx = (dx / distance) * force;
        const fy = (dy / distance) * force;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      for (const node of local) {
        node.vx += -node.x * 0.006;
        node.vy += -node.y * 0.006;
        node.vx *= 0.8;
        node.vy *= 0.8;
        node.x += node.vx;
        node.y += node.vy;
        const distance = Math.hypot(node.x, node.y);
        if (distance > maxRadius) {
          node.x = (node.x / distance) * maxRadius;
          node.y = (node.y / distance) * maxRadius;
        }
      }
    }
    return new Map(local.map((node) => [node.id, { x: node.x, y: node.y }]));
  }

  function computePositions(currentNetwork, canvasWidth, canvasHeight) {
    if (!currentNetwork?.nodes?.length) return [];
    const result = [];
    const connected = [...currentNetwork.connectedClusters].sort(
      (left, right) => right.size - left.size
    );
    const isolated = currentNetwork.clusters.filter((cluster) => cluster.isolated);
    const centerX = canvasWidth * 0.46;
    const centerY = canvasHeight * 0.47;

    if (!connected.length) {
      const columns = Math.max(2, Math.ceil(Math.sqrt(isolated.length)));
      isolated.forEach((cluster, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        const rows = Math.ceil(isolated.length / columns);
        result.push({
          id: cluster.nodeIds[0],
          x: ((column + 0.5) / columns) * canvasWidth,
          y: ((row + 0.5) / Math.max(1, rows)) * canvasHeight * 0.8 + canvasHeight * 0.08
        });
      });
      return result
        .map((position) => ({
          ...position,
          x: Math.min(canvasWidth - 78, Math.max(78, position.x)),
          y: Math.min(canvasHeight - 44, Math.max(58, position.y))
        }))
        .filter((position) => currentNetwork.nodeMap.has(position.id));
    }

    connected.forEach((cluster, index) => {
      let center;
      if (index === 0) {
        center = {
          x: connected.length === 1 ? canvasWidth * 0.48 : centerX,
          y: connected.length === 1 ? canvasHeight * 0.44 : centerY
        };
      } else {
        const slotIndex = index - 1;
        const slotCount = Math.max(1, connected.length - 1);
        if (slotCount === 1) {
          center = { x: canvasWidth * 0.79, y: canvasHeight * 0.34 };
        } else {
          const angle = -1.02 + (slotIndex / Math.max(1, slotCount - 1)) * 2.04;
          center = {
            x: canvasWidth * 0.5 + Math.cos(angle) * canvasWidth * 0.32,
            y: canvasHeight * 0.47 + Math.sin(angle) * canvasHeight * 0.35
          };
        }
      }
      const radiusLimit =
        index === 0
          ? Math.min(canvasWidth * 0.31, canvasHeight * 0.4, 280)
          : Math.min(canvasWidth * 0.14, canvasHeight * 0.18, 135);
      const local = simulateCluster(cluster.nodeIds, currentNetwork.edges, radiusLimit);
      for (const nodeId of cluster.nodeIds) {
        const point = local.get(nodeId) ?? { x: 0, y: 0 };
        result.push({ id: nodeId, x: center.x + point.x, y: center.y + point.y });
      }
    });

    isolated.forEach((cluster, index) => {
      const slotCount = isolated.length;
      const usableWidth = canvasWidth * 0.78;
      const startX = canvasWidth * 0.11;
      result.push({
        id: cluster.nodeIds[0],
        x: startX + ((index + 0.5) / Math.max(1, slotCount)) * usableWidth,
        y: canvasHeight * (connected.length === 1 ? 0.88 : 0.9)
      });
    });

    const clamped = result
      .map((position) => ({
        ...position,
        x: Math.min(canvasWidth - 78, Math.max(78, position.x)),
        y: Math.min(canvasHeight - 44, Math.max(58, position.y))
      }))
      .filter((position) => currentNetwork.nodeMap.has(position.id));
    resolveLabelOverlaps(clamped, currentNetwork, canvasWidth, canvasHeight);
    return clamped;
  }

  function resolveLabelOverlaps(items, currentNetwork, canvasWidth, canvasHeight) {
    const labelWidth = canvasWidth < 600 ? 58 : 150;
    const labelHeight = canvasWidth < 600 ? 0 : 37;
    for (let iteration = 0; iteration < 70; iteration += 1) {
      let changed = false;
      for (let left = 0; left < items.length; left += 1) {
        for (let right = left + 1; right < items.length; right += 1) {
          const a = items[left];
          const b = items[right];
          const nodeA = currentNetwork.nodeMap.get(a.id);
          const nodeB = currentNetwork.nodeMap.get(b.id);
          if (!nodeA || !nodeB) continue;
          const dx = b.x - a.x;
          const labelY = a.y + nodeRadius(nodeA) + 26;
          const otherLabelY = b.y + nodeRadius(nodeB) + 26;
          const overlapX = labelWidth - Math.abs(dx);
          const overlapY = labelHeight - Math.abs(otherLabelY - labelY);
          if (overlapX <= 0 || overlapY <= 0) continue;
          changed = true;
          if (Math.abs(dx) > 12) {
            const push = Math.min(12, overlapX * 0.16 + 0.5) * Math.sign(dx);
            a.x -= push;
            b.x += push;
          } else {
            const verticalSign = Math.sign(otherLabelY - labelY) || 1;
            const push = Math.min(9, overlapY * 0.3 + 0.5) * verticalSign;
            a.y -= push;
            b.y += push;
          }
        }
      }
      for (const item of items) {
        item.x = Math.min(canvasWidth - 78, Math.max(78, item.x));
        item.y = Math.min(canvasHeight - 44, Math.max(58, item.y));
      }
      if (!changed) break;
    }
  }

  function computeEdges(currentNetwork, map) {
    return currentNetwork.edges.flatMap((edge) => {
      const from = map.get(edge.from);
      const to = map.get(edge.to);
      if (!from || !to) return [];
      const fromNode = currentNetwork.nodeMap.get(edge.from);
      const toNode = currentNetwork.nodeMap.get(edge.to);
      if (!fromNode || !toNode) return [];
      const fromRadius = nodeRadius(fromNode);
      const toRadius = nodeRadius(toNode);
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / distance;
      const uy = dy / distance;
      const start = {
        x: from.x + ux * (fromRadius + 4),
        y: from.y + uy * (fromRadius + 4)
      };
      const end = {
        x: to.x - ux * (toRadius + 9),
        y: to.y - uy * (toRadius + 9)
      };
      const curve = distance > 130 ? 11 : 5;
      const mid = {
        x: (start.x + end.x) / 2 - uy * curve,
        y: (start.y + end.y) / 2 + ux * curve
      };
      const label = {
        x: (start.x + 2 * mid.x + end.x) / 4,
        y: (start.y + 2 * mid.y + end.y) / 4
      };
      return [
        {
          ...edge,
          path: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${mid.x.toFixed(1)} ${mid.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
          label
        }
      ];
    });
  }

  function nodeRadius(node) {
    return 17 + Math.min(16, node.degree * 1.7) + (node.isMerged ? 3 : 0);
  }

  function clusterColor(node) {
    const cluster = network.clusters.find((candidate) => candidate.id === node.clusterId);
    return palette[(cluster?.index ?? 0) % palette.length];
  }

  function shortTitle(node) {
    return node.title.length > 25 ? `${node.title.slice(0, 24)}…` : node.title;
  }

  function labelOffset(position) {
    const margin = 8;
    const halfWidth = 73;
    if (position.x + halfWidth > width - margin) {
      return width - margin - (position.x + halfWidth);
    }
    if (position.x - halfWidth < margin) {
      return margin - (position.x - halfWidth);
    }
    return 0;
  }

  function authorLine(node) {
    const author = node.authors[0] || '佚名';
    const surname = author.includes(',') ? author.split(',')[0] : author.split(' ').slice(-1)[0];
    return `${surname} · ${node.year}`;
  }

  function isDimmed(node) {
    if (activeClusterId && node.clusterId !== activeClusterId) return true;
    return matchedIds ? !matchedIds.has(node.id) : false;
  }

  function isEdgeDimmed(edge) {
    if (activeClusterId) {
      const from = network.nodeMap.get(edge.from);
      const to = network.nodeMap.get(edge.to);
      if (from?.clusterId !== activeClusterId && to?.clusterId !== activeClusterId) return true;
    }
    if (matchedIds) {
      return !matchedIds.has(edge.from) && !matchedIds.has(edge.to);
    }
    return false;
  }

  function handleNodeClick(event, node) {
    if (moved) return;
    event.stopPropagation();
    dispatch('select', { id: node.id, event });
  }

  function handleNodeKeydown(event, node) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    dispatch('select', { id: node.id, event });
  }

  function handlePointerDown(event) {
    if (event.button !== 0) return;
    dragging = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: tx,
      startY: ty
    };
    moved = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function handlePointerMove(event) {
    if (!dragging || dragging.pointerId !== event.pointerId) return;
    const dx = event.clientX - dragging.x;
    const dy = event.clientY - dragging.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    tx = dragging.startX + dx;
    ty = dragging.startY + dy;
  }

  function handlePointerUp(event) {
    if (!dragging || dragging.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    dragging = null;
  }

  function handleBackgroundClick(event) {
    if (moved) {
      moved = false;
      return;
    }
    if (event.target === svgElement || event.target.classList.contains('graph-grid')) {
      dispatch('clear');
    }
  }

  function zoomBy(factor) {
    const nextScale = Math.min(2.2, Math.max(0.55, scale * factor));
    const px = width / 2;
    const py = height / 2;
    const worldX = (px - tx) / scale;
    const worldY = (py - ty) / scale;
    scale = nextScale;
    tx = px - worldX * scale;
    ty = py - worldY * scale;
  }

  function resetView() {
    scale = 1;
    tx = 0;
    ty = 0;
  }

  function handleWheel(event) {
    event.preventDefault();
    const rect = svgElement.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const worldX = (px - tx) / scale;
    const worldY = (py - ty) / scale;
    const nextScale = Math.min(2.2, Math.max(0.55, scale * (event.deltaY > 0 ? 0.9 : 1.1)));
    scale = nextScale;
    tx = px - worldX * scale;
    ty = py - worldY * scale;
  }
</script>

<div class="graph-host" bind:this={host}>
  <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions a11y-no-noninteractive-element-interactions -->
  <svg
    bind:this={svgElement}
    class:dragging
    class="network-svg"
    viewBox={`0 0 ${width} ${height}`}
    role="img"
    aria-label={`引用关系网络，共 ${network.nodes.length} 个文献节点、${network.edges.length} 条引用边`}
    on:pointerdown={handlePointerDown}
    on:pointermove={handlePointerMove}
    on:pointerup={handlePointerUp}
    on:pointercancel={handlePointerUp}
    on:click={handleBackgroundClick}
    on:wheel={handleWheel}
  >
    <defs>
      <pattern id="dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="1.5" cy="1.5" r="1.15" fill="#c8c3b6" opacity="0.55" />
      </pattern>
      <marker
        id="arrowhead"
        viewBox="0 0 10 10"
        refX="8"
        refY="5"
        markerWidth="5"
        markerHeight="5"
        orient="auto-start-reverse"
      >
        <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="context-stroke" />
      </marker>
      <filter id="node-shadow" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#21312b" flood-opacity="0.12" />
      </filter>
    </defs>

    <rect class="graph-grid" width={width} height={height} fill="url(#dot-grid)" />

    <g transform={`translate(${tx} ${ty}) scale(${scale})`}>
      <g class="edges" aria-hidden="true">
        {#each edgeGeometry as edge (edge.id)}
          {@const fromNode = network.nodeMap.get(edge.from)}
          {@const toNode = network.nodeMap.get(edge.to)}
          <path
            class:dimmed={isEdgeDimmed(edge)}
            class:active={activeClusterId && (fromNode?.clusterId === activeClusterId || toNode?.clusterId === activeClusterId)}
            class:selected={selectedSet.has(edge.from) || selectedSet.has(edge.to)}
            class="edge"
            d={edge.path}
            marker-end="url(#arrowhead)"
            style={`--edge-color: ${clusterColor(fromNode)}`}
          >
            <title>{edge.count > 1 ? `${edge.count} 条原始引用` : '引用关系'}</title>
          </path>
          {#if edge.count > 1}
            <g class:dimmed={isEdgeDimmed(edge)} class="edge-count" transform={`translate(${edge.label.x} ${edge.label.y})`}>
              <rect x="-16" y="-9" width="32" height="18" rx="9" />
              <text text-anchor="middle" dy="3.5">{edge.count}×</text>
            </g>
          {/if}
        {/each}
      </g>

      <g class="nodes">
        {#each positions as position (position.id)}
          {@const node = network.nodeMap.get(position.id)}
          {#if node}
            {@const radius = nodeRadius(node)}
            {@const color = clusterColor(node)}
            {@const dimmed = isDimmed(node)}
            {@const selected = selectedSet.has(node.id)}
            {@const labelShift = labelOffset(position)}
            <g
              class:dimmed
              class:selected
              class:uncited={node.uncited}
              class:merged={node.isMerged}
              class:hovered={hoveredId === node.id}
              class:hide-label={!showLabels && !selected && hoveredId !== node.id}
              class="node"
              transform={`translate(${position.x} ${position.y})`}
              role="button"
              tabindex="0"
              aria-label={`${node.title}，${node.year}，${node.uncited ? '未被引用' : `被引用 ${node.inDegree} 次`}`}
              aria-pressed={selected}
              on:click={(event) => handleNodeClick(event, node)}
              on:pointerdown|stopPropagation={() => {}}
              on:keydown={(event) => handleNodeKeydown(event, node)}
              on:mouseenter={() => (hoveredId = node.id)}
              on:mouseleave={() => (hoveredId = null)}
            >
              <title>{node.title} · {node.authorText} · {node.year}</title>
              {#if selected}
                <circle class="selection-orbit" r={radius + 10} />
              {/if}
              {#if node.uncited}
                <circle class="uncited-orbit" r={radius + 6} stroke={color} />
              {/if}
              {#if node.isMerged}
                <circle class="merge-orbit" r={radius + 4} stroke={color} />
              {/if}
              <circle class="node-halo" r={radius + 2} fill={color} opacity="0.14" />
              <circle
                class="node-body"
                r={radius}
                fill={color}
                filter={selected ? 'url(#node-shadow)' : undefined}
              />
              <text class="node-mark" text-anchor="middle" dy="5" fill="#fffdf7">
                {node.isMerged ? `×${node.rawCount}` : node.inDegree}
              </text>
              {#if node.uncited}
                <g class="uncited-flag" transform={`translate(${radius - 1} ${-radius + 1})`}>
                  <circle r="6.5" fill="#fffaf0" stroke={color} />
                  <circle r="1.8" fill={color} />
                </g>
              {/if}
              <g class="node-label" transform={`translate(${labelShift} ${radius + 9})`}>
                <rect x="-73" y="0" width="146" height="35" rx="8" />
                <text class="node-title" text-anchor="middle" y="14">{shortTitle(node)}</text>
                <text class="node-meta" text-anchor="middle" y="27">{authorLine(node)}</text>
              </g>
            </g>
          {/if}
        {/each}
      </g>
    </g>
  </svg>

  <div class="graph-controls" aria-label="图谱缩放控制">
    <button class="icon-button" title="放大" aria-label="放大" on:click={() => zoomBy(1.18)}>
      <Icon name="zoomIn" size={17} />
    </button>
    <button class="icon-button" title="缩小" aria-label="缩小" on:click={() => zoomBy(0.85)}>
      <Icon name="zoomOut" size={17} />
    </button>
    <span class="control-divider"></span>
    <button class="icon-button" title="适应画布" aria-label="适应画布" on:click={resetView}>
      <Icon name="focus" size={17} />
    </button>
  </div>

  <div class="graph-legend">
    <button
      class:off={!showLabels}
      class="legend-toggle"
      on:click={() => {
        labelsTouched = true;
        showLabels = !showLabels;
      }}
    >
      <span class="legend-line"></span>
      显示标题
    </button>
    <span class="legend-note"><span class="legend-dashed"></span>虚线环 = 未被引用</span>
  </div>

  {#if network.nodes.length === 0}
    <div class="empty-graph">
      <Icon name="network" size={32} />
      <strong>还没有文献节点</strong>
      <span>导入书目文件后，引用网络会显示在这里。</span>
    </div>
  {/if}
</div>

<style>
  .graph-host {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 440px;
    overflow: hidden;
    background:
      radial-gradient(circle at 25% 18%, rgba(233, 192, 95, 0.07), transparent 30%),
      linear-gradient(145deg, #fbfaf6 0%, #f7f5ee 100%);
  }

  .network-svg {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
    cursor: grab;
    user-select: none;
  }

  .network-svg.dragging {
    cursor: grabbing;
  }

  .edge {
    fill: none;
    stroke: var(--edge-color, #78867f);
    stroke-opacity: 0.34;
    stroke-width: 1.25;
    transition: opacity 180ms ease, stroke-opacity 180ms ease, stroke-width 180ms ease;
  }

  .edge.active,
  .edge.selected {
    stroke-opacity: 0.75;
    stroke-width: 1.9;
  }

  .edge.dimmed {
    opacity: 0.1;
  }

  .edge-count rect {
    fill: #fbfaf6;
    stroke: #d6d0c2;
    stroke-width: 1;
  }

  .edge-count text {
    fill: #7b776d;
    font-size: 9px;
    font-weight: 650;
  }

  .edge-count {
    pointer-events: none;
    opacity: 0.9;
  }

  .edge-count.dimmed {
    opacity: 0.12;
  }

  .node {
    outline: none;
    cursor: pointer;
    transition: opacity 180ms ease;
  }

  .node.dimmed {
    opacity: 0.22;
  }

  .node:hover .node-body,
  .node:focus-visible .node-body {
    filter: brightness(1.04);
  }

  .node:focus-visible .selection-orbit {
    stroke: #292f2b;
  }

  .node-body {
    stroke: rgba(255, 253, 247, 0.95);
    stroke-width: 2.2;
    transition: filter 150ms ease;
  }

  .node-mark {
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 11px;
    font-weight: 700;
    pointer-events: none;
  }

  .selection-orbit {
    fill: rgba(255, 252, 242, 0.7);
    stroke: #26322d;
    stroke-width: 2;
    stroke-dasharray: 4 4;
    animation: orbit-spin 9s linear infinite;
  }

  .uncited-orbit,
  .merge-orbit {
    fill: none;
    stroke-width: 1.2;
    stroke-dasharray: 2.5 3.5;
    opacity: 0.85;
  }

  .merge-orbit {
    stroke-dasharray: none;
    opacity: 0.45;
    stroke-width: 1;
  }

  .node-label {
    pointer-events: none;
  }

  .node.hide-label .node-label {
    display: none;
  }

  .node-label rect {
    fill: rgba(253, 251, 245, 0.94);
    stroke: rgba(206, 199, 184, 0.72);
    stroke-width: 0.8;
  }

  .node-title {
    fill: #2c332f;
    font-size: 10.5px;
    font-weight: 650;
  }

  .node-meta {
    fill: #8a857a;
    font-size: 8.5px;
    font-weight: 500;
  }

  .node.selected .node-label rect {
    stroke: #5c645e;
    stroke-width: 1.2;
  }

  .graph-controls {
    position: absolute;
    top: 14px;
    right: 14px;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px;
    border: 1px solid #ddd7ca;
    border-radius: 10px;
    background: rgba(253, 251, 245, 0.93);
    box-shadow: 0 6px 20px rgba(39, 45, 40, 0.08);
    backdrop-filter: blur(8px);
  }

  .icon-button {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: #667069;
    cursor: pointer;
  }

  .icon-button:hover {
    background: #eee9dd;
    color: #242c27;
  }

  .control-divider {
    width: 1px;
    height: 18px;
    margin: 0 3px;
    background: #ddd7ca;
  }

  .graph-legend {
    position: absolute;
    left: 15px;
    bottom: 13px;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 7px 10px;
    border: 1px solid rgba(218, 212, 200, 0.8);
    border-radius: 9px;
    background: rgba(253, 251, 245, 0.88);
    color: #777c74;
    font-size: 10px;
    backdrop-filter: blur(8px);
  }

  .legend-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .legend-toggle.off {
    opacity: 0.5;
  }

  .legend-line {
    width: 18px;
    height: 1px;
    background: #5d6b64;
  }

  .legend-note {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .legend-dashed {
    width: 13px;
    height: 13px;
    border: 1px dashed #8b918a;
    border-radius: 50%;
  }

  .empty-graph {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: #7f827a;
    text-align: center;
  }

  .empty-graph strong {
    color: #39413c;
    font-size: 14px;
  }

  .empty-graph span {
    font-size: 12px;
  }

  @keyframes orbit-spin {
    to {
      stroke-dashoffset: -24;
    }
  }

  @media (max-width: 1100px) {
    .graph-legend .legend-note {
      display: none;
    }
  }
</style>
