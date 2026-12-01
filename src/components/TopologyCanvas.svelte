<script>
  import { studio } from '../lib/studio.svelte.js';
  import { edgePath } from '../lib/layout.js';
  import TreeCard from './TreeCard.svelte';

  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let dragging = $state(false);
  let start = $state({ x: 0, y: 0, panX: 0, panY: 0 });

  const layout = $derived(studio.layout);
  const canvasWidth = $derived(layout.bounds.width + 160);
  const canvasHeight = $derived(layout.bounds.height + 120);

  function isActive(edge) {
    return studio.trace.activeEdges.some(
      (item) =>
        item.from === edge.from &&
        item.to === edge.to &&
        (edge.kind === 'default' ? item.kind === 'default' : item.branchId === edge.branchId)
    );
  }

  function startPan(event) {
    if (event.target.closest('.card')) return;
    dragging = true;
    start = { x: event.clientX, y: event.clientY, panX, panY };
  }

  function onPan(event) {
    if (!dragging) return;
    panX = start.panX + (event.clientX - start.x);
    panY = start.panY + (event.clientY - start.y);
  }

  function endPan() {
    dragging = false;
  }

  function resetView() {
    zoom = 1;
    panX = 0;
    panY = 0;
  }

  const stepCount = $derived(studio.trace.steps.length);
  const leafName = $derived(studio.trace.leaf?.name ?? '未抵达结果');
</script>

<section class="center">
  <div class="canvas-head">
    <div>
      <div class="en">LIVE TOPOLOGY</div>
      <h2>路径拓扑</h2>
    </div>
    <div class="legend">
      <span><i class="dot purple"></i>条件</span>
      <span><i class="dot green"></i>结果</span>
      <span><i class="dash"></i>默认</span>
      <button class="icon-btn" title="复位视图" onclick={resetView}>⟲</button>
    </div>
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="viewport"
    class:grabbing={dragging}
    role="application"
    aria-label="决策树拓扑画布，可拖拽平移、滚轮缩放"
    onmousedown={startPan}
    onmousemove={onPan}
    onmouseup={endPan}
    onmouseleave={endPan}
    onwheel={(event) => {
      zoom = Math.min(1.4, Math.max(0.55, zoom - Math.sign(event.deltaY) * 0.08));
    }}
  >
    <div
      class="canvas"
      style={`width:${canvasWidth}px;height:${canvasHeight}px;transform:translate(${panX}px, ${panY}px) scale(${zoom})`}
    >
      <svg width={canvasWidth} height={canvasHeight} class="edges">
        <defs>
          <marker id="arrow" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
            <path d="M0,0 L8,4.5 L0,9 Z" fill="#46537a" />
          </marker>
          <marker id="arrow-active" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
            <path d="M0,0 L8,4.5 L0,9 Z" fill="#f0b45a" />
          </marker>
        </defs>
        {#each layout.edges as edge (edge.id)}
          {@const active = isActive(edge)}
          <path
            d={edgePath(layout, edge)}
            class="edge"
            class:default-edge={edge.kind === 'default'}
            class:active-edge={active}
            marker-end={`url(#${active ? 'arrow-active' : 'arrow'})`}
          />
        {/each}
      </svg>

      {#each Object.entries(layout.positions) as [id, position] (id)}
        {@const node = studio.model.nodes[id]}
        {#if node}
          <div
            class="card-slot"
            style={`left:${position.x}px;top:${position.y}px;width:${position.width}px;height:${position.height}px`}
          >
            <TreeCard {node} {position} />
          </div>
        {/if}
      {/each}

      {#if Object.keys(studio.model.nodes).length === 0}
        <div class="empty">
          <p>画布还是空的</p>
          <span>从左侧添加条件节点或叶子结果开始搭建决策树。</span>
        </div>
      {/if}
    </div>
  </div>

  <div class="canvas-foot">
    <span class="trace-hint"><i class="dot accent"></i>样例路径实时高亮</span>
    <span>{stepCount} 步 · 已抵达 {leafName}</span>
  </div>
</section>

<style>
  .center {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    background:
      radial-gradient(circle at 30% 20%, rgba(157, 123, 216, 0.06), transparent 45%),
      var(--bg);
  }
  .canvas-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 22px 10px;
  }
  .en {
    font-size: 10px;
    letter-spacing: 2px;
    color: var(--text-faint);
  }
  h2 {
    margin: 4px 0 0;
    font-size: 17px;
  }
  .legend {
    display: flex;
    align-items: center;
    gap: 14px;
    color: var(--text-dim);
    font-size: 11px;
  }
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-right: 5px;
  }
  .dot.purple {
    background: var(--purple);
  }
  .dot.green {
    background: var(--green);
  }
  .dot.accent {
    background: var(--accent);
  }
  .dash {
    display: inline-block;
    width: 18px;
    height: 0;
    border-top: 2px dashed var(--text-faint);
    margin-right: 5px;
    vertical-align: middle;
  }
  .viewport {
    flex: 1;
    overflow: auto;
    cursor: grab;
    background-image: radial-gradient(rgba(92, 104, 134, 0.16) 1px, transparent 1px);
    background-size: 26px 26px;
  }
  .viewport.grabbing {
    cursor: grabbing;
  }
  .canvas {
    position: relative;
    transform-origin: 0 0;
  }
  .edges {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .edge {
    fill: none;
    stroke: #3a4768;
    stroke-width: 1.8;
    transition: stroke 0.15s ease, stroke-width 0.15s ease;
  }
  .default-edge {
    stroke-dasharray: 6 6;
  }
  .active-edge {
    stroke: var(--accent);
    stroke-width: 3;
    filter: drop-shadow(0 0 6px rgba(240, 180, 90, 0.55));
  }
  .card-slot {
    position: absolute;
  }
  .empty {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    text-align: center;
    color: var(--text-faint);
  }
  .empty p {
    font-size: 16px;
    color: var(--text-dim);
    margin: 0 0 6px;
  }
  .canvas-foot {
    flex-shrink: 0;
    display: flex;
    justify-content: space-between;
    padding: 10px 22px;
    border-top: 1px solid var(--border);
    color: var(--text-faint);
    font-size: 11px;
    background: rgba(15, 21, 36, 0.7);
  }
  .trace-hint {
    color: var(--text-dim);
  }
</style>
