<script>
  import { baseData, filters, ui, view, actions } from './graphStore.js';

  $: mergeList = [...$ui.mergeSelection];
  $: mergePapers = mergeList
    .map((id) => $baseData.papers.find((p) => p.id === id))
    .filter(Boolean);
  let keepId = null;
  $: if (!mergeList.includes(keepId)) keepId = mergeList[0] ?? null;

  $: duplicateHint = $baseData.papers.filter((p) => p.duplicateOf).length;

  function doMerge() {
    if (keepId && mergeList.length >= 2) actions.mergeDuplicates(keepId);
  }

  function doRemoveOrphans() {
    const n = actions.removeOrphans();
    orphanMsg = n ? `已移除 ${n} 个孤立节点` : '当前没有孤立节点';
  }
  let orphanMsg = '';
</script>

<aside class="panel">
  <section>
    <h3>主题筛选</h3>
    {#each $baseData.topics as topic (topic.id)}
      <label class="row">
        <input
          type="checkbox"
          checked={!$filters.topicIds || $filters.topicIds.has(topic.id)}
          on:change={() => actions.toggleTopic(topic.id)}
        />
        <span class="dot" style="background:{topic.color}"></span>
        {topic.label}
      </label>
    {/each}
  </section>

  <section>
    <h3>引用方向</h3>
    {#each [['both', '双向'], ['out', '仅引用（出）'], ['in', '仅被引（入）']] as [val, label]}
      <label class="row" class:disabled={!$ui.selectedId}>
        <input
          type="radio"
          name="direction"
          checked={$filters.direction === val}
          disabled={!$ui.selectedId}
          on:change={() => actions.setDirection(val)}
        />
        {label}
      </label>
    {/each}
    {#if !$ui.selectedId}
      <p class="hint">选中一个节点后可按方向筛选</p>
    {/if}
  </section>

  <section>
    <h3>隐藏筛选（不删数据）</h3>
    <label class="row">
      <input type="checkbox" checked={$filters.hideOrphans} on:change={actions.toggleHideOrphans} />
      隐藏孤立节点
    </label>
    <label class="row">
      <input type="checkbox" checked={$filters.hideUnsourced} on:change={actions.toggleHideUnsourced} />
      隐藏无来源边
    </label>
    <p class="hint">
      视图 {$view.papers.length}/{$baseData.papers.length} 节点 ·
      {$view.edges.length}/{$baseData.edges.length} 边
    </p>
  </section>

  <section>
    <h3>清理操作（本地数据）</h3>
    <p class="hint">重复文献候选：{duplicateHint} 条（节点上点 ⇄ 加入合并集）</p>
    {#if mergePapers.length}
      <div class="merge-box">
        <p class="hint">合并集（保留）：</p>
        {#each mergePapers as p (p.id)}
          <label class="row small">
            <input type="radio" name="keep" checked={keepId === p.id} on:change={() => (keepId = p.id)} />
            {p.title.slice(0, 26)}{p.title.length > 26 ? '…' : ''}
          </label>
        {/each}
        <div class="btn-row">
          <button disabled={mergeList.length < 2} on:click={doMerge}>合并重复文献</button>
          <button class="ghost" on:click={actions.clearMergeSelection}>清空</button>
        </div>
      </div>
    {/if}
    <div class="btn-row">
      <button on:click={doRemoveOrphans}>移除孤立节点</button>
      <button class="ghost" on:click={actions.resetData}>重置数据</button>
    </div>
    {#if orphanMsg}<p class="hint">{orphanMsg}</p>{/if}
  </section>
</aside>

<style>
  .panel {
    width: 280px;
    flex-shrink: 0;
    padding: 14px 16px;
    background: #fff;
    border: 1px solid #e3e7ee;
    border-radius: 10px;
    overflow-y: auto;
  }
  section { margin-bottom: 18px; }
  h3 { margin: 0 0 8px; font-size: 13px; color: #26303c; }
  .row {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 12.5px;
    color: #3a4452;
    padding: 3px 0;
    cursor: pointer;
  }
  .row.small { font-size: 11.5px; }
  .row.disabled { opacity: 0.5; cursor: default; }
  .dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
  .hint { font-size: 11px; color: #8a93a6; margin: 6px 0 0; }
  .merge-box {
    border: 1px dashed #c9b6f2;
    border-radius: 8px;
    padding: 8px 10px;
    margin-bottom: 8px;
  }
  .btn-row { display: flex; gap: 8px; margin-top: 8px; }
  button {
    font-size: 12px;
    padding: 5px 10px;
    border: 1px solid #c4ccd8;
    border-radius: 6px;
    background: #f2f5f9;
    color: #26303c;
    cursor: pointer;
  }
  button:disabled { opacity: 0.45; cursor: default; }
  button.ghost { background: #fff; }
</style>
