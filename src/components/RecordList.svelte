<script lang="ts">
  import { store, selectedId } from '../store';
  import { STATUS_LABELS } from '../types';

  let newNo = '';

  function activeVersionOf(recordId: string) {
    const record = $store.records.find((r) => r.id === recordId);
    return record?.versions.find((v) => v.versionNo === record.activeVersion);
  }

  function add() {
    const no = newNo.trim();
    if (!no) return;
    const id = store.createRecord(no);
    newNo = '';
    selectedId.set(id);
  }
</script>

<aside class="panel list-panel">
  <h2>复核记录</h2>
  <form class="new-form" on:submit|preventDefault={add}>
    <input
      bind:value={newNo}
      placeholder="证据编号，如 ZJ-2026-001"
      aria-label="证据编号"
    />
    <button type="submit" disabled={!newNo.trim()}>新建</button>
  </form>

  {#if $store.records.length === 0}
    <p class="empty">暂无记录，请先新建。</p>
  {:else}
    <ul>
      {#each $store.records as record (record.id)}
        {@const v = activeVersionOf(record.id)}
        <li>
          <button
            class="record-item"
            class:selected={record.id === $selectedId}
            on:click={() => selectedId.set(record.id)}
          >
            <span class="no">{record.evidenceNo}</span>
            <span class="meta">
              第 {record.activeVersion} 版 ·
              {v ? STATUS_LABELS[v.status] : ''}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</aside>

<style>
  .list-panel {
    width: 260px;
    flex-shrink: 0;
    overflow-y: auto;
  }
  .new-form {
    display: flex;
    gap: 6px;
    margin-bottom: 12px;
  }
  .new-form input {
    flex: 1;
    min-width: 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .record-item {
    display: block;
    width: 100%;
    text-align: left;
    background: none;
    border: 1px solid transparent;
    border-radius: 6px;
    padding: 8px 10px;
    cursor: pointer;
  }
  .record-item:hover {
    background: #f0f4f8;
  }
  .record-item.selected {
    background: #e3edfb;
    border-color: #7aa7e0;
  }
  .no {
    display: block;
    font-weight: 600;
  }
  .meta {
    font-size: 12px;
    color: #5a6b7d;
  }
  .empty {
    color: #8a97a5;
    font-size: 13px;
  }
</style>
