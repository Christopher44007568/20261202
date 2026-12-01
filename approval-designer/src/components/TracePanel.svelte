<script lang="ts">
  import { OUTCOME_LABELS } from '../lib/graph';
  import type { Graph, Sample, TraceResult } from '../lib/types';

  let {
    samples,
    traces,
    selectedIndex,
    graph,
    onselect,
    onaddsample,
    onremovesample
  }: {
    samples: Sample[];
    traces: TraceResult[];
    selectedIndex: number;
    graph: Graph;
    onselect: (index: number) => void;
    onaddsample: () => void;
    onremovesample: (index: number) => void;
  } = $props();

  const active = $derived(traces[selectedIndex]);
  const activeSample = $derived(samples[selectedIndex]);

  function nodeTitle(id: string): string {
    return graph.nodes.find((node) => node.id === id)?.title ?? id;
  }

  function outcomeLabel(trace: TraceResult): string {
    if (trace.error) return '执行中断';
    const node = trace.outcomeNodeId
      ? graph.nodes.find((item) => item.id === trace.outcomeNodeId)
      : undefined;
    return node?.type === 'outcome' ? OUTCOME_LABELS[node.kind] : '无结果';
  }
</script>

<section class="trace-panel">
  <div class="head">
    <h3>本地样例追踪</h3>
    <button class="small" onclick={onaddsample}>+ 样例</button>
  </div>

  <div class="sample-list">
    {#each samples as sample, index (sample.id)}
      {@const trace = traces[index]}
      <button
        class="sample-chip"
        class:active={index === selectedIndex}
        class:error={!!trace?.error}
        onclick={() => onselect(index)}
      >
        <span class="idx">#{index + 1}</span>
        <span class="name">{sample.name}</span>
        <span class="status">{outcomeLabel(trace)}</span>
      </button>
    {/each}
  </div>

  {#if activeSample}
    <div class="detail">
      <div class="detail-head">
        <strong>#{selectedIndex + 1} {activeSample.name}</strong>
        <button class="link-danger" onclick={() => onremovesample(selectedIndex)}>删除</button>
      </div>

      <div class="data-grid">
        {#each Object.entries(activeSample.data) as [key, value] (key)}
          <div class="data-cell">
            <span class="k">{key}</span>
            <span class="v">{String(value)}</span>
          </div>
        {/each}
      </div>

      {#if active?.error}
        <p class="error-box">⚠ {active.error}</p>
      {:else}
        <ol class="steps">
          {#each active?.steps ?? [] as step (step.nodeId + step.kind + step.detail)}
            <li class="step" data-kind={step.kind}>
              <span class="step-node">{nodeTitle(step.nodeId)}</span>
              <span class="step-detail">{step.detail}</span>
            </li>
          {/each}
        </ol>
        <p class="path-line">
          命中路径：{(active?.pathNodeIds ?? []).map(nodeTitle).join(' → ')}
        </p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .trace-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h3 {
    margin: 0;
    font-size: 15px;
  }
  .sample-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 220px;
    overflow: auto;
  }
  .sample-chip {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 8px;
    align-items: center;
    text-align: left;
    padding: 7px 10px;
    border-radius: 8px;
    border: 1px solid #e1e5ec;
    background: #fff;
    cursor: pointer;
    font-size: 12px;
  }
  .sample-chip.active {
    border-color: #e0455a;
    background: #fdecef;
  }
  .sample-chip.error .status {
    color: #e0455a;
    font-weight: 700;
  }
  .idx {
    color: #8a94a6;
    font-weight: 700;
  }
  .name {
    color: #1f2733;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .status {
    color: #3b6fe0;
    font-weight: 600;
  }
  .detail {
    border-top: 1px solid #eef0f4;
    padding-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .detail-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 13px;
  }
  .data-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }
  .data-cell {
    background: #f4f6fa;
    border-radius: 6px;
    padding: 5px 7px;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .k {
    font-size: 10px;
    color: #8a94a6;
  }
  .v {
    font-size: 12px;
    color: #1f2733;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .steps {
    margin: 0;
    padding-left: 18px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .step {
    font-size: 12px;
    display: flex;
    flex-direction: column;
  }
  .step-node {
    font-weight: 700;
    color: #1f2733;
  }
  .step-detail {
    color: #5b6577;
  }
  .step[data-kind='fallback'] .step-detail {
    color: #d98a1f;
  }
  .step[data-kind='branch'] .step-detail {
    color: #3b6fe0;
  }
  .step[data-kind='end'] .step-detail {
    color: #1f9d57;
  }
  .path-line {
    margin: 0;
    font-size: 11px;
    color: #e0455a;
    background: #fdecef;
    border-radius: 6px;
    padding: 6px 8px;
    line-height: 1.6;
  }
  .error-box {
    margin: 0;
    font-size: 12px;
    color: #e0455a;
    background: #fdecef;
    border-radius: 6px;
    padding: 8px;
  }
  button.small {
    padding: 4px 10px;
    font-size: 12px;
    border-radius: 6px;
    border: 1px solid #3b6fe0;
    background: #3b6fe0;
    color: #fff;
    cursor: pointer;
  }
  .link-danger {
    border: none;
    background: none;
    color: #e0455a;
    font-size: 12px;
    cursor: pointer;
  }
</style>
