<script lang="ts">
  import { selectedRecord } from './store';
  import RecordList from './components/RecordList.svelte';
  import RecordDetail from './components/RecordDetail.svelte';
  import OperationLog from './components/OperationLog.svelte';

  let showLog = true;
</script>

<div class="app">
  <header class="topbar">
    <h1>法律证据现场复核台</h1>
    <div class="top-actions">
      <span class="local-hint">全部数据仅保存在本浏览器本地</span>
      <button class="small" on:click={() => (showLog = !showLog)}>
        {showLog ? '隐藏操作记录' : '查看操作记录'}
      </button>
    </div>
  </header>

  <main>
    <RecordList />
    {#if $selectedRecord}
      <RecordDetail record={$selectedRecord} />
    {:else}
      <section class="panel placeholder">
        <p>请选择或新建一条复核记录。</p>
      </section>
    {/if}
  </main>

  {#if showLog}
    <OperationLog />
  {/if}
</div>

<style>
  .app {
    display: flex;
    flex-direction: column;
    height: 100vh;
    gap: 12px;
    padding: 16px;
    box-sizing: border-box;
  }
  .topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .topbar h1 {
    font-size: 20px;
    margin: 0;
  }
  .top-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .local-hint {
    font-size: 12px;
    color: #8a97a5;
  }
  main {
    display: flex;
    gap: 12px;
    flex: 1;
    min-height: 0;
  }
  .placeholder {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #8a97a5;
  }
</style>
