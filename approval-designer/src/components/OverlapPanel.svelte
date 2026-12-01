<script lang="ts">
  import type { Graph, OverlapWarning, Sample } from '../lib/types';

  let {
    warnings,
    graph,
    samples,
    onfocusnode
  }: {
    warnings: OverlapWarning[];
    graph: Graph;
    samples: Sample[];
    onfocusnode: (nodeId: string) => void;
  } = $props();

  function branchLabel(nodeId: string, branchId: string): string {
    const node = graph.nodes.find((item) => item.id === nodeId);
    if (node?.type !== 'condition') return branchId;
    return node.branches.find((branch) => branch.id === branchId)?.label ?? branchId;
  }

  function nodeTitle(nodeId: string): string {
    return graph.nodes.find((item) => item.id === nodeId)?.title ?? nodeId;
  }

  function sampleNames(indexes: number[]): string {
    return indexes
      .map((index) => {
        const sample = samples[index - 1];
        return sample ? `#${index} ${sample.name}` : `#${index}`;
      })
      .join('、');
  }
</script>

<section class="overlap-panel">
  <h3>互斥条件重叠检查</h3>
  {#if warnings.length === 0}
    <p class="ok">✓ 当前所有条件节点的分支在本地样例上均未出现重叠。</p>
  {:else}
    <p class="summary">发现 {warnings.length} 处分支重叠（靠前的分支会优先生效）：</p>
    {#each warnings as warning, index (`${warning.nodeId}-${warning.branchAId}-${warning.branchBId}`)}
      <div class="warning">
        <div class="warning-head">
          <span class="badge">#{index + 1}</span>
          <button class="link" onclick={() => onfocusnode(warning.nodeId)}>
            {nodeTitle(warning.nodeId)}
          </button>
        </div>
        <p class="branches">
          「{branchLabel(warning.nodeId, warning.branchAId)}」与
          「{branchLabel(warning.nodeId, warning.branchBId)}」同时命中
        </p>
        <p class="samples">
          命中样例序号：
          {#each warning.sampleIndexes as sampleIndex, i (sampleIndex)}
            <span class="sample-tag">#{sampleIndex}</span>
            {#if i < warning.sampleIndexes.length - 1}、{/if}
          {/each}
        </p>
        <p class="names">{sampleNames(warning.sampleIndexes)}</p>
      </div>
    {/each}
  {/if}
</section>

<style>
  .overlap-panel {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  h3 {
    margin: 0;
    font-size: 15px;
  }
  .ok {
    margin: 0;
    font-size: 12px;
    color: #1f9d57;
    background: #ecfdf3;
    border-radius: 6px;
    padding: 8px 10px;
  }
  .summary {
    margin: 0;
    font-size: 12px;
    color: #b45309;
  }
  .warning {
    border: 1px solid #f3d6a3;
    background: #fffaf0;
    border-radius: 8px;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .warning-head {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .badge {
    background: #d98a1f;
    color: #fff;
    border-radius: 50%;
    width: 20px;
    height: 20px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
  }
  .link {
    border: none;
    background: none;
    color: #3b6fe0;
    font-weight: 700;
    font-size: 13px;
    cursor: pointer;
    padding: 0;
  }
  .branches {
    margin: 0;
    font-size: 12px;
    color: #4a5468;
  }
  .samples {
    margin: 0;
    font-size: 12px;
    color: #1f2733;
  }
  .sample-tag {
    display: inline-block;
    background: #e0455a;
    color: #fff;
    border-radius: 4px;
    padding: 1px 6px;
    font-size: 11px;
    margin: 1px 0;
  }
  .names {
    margin: 0;
    font-size: 11px;
    color: #8a94a6;
  }
</style>
