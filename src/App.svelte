<script>
  import GraphView from './lib/GraphView.svelte';
  import FilterPanel from './lib/FilterPanel.svelte';
  import { ui, baseData } from './lib/graphStore.js';

  $: selected = $ui.selectedId
    ? $baseData.papers.find((p) => p.id === $ui.selectedId)
    : null;
</script>

<main>
  <header>
    <h1>引用簇清理图</h1>
    <p class="sub">
      单击节点选择 · 双击或 + 展开详情 · ⇄ 加入合并集
      {#if selected}
        <span class="sel">当前选中：{selected.title}（{selected.year}）</span>
      {/if}
    </p>
  </header>
  <div class="body">
    <FilterPanel />
    <div class="canvas">
      <GraphView />
    </div>
  </div>
</main>

<style>
  :global(body) {
    margin: 0;
    font-family: 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
    background: #eef1f5;
    color: #26303c;
  }
  main {
    display: flex;
    flex-direction: column;
    height: 100vh;
    padding: 14px 18px;
    box-sizing: border-box;
  }
  header h1 { margin: 0; font-size: 19px; }
  .sub { margin: 4px 0 12px; font-size: 12px; color: #6b7482; }
  .sel { margin-left: 12px; color: #1d4ed8; }
  .body { display: flex; gap: 14px; flex: 1; min-height: 0; }
  .canvas { flex: 1; min-width: 0; }
</style>
