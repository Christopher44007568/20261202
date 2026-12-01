<script lang="ts">
  import { getWorkbench, USER_DIRECTORY } from './lib/state/store.svelte';
  import TaskBoard from './lib/components/TaskBoard.svelte';
  import RecordsView from './lib/components/RecordsView.svelte';
  import HandoversView from './lib/components/HandoversView.svelte';
  import ConflictsView from './lib/components/ConflictsView.svelte';
  import { formatTime } from './lib/core/format';

  const store = getWorkbench();

  type TabKey = 'board' | 'records' | 'handovers' | 'conflicts';
  let activeTab = $state<TabKey>('board');

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'board', label: '任务看板' },
    { key: 'records', label: '维护记录' },
    { key: 'handovers', label: '轮班交接' },
    { key: 'conflicts', label: '冲突清单' }
  ];

  const unresolvedConflicts = $derived(
    store.state.conflicts.filter((conflict) => !conflict.resolved).length
  );
  const totalEvents = $derived(store.state.appliedEventIds.length);
</script>

<div class="app-shell">
  <header class="topbar">
    <h1>展馆设备维护工作台</h1>
    <span class="offline-pill">离线模式 · 本地事件同步</span>
    <div class="user-switch">
      <label for="user-select">当前用户</label>
      <select
        id="user-select"
        value={store.currentUser}
        onchange={(event) => store.switchUser(event.currentTarget.value)}
      >
        {#each USER_DIRECTORY as user (user)}
          <option value={user}>{user}</option>
        {/each}
      </select>
    </div>
    <span class="tab-meta">{store.tabId}</span>
  </header>

  <nav class="tabs">
    {#each tabs as tab (tab.key)}
      <button
        class={`tab-button ${activeTab === tab.key ? 'active' : ''}`}
        onclick={() => (activeTab = tab.key)}
      >
        {tab.label}
        {#if tab.key === 'conflicts' && unresolvedConflicts > 0}
          <span class="tab-badge">{unresolvedConflicts}</span>
        {/if}
      </button>
    {/each}
  </nav>

  <main>
    {#if activeTab === 'board'}
      <TaskBoard {store} />
    {:else if activeTab === 'records'}
      <RecordsView {store} />
    {:else if activeTab === 'handovers'}
      <HandoversView {store} />
    {:else}
      <ConflictsView {store} />
    {/if}
  </main>

  <footer class="panel" style="margin-top:16px">
    <h2>同步状态</h2>
    <div class="task-line">
      已应用本地事件：{totalEvents} 条 ·
      最近事件时间：
      {store.lastEventAt ? formatTime(store.lastEventAt) : '无'}
    </div>
    <p class="sync-hint">
      打开多个浏览器标签页即可验证：所有操作先写入 localStorage 事件日志，再经
      BroadcastChannel（不支持时自动降级为 storage 事件）即时同步。断网状态下功能完全可用。
    </p>
  </footer>
</div>
