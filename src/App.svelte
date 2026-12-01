<script>
  import sampleData from '../data/sample-org.json';
  import {
    delegationStatus,
    findCycleDelegations,
    reportViolations,
    vacantResponsibilities,
    authorityPath,
    buildIndex
  } from './lib/org-graph.js';
  import { computeLayout, reportEdgePath, delegationEdgePath } from './lib/layout.js';
  import PositionCard from './lib/PositionCard.svelte';

  const data = sampleData;
  const { positions, departments } = buildIndex(data);
  const layout = computeLayout(data);

  let asOf = $state(data.asOf);
  let showInactive = $state(false);
  let selectedId = $state('cto');

  const statusOf = (d) => delegationStatus(d, asOf);
  const delegationsWithStatus = $derived(
    data.delegations.map((d) => ({ ...d, status: statusOf(d) }))
  );
  const activeDelegations = $derived(delegationsWithStatus.filter((d) => d.status === 'active'));
  const cycleIds = $derived(findCycleDelegations(data.delegations, asOf));
  const violations = $derived(reportViolations(data));
  const violationMap = $derived(new Map(violations.map((v) => [v.positionId, v])));
  const vacantList = $derived(vacantResponsibilities(data, asOf));
  const vacantRespIds = $derived(new Set(vacantList.map((v) => v.responsibilityId)));

  const visibleDelegations = $derived(
    showInactive ? delegationsWithStatus : activeDelegations
  );

  const reportEdges = $derived(
    data.positions.flatMap((pos) =>
      pos.reportsTo.map((parentId) => {
        const fromBox = layout.positionBoxes.get(pos.id);
        const toBox = layout.positionBoxes.get(parentId);
        return {
          key: `${pos.id}-${parentId}`,
          path: reportEdgePath(fromBox, toBox),
          multi: pos.reportsTo.length > 1
        };
      })
    )
  );

  const delegationEdges = $derived(
    (() => {
      const laneMap = new Map();
      return visibleDelegations.map((d) => {
        const pairKey = [d.fromPositionId, d.toPositionId].sort().join('->');
        const lane = laneMap.get(pairKey) ?? 0;
        laneMap.set(pairKey, lane + 1);
        const fromBox = layout.positionBoxes.get(d.fromPositionId);
        const toBox = layout.positionBoxes.get(d.toPositionId);
        return {
          ...d,
          cycle: cycleIds.has(d.id),
          path: delegationEdgePath(fromBox, toBox, lane)
        };
      });
    })()
  );

  const selected = $derived(positions.get(selectedId));
  const pathResult = $derived(authorityPath(selectedId, data, asOf));
  const selectedVacant = $derived(vacantList.filter((v) => v.positionId === selectedId));

  const statusLabel = { active: '生效中', expired: '已过期', future: '未生效' };
  const respName = (rid) => {
    for (const pos of data.positions) {
      const hit = pos.responsibilities.find((r) => r.id === rid);
      if (hit) return hit.name;
    }
    return rid;
  };

  let stats = $derived({
    active: activeDelegations.length,
    cycle: cycleIds.size,
    vacant: vacantList.length,
    uncovered: vacantList.filter((v) => !v.coveredByDelegation).length,
    multiReport: violations.filter((v) => v.type === 'multi-report').length
  });

  function resetDate() {
    asOf = data.asOf;
  }
</script>

