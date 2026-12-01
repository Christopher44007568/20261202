<script>
  let {
    position,
    box,
    departmentName,
    activeDelegations = [],
    allDelegations = [],
    cycleIds = new Set(),
    violation = null,
    vacantIds = new Set(),
    selected = false,
    onselect
  } = $props();

  const outgoing = $derived(allDelegations.filter((d) => d.fromPositionId === position.id));
  const activeOut = $derived(outgoing.filter((d) => activeDelegations.some((a) => a.id === d.id)));
  const inCycle = $derived(activeOut.some((d) => cycleIds.has(d.id)));
</script>

<g
  class="position-card"
  class:selected={selected}
  class:vacant-card={position.holder === null}
  class:cycle-card={inCycle}
  transform="translate({box.x},{box.y})"
  role="button"
  tabindex="0"
  onclick={() => onselect(position.id)}
  onkeydown={(e) => e.key === 'Enter' && onselect(position.id)}
>
  <rect width={box.width} height={box.height} rx="12" ry="12" class="card-bg" />
  {#if inCycle}
    <rect width={box.width} height={box.height} rx="12" ry="12" class="cycle-ring" />
  {/if}

  <text x="14" y="22" class="dept-tag">{departmentName}</text>
  <text x="14" y="44" class="pos-name">{position.name}</text>
  <text x={box.width - 14} y="44" text-anchor="end" class="holder">
    {position.holder ?? '岗位空缺'}
  </text>

  {#if violation}
    <g transform="translate({box.width - 84},8)">
      <rect width="76" height="20" rx="10" class="pill pill-warn" />
      <text x="38" y="22" text-anchor="middle" class="pill-text">
        {violation.type === 'multi-report' ? '多重汇报' : '缺汇报线'}
      </text>
    </g>
  {/if}

  <line x1="12" y1="56" x2={box.width - 12} y2="56" class="divider" />

  <text x="14" y="72" class="section-label">主责</text>
  {#each position.responsibilities as resp, idx (resp.id)}
    <g transform="translate(14,{78 + idx * 18})">
      <circle r="3.5" class={resp.vacant || position.holder === null ? 'dot dot-vacant' : 'dot dot-ok'} />
      <text x="10" y="4" class="resp-name" class:resp-vacant={resp.vacant || position.holder === null}>
        {resp.name}
        {#if vacantIds.has(resp.id)}（空缺）{/if}
      </text>
    </g>
  {/each}

  {#if activeOut.length > 0}
    <text x="14" y={box.height - 14} class="section-label delegate-label">
      代理中 {activeOut.length} 项{#if inCycle} · 循环代理{/if}
    </text>
  {/if}
</g>

<style>
  .position-card { cursor: pointer; }
  .card-bg {
    fill: #ffffff;
    stroke: var(--line);
    stroke-width: 1.2;
    filter: drop-shadow(0 2px 5px rgba(28, 36, 51, 0.08));
  }
  .selected .card-bg { stroke: var(--primary); stroke-width: 2; }
  .vacant-card .card-bg { stroke: var(--danger); stroke-dasharray: 6 4; }
  .cycle-ring {
    fill: none;
    stroke: var(--danger);
    stroke-width: 2.5;
    rx: 12;
  }
  .dept-tag { font-size: 10px; fill: var(--muted); }
  .pos-name { font-size: 15px; font-weight: 700; fill: var(--ink); }
  .holder { font-size: 12px; fill: var(--muted); }
  .vacant-card .holder { fill: var(--danger); font-weight: 700; }
  .divider { stroke: var(--line); stroke-width: 1; }
  .section-label { font-size: 10px; fill: var(--muted); font-weight: 600; }
  .delegate-label { fill: var(--delegate); }
  .resp-name { font-size: 12px; fill: var(--ink); }
  .resp-vacant { fill: var(--danger); font-weight: 600; }
  .dot-ok { fill: var(--ok); }
  .dot-vacant { fill: var(--danger); }
  .pill-warn { fill: var(--warn-soft); stroke: var(--warn); stroke-width: 1; }
  .pill-text { font-size: 10px; fill: var(--warn); font-weight: 700; }
</style>
