<script lang="ts">
  import type { WorkbenchStore } from '../state/store.svelte';
  import { USER_DIRECTORY } from '../state/store.svelte';
  import { formatTime } from '../core/format';

  let { store }: { store: WorkbenchStore } = $props();

  let toUser = $state(USER_DIRECTORY[1]!);
  let shift = $state('白班 → 夜班');
  let summary = $state('');

  const openCount = $derived(
    Object.values(store.state.tasks).filter((task) => task.status !== 'closed').length
  );
  const unresolvedConflictCount = $derived(
    store.state.conflicts.filter((conflict) => !conflict.resolved).length
  );
  const handovers = $derived([...store.state.handovers].reverse());

  function taskTitle(taskId: string): string {
    return store.state.tasks[taskId]?.title ?? '（任务已不存在）';
  }

  function submit() {
    const handover = store.createHandover(toUser, shift, summary);
    if (handover) {
      summary = '';
    }
  }
</script>

<section class="panel">
  <h2>轮班交接</h2>
  <div class="stat-row">
    <div class="stat"><strong>{openCount}</strong><span>未关闭任务（自动带入）</span></div>
    <div class="stat"><strong>{unresolvedConflictCount}</strong><span>待裁决冲突（自动带入）</span></div>
  </div>
  <form
    onsubmit={(event) => {
      event.preventDefault();
      submit();
    }}
  >
    <div class="grid-form">
      <div class="field">
        <label for="to-user">接班人</label>
        <select id="to-user" bind:value={toUser}>
          {#each USER_DIRECTORY as user (user)}
            <option value={user}>{user}</option>
          {/each}
        </select>
      </div>
      <div class="field">
        <label for="shift">班次</label>
        <select id="shift" bind:value={shift}>
          <option>白班 → 夜班</option>
          <option>夜班 → 白班</option>
          <option>中班 → 夜班</option>
        </select>
      </div>
    </div>
    <div class="field" style="margin-top:10px">
      <label for="handover-summary">交接说明</label>
      <textarea
        id="handover-summary"
        bind:value={summary}
        placeholder="说明遗留风险、备件情况、需要跟进的任务"
        required
      ></textarea>
    </div>
    <div style="margin-top:10px">
      <button class="btn" type="submit" disabled={!summary.trim()}>生成交接单</button>
    </div>
  </form>
</section>

<section class="panel">
  <h2>历史交接单</h2>
  {#if handovers.length === 0}
    <p class="empty">暂无交接记录</p>
  {:else}
    <div class="handover-list">
      {#each handovers as handover (handover.id)}
        <article class="handover-item">
          <div class="record-head">
            <span>{handover.shift}</span>
            <span>{formatTime(handover.at)} · {handover.fromUser} → {handover.toUser}</span>
          </div>
          <p style="margin:6px 0">{handover.summary}</p>
          <div class="task-line">未关闭任务：{handover.openTaskIds.length} 项</div>
          <ul>
            {#each handover.openTaskIds as taskId (taskId)}
              <li>{taskTitle(taskId)}</li>
            {/each}
          </ul>
          <div class="task-line">
            待裁决冲突：{handover.conflictIds.length} 项 · 来源标签页 {handover.tabId}
          </div>
        </article>
      {/each}
    </div>
  {/if}
</section>
