<script lang="ts">
  import type { MaintenanceTask, Priority } from '../core/types';
  import type { WorkbenchStore } from '../state/store.svelte';
  import { formatTime, priorityLabel, statusLabel } from '../core/format';
  import { USER_DIRECTORY } from '../state/store.svelte';
  import Modal from './Modal.svelte';

  let { store }: { store: WorkbenchStore } = $props();

  let title = $state('');
  let device = $state('');
  let location = $state('');
  let priority = $state<Priority>('normal');
  let assignee = $state(USER_DIRECTORY[0]!);

  let closingTask = $state<MaintenanceTask | null>(null);
  let closeNote = $state('');
  let progressTaskId = $state<string | null>(null);
  let progressText = $state('');

  const tasks = $derived(
    Object.values(store.state.tasks).sort((a, b) => b.updatedAt - a.updatedAt)
  );

  function submitDispatch() {
    if (!title.trim() || !device.trim()) {
      return;
    }
    store.dispatchTask({
      title: title.trim(),
      device: device.trim(),
      location: location.trim() || '未填写区域',
      priority,
      assignee
    });
    title = '';
    device = '';
    location = '';
    priority = 'normal';
  }

  function openClose(task: MaintenanceTask) {
    closingTask = task;
    closeNote = '';
  }

  function confirmClose() {
    if (!closingTask || !closeNote.trim()) {
      return;
    }
    store.closeTask(closingTask.id, closeNote);
    closingTask = null;
  }

  function submitProgress() {
    if (!progressTaskId || !progressText.trim()) {
      return;
    }
    store.addProgressNote(progressTaskId, progressText);
    progressText = '';
    progressTaskId = null;
  }
</script>

<section class="panel">
  <h2>任务派发</h2>
  <form
    class="grid-form"
    onsubmit={(event) => {
      event.preventDefault();
      submitDispatch();
    }}
  >
    <div class="field">
      <label for="task-title">任务标题</label>
      <input id="task-title" bind:value={title} placeholder="例如：投影仪滤网更换" required />
    </div>
    <div class="field">
      <label for="task-device">设备名称</label>
      <input id="task-device" bind:value={device} placeholder="例如：投影仪 PJ-08" required />
    </div>
    <div class="field">
      <label for="task-location">所在区域</label>
      <input id="task-location" bind:value={location} placeholder="例如：2 号展厅" />
    </div>
    <div class="field">
      <label for="task-priority">优先级</label>
      <select id="task-priority" bind:value={priority}>
        <option value="high">高优先级</option>
        <option value="normal">普通</option>
        <option value="low">低优先级</option>
      </select>
    </div>
    <div class="field">
      <label for="task-assignee">负责人</label>
      <select id="task-assignee" bind:value={assignee}>
        {#each USER_DIRECTORY as user (user)}
          <option value={user}>{user}</option>
        {/each}
      </select>
    </div>
    <div class="field" style="align-self:end">
      <button class="btn" type="submit">派发任务</button>
    </div>
  </form>
</section>

<section class="panel">
  <h2>任务看板</h2>
  {#if tasks.length === 0}
    <p class="empty">暂无任务</p>
  {:else}
    <div class="task-grid">
      {#each tasks as task (task.id)}
        <article class={`task-card ${task.status === 'conflicted' ? 'conflicted' : ''}`}>
          <div class="task-title">{task.title}</div>
          <div class="chip-row">
            <span class={`chip ${task.status}`}>{statusLabel(task.status)}</span>
            <span class={`chip ${task.priority}`}>{priorityLabel(task.priority)}</span>
          </div>
          <div class="task-line">设备：{task.device}</div>
          <div class="task-line">区域：{task.location}</div>
          <div class="task-line">负责人：{task.assignee}</div>
          <div class="task-line">更新：{formatTime(task.updatedAt)} · 版本 rev-{task.rev}</div>

          {#if task.closeStatements.length > 0}
            <div>
              {#each task.closeStatements as statement (statement.tabId + statement.baseRev)}
                <div class="statement-box">
                  <div class="statement-meta">
                    {statement.user} · {statement.tabId} · 基于 rev-{statement.baseRev} ·
                    {formatTime(statement.at)}
                  </div>
                  <div>{statement.note}</div>
                </div>
              {/each}
            </div>
          {/if}

          <div class="card-actions">
            {#if task.status === 'pending'}
              <button class="btn secondary" onclick={() => store.startTask(task.id)}>
                开始维护
              </button>
            {/if}
            {#if task.status === 'pending' || task.status === 'in_progress'}
              <button class="btn ghost" onclick={() => (progressTaskId = task.id)}>
                记录进展
              </button>
              <button class="btn" onclick={() => openClose(task)}>关闭任务</button>
            {/if}
            {#if task.status === 'conflicted'}
              <span class="chip conflicted">请在“冲突清单”标签页裁决</span>
            {/if}
          </div>
        </article>
      {/each}
    </div>
  {/if}
</section>

{#if closingTask}
  <Modal title={`关闭任务：${closingTask.title}`} onClose={() => (closingTask = null)}>
    <p class="task-line">
      关闭说明为必填项，会随本地事件同步到所有标签页并保留在冲突清单中。
    </p>
    <textarea
      bind:value={closeNote}
      placeholder="请填写维护结果与最后说明，例如：已更换滤网并复测正常"
    ></textarea>
    <div class="modal-actions">
      <button class="btn ghost" onclick={() => (closingTask = null)}>取消</button>
      <button class="btn" disabled={!closeNote.trim()} onclick={confirmClose}>
        确认关闭
      </button>
    </div>
  </Modal>
{/if}

{#if progressTaskId}
  <Modal title="记录维护进展" onClose={() => (progressTaskId = null)}>
    <textarea bind:value={progressText} placeholder="填写当前进展、备件或异常情况"></textarea>
    <div class="modal-actions">
      <button class="btn ghost" onclick={() => (progressTaskId = null)}>取消</button>
      <button class="btn" disabled={!progressText.trim()} onclick={submitProgress}>
        保存进展
      </button>
    </div>
  </Modal>
{/if}
