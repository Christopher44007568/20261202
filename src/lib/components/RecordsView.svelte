<script lang="ts">
  import type { RecordType } from '../core/types';
  import type { WorkbenchStore } from '../state/store.svelte';
  import { formatTime, recordLabel } from '../core/format';

  let { store }: { store: WorkbenchStore } = $props();

  let typeFilter = $state<'all' | RecordType>('all');
  let taskFilter = $state('all');

  const records = $derived(
    [...store.state.records]
      .reverse()
      .filter((record) => typeFilter === 'all' || record.type === typeFilter)
      .filter((record) => taskFilter === 'all' || record.taskId === taskFilter)
  );

  const taskOptions = $derived(Object.values(store.state.tasks));
</script>

<section class="panel">
  <h2>维护记录</h2>
  <div class="filters">
    <select bind:value={typeFilter} aria-label="按类型筛选">
      <option value="all">全部类型</option>
      <option value="dispatch">派发</option>
      <option value="progress">进展</option>
      <option value="close">关闭</option>
      <option value="handover">交接</option>
    </select>
    <select bind:value={taskFilter} aria-label="按任务筛选">
      <option value="all">全部任务</option>
      {#each taskOptions as task (task.id)}
        <option value={task.id}>{task.title}</option>
      {/each}
    </select>
  </div>

  {#if records.length === 0}
    <p class="empty">暂无匹配的维护记录</p>
  {:else}
    <div class="record-list">
      {#each records as record (record.id)}
        <article class="record-item">
          <div class="record-head">
            <span class={`type-tag ${record.type}`}>{recordLabel(record.type)}</span>
            <span>{formatTime(record.at)} · {record.user} · {record.tabId}</span>
          </div>
          <div><strong>{record.taskTitle}</strong></div>
          <div>{record.content}</div>
        </article>
      {/each}
    </div>
  {/if}
</section>