<div class="app-shell">
  <header class="toolbar">
    <h1>组织职责关系图</h1>
    <label>
      基准日期
      <input type="date" bind:value={asOf} max="2028-12-31" />
    </label>
    <button class="toggle" onclick={resetDate}>恢复样例日期</button>
    <button
      class="toggle"
      aria-pressed={showInactive}
      onclick={() => (showInactive = !showInactive)}
    >
      {showInactive ? '隐藏失效代理' : '显示失效代理'}
    </button>
    <span class="badge muted">生效代理 {stats.active}</span>
    <span class="badge danger">循环代理 {stats.cycle}</span>
    <span class="badge warn">空缺职责 {stats.vacant}（未覆盖 {stats.uncovered}）</span>
    <span class="badge warn">多重汇报 {stats.multiReport}</span>
  </header>

  <main class="stage">
    <svg width={layout.width} height={layout.height} viewBox="0 0 {layout.width} {layout.height}">
      <defs>
        <marker id="arrow-report" viewBox="0 0 10 10" refX="9" refY="5"
          markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--report)" />
        </marker>
        <marker id="arrow-delegate" viewBox="0 0 10 10" refX="9" refY="5"
          markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--delegate)" />
        </marker>
        <marker id="arrow-danger" viewBox="0 0 10 10" refX="9" refY="5"
          markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--danger)" />
        </marker>
        <marker id="arrow-expired" viewBox="0 0 10 10" refX="9" refY="5"
          markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--expired)" />
        </marker>
      </defs>

      {#each layout.columns as column (column.id)}
        <g>
          <rect x={column.x} y={column.y} width={column.width} height={column.height}
            rx="14" class="dept-bg" />
          <text x={column.x + 16} y={column.y + 32} class="dept-name">{column.name}</text>
          <text x={column.x + column.width - 16} y={column.y + 32}
            text-anchor="end" class="dept-code">{column.code}</text>
        </g>
      {/each}

      {#each reportEdges as edge (edge.key)}
        <path d={edge.path} class="edge edge-report"
          class:edge-multi={edge.multi}
          marker-end="url(#arrow-report)" />
      {/each}

      {#each delegationEdges as edge (edge.id)}
        <path
          d={edge.path}
          class="edge edge-delegate"
          class:edge-cycle={edge.cycle}
          class:edge-expired={edge.status === 'expired'}
          class:edge-future={edge.status === 'future'}
          marker-end={edge.cycle
            ? 'url(#arrow-danger)'
            : edge.status === 'active'
              ? 'url(#arrow-delegate)'
              : 'url(#arrow-expired)'}
        />
      {/each}

      {#each data.positions as pos (pos.id)}
        <PositionCard
          position={pos}
          box={layout.positionBoxes.get(pos.id)}
          departmentName={departments.get(pos.deptId)?.name ?? ''}
          {activeDelegations}
          allDelegations={delegationsWithStatus}
          {cycleIds}
          violation={violationMap.get(pos.id) ?? null}
          vacantIds={vacantRespIds}
          selected={selectedId === pos.id}
          onselect={(id) => (selectedId = id)}
        />
      {/each}
    </svg>
  </main>

  <footer class="bottom-panel">
    <section>
      <h2>权限路径 · {selected?.name ?? '未选择'}</h2>
      {#if selected}
        <p class="empty-note">
          实际持权人：
          <strong>{pathResult.effectiveHolder ?? '无（岗位空缺且无代理）'}</strong>
          {#if pathResult.hitCycle}<span class="badge danger" style="margin-left:8px">路径含循环代理</span>{/if}
        </p>
        {#if pathResult.chain.length === 0}
          <p class="empty-note">无生效代理，权限停留在本岗位。</p>
        {:else}
          <table>
            <thead>
              <tr><th>环节</th><th>代理职责</th><th>状态</th></tr>
            </thead>
            <tbody>
              {#each pathResult.chain as step, idx (step.delegationId)}
                <tr>
                  <td>
                    {idx + 1}. {positions.get(step.from)?.name}
                    → {positions.get(step.to)?.name}
                  </td>
                  <td>{respName(step.responsibilityId)}</td>
                  <td>
                    {#if step.cyclic}
                      <span class="badge danger">循环</span>
                    {:else if step.multiDelegateConflict}
                      <span class="badge warn">多代理冲突</span>
                    {:else}
                      <span class="badge ok">生效</span>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
        {#each selectedVacant as v (v.responsibilityId)}
          <p class="empty-note" style="margin-top:6px">
            空缺职责「{v.name}」
            {#if v.coveredByDelegation}
              已由代理 {v.coveredByDelegation} 临时覆盖
            {:else}
              <strong style="color:var(--danger)">无任何代理覆盖，权限悬空</strong>
            {/if}
          </p>
        {/each}
      {/if}
    </section>

    <section>
      <h2>空缺职责与约束</h2>
      <table>
        <thead>
          <tr><th>岗位</th><th>职责</th><th>代理覆盖</th></tr>
        </thead>
        <tbody>
          {#each vacantList as v, idx (`${v.positionId}-${v.responsibilityId}`)}
            <tr>
              <td>{positions.get(v.positionId)?.name}</td>
              <td>{v.name}</td>
              <td>
                {#if v.coveredByDelegation}
                  <span class="badge ok">已覆盖</span>
                {:else}
                  <span class="badge danger">悬空</span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#each violations as v (v.positionId + v.type)}
        <p class="empty-note" style="margin-top:6px;color:var(--warn)">
          {positions.get(v.positionId)?.name}：{v.message}
        </p>
      {/each}
    </section>

    <section>
      <h2>代理记录（基准日 {asOf}）</h2>
      <table>
        <thead>
          <tr><th>委托岗位</th><th>受托岗位</th><th>有效期</th><th>状态</th></tr>
        </thead>
        <tbody>
          {#each delegationsWithStatus as d (d.id)}
            <tr class:row-cycle={cycleIds.has(d.id)}>
              <td>{positions.get(d.fromPositionId)?.name}</td>
              <td>{positions.get(d.toPositionId)?.name}</td>
              <td>{d.startDate} ~ {d.endDate}</td>
              <td>
                {#if cycleIds.has(d.id)}
                  <span class="badge danger">循环代理</span>
                {:else if d.status === 'active'}
                  <span class="badge ok">{statusLabel.active}</span>
                {:else if d.status === 'expired'}
                  <span class="badge muted">{statusLabel.expired}</span>
                {:else}
                  <span class="badge muted">{statusLabel.future}</span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      <div class="legend" style="margin-top:10px">
        <span><i style="border-color:var(--report)"></i>实线汇报</span>
        <span><i style="border-color:var(--delegate);border-top-style:dashed"></i>生效代理</span>
        <span><i style="border-color:var(--danger);border-top-style:dashed"></i>循环代理</span>
        <span><i style="border-color:var(--expired);border-top-style:dotted"></i>过期/未生效</span>
      </div>
    </section>
  </footer>
</div>

<style>
  .dept-bg {
    fill: #eef2f9;
    stroke: #d4dcec;
    stroke-width: 1;
  }
  .dept-name {
    font-size: 14px;
    font-weight: 700;
    fill: var(--ink);
  }
  .dept-code {
    font-size: 11px;
    fill: var(--muted);
    letter-spacing: 0.08em;
  }
  .edge {
    fill: none;
    stroke-width: 1.8;
  }
  .edge-report {
    stroke: var(--report);
  }
  .edge-multi {
    stroke: var(--warn);
    stroke-width: 2.2;
  }
  .edge-delegate {
    stroke: var(--delegate);
    stroke-dasharray: 8 5;
  }
  .edge-cycle {
    stroke: var(--danger);
    stroke-width: 2.6;
    stroke-dasharray: 7 4;
  }
  .edge-expired {
    stroke: var(--expired);
    stroke-dasharray: 2 5;
  }
  .edge-future {
    stroke: var(--expired);
    stroke-dasharray: 2 5;
    opacity: 0.7;
  }
  .row-cycle td {
    background: var(--danger-soft);
    font-weight: 600;
  }
  .bottom-panel section {
    min-width: 0;
  }
</style>
